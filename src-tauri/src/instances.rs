use serde_json::{json, Value};
use sha1::{Digest, Sha1};
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

fn app_data_dir() -> PathBuf {
    let app_data = std::env::var("APPDATA").unwrap_or_else(|_| {
        let home = std::env::var("USERPROFILE").unwrap_or_else(|_| ".".into());
        format!("{}\\AppData\\Roaming", home)
    });
    PathBuf::from(app_data)
}

fn local_app_data_dir() -> PathBuf {
    let local = std::env::var("LOCALAPPDATA").unwrap_or_else(|_| {
        let home = std::env::var("USERPROFILE").unwrap_or_else(|_| ".".into());
        format!("{}\\AppData\\Local", home)
    });
    PathBuf::from(local)
}

fn hash_id(path: &Path) -> String {
    let mut hasher = Sha1::new();
    hasher.update(path.to_string_lossy().to_lowercase().as_bytes());
    let hex_str = hex::encode(hasher.finalize());
    hex_str[..16].to_string()
}

/// Extract MC version matching both 1.x(.x) and 26.x(.x) — never inspects libraries!
pub(crate) fn extract_mc_version(s: &str) -> Option<String> {
    let bytes = s.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        let prev_ok = i == 0 || (!bytes[i - 1].is_ascii_digit() && bytes[i - 1] != b'.');
        if prev_ok && bytes[i].is_ascii_digit() {
            let start = i;
            let mut j = i;
            while j < bytes.len() && (bytes[j].is_ascii_digit() || bytes[j] == b'.') {
                j += 1;
            }
            let cand = s[start..j].trim_end_matches('.');
            let parts: Vec<&str> = cand.split('.').collect();
            if parts.len() == 2 || parts.len() == 3 {
                let valid = parts
                    .iter()
                    .all(|p| !p.is_empty() && p.chars().all(|c| c.is_ascii_digit()));
                if valid {
                    if let Ok(major) = parts[0].parse::<u32>() {
                        if major == 1 || (25..=39).contains(&major) {
                            return Some(cand.to_string());
                        }
                    }
                }
            }
            i = j;
        } else {
            i += 1;
        }
    }
    None
}

fn detect_loader_and_version(root: &Path) -> (String, String, Vec<Value>) {
    let mut available_versions: Vec<Value> = Vec::new();
    let mut seen_ids: HashSet<String> = HashSet::new();
    let mut detected_loader = "fabric".to_string();
    let mut detected_version = "1.21.4".to_string();
    let versions_dir = root.join("versions");

    let mut best_score = 0;
    if let Ok(entries) = fs::read_dir(&versions_dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_dir() {
                continue;
            }
            let folder_name = entry.file_name().to_string_lossy().to_string();
            let json_path = path.join(format!("{}.json", folder_name));
            let mut combined = folder_name.to_lowercase();
            let mut ver_hint: Option<String> = None;

            if let Ok(raw) = fs::read_to_string(&json_path) {
                if let Ok(parsed) = serde_json::from_str::<Value>(&raw) {
                    if let Some(jar) = parsed.get("jar").and_then(|v| v.as_str()) {
                        if !jar.trim().is_empty() {
                            ver_hint = Some(jar.trim().to_string());
                        }
                    }
                    if ver_hint.is_none() {
                        if let Some(inh) = parsed.get("inheritsFrom").and_then(|v| v.as_str()) {
                            ver_hint =
                                extract_mc_version(inh).or_else(|| Some(inh.trim().to_string()));
                        }
                    }
                    if let Some(id) = parsed.get("id").and_then(|v| v.as_str()) {
                        combined.push(' ');
                        combined.push_str(&id.to_lowercase());
                        if ver_hint.is_none() {
                            ver_hint = extract_mc_version(id);
                        }
                    }
                    if let Some(mc) = parsed.get("mainClass").and_then(|v| v.as_str()) {
                        combined.push(' ');
                        combined.push_str(&mc.to_lowercase());
                    }
                }
            }

            let gv = ver_hint
                .or_else(|| extract_mc_version(&folder_name))
                .unwrap_or_else(|| "1.21.4".into());

            let (loader, score) = if combined.contains("neoforge") {
                ("neoforge", 4)
            } else if combined.contains("forge") || combined.contains("fml") {
                ("forge", 3)
            } else if combined.contains("quilt") {
                ("quilt", 3)
            } else if combined.contains("fabric") || combined.contains("knotclient") {
                ("fabric", 4)
            } else {
                ("fabric", 1)
            };

            let key = format!("{}-{}", gv, loader);
            if seen_ids.insert(key) {
                available_versions.push(json!({
                    "id": folder_name,
                    "name": format!("{} ({})", gv, loader),
                    "gameVersion": gv,
                    "loader": loader
                }));
            }

            if score >= best_score {
                best_score = score;
                detected_loader = loader.to_string();
                detected_version = gv;
            }
        }
    }

    if available_versions.is_empty() {
        available_versions.push(json!({
            "id": format!("{}-{}", detected_version, detected_loader),
            "name": format!("{} ({})", detected_version, detected_loader),
            "gameVersion": detected_version,
            "loader": detected_loader
        }));
    }
    (detected_loader, detected_version, available_versions)
}

