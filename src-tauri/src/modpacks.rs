use base64::{engine::general_purpose::STANDARD, Engine as _};
use futures_util::StreamExt;
use serde_json::{json, Value};
use sha1::{Digest, Sha1};
use sha2::Sha512;
use tauri::{AppHandle, Emitter};
use std::collections::HashMap;
use std::fs;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::Command;
use tokio::io::AsyncWriteExt;
use zip::write::SimpleFileOptions;
use zip::{ZipArchive, ZipWriter};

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

fn sha1_file(path: &Path) -> Option<String> {
    let bytes = fs::read(path).ok()?;
    let mut h = Sha1::new();
    h.update(&bytes);
    Some(hex::encode(h.finalize()))
}

fn build_preview(source_type: &str, source_label: &str, manifest: Value) -> Value {
    let deps = manifest.get("dependencies").and_then(|v| v.as_object());
    let game_version = deps
        .and_then(|d| d.get("minecraft"))
        .and_then(|v| v.as_str())
        .unwrap_or("1.21.4")
        .to_string();
    let loader = if deps.and_then(|d| d.get("neoforge")).is_some() {
        "neoforge"
    } else if deps.and_then(|d| d.get("forge")).is_some() {
        "forge"
    } else if deps.and_then(|d| d.get("quilt-loader")).is_some() {
        "quilt"
    } else {
        "fabric"
    };

    let files = manifest
        .get("files")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    let total_bytes: u64 = files
        .iter()
        .filter_map(|f| f.get("fileSize").and_then(|v| v.as_u64()))
        .sum();

    json!({
        "sourceType": source_type,
        "sourceLabel": source_label,
        "manifest": manifest,
        "loader": loader,
        "gameVersion": game_version,
        "totalFilesCount": files.len(),
        "totalDownloadBytes": total_bytes,
        "overrideFilesCount": 0,
        "overridePaths": [],
        "unsafeEntriesBlocked": 0,
        "compatibilityReport": {
            "status": "healthy",
            "issues": []
        }
    })
}

async fn build_manifest_from_instance(
    root_path: &str,
    options: &Value,
    loader: &str,
    game_version: &str,
) -> Result<(Value, Vec<String>), String> {
    let mods_dir = PathBuf::from(root_path).join("mods");
    let mut hashes: Vec<String> = Vec::new();
    let mut hash_to_name: HashMap<String, String> = HashMap::new();

    if let Ok(rd) = fs::read_dir(&mods_dir) {
        for e in rd.flatten() {
            let p = e.path();
            let fname = e.file_name().to_string_lossy().to_string();
            if p.is_file() && fname.to_lowercase().ends_with(".jar") {
                if let Some(h) = sha1_file(&p) {
                    hash_to_name.insert(h.clone(), fname);
                    hashes.push(h);
                }
            }
        }
    }

    let mut files_arr: Vec<Value> = Vec::new();
    let mut skipped: Vec<String> = Vec::new();

    if !hashes.is_empty() {
        let client = reqwest::Client::builder()
            .user_agent("SculkDock-Rust/1.2.3")
            .build()
            .map_err(|e| e.to_string())?;
        let resp = client
            .post("https://api.modrinth.com/v2/version_files")
            .json(&json!({ "hashes": hashes, "algorithm": "sha1" }))
            .send()
            .await
            .map_err(|e| e.to_string())?;
        let map: Value = if resp.status().is_success() {
            resp.json().await.unwrap_or_else(|_| json!({}))
        } else {
            json!({})
        };

        for h in &hashes {
            let fname = hash_to_name.get(h).cloned().unwrap_or_default();
            if let Some(ver_obj) = map.get(h) {
                if let Some(ver_files) = ver_obj.get("files").and_then(|v| v.as_array()) {
                    let matched = ver_files
                        .iter()
                        .find(|f| {
                            f.pointer("/hashes/sha1")
                                .and_then(|s| s.as_str())
                                .map(|s| s.eq_ignore_ascii_case(h))
                                .unwrap_or(false)
                        })
                        .or_else(|| ver_files.first());
                    if let Some(mf) = matched {
                        if let Some(url) = mf.get("url").and_then(|v| v.as_str()) {
                            files_arr.push(json!({
                                "path": format!("mods/{}", fname),
                                "hashes": {
                                    "sha1": h,
                                    "sha512": mf.pointer("/hashes/sha512").and_then(|v| v.as_str()).unwrap_or("")
                                },
                                "env": { "client": "required", "server": "required" },
                                "downloads": [url],
                                "fileSize": mf.get("size").and_then(|v| v.as_u64()).unwrap_or(0)
                            }));
                            continue;
                        }
                    }
                }
            }
            skipped.push(fname);
        }
    }

    let mut deps = serde_json::Map::new();
    deps.insert("minecraft".into(), json!(game_version));
    match loader.to_lowercase().as_str() {
        "fabric" => {
            deps.insert("fabric-loader".into(), json!("0.16.9"));
        }
        "quilt" => {
            deps.insert("quilt-loader".into(), json!("0.26.4"));
        }
        "neoforge" => {
            deps.insert("neoforge".into(), json!("latest"));
        }
        "forge" => {
            deps.insert("forge".into(), json!("latest"));
        }
        _ => {}
    }

    let name = options
        .get("name")
        .and_then(|v| v.as_str())
        .unwrap_or("SculkDock Pack");
    let version_id = options
        .get("versionId")
        .and_then(|v| v.as_str())
        .unwrap_or("1.0.0");
    let summary = options
        .get("summary")
        .and_then(|v| v.as_str())
        .unwrap_or("");

    let manifest = json!({
        "formatVersion": 1,
        "game": "minecraft",
        "versionId": version_id,
        "name": name,
        "summary": summary,
        "dependencies": deps,
        "files": files_arr
    });

    Ok((manifest, skipped))
}

