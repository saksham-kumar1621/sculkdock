use serde_json::{json, Value};
use std::fs;
use std::io::Read;
use std::path::{Component, Path, PathBuf};
use std::process::Command;
use zip::ZipArchive;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

fn run_ps(script: &str) -> Result<String, String> {
    let mut cmd = Command::new("powershell");
    cmd.args(["-NoProfile", "-STA", "-Command", script]);
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    let out = cmd.output().map_err(|e| e.to_string())?;
    Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
}

pub fn parse_curseforge_manifest(manifest: &Value) -> Result<Value, String> {
    let name = manifest
        .get("name")
        .and_then(|v| v.as_str())
        .ok_or("CurseForge manifest.json missing 'name' field.")?;
    let version = manifest
        .get("version")
        .and_then(|v| v.as_str())
        .unwrap_or("1.0.0");
    let author = manifest
        .get("author")
        .and_then(|v| v.as_str())
        .unwrap_or("Unknown");
    let mc_version = manifest
        .pointer("/minecraft/version")
        .and_then(|v| v.as_str())
        .ok_or("CurseForge manifest.json missing minecraft.version.")?;
    let raw_loader = manifest
        .pointer("/minecraft/modLoaders/0/id")
        .and_then(|v| v.as_str())
        .unwrap_or("fabric-latest")
        .to_lowercase();
    let loader = if raw_loader.starts_with("neoforge") {
        "neoforge"
    } else if raw_loader.starts_with("forge") {
        "forge"
    } else if raw_loader.starts_with("quilt") {
        "quilt"
    } else {
        "fabric"
    };
    let overrides_dir = manifest
        .get("overrides")
        .and_then(|v| v.as_str())
        .unwrap_or("overrides");
    let files: Vec<Value> = manifest
        .get("files")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();

    Ok(json!({
        "name": name,
        "version": version,
        "author": author,
        "gameVersion": mc_version,
        "loader": loader,
        "loaderId": raw_loader,
        "overridesDir": overrides_dir,
        "filesCount": files.len(),
        "files": files
    }))
}

#[tauri::command]
pub fn curseforge_inspect_zip(file_path: String) -> Result<Value, String> {
    let f = fs::File::open(&file_path).map_err(|e| e.to_string())?;
    let mut archive = ZipArchive::new(f).map_err(|e| format!("Invalid CurseForge .zip: {}", e))?;

    let manifest_raw = {
        let mut entry = archive
            .by_name("manifest.json")
            .map_err(|_| "Archive is missing CurseForge manifest.json.".to_string())?;
        let mut s = String::new();
        entry.read_to_string(&mut s).map_err(|e| e.to_string())?;
        s
    };
    let manifest: Value = serde_json::from_str(&manifest_raw)
        .map_err(|e| format!("Invalid manifest.json: {}", e))?;
    let mut info = parse_curseforge_manifest(&manifest)?;
    let overrides_prefix = format!(
        "{}/",
        info.get("overridesDir")
            .and_then(|v| v.as_str())
            .unwrap_or("overrides")
            .trim_end_matches('/')
    );

    let mut override_files = 0u32;
    let mut unsafe_blocked = 0u32;
    for i in 0..archive.len() {
        let Ok(e) = archive.by_index(i) else {
            continue;
        };
        if e.is_dir() {
            continue;
        }
        let norm = e.name().replace('\\', "/");
        if norm.contains("..") || norm.starts_with('/') || norm.contains(':') {
            unsafe_blocked += 1;
            continue;
        }
        if norm.starts_with(&overrides_prefix) {
            override_files += 1;
        }
    }

    if let Some(obj) = info.as_object_mut() {
        obj.insert("filePath".into(), json!(file_path));
        obj.insert("overrideFilesCount".into(), json!(override_files));
        obj.insert("unsafeEntriesBlocked".into(), json!(unsafe_blocked));
    }
    Ok(info)
}

#[tauri::command]
pub fn curseforge_pick_and_inspect_zip() -> Result<Option<Value>, String> {
    let script = r#"
Add-Type -AssemblyName System.Windows.Forms
$d = New-Object System.Windows.Forms.OpenFileDialog
$d.Title = 'Select CurseForge Modpack (.zip)'
$d.Filter = 'CurseForge Modpack (*.zip)|*.zip'
if ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $d.FileName }
"#;
    let picked = run_ps(script)?;
    if picked.is_empty() {
        return Ok(None);
    }
    Ok(Some(curseforge_inspect_zip(picked)?))
}

fn is_allowed_cf_download_url(raw_url: &str) -> bool {
    let Ok(parsed) = reqwest::Url::parse(raw_url) else {
        return false;
    };
    if parsed.scheme() != "https" {
        return false;
    }
    let Some(host) = parsed.host_str().map(|h| h.to_lowercase()) else {
        return false;
    };
    host == "edge.forgecdn.net"
        || host == "mediafilez.forgecdn.net"
        || host.ends_with(".forgecdn.net")
        || host.ends_with(".curseforge.com")
}

