use futures_util::StreamExt;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::collections::HashSet;
use std::fs;
use std::io::Write;
use std::path::{Component, Path, PathBuf};
use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};
use zip::ZipArchive;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

fn clean_game_version(raw: &str) -> String {
    let mut s = raw.trim().to_string();
    while let (Some(start), Some(end)) = (s.find('('), s.find(')')) {
        if end > start {
            s.replace_range(start..=end, "");
        } else {
            break;
        }
    }
    s.trim().to_string()
}

fn probe_java_version(exe: &str) -> Option<(u32, String)> {
    let mut cmd = Command::new(exe);
    cmd.arg("-version");
    #[cfg(windows)]
    {
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    let output = cmd.output().ok()?;
    let combined = format!(
        "{}\n{}",
        String::from_utf8_lossy(&output.stdout),
        String::from_utf8_lossy(&output.stderr)
    );
    let marker = "version \"";
    let start = combined.find(marker)? + marker.len();
    let end = combined[start..].find('"')?;
    let label = combined[start..start + end].trim().to_string();
    let mut parts = label.split(['.', '_', '-']);
    let first: u32 = parts.next()?.parse().ok()?;
    let major = if first == 1 {
        parts.next().and_then(|s| s.parse().ok()).unwrap_or(8)
    } else {
        first
    };
    Some((major, label))
}

fn scan_java_parent(parent: &Path, is_portable: bool, seen: &mut HashSet<String>, out: &mut Vec<Value>) {
    let Ok(entries) = fs::read_dir(parent) else {
        return;
    };
    for e in entries.flatten() {
        let exe = e.path().join("bin").join("java.exe");
        if !exe.exists() {
            continue;
        }
        let key = exe.to_string_lossy().to_lowercase();
        if !seen.insert(key) {
            continue;
        }
        let exe_str = exe.to_string_lossy().to_string();
        if let Some((major, label)) = probe_java_version(&exe_str) {
            let low = exe_str.to_lowercase();
            let vendor = if low.contains("adoptium") || low.contains("temurin") {
                "Eclipse Temurin"
            } else if low.contains("microsoft") {
                "Microsoft"
            } else if low.contains("zulu") {
                "Azul Zulu"
            } else if low.contains("bellsoft") {
                "BellSoft Liberica"
            } else {
                "Oracle / OpenJDK"
            };
            out.push(json!({
                "path": exe_str,
                "majorVersion": major,
                "versionLabel": label,
                "vendor": vendor,
                "isPortableModVault": is_portable,
                "arch": std::env::consts::ARCH
            }));
        }
    }
}

fn detect_runtimes(root: &Path) -> Vec<Value> {
    let mut seen = HashSet::new();
    let mut runtimes: Vec<Value> = Vec::new();

    // 1. Portable SculkDock / ModVault runtimes
    scan_java_parent(&root.join(".modvault").join("runtimes"), true, &mut seen, &mut runtimes);

    // 2. JAVA_HOME if set
    if let Ok(jh) = std::env::var("JAVA_HOME") {
        let exe = PathBuf::from(jh.trim()).join("bin").join("java.exe");
        if exe.exists() {
            let key = exe.to_string_lossy().to_lowercase();
            if seen.insert(key) {
                let exe_str = exe.to_string_lossy().to_string();
                if let Some((major, label)) = probe_java_version(&exe_str) {
                    runtimes.push(json!({
                        "path": exe_str,
                        "majorVersion": major,
                        "versionLabel": label,
                        "vendor": "JAVA_HOME",
                        "isPortableModVault": false,
                        "arch": std::env::consts::ARCH
                    }));
                }
            }
        }
    }

    // 3. Standard Windows JDK roots
    let pf = std::env::var("ProgramFiles").unwrap_or_else(|_| "C:\\Program Files".into());
    for sub in ["Eclipse Adoptium", "Java", "Microsoft", "Zulu", "BellSoft"] {
        scan_java_parent(&PathBuf::from(&pf).join(sub), false, &mut seen, &mut runtimes);
    }

    // 4. Global PATH java
    if let Some((major, label)) = probe_java_version("java") {
        if seen.insert("java".into()) {
            runtimes.push(json!({
                "path": "java",
                "majorVersion": major,
                "versionLabel": label,
                "vendor": "System PATH",
                "isPortableModVault": false,
                "arch": std::env::consts::ARCH
            }));
        }
    }

    runtimes
}

fn recommended_java_major(game_version: &str) -> u32 {
    if game_version.starts_with("1.16")
        || game_version.starts_with("1.12")
        || game_version.starts_with("1.8")
    {
        8
    } else if game_version.starts_with("1.17")
        || game_version.starts_with("1.18")
        || game_version.starts_with("1.19")
        || game_version.starts_with("1.20.1")
        || game_version.starts_with("1.20.4")
    {
        17
    } else {
        21
    }
}

fn resolve_launcher_root(root: &Path) -> PathBuf {
    let nested_versions = root.join(".minecraft").join("versions");
    if nested_versions.exists() {
        root.join(".minecraft")
    } else {
        root.to_path_buf()
    }
}

fn scan_installed_loader_profiles(launcher_root: &Path) -> Vec<Value> {
    let versions_dir = launcher_root.join("versions");
    let Ok(entries) = fs::read_dir(versions_dir) else {
        return Vec::new();
    };
    let mut out = Vec::new();
    for entry in entries.flatten() {
        let dir = entry.path();
        if !dir.is_dir() {
            continue;
        }
        let id = entry.file_name().to_string_lossy().to_string();
        let json_path = dir.join(format!("{}.json", id));
        if !json_path.exists() {
            continue;
        }
        let low = id.to_lowercase();
        let loader = if low.contains("neoforge") {
            "neoforge"
        } else if low.contains("forge") {
            "forge"
        } else if low.contains("quilt") {
            "quilt"
        } else if low.contains("fabric") {
            "fabric"
        } else {
            continue;
        };
        let game_version = fs::read_to_string(&json_path)
            .ok()
            .and_then(|raw| serde_json::from_str::<Value>(&raw).ok())
            .and_then(|v| v.get("inheritsFrom").and_then(|i| i.as_str()).map(String::from))
            .or_else(|| crate::instances::extract_mc_version(&id))
            .unwrap_or_default();

        if !game_version.is_empty() {
            out.push(json!({
                "id": id,
                "loader": loader,
                "gameVersion": game_version
            }));
        }
    }
    out.sort_by(|a, b| {
        a.get("id")
            .and_then(|v| v.as_str())
            .cmp(&b.get("id").and_then(|v| v.as_str()))
    });
    out
}

fn upsert_launcher_profile(launcher_root: &Path, profile_key: &str, profile_name: &str, version_id: &str) {
    let profiles_path = launcher_root.join("launcher_profiles.json");
    let mut data = if profiles_path.exists() {
        fs::read_to_string(&profiles_path)
            .ok()
            .and_then(|raw| serde_json::from_str::<Value>(&raw).ok())
            .unwrap_or_else(|| json!({ "profiles": {}, "settings": {}, "version": 3 }))
    } else {
        json!({ "profiles": {}, "settings": {}, "version": 3 })
    };
    if !data.get("profiles").map(|p| p.is_object()).unwrap_or(false) {
        if let Some(obj) = data.as_object_mut() {
            obj.insert("profiles".into(), json!({}));
        }
    }
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    if let Some(profiles) = data.get_mut("profiles").and_then(|p| p.as_object_mut()) {
        let mut entry = profiles
            .get(profile_key)
            .cloned()
            .and_then(|v| v.as_object().cloned())
            .unwrap_or_default();
        entry.insert("name".into(), json!(profile_name));
        entry.insert("type".into(), json!("custom"));
        entry.insert("lastVersionId".into(), json!(version_id));
        entry.insert("lastUsed".into(), json!(format!("{}", stamp)));
        profiles.insert(profile_key.to_string(), Value::Object(entry));
    }
    let tmp = profiles_path.with_extension(format!("json.{}.tmp", stamp));
    if fs::write(&tmp, serde_json::to_string_pretty(&data).unwrap_or_default()).is_ok() {
        let _ = fs::rename(&tmp, &profiles_path);
    }
}

pub fn parse_neoforge_versions_xml(xml: &str, game_version: &str) -> Vec<Value> {
    let clean_ver = clean_game_version(game_version);
    let mut versions: Vec<String> = Vec::new();
    let mut rest = xml;
    while let Some(start) = rest.find("<version>") {
        let after = &rest[start + 9..];
        let Some(end) = after.find("</version>") else {
            break;
        };
        let v = after[..end].trim();
        if !v.is_empty() {
            versions.push(v.to_string());
        }
        rest = &after[end + 10..];
    }

    let parts: Vec<&str> = clean_ver.split('.').collect();
    let neo_prefix = if parts.len() >= 2 && parts[0] == "1" {
        format!("{}.{}.", parts[1], parts.get(2).copied().unwrap_or("0"))
    } else if !clean_ver.is_empty() {
        format!("{}.", clean_ver)
    } else {
        String::new()
    };

    let matched: Vec<String> = if !neo_prefix.is_empty() {
        versions
            .into_iter()
            .filter(|v| v.starts_with(&neo_prefix))
            .rev()
            .collect()
    } else {
        versions.into_iter().rev().collect()
    };

    matched
        .into_iter()
        .take(6)
        .map(|v| {
            let stable = !v.contains("beta") && !v.contains("alpha");
            json!({
                "loader": "neoforge",
                "version": v,
                "stable": stable
            })
        })
        .collect()
}

pub fn parse_forge_promotions_json(promo: &Value, game_version: &str) -> Vec<Value> {
    let clean_ver = clean_game_version(game_version);
    let mut out = Vec::new();
    let promos = promo.get("promos").and_then(|p| p.as_object());
    if let Some(map) = promos {
        let rec = map
            .get(&format!("{}-recommended", clean_ver))
            .and_then(|v| v.as_str());
        let lat = map
            .get(&format!("{}-latest", clean_ver))
            .and_then(|v| v.as_str());
        if let Some(r) = rec {
            out.push(json!({
                "loader": "forge",
                "version": r,
                "stable": true
            }));
        }
        if let Some(l) = lat {
            if Some(l) != rec {
                out.push(json!({
                    "loader": "forge",
                    "version": l,
                    "stable": false
                }));
            }
        }
    }
    out
}

#[tauri::command]
pub fn runtime_get_environment_status(root_path: String, active_game_version: String) -> Value {
    let root = PathBuf::from(&root_path);
    let launcher_root = resolve_launcher_root(&root);
    let runtimes = detect_runtimes(&root);

    // Read bound javaDir if present
    let mut bound_java: Option<String> = None;
    let profiles_path = launcher_root.join("launcher_profiles.json");
    let config_kind = if profiles_path.exists() {
        if let Ok(raw) = fs::read_to_string(&profiles_path) {
            if let Ok(parsed) = serde_json::from_str::<Value>(&raw) {
                if let Some(map) = parsed.get("profiles").and_then(|p| p.as_object()) {
                    for (_, prof) in map {
                        if let Some(jd) = prof.get("javaDir").and_then(|v| v.as_str()) {
                            if !jd.trim().is_empty() {
                                bound_java = Some(jd.to_string());
                                break;
                            }
                        }
                    }
                }
            }
        }
        "official"
    } else {
        "none"
    };

    let installed_profiles = scan_installed_loader_profiles(&launcher_root);

    json!({
        "instanceRoot": root_path,
        "runtimes": runtimes,
        "boundJavaPath": bound_java,
        "recommendedJavaMajor": recommended_java_major(&active_game_version),
        "installedLoaderProfiles": installed_profiles,
        "isGameRunning": false,
        "launcherConfigKind": config_kind
    })
}

#[tauri::command]
pub fn runtime_bind_java(root_path: String, java_exe_path: String) -> Result<Vec<String>, String> {
    let profiles_path = resolve_launcher_root(Path::new(&root_path)).join("launcher_profiles.json");
    if !profiles_path.exists() {
        return Ok(Vec::new());
    }
    let raw = fs::read_to_string(&profiles_path).map_err(|e| e.to_string())?;
    let mut parsed: Value = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
    let mut updated = Vec::new();
    if let Some(map) = parsed.get_mut("profiles").and_then(|p| p.as_object_mut()) {
        for (k, prof) in map.iter_mut() {
            if let Value::Object(pm) = prof {
                pm.insert("javaDir".into(), json!(java_exe_path));
                updated.push(k.clone());
            }
        }
    }
    fs::write(&profiles_path, serde_json::to_string_pretty(&parsed).unwrap_or_default())
        .map_err(|e| e.to_string())?;
    Ok(updated)
}

#[tauri::command]
pub async fn runtime_get_loader_versions(loader: String, game_version: String) -> Result<Vec<Value>, String> {
    let clean_ver = clean_game_version(&game_version);
    let client = reqwest::Client::builder()
        .user_agent("SculkDock-Rust/1.2.3")
        .build()
        .map_err(|e| e.to_string())?;

    match loader.to_lowercase().as_str() {
        "fabric" => {
            let url = format!("https://meta.fabricmc.net/v2/versions/loader/{}", clean_ver);
            let resp = client.get(&url).send().await.map_err(|e| e.to_string())?;
            if !resp.status().is_success() {
                return Ok(Vec::new());
            }
            let list: Vec<Value> = resp.json().await.map_err(|e| e.to_string())?;
            Ok(list
                .iter()
                .take(25)
                .filter_map(|item| {
                    let ver = item.pointer("/loader/version").and_then(|v| v.as_str())?;
                    let stable = item
                        .pointer("/loader/stable")
                        .and_then(|v| v.as_bool())
                        .unwrap_or(true);
                    Some(json!({
                        "loader": "fabric",
                        "version": ver,
                        "stable": stable
                    }))
                })
                .collect())
        }
        "quilt" => {
            let url = format!("https://meta.quiltmc.org/v3/versions/loader/{}", clean_ver);
            let resp = client.get(&url).send().await.map_err(|e| e.to_string())?;
            if !resp.status().is_success() {
                return Ok(Vec::new());
            }
            let list: Vec<Value> = resp.json().await.map_err(|e| e.to_string())?;
            Ok(list
                .iter()
                .take(25)
                .filter_map(|item| {
                    let ver = item.pointer("/loader/version").and_then(|v| v.as_str())?;
                    let stable = !ver.contains("beta");
                    Some(json!({
                        "loader": "quilt",
                        "version": ver,
                        "stable": stable
                    }))
                })
                .collect())
        }
        "neoforge" => {
            let resp = client
                .get("https://maven.neoforged.net/releases/net/neoforged/neoforge/maven-metadata.xml")
                .send()
                .await
                .map_err(|e| e.to_string())?;
            if !resp.status().is_success() {
                return Ok(Vec::new());
            }
            let xml = resp.text().await.map_err(|e| e.to_string())?;
            Ok(parse_neoforge_versions_xml(&xml, &clean_ver))
        }
        "forge" => {
            let resp = client
                .get("https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json")
                .send()
                .await
                .map_err(|e| e.to_string())?;
            if !resp.status().is_success() {
                return Ok(Vec::new());
            }
            let promo: Value = resp.json().await.map_err(|e| e.to_string())?;
            Ok(parse_forge_promotions_json(&promo, &clean_ver))
        }
        _ => Ok(Vec::new()),
    }
}

#[tauri::command]
pub async fn runtime_install_loader(options: Value) -> Result<Value, String> {
    let root_path = options
        .get("rootPath")
        .and_then(|v| v.as_str())
        .ok_or("Missing rootPath")?;
    let loader = options
        .get("loader")
        .and_then(|v| v.as_str())
        .unwrap_or("fabric")
        .to_lowercase();
    let raw_game_version = options
        .get("gameVersion")
        .and_then(|v| v.as_str())
        .ok_or("Missing gameVersion")?;
    let clean_ver = clean_game_version(raw_game_version);
    let requested_ver = options.get("loaderVersion").and_then(|v| v.as_str());

    if !matches!(loader.as_str(), "fabric" | "quilt" | "neoforge" | "forge") {
        return Err(format!("Unsupported mod loader: {}", loader));
    }

    let root = PathBuf::from(root_path);
    let launcher_root = resolve_launcher_root(&root);
    fs::create_dir_all(launcher_root.join("versions")).map_err(|e| e.to_string())?;

    let client = reqwest::Client::builder()
        .user_agent("SculkDock-Rust/1.2.3")
        .build()
        .map_err(|e| e.to_string())?;

    let chosen_ver = if let Some(v) = requested_ver.filter(|s| !s.trim().is_empty()) {
        v.trim().to_string()
    } else {
        let versions = runtime_get_loader_versions(loader.clone(), clean_ver.clone()).await?;
        versions
            .iter()
            .find(|i| i.get("stable").and_then(|v| v.as_bool()) == Some(true))
            .or_else(|| versions.first())
            .and_then(|i| i.get("version").and_then(|v| v.as_str()))
            .ok_or_else(|| {
                format!(
                    "No {} loader builds found for Minecraft {}.",
                    loader.to_uppercase(),
                    clean_ver
                )
            })?
            .to_string()
    };

    // Fabric & Quilt install cleanly via official profile JSON metadata APIs
    if loader == "fabric" || loader == "quilt" {
        let profile_url = if loader == "quilt" {
            format!(
                "https://meta.quiltmc.org/v3/versions/loader/{}/{}/profile/json",
                clean_ver, chosen_ver
            )
        } else {
            format!(
                "https://meta.fabricmc.net/v2/versions/loader/{}/{}/profile/json",
                clean_ver, chosen_ver
            )
        };
        let resp = client.get(&profile_url).send().await.map_err(|e| e.to_string())?;
        if !resp.status().is_success() {
            return Err(format!(
                "Failed downloading {} profile (HTTP {}).",
                loader,
                resp.status()
            ));
        }
        let profile_json: Value = resp.json().await.map_err(|e| e.to_string())?;
        if profile_json.get("id").is_none() || profile_json.get("mainClass").is_none() {
            return Err(format!(
                "Invalid profile JSON returned from {} metadata API.",
                loader
            ));
        }
        let profile_id = profile_json
            .get("id")
            .and_then(|v| v.as_str())
            .map(String::from)
            .unwrap_or_else(|| format!("{}-loader-{}-{}", loader, chosen_ver, clean_ver));

        let dest = launcher_root
            .join("versions")
            .join(&profile_id)
            .join(format!("{}.json", profile_id));
        if let Some(parent) = dest.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        fs::write(&dest, serde_json::to_string_pretty(&profile_json).unwrap_or_default())
            .map_err(|e| e.to_string())?;

        let display_loader = if loader == "quilt" { "Quilt" } else { "Fabric" };
        upsert_launcher_profile(
            &launcher_root,
            &format!("sculkdock-{}-{}", loader, clean_ver),
            &format!("{} {} (SculkDock)", display_loader, clean_ver),
            &profile_id,
        );

        return Ok(json!({
            "success": true,
            "profileId": profile_id,
            "loader": loader,
            "gameVersion": clean_ver,
            "message": format!("Installed {} {} for Minecraft {} ({}).", display_loader, chosen_ver, clean_ver, profile_id)
        }));
    }

    // NeoForge & Forge require running their official CLI installer (`--installClient`) via Java
    let min_java = recommended_java_major(&clean_ver).min(17);
    let runtimes = detect_runtimes(&root);
    let java_exe = match runtimes
        .iter()
        .find(|r| r.get("majorVersion").and_then(|v| v.as_u64()).unwrap_or(0) >= min_java as u64)
        .or_else(|| runtimes.first())
        .and_then(|r| r.get("path").and_then(|v| v.as_str()))
        .map(String::from)
    {
        Some(path) => path,
        None => {
            let install_res =
                runtime_install_portable_java(root_path.to_string(), recommended_java_major(&clean_ver), Some(true))
                    .await?;
            install_res
                .get("javaExePath")
                .and_then(|v| v.as_str())
                .map(String::from)
                .ok_or("Portable Java installation did not return javaExePath.")?
        }
    };

    // Ensure launcher_profiles.json exists before invoking Forge/NeoForge --installClient
    let profiles_path = launcher_root.join("launcher_profiles.json");
    if !profiles_path.exists() {
        fs::write(
            &profiles_path,
            serde_json::to_string_pretty(&json!({ "profiles": {}, "version": 3 })).unwrap_or_default(),
        )
        .map_err(|e| e.to_string())?;
    }

    let installer_url = if loader == "neoforge" {
        format!(
            "https://maven.neoforged.net/releases/net/neoforged/neoforge/{ver}/neoforge-{ver}-installer.jar",
            ver = chosen_ver
        )
    } else {
        let coord = format!("{}-{}", clean_ver, chosen_ver);
        format!(
            "https://maven.minecraftforge.net/net/minecraftforge/forge/{coord}/forge-{coord}-installer.jar",
            coord = coord
        )
    };

    let tmp_dir = root.join(".modvault").join("tmp");
    fs::create_dir_all(&tmp_dir).map_err(|e| e.to_string())?;
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let installer_jar = tmp_dir.join(format!("{}-installer-{}.jar", loader, stamp));

    let resp = client
        .get(&installer_url)
        .send()
        .await
        .map_err(|e| format!("Failed downloading {} installer: {}", loader.to_uppercase(), e))?;
    if !resp.status().is_success() {
        return Err(format!(
            "Failed downloading {} installer (HTTP {} from {}).",
            loader.to_uppercase(),
            resp.status(),
            installer_url
        ));
    }
    let bytes = resp.bytes().await.map_err(|e| e.to_string())?;
    if bytes.len() < 4 || &bytes[..2] != b"PK" {
        return Err(format!(
            "Downloaded {} installer appears corrupted or invalid (expected JAR/ZIP).",
            loader.to_uppercase()
        ));
    }
    fs::write(&installer_jar, &bytes).map_err(|e| e.to_string())?;

    let jar_for_run = installer_jar.clone();
    let root_for_run = launcher_root.clone();
    let java_for_run = java_exe.clone();
    let run_result = tokio::task::spawn_blocking(move || {
        let mut cmd = Command::new(&java_for_run);
        cmd.arg("-jar")
            .arg(&jar_for_run)
            .arg("--installClient")
            .arg(&root_for_run);
        #[cfg(windows)]
        {
            const CREATE_NO_WINDOW: u32 = 0x08000000;
            cmd.creation_flags(CREATE_NO_WINDOW);
        }
        cmd.output()
    })
    .await
    .map_err(|e| format!("Installer task panicked: {}", e))?;

    // Always clean up temporary installer jar
    let _ = fs::remove_file(&installer_jar);

    let output = run_result.map_err(|e| format!("Failed executing Java installer: {}", e))?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        let stdout = String::from_utf8_lossy(&output.stdout);
        let snippet: String = if !stderr.trim().is_empty() {
            stderr.trim().chars().take(400).collect()
        } else {
            stdout.trim().chars().rev().take(400).collect::<Vec<_>>().into_iter().rev().collect()
        };
        return Err(format!(
            "{} installer failed (exit {:?}): {}",
            loader.to_uppercase(),
            output.status.code(),
            snippet
        ));
    }

    let installed = scan_installed_loader_profiles(&launcher_root)
        .into_iter()
        .find(|p| {
            p.get("loader").and_then(|v| v.as_str()) == Some(loader.as_str())
                && p.get("gameVersion").and_then(|v| v.as_str()) == Some(clean_ver.as_str())
        })
        .ok_or_else(|| {
            format!(
                "{} installer completed, but no matching profile JSON was found in versions/.",
                loader.to_uppercase()
            )
        })?;

    let profile_id = installed
        .get("id")
        .and_then(|v| v.as_str())
        .unwrap_or_default()
        .to_string();

    Ok(json!({
        "success": true,
        "profileId": profile_id,
        "loader": loader,
        "gameVersion": clean_ver,
        "message": format!("Installed {} {} ({}) cleanly.", loader.to_uppercase(), chosen_ver, profile_id)
    }))
}