#[tauri::command]
pub async fn modpacks_export_share_code(
    root_path: String,
    options: Value,
    loader: String,
    game_version: String,
) -> Result<Value, String> {
    let (manifest, skipped) =
        build_manifest_from_instance(&root_path, &options, &loader, &game_version).await?;
    let file_count = manifest
        .get("files")
        .and_then(|v| v.as_array())
        .map(|a| a.len())
        .unwrap_or(0);
    let encoded = STANDARD.encode(serde_json::to_vec(&manifest).map_err(|e| e.to_string())?);
    Ok(json!({
        "shareCode": format!("SD1:{}", encoded),
        "fileCount": file_count,
        "skippedUnindexed": skipped
    }))
}

#[tauri::command]
pub async fn modpacks_export_mrpack_dialog(
    root_path: String,
    options: Value,
    loader: String,
    game_version: String,
) -> Result<Option<Value>, String> {
    let raw_name = options
        .get("name")
        .and_then(|v| v.as_str())
        .unwrap_or("sculkdock-pack");
    let slug: String = raw_name
        .to_lowercase()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
        .collect();
    let ver_id = options
        .get("versionId")
        .and_then(|v| v.as_str())
        .unwrap_or("1.0.0");
    let script = format!(
        r#"
Add-Type -AssemblyName System.Windows.Forms
$d = New-Object System.Windows.Forms.SaveFileDialog
$d.Title = 'Export SculkDock Modpack (.mrpack)'
$d.Filter = 'Modrinth Modpack (*.mrpack)|*.mrpack'
$d.FileName = '{}-{}.mrpack'
if ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {{ Write-Output $d.FileName }}
"#,
        slug.trim_matches('-'),
        ver_id.replace('\'', "")
    );
    let out_path = run_ps(&script)?;
    if out_path.is_empty() {
        return Ok(None);
    }

    let (manifest, skipped) =
        build_manifest_from_instance(&root_path, &options, &loader, &game_version).await?;
    let file_count = manifest
        .get("files")
        .and_then(|v| v.as_array())
        .map(|a| a.len())
        .unwrap_or(0);

    let file = fs::File::create(&out_path).map_err(|e| e.to_string())?;
    let mut zip = ZipWriter::new(file);
    let opts = SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);
    zip.start_file("modrinth.index.json", opts)
        .map_err(|e| e.to_string())?;
    zip.write_all(serde_json::to_string_pretty(&manifest).unwrap_or_default().as_bytes())
        .map_err(|e| e.to_string())?;
    zip.finish().map_err(|e| e.to_string())?;

    Ok(Some(json!({
        "outputPath": out_path,
        "fileCount": file_count,
        "overridesCount": 0,
        "skippedUnindexed": skipped
    })))
}