fn count_mods(mods_dir: &Path) -> usize {
    fs::read_dir(mods_dir)
        .map(|rd| {
            rd.flatten()
                .filter(|e| {
                    let name = e.file_name().to_string_lossy().to_lowercase();
                    name.ends_with(".jar") || name.ends_with(".jar.disabled")
                })
                .count()
        })
        .unwrap_or(0)
}

fn analyze_dir(root: &Path, name: &str, launcher_type: &str) -> Option<Value> {
    if !root.exists() || !root.is_dir() {
        return None;
    }
    let has_marker = root.join("versions").exists()
        || root.join("mods").exists()
        || root.join("saves").exists()
        || root.join("options.txt").exists();
    if !has_marker {
        return None;
    }

    let mods_path = root.join("mods");
    let (loader, version, available) = detect_loader_and_version(root);
    let mods_count = count_mods(&mods_path);

    Some(json!({
        "id": hash_id(root),
        "name": name,
        "launcherType": launcher_type,
        "rootPath": root.to_string_lossy(),
        "modsPath": mods_path.to_string_lossy(),
        "detectedVersion": version,
        "detectedLoader": loader,
        "availableVersions": available,
        "modsCount": mods_count,
        "isDefault": false,
        "isRunning": false
    }))
}

#[tauri::command]
pub fn instances_scan() -> Vec<Value> {
    let app_data = app_data_dir();
    let local_app_data = local_app_data_dir();
    let mut seen = HashSet::new();
    let mut out = Vec::new();

    let mut push_inst = |root: PathBuf, name: String, kind: &str| {
        let key = root.to_string_lossy().to_lowercase();
        if seen.contains(&key) {
            return;
        }
        if let Some(inst) = analyze_dir(&root, &name, kind) {
            seen.insert(key);
            out.push(inst);
        }
    };

    // 1. Legacy Launcher (TL Legacy)
    let legacy_game = app_data.join(".tlauncher").join("legacy").join("Minecraft").join("game");
    push_inst(legacy_game, "Legacy Launcher (TL Legacy)".into(), "legacy");

    // 2. Modrinth App profiles
    for profiles_root in [
        app_data.join("ModrinthApp").join("profiles"),
        local_app_data.join("ModrinthApp").join("profiles"),
        app_data.join("com.modrinth.theseus").join("profiles"),
    ] {
        if let Ok(entries) = fs::read_dir(&profiles_root) {
            for e in entries.flatten() {
                if e.path().is_dir() {
                    let pname = e.file_name().to_string_lossy().to_string();
                    push_inst(e.path(), format!("Modrinth - {}", pname), "modrinth");
                }
            }
        }
    }

    // 3. Official / TLauncher .minecraft
    let dot_mc = app_data.join(".minecraft");
    push_inst(dot_mc, "Minecraft (.minecraft)".into(), "official");

    // 4. Prism Launcher instances
    let prism = app_data.join("PrismLauncher").join("instances");
    if let Ok(entries) = fs::read_dir(&prism) {
        for e in entries.flatten() {
            let mc_dir = e.path().join(".minecraft");
            if mc_dir.is_dir() {
                let pname = e.file_name().to_string_lossy().to_string();
                push_inst(mc_dir, format!("Prism - {}", pname), "prism");
            }
        }
    }

    if let Some(first) = out.first_mut() {
        if let Value::Object(map) = first {
            map.insert("isDefault".into(), json!(true));
        }
    }

    out
}

