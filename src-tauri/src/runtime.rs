use serde_json::{json, Value};
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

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
            let vendor = if exe_str.to_lowercase().contains("adoptium") || exe_str.to_lowercase().contains("temurin") {
                "Eclipse Temurin"
            } else if exe_str.to_lowercase().contains("microsoft") {
                "Microsoft"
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

#[tauri::command]
pub fn runtime_get_environment_status(root_path: String, active_game_version: String) -> Value {
    let root = PathBuf::from(&root_path);
    let mut seen = HashSet::new();
    let mut runtimes: Vec<Value> = Vec::new();

    // 1. Portable SculkDock / ModVault runtimes
    scan_java_parent(&root.join(".modvault").join("runtimes"), true, &mut seen, &mut runtimes);

    // 2. Standard Windows JDK roots
    let pf = std::env::var("ProgramFiles").unwrap_or_else(|_| "C:\\Program Files".into());
    for sub in ["Eclipse Adoptium", "Java", "Microsoft", "Zulu", "BellSoft"] {
        scan_java_parent(&PathBuf::from(&pf).join(sub), false, &mut seen, &mut runtimes);
    }

    // 3. Global PATH java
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

    // Read bound javaDir if present
    let mut bound_java: Option<String> = None;
    let profiles_path = root.join("launcher_profiles.json");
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

    let recommended_major = if active_game_version.starts_with("1.16")
        || active_game_version.starts_with("1.12")
        || active_game_version.starts_with("1.8")
    {
        8
    } else if active_game_version.starts_with("1.17")
        || active_game_version.starts_with("1.18")
        || active_game_version.starts_with("1.19")
        || active_game_version.starts_with("1.20.1")
        || active_game_version.starts_with("1.20.4")
    {
        17
    } else {
        21
    };

    json!({
        "instanceRoot": root_path,
        "runtimes": runtimes,
        "boundJavaPath": bound_java,
        "recommendedJavaMajor": recommended_major,
        "installedLoaderProfiles": [],
        "isGameRunning": false,
        "launcherConfigKind": config_kind
    })
}

#[tauri::command]
pub fn runtime_bind_java(root_path: String, java_exe_path: String) -> Result<Vec<String>, String> {
    let profiles_path = PathBuf::from(&root_path).join("launcher_profiles.json");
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
    let client = reqwest::Client::builder()
        .user_agent("SculkDock-Rust/1.2.2")
        .build()
        .map_err(|e| e.to_string())?;
    let url = match loader.to_lowercase().as_str() {
        "fabric" => format!("https://meta.fabricmc.net/v2/versions/loader/{}", game_version),
        "quilt" => format!("https://meta.quiltmc.org/v3/versions/loader/{}", game_version),
        _ => return Ok(Vec::new()),
    };
    let resp = client.get(&url).send().await.map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Ok(Vec::new());
    }
    let list: Vec<Value> = resp.json().await.map_err(|e| e.to_string())?;
    let out = list
        .iter()
        .take(25)
        .filter_map(|item| {
            let ver = item.pointer("/loader/version").and_then(|v| v.as_str())?;
            let stable = item
                .pointer("/loader/stable")
                .and_then(|v| v.as_bool())
                .unwrap_or(true);
            Some(json!({
                "loader": loader.to_lowercase(),
                "version": ver,
                "stable": stable
            }))
        })
        .collect();
    Ok(out)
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
    let game_version = options
        .get("gameVersion")
        .and_then(|v| v.as_str())
        .ok_or("Missing gameVersion")?;
    let requested_ver = options.get("loaderVersion").and_then(|v| v.as_str());

    if loader != "fabric" && loader != "quilt" {
        return Err(format!(
            "Auto-install for {} is not yet supported in Rust mode (use Fabric or Quilt, or install via external launcher).",
            loader
        ));
    }

    let client = reqwest::Client::builder()
        .user_agent("SculkDock-Rust/1.2.2")
        .build()
        .map_err(|e| e.to_string())?;

    let chosen_ver = if let Some(v) = requested_ver.filter(|s| !s.is_empty()) {
        v.to_string()
    } else {
        let versions = runtime_get_loader_versions(loader.clone(), game_version.to_string()).await?;
        versions
            .iter()
            .find(|i| i.get("stable").and_then(|v| v.as_bool()) == Some(true))
            .or_else(|| versions.first())
            .and_then(|i| i.get("version").and_then(|v| v.as_str()))
            .ok_or_else(|| format!("No {} loader builds found for Minecraft {}.", loader, game_version))?
            .to_string()
    };

    let profile_url = if loader == "quilt" {
        format!(
            "https://meta.quiltmc.org/v3/versions/loader/{}/{}/profile/json",
            game_version, chosen_ver
        )
    } else {
        format!(
            "https://meta.fabricmc.net/v2/versions/loader/{}/{}/profile/json",
            game_version, chosen_ver
        )
    };
    let resp = client.get(&profile_url).send().await.map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("Failed downloading {} profile (HTTP {}).", loader, resp.status()));
    }
    let profile_json: Value = resp.json().await.map_err(|e| e.to_string())?;
    let profile_id = profile_json
        .get("id")
        .and_then(|v| v.as_str())
        .map(String::from)
        .unwrap_or_else(|| format!("{}-loader-{}-{}", loader, chosen_ver, game_version));

    let dest = PathBuf::from(root_path)
        .join("versions")
        .join(&profile_id)
        .join(format!("{}.json", profile_id));
    if let Some(parent) = dest.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    fs::write(&dest, serde_json::to_string_pretty(&profile_json).unwrap_or_default())
        .map_err(|e| e.to_string())?;

    Ok(json!({
        "success": true,
        "profileId": profile_id,
        "loader": loader,
        "gameVersion": game_version,
        "message": format!("Installed {} {} for Minecraft {}.", loader, chosen_ver, game_version)
    }))
}