#[tauri::command]
pub fn modpacks_inspect_share_code(share_code: String) -> Result<Value, String> {
    let clean = share_code.trim();
    let payload = clean
        .strip_prefix("SD1:")
        .or_else(|| clean.strip_prefix("MV1:"))
        .ok_or("Share code must start with SD1: or MV1:.")?;
    let bytes = STANDARD
        .decode(payload.trim())
        .map_err(|e| format!("Invalid share code encoding: {}", e))?;
    let manifest: Value = serde_json::from_slice(&bytes)
        .map_err(|e| format!("Invalid share code manifest JSON: {}", e))?;
    Ok(build_preview("share-code", "SculkDock Share Code", manifest))
}

fn inspect_mrpack_file_internal(
    file_path: &str,
    source_label_override: Option<&str>,
    expected_loader: Option<&str>,
    expected_game_version: Option<&str>,
) -> Result<Value, String> {
    let f = fs::File::open(file_path).map_err(|e| e.to_string())?;
    let mut archive = ZipArchive::new(f).map_err(|e| format!("Invalid .mrpack archive: {}", e))?;

    let mut override_paths: Vec<String> = Vec::new();
    let mut unsafe_blocked: u32 = 0;
    for i in 0..archive.len() {
        let Ok(entry) = archive.by_index(i) else {
            continue;
        };
        if entry.is_dir() {
            continue;
        }
        let norm = entry.name().replace('\\', "/");
        if norm.contains("..") || norm.starts_with('/') || norm.contains(':') {
            unsafe_blocked += 1;
            continue;
        }
        if let Some(rest) = norm
            .strip_prefix("overrides/")
            .or_else(|| norm.strip_prefix("client-overrides/"))
        {
            if !rest.trim().is_empty() {
                override_paths.push(rest.to_string());
            }
        }
    }

    let mut idx = archive
        .by_name("modrinth.index.json")
        .map_err(|_| "Archive missing modrinth.index.json".to_string())?;
    let mut raw = String::new();
    idx.read_to_string(&mut raw).map_err(|e| e.to_string())?;
    let manifest: Value = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
    let label = source_label_override
        .map(String::from)
        .or_else(|| {
            Path::new(file_path)
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
        })
        .unwrap_or_else(|| "modpack.mrpack".into());

    let mut preview = build_preview("mrpack", &label, manifest);
    let pack_loader = preview
        .get("loader")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_lowercase();
    let pack_mc = preview
        .get("gameVersion")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();

    let mut issues: Vec<Value> = Vec::new();
    if let Some(el) = expected_loader.filter(|s| !s.is_empty() && *s != "all") {
        if !el.eq_ignore_ascii_case(&pack_loader) && !pack_loader.is_empty() {
            issues.push(json!({
                "id": "modpack-loader-mismatch",
                "category": "loader",
                "severity": "warning",
                "title": format!("Pack targets {}", pack_loader.to_uppercase()),
                "description": format!("Your active instance uses {}, while this modpack targets {}.", el.to_uppercase(), pack_loader.to_uppercase())
            }));
        }
    }
    if let Some(ev) = expected_game_version.filter(|s| !s.is_empty() && *s != "all") {
        let clean_ev = ev.split('(').next().unwrap_or(ev).trim();
        if !clean_ev.is_empty() && !pack_mc.is_empty() && clean_ev != pack_mc {
            issues.push(json!({
                "id": "modpack-version-mismatch",
                "category": "version",
                "severity": "warning",
                "title": format!("Pack targets MC {}", pack_mc),
                "description": format!("Your active instance is on MC {}, while this modpack requires MC {}.", clean_ev, pack_mc)
            }));
        }
    }

    let status = if issues.is_empty() { "healthy" } else { "warning" };
    if let Some(obj) = preview.as_object_mut() {
        obj.insert("resolvedFilePath".into(), json!(file_path));
        obj.insert("overrideFilesCount".into(), json!(override_paths.len()));
        obj.insert(
            "overridePaths".into(),
            json!(override_paths.into_iter().take(40).collect::<Vec<_>>()),
        );
        obj.insert("unsafeEntriesBlocked".into(), json!(unsafe_blocked));
        obj.insert(
            "compatibilityReport".into(),
            json!({ "status": status, "issues": issues }),
        );
    }
    Ok(preview)
}