#[tauri::command]
pub fn instances_get_all() -> Vec<Value> {
    instances_scan()
}

#[tauri::command]
pub fn instances_analyze_folder(folder_path: String) -> Option<Value> {
    let p = PathBuf::from(&folder_path);
    let label = p
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| "Custom Instance".into());
    analyze_dir(&p, &label, "custom")
}

#[tauri::command]
pub fn external_launcher_detect() -> Vec<Value> {
    let app_data = app_data_dir();
    let local_app_data = local_app_data_dir();
    let candidates = [
        (
            "legacy-ll",
            "Legacy Launcher (LL.exe)",
            app_data.join(".tlauncher\\legacy\\Minecraft\\LL.exe"),
            "legacy",
        ),
        (
            "modrinth",
            "Modrinth App",
            local_app_data.join("Modrinth App\\Modrinth App.exe"),
            "modrinth",
        ),
        (
            "prism",
            "Prism Launcher",
            local_app_data.join("Programs\\PrismLauncher\\prismlauncher.exe"),
            "prism",
        ),
    ];

    candidates
        .iter()
        .filter(|(_, _, path, _)| path.exists())
        .map(|(id, name, path, src)| {
            json!({
                "id": id,
                "name": name,
                "exePath": path.to_string_lossy(),
                "source": src,
                "exists": true
            })
        })
        .collect()
}

#[tauri::command]
pub fn external_launcher_launch(exe_path: String) -> Result<Value, String> {
    let path = PathBuf::from(&exe_path);
    if !path.exists() || !path.is_file() {
        return Err("Launcher executable not found.".into());
    }
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();
    if ext != "exe" {
        return Err("Only .exe launcher binaries are allowed.".into());
    }
    std::process::Command::new(&path)
        .spawn()
        .map_err(|e| format!("Failed launching executable: {}", e))?;
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| "Launcher".into());
    Ok(json!({ "launched": true, "name": name }))
}