/// Safely extracts `overrides/` from a CurseForge `.zip` pack and (when an optional CurseForge
/// API key is supplied) downloads all allowed mods, returning browser links for restricted ones.
#[tauri::command]
pub async fn curseforge_install_zip(
    file_path: String,
    root_path: String,
    api_key: Option<String>,
) -> Result<Value, String> {
    let info = curseforge_inspect_zip(file_path.clone())?;
    let root = PathBuf::from(&root_path);
    fs::create_dir_all(root.join("mods")).map_err(|e| e.to_string())?;

    // Safety Vault snapshot before extracting overrides or downloading mods
    let _ = crate::vault_profiles::profiles_create_snapshot(
        root_path.clone(),
        format!(
            "Pre-CurseForge ({})",
            info.get("name").and_then(|v| v.as_str()).unwrap_or("Pack")
        ),
        Some("pre-import".into()),
        Some(10),
    );

    let overrides_prefix = format!(
        "{}/",
        info.get("overridesDir")
            .and_then(|v| v.as_str())
            .unwrap_or("overrides")
            .trim_end_matches('/')
    );

    // 1. Safely extract overrides/
    let mut extracted_overrides = 0u32;
    {
        let f = fs::File::open(&file_path).map_err(|e| e.to_string())?;
        let mut archive = ZipArchive::new(f).map_err(|e| e.to_string())?;
        for i in 0..archive.len() {
            let mut entry = match archive.by_index(i) {
                Ok(e) => e,
                Err(_) => continue,
            };
            if entry.is_dir() {
                continue;
            }
            let norm = entry.name().replace('\\', "/");
            let Some(rel) = norm.strip_prefix(&overrides_prefix) else {
                continue;
            };
            if rel.is_empty() || rel.contains("..") || rel.starts_with('/') || rel.contains(':') {
                continue;
            }
            let mut dest = root.clone();
            let mut safe = true;
            for part in rel.split('/').filter(|p| !p.is_empty()) {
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
                let _ = fs::create_dir_all(parent);
            }
            if let Ok(mut out) = fs::File::create(&dest) {
                if std::io::copy(&mut entry, &mut out).is_ok() {
                    extracted_overrides += 1;
                }
            }
        }
    }

    // 2. If user supplied an optional CurseForge API key, download allowed jars directly!
    let mut downloaded = 0u32;
    let mut restricted_links: Vec<Value> = Vec::new();
    let files = info
        .get("files")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();

    let clean_key = api_key.unwrap_or_default().trim().to_string();
    if !clean_key.is_empty() {
        let client = reqwest::Client::builder()
            .user_agent("SculkDock-Rust/1.2.3")
            .build()
            .map_err(|e| e.to_string())?;

        for item in &files {
            let Some(pid) = item.get("projectID").and_then(|v| v.as_u64()) else {
                continue;
            };
            let Some(fid) = item.get("fileID").and_then(|v| v.as_u64()) else {
                continue;
            };
            let api_url = format!("https://api.curseforge.com/v1/mods/{}/files/{}", pid, fid);
            let resp = match client
                .get(&api_url)
                .header("x-api-key", &clean_key)
                .send()
                .await
            {
                Ok(r) if r.status().is_success() => r,
                _ => {
                    restricted_links.push(json!({
                        "projectID": pid,
                        "fileID": fid,
                        "url": format!("https://www.curseforge.com/minecraft/mc-mods/{}", pid)
                    }));
                    continue;
                }
            };
            let Ok(payload) = resp.json::<Value>().await else {
                continue;
            };
            let data = payload.get("data").cloned().unwrap_or(Value::Null);
            let dl_url = data
                .get("downloadUrl")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let fname = data
                .get("fileName")
                .and_then(|v| v.as_str())
                .unwrap_or("mod.jar");
            if dl_url.is_empty() || !is_allowed_cf_download_url(dl_url) {
                restricted_links.push(json!({
                    "projectID": pid,
                    "fileID": fid,
                    "fileName": fname,
                    "url": format!("https://www.curseforge.com/minecraft/mc-mods/{}", pid)
                }));
                continue;
            }
            let safe_name: String = Path::new(fname)
                .file_name()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_else(|| format!("cf-{}-{}.jar", pid, fid))
                .chars()
                .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_' || *c == '.' || *c == '+')
                .collect();
            if let Ok(dl) = client.get(dl_url).send().await {
                if dl.status().is_success() {
                    if let Ok(bytes) = dl.bytes().await {
                        if fs::write(root.join("mods").join(safe_name), &bytes).is_ok() {
                            downloaded += 1;
                            continue;
                        }
                    }
                }
            }
            restricted_links.push(json!({
                "projectID": pid,
                "fileID": fid,
                "fileName": fname,
                "url": format!("https://www.curseforge.com/minecraft/mc-mods/{}", pid)
            }));
        }
    }

    Ok(json!({
        "name": info.get("name"),
        "gameVersion": info.get("gameVersion"),
        "loader": info.get("loader"),
        "overridesExtracted": extracted_overrides,
        "modsTotal": files.len(),
        "modsDownloaded": downloaded,
        "usedApiKey": !clean_key.is_empty(),
        "restrictedLinks": restricted_links
    }))
}