#[tauri::command]
pub fn modpacks_inspect_mrpack_path(file_path: String) -> Result<Value, String> {
    inspect_mrpack_file_internal(&file_path, None, None, None)
}

#[tauri::command]
pub async fn modpacks_inspect_modrinth_version(
    app: AppHandle,
    version: Value,
    root_path: String,
    loader: String,
    game_version: String,
) -> Result<Value, String> {
    let files = version
        .get("files")
        .and_then(|v| v.as_array())
        .ok_or("No files found for this Modrinth modpack version.")?;
    let primary = files
        .iter()
        .find(|f| {
            f.get("filename")
                .and_then(|v| v.as_str())
                .map(|n| n.to_lowercase().ends_with(".mrpack"))
                .unwrap_or(false)
        })
        .or_else(|| files.iter().find(|f| f.get("primary").and_then(|p| p.as_bool()) == Some(true)))
        .or_else(|| files.first())
        .ok_or("No .mrpack download file found for this modpack version.")?;

    let url = primary
        .get("url")
        .and_then(|v| v.as_str())
        .ok_or("Modpack file missing download URL.")?;
    if !crate::mod_installer::is_allowed_download_url(url) {
        return Err(format!("Blocked untrusted modpack host for URL: {}", url));
    }

    let raw_filename = primary
        .get("filename")
        .and_then(|v| v.as_str())
        .unwrap_or("modpack.mrpack");
    let safe_name: String = Path::new(raw_filename)
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "modpack.mrpack".into())
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_' || *c == '.' || *c == '+')
        .collect();
    if safe_name.is_empty() {
        return Err("Invalid modpack filename.".into());
    }

    let temp_dir = PathBuf::from(&root_path).join(".modvault").join("temp-packs");
    fs::create_dir_all(&temp_dir).map_err(|e| e.to_string())?;
    let dest_path = temp_dir.join(&safe_name);

    let client = reqwest::Client::builder()
        .user_agent("SculkDock-Rust/1.2.3")
        .redirect(reqwest::redirect::Policy::custom(|attempt| {
            if attempt.previous().len() >= 8 {
                attempt.error("Too many redirects")
            } else if crate::mod_installer::is_allowed_download_url(attempt.url().as_str()) {
                attempt.follow()
            } else {
                attempt.error("Blocked redirect to untrusted modpack host")
            }
        }))
        .build()
        .map_err(|e| e.to_string())?;

    let resp = client.get(url).send().await.map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("Failed downloading modpack (HTTP {}).", resp.status()));
    }
    let bytes = resp.bytes().await.map_err(|e| e.to_string())?;

    let expected_sha512 = primary
        .pointer("/hashes/sha512")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let expected_sha1 = primary
        .pointer("/hashes/sha1")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    if !expected_sha512.is_empty() {
        let mut h = Sha512::new();
        h.update(&bytes);
        let actual = hex::encode(h.finalize());
        if !actual.eq_ignore_ascii_case(expected_sha512) {
            return Err("Modpack archive failed SHA-512 hash verification.".into());
        }
    } else if !expected_sha1.is_empty() {
        let mut h = Sha1::new();
        h.update(&bytes);
        let actual = hex::encode(h.finalize());
        if !actual.eq_ignore_ascii_case(expected_sha1) {
            return Err("Modpack archive failed SHA-1 hash verification.".into());
        }
    }

    fs::write(&dest_path, &bytes).map_err(|e| e.to_string())?;
    let project_id = version
        .get("project_id")
        .and_then(|v| v.as_str())
        .unwrap_or("modrinth");
    let _ = app.emit(
        "download:progress",
        json!({
            "id": format!("modpack-{}", project_id),
            "modId": project_id,
            "modName": safe_name,
            "fileName": safe_name,
            "status": "completed",
            "bytesDownloaded": bytes.len(),
            "downloadedBytes": bytes.len(),
            "totalBytes": bytes.len(),
            "progressPercentage": 100,
            "progress": 100,
            "speedBytesPerSec": 0
        }),
    );

    let dest_str = dest_path.to_string_lossy().to_string();
    let ver_label = version
        .get("name")
        .and_then(|v| v.as_str())
        .or_else(|| version.get("version_number").and_then(|v| v.as_str()))
        .unwrap_or(&safe_name);
    inspect_mrpack_file_internal(
        &dest_str,
        Some(ver_label),
        Some(&loader),
        Some(&game_version),
    )
}