pub fn is_allowed_java_url(raw_url: &str) -> bool {
    let Ok(parsed) = reqwest::Url::parse(raw_url) else {
        return false;
    };
    if parsed.scheme() != "https" {
        return false;
    }
    let Some(host) = parsed.host_str().map(|h| h.to_lowercase()) else {
        return false;
    };
    let allowed = [
        "api.adoptium.net",
        "adoptium.net",
        "releases.adoptium.net",
        "api.github.com",
        "github.com",
        "objects.githubusercontent.com",
        "release-assets.githubusercontent.com",
    ];
    allowed
        .iter()
        .any(|a| host == *a || host.ends_with(&format!(".{}", a)))
}

fn safe_extract_jre_zip(zip_path: &Path, staging_dir: &Path) -> Result<(), String> {
    let f = fs::File::open(zip_path).map_err(|e| e.to_string())?;
    let mut archive = ZipArchive::new(f).map_err(|e| format!("Invalid Temurin ZIP archive: {}", e))?;
    fs::create_dir_all(staging_dir).map_err(|e| e.to_string())?;

    for i in 0..archive.len() {
        let mut entry = archive.by_index(i).map_err(|e| e.to_string())?;
        if entry.is_dir() {
            continue;
        }
        let raw_name = entry.name().replace('\\', "/");
        let parts: Vec<&str> = raw_name.split('/').filter(|p| !p.is_empty()).collect();
        if parts.is_empty() {
            continue;
        }
        let rel_parts = if parts.len() > 1 { &parts[1..] } else { &parts[..] };
        let mut dest = staging_dir.to_path_buf();
        let mut safe = true;
        for part in rel_parts {
            let mut comps = Path::new(part).components();
            match comps.next() {
                Some(Component::Normal(seg)) if comps.next().is_none() => dest.push(seg),
                _ => {
                    safe = false;
                    break;
                }
            }
        }
        if !safe {
            continue;
        }
        if let Some(parent) = dest.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let mut out_file = fs::File::create(&dest).map_err(|e| e.to_string())?;
        std::io::copy(&mut entry, &mut out_file).map_err(|e| e.to_string())?;
    }

    let java_bin = staging_dir.join("bin").join("java.exe");
    if !java_bin.exists() {
        return Err("Extracted Temurin archive did not contain bin/java.exe.".into());
    }
    Ok(())
}