#[tauri::command]
pub async fn launcher_get_versions(root_path: String) -> Vec<Value> {
    let mut out: Vec<Value> = Vec::new();
    let mut seen_ids: HashSet<String> = HashSet::new();

    // 1. Scan real locally installed profiles from <root_path>/versions/
    let root = PathBuf::from(&root_path);
    let versions_dir = root.join("versions");
    if let Ok(entries) = fs::read_dir(&versions_dir) {
        let mut local_entries: Vec<Value> = Vec::new();
        for entry in entries.flatten() {
            let p = entry.path();
            if !p.is_dir() {
                continue;
            }
            let folder_name = entry.file_name().to_string_lossy().to_string();
            let json_path = p.join(format!("{}.json", folder_name));
            let mut combined = folder_name.to_lowercase();
            let mut ver_hint: Option<String> = None;

            if let Ok(raw) = fs::read_to_string(&json_path) {
                if let Ok(parsed) = serde_json::from_str::<Value>(&raw) {
                    if let Some(jar) = parsed.get("jar").and_then(|v| v.as_str()) {
                        if !jar.trim().is_empty() {
                            ver_hint = Some(jar.trim().to_string());
                        }
                    }
                    if ver_hint.is_none() {
                        if let Some(inh) = parsed.get("inheritsFrom").and_then(|v| v.as_str()) {
                            ver_hint =
                                extract_mc_version(inh).or_else(|| Some(inh.trim().to_string()));
                        }
                    }
                    if let Some(id) = parsed.get("id").and_then(|v| v.as_str()) {
                        combined.push(' ');
                        combined.push_str(&id.to_lowercase());
                        if ver_hint.is_none() {
                            ver_hint = extract_mc_version(id);
                        }
                    }
                    if let Some(mc) = parsed.get("mainClass").and_then(|v| v.as_str()) {
                        combined.push(' ');
                        combined.push_str(&mc.to_lowercase());
                    }
                }
            }

            let gv = ver_hint
                .or_else(|| extract_mc_version(&folder_name))
                .unwrap_or_else(|| folder_name.clone());

            let (loader, is_modded) = if combined.contains("neoforge") {
                ("neoforge", true)
            } else if combined.contains("forge") || combined.contains("fml") {
                ("forge", true)
            } else if combined.contains("quilt") {
                ("quilt", true)
            } else if combined.contains("fabric") || combined.contains("knotclient") {
                ("fabric", true)
            } else {
                ("vanilla", false)
            };

            if seen_ids.insert(folder_name.clone()) {
                local_entries.push(json!({
                    "id": folder_name,
                    "label": folder_name,
                    "gameVersion": gv,
                    "loader": loader,
                    "isInstalledLocally": true,
                    "releaseType": if is_modded { "modded" } else { "release" }
                }));
            }
        }
        // Put modded profiles first, then vanilla
        local_entries.sort_by(|a, b| {
            let am = a.get("releaseType").and_then(|v| v.as_str()) == Some("modded");
            let bm = b.get("releaseType").and_then(|v| v.as_str()) == Some("modded");
            bm.cmp(&am).then_with(|| {
                let al = a.get("label").and_then(|v| v.as_str()).unwrap_or("");
                let bl = b.get("label").and_then(|v| v.as_str()).unwrap_or("");
                bl.cmp(al)
            })
        });
        out.extend(local_entries);
    }

    // 2. Fetch EVERY SINGLE version from Mojang sorted STRICTLY by releaseTime (newest -> oldest)
    if let Ok(resp) = reqwest::get("https://piston-meta.mojang.com/mc/game/version_manifest_v2.json").await {
        if let Ok(data) = resp.json::<Value>().await {
            if let Some(arr) = data.get("versions").and_then(|v| v.as_array()) {
                let mut sorted: Vec<&Value> = arr.iter().collect();
                sorted.sort_by(|a, b| {
                    let ta = a.get("releaseTime").and_then(|v| v.as_str()).unwrap_or("");
                    let tb = b.get("releaseTime").and_then(|v| v.as_str()).unwrap_or("");
                    tb.cmp(ta)
                });
                for item in sorted {
                    let kind = item.get("type").and_then(|t| t.as_str()).unwrap_or("release");
                    if let Some(id) = item.get("id").and_then(|v| v.as_str()) {
                        if seen_ids.insert(id.to_string()) {
                            let release_time = item
                                .get("releaseTime")
                                .and_then(|v| v.as_str())
                                .unwrap_or("");
                            let year = release_time.get(0..4).unwrap_or("");
                            let label = match kind {
                                "release" => format!("MC {} ({})", id, year),
                                "snapshot" => format!("{} [Snap · {}]", id, year),
                                "old_beta" => format!("{} [Beta · {}]", id, year),
                                "old_alpha" => format!("{} [Alpha · {}]", id, year),
                                _ => id.to_string(),
                            };
                            out.push(json!({
                                "id": id,
                                "label": label,
                                "gameVersion": id,
                                "loader": "vanilla",
                                "isInstalledLocally": false,
                                "releaseType": kind
                            }));
                        }
                    }
                }
            }
        }
    }

    // Ensure popular classics remain available even offline
    for ver in ["26.4.1", "26.3", "1.21.4", "1.20.1", "1.19.2", "1.16.5", "1.12.2", "1.8.9"] {
        if seen_ids.insert(ver.to_string()) {
            out.push(json!({
                "id": ver,
                "label": ver,
                "gameVersion": ver,
                "loader": "vanilla",
                "isInstalledLocally": false,
                "releaseType": "release"
            }));
        }
    }

    out
}