#[tauri::command]
pub fn modpacks_pick_and_inspect_mrpack() -> Result<Option<Value>, String> {
    let script = r#"
Add-Type -AssemblyName System.Windows.Forms
$d = New-Object System.Windows.Forms.OpenFileDialog
$d.Title = 'Import Modrinth Modpack (.mrpack)'
$d.Filter = 'Modrinth Modpack (*.mrpack)|*.mrpack'
if ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $d.FileName }
"#;
    let picked = run_ps(script)?;
    if picked.is_empty() {
        return Ok(None);
    }
    Ok(Some(modpacks_inspect_mrpack_path(picked)?))
}

#[tauri::command]
pub async fn modpacks_install_from_source(
    source_key_or_path: String,
    root_path: String,
    install_options: Value,
) -> Result<Value, String> {
    let manifest = if source_key_or_path.starts_with("SD1:") || source_key_or_path.starts_with("MV1:") {
        let preview = modpacks_inspect_share_code(source_key_or_path)?;
        preview.get("manifest").cloned().ok_or("Missing manifest")?
    } else {
        let preview = modpacks_inspect_mrpack_path(source_key_or_path)?;
        preview.get("manifest").cloned().ok_or("Missing manifest")?
    };

    let root = PathBuf::from(&root_path);
    let create_snap = install_options
        .get("createSnapshotFirst")
        .and_then(|v| v.as_bool())
        .unwrap_or(true);
    let mut snap_id: Option<String> = None;
    if create_snap {
        if let Ok(s) = crate::vault_profiles::profiles_create_snapshot(
            root_path.clone(),
            "Pre-Modpack Import".into(),
            Some("pre-import".into()),
            Some(10),
        ) {
            snap_id = s.get("id").and_then(|v| v.as_str()).map(String::from);
        }
    }

    let files = manifest
        .get("files")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    let client = reqwest::Client::builder()
        .user_agent("SculkDock-Rust/1.2.3")
        .build()
        .map_err(|e| e.to_string())?;

    let mut installed_count: u32 = 0;
    let mut warnings: Vec<String> = Vec::new();
    for entry in files {
        let rel = entry
            .get("path")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .replace('\\', "/");
        if rel.is_empty() || rel.contains("..") || rel.starts_with('/') {
            continue;
        }
        let Some(url) = entry
            .get("downloads")
            .and_then(|v| v.as_array())
            .and_then(|a| a.first())
            .and_then(|v| v.as_str())
        else {
            continue;
        };
        if !url.starts_with("https://") {
            continue;
        }
        let dest = root.join(rel.replace('/', "\\"));
        if let Some(parent) = dest.parent() {
            let _ = fs::create_dir_all(parent);
        }
        match client.get(url).send().await {
            Ok(resp) if resp.status().is_success() => {
                let mut stream = resp.bytes_stream();
                let mut out_bytes: Vec<u8> = Vec::new();
                while let Some(Ok(chunk)) = stream.next().await {
                    out_bytes.extend_from_slice(&chunk);
                }
                if let Ok(mut file) = tokio::fs::File::create(&dest).await {
                    let _ = file.write_all(&out_bytes).await;
                    installed_count += 1;
                }
            }
            _ => warnings.push(format!("Skipped unreachable file: {}", rel)),
        }
    }

    Ok(json!({
        "success": true,
        "installedFilesCount": installed_count,
        "overridesApplied": 0,
        "snapshotId": snap_id,
        "warnings": warnings
    }))
}