#[tauri::command]
pub async fn runtime_install_portable_java(
    root_path: String,
    major_version: u32,
    bind_to_instance: Option<bool>,
) -> Result<Value, String> {
    if !matches!(major_version, 8 | 17 | 21) {
        return Err(format!("Unsupported Java major version: {} (use 8, 17, or 21).", major_version));
    }
    let should_bind = bind_to_instance.unwrap_or(true);
    let root = PathBuf::from(&root_path);
    let runtime_dir = root.join(".modvault").join("runtimes").join(format!("java-{}", major_version));
    let java_exe = runtime_dir.join("bin").join("java.exe");

    if java_exe.exists() {
        let java_str = java_exe.to_string_lossy().to_string();
        let bound = if should_bind {
            runtime_bind_java(root_path.clone(), java_str.clone()).unwrap_or_default()
        } else {
            Vec::new()
        };
        return Ok(json!({
            "success": true,
            "javaMajor": major_version,
            "javaExePath": java_str,
            "boundConfigs": bound,
            "message": format!("Portable Java {} already installed and bound cleanly.", major_version)
        }));
    }

    let client = reqwest::Client::builder()
        .user_agent("SculkDock-Rust/1.2.3")
        .redirect(reqwest::redirect::Policy::custom(|attempt| {
            if attempt.previous().len() >= 8 {
                attempt.error("Too many redirects")
            } else if is_allowed_java_url(attempt.url().as_str()) {
                attempt.follow()
            } else {
                attempt.error("Blocked redirect to untrusted Java host")
            }
        }))
        .build()
        .map_err(|e| e.to_string())?;

    let api_url = format!(
        "https://api.adoptium.net/v3/assets/latest/{}/hotspot?os=windows&architecture=x64&image_type=jre",
        major_version
    );
    let mut download_url = String::new();
    let mut expected_sha256 = String::new();

    if let Ok(resp) = client.get(&api_url).send().await {
        if resp.status().is_success() {
            if let Ok(assets) = resp.json::<Vec<Value>>().await {
                if let Some(pkg) = assets.first().and_then(|a| a.pointer("/binary/package")) {
                    if let Some(link) = pkg.get("link").and_then(|v| v.as_str()) {
                        download_url = link.to_string();
                        expected_sha256 = pkg
                            .get("checksum")
                            .and_then(|v| v.as_str())
                            .map(|s| s.trim().to_lowercase())
                            .unwrap_or_default();
                    }
                }
            }
        }
    }

    // Fallback to official Eclipse Adoptium GitHub Releases API (includes verified sha256 digest)
    if download_url.is_empty() {
        let gh_url = format!(
            "https://api.github.com/repos/adoptium/temurin{}-binaries/releases/latest",
            major_version
        );
        let gh_resp = client
            .get(&gh_url)
            .header("Accept", "application/vnd.github+json")
            .send()
            .await
            .map_err(|e| format!("Failed querying Adoptium GitHub Releases: {}", e))?;
        if !gh_resp.status().is_success() {
            return Err(format!(
                "Could not resolve Eclipse Temurin JRE {} release (GitHub HTTP {}).",
                major_version,
                gh_resp.status()
            ));
        }
        let rel: Value = gh_resp.json().await.map_err(|e| e.to_string())?;
        let asset = rel
            .get("assets")
            .and_then(|v| v.as_array())
            .and_then(|arr| {
                arr.iter().find(|a| {
                    let name = a.get("name").and_then(|v| v.as_str()).unwrap_or("").to_lowercase();
                    name.contains("jre_x64_windows_hotspot") && name.ends_with(".zip")
                })
            })
            .ok_or_else(|| format!("No Windows x64 Temurin JRE {} ZIP found in latest GitHub release.", major_version))?;

        download_url = asset
            .get("browser_download_url")
            .and_then(|v| v.as_str())
            .ok_or("Adoptium GitHub asset missing browser_download_url.")?
            .to_string();
        expected_sha256 = asset
            .get("digest")
            .and_then(|v| v.as_str())
            .and_then(|d| d.strip_prefix("sha256:").or(Some(d)))
            .map(|s| s.trim().to_lowercase())
            .unwrap_or_default();
    }

    if !is_allowed_java_url(&download_url) {
        return Err(format!("Blocked untrusted Java download URL: {}", download_url));
    }

    let tmp_dir = root.join(".modvault").join("tmp");
    fs::create_dir_all(&tmp_dir).map_err(|e| e.to_string())?;
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let zip_path = tmp_dir.join(format!("temurin-jre-{}-{}.zip", major_version, stamp));

    let dl_resp = client.get(&download_url).send().await.map_err(|e| e.to_string())?;
    if !dl_resp.status().is_success() {
        return Err(format!("Failed downloading Temurin JRE {} (HTTP {}).", major_version, dl_resp.status()));
    }

    let mut out_file = fs::File::create(&zip_path).map_err(|e| e.to_string())?;
    let mut hasher = Sha256::new();
    let mut stream = dl_resp.bytes_stream();
    while let Some(chunk) = stream.next().await {
        let bytes = match chunk {
            Ok(b) => b,
            Err(e) => {
                drop(out_file);
                let _ = fs::remove_file(&zip_path);
                return Err(format!("Java download interrupted: {}", e));
            }
        };
        hasher.update(&bytes);
        if let Err(e) = out_file.write_all(&bytes) {
            drop(out_file);
            let _ = fs::remove_file(&zip_path);
            return Err(e.to_string());
        }
    }
    out_file.flush().map_err(|e| e.to_string())?;
    drop(out_file);

    let actual_sha256 = hex::encode(hasher.finalize());
    if !expected_sha256.is_empty() && !actual_sha256.eq_ignore_ascii_case(&expected_sha256) {
        let _ = fs::remove_file(&zip_path);
        return Err(format!(
            "Temurin JRE {} failed SHA-256 verification (expected {}, got {}).",
            major_version, expected_sha256, actual_sha256
        ));
    }

    let staging_dir = root
        .join(".modvault")
        .join("runtimes")
        .join(format!("java-{}.staging-{}", major_version, stamp));
    let zip_for_extract = zip_path.clone();
    let stage_for_extract = staging_dir.clone();
    let extract_res = tokio::task::spawn_blocking(move || safe_extract_jre_zip(&zip_for_extract, &stage_for_extract))
        .await
        .map_err(|e| format!("Extraction task panicked: {}", e))?;

    let _ = fs::remove_file(&zip_path);
    if let Err(e) = extract_res {
        let _ = fs::remove_dir_all(&staging_dir);
        return Err(e);
    }

    if runtime_dir.exists() {
        let _ = fs::remove_dir_all(&runtime_dir);
    }
    if let Some(parent) = runtime_dir.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    fs::rename(&staging_dir, &runtime_dir).map_err(|e| {
        let _ = fs::remove_dir_all(&staging_dir);
        e.to_string()
    })?;

    let java_str = java_exe.to_string_lossy().to_string();
    let bound = if should_bind {
        runtime_bind_java(root_path, java_str.clone()).unwrap_or_default()
    } else {
        Vec::new()
    };

    let bound_note = if bound.is_empty() {
        String::new()
    } else {
        format!(" ({})", bound.join(", "))
    };
    Ok(json!({
        "success": true,
        "javaMajor": major_version,
        "javaExePath": java_str,
        "boundConfigs": bound,
        "sha256Verified": !expected_sha256.is_empty(),
        "message": format!("Installed Eclipse Temurin Java {} and bound launcher config{}.", major_version, bound_note)
    }))
}
