use futures_util::StreamExt;
use serde_json::{json, Value};
use sha1::{Digest, Sha1};
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Emitter};
use tokio::io::AsyncWriteExt;

fn safe_filename(raw: &str) -> String {
    raw.chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_' || *c == '.' || *c == '+')
        .collect::<String>()
        .trim_matches('.')
        .to_string()
}

async fn download_verified_file(
    app: &AppHandle,
    url: &str,
    filename: &str,
    expected_sha1: &str,
    expected_size: u64,
    target_dir: &PathBuf,
    mod_id: &str,
    mod_name: &str,
) -> Result<String, String> {
    if !url.starts_with("https://") {
        return Err("Refused non-HTTPS download URL.".into());
    }
    let clean_name = safe_filename(filename);
    if clean_name.is_empty() {
        return Err("Invalid download filename.".into());
    }
    fs::create_dir_all(target_dir).map_err(|e| e.to_string())?;
    let dest = target_dir.join(&clean_name);
    let tmp = target_dir.join(format!("{}.tmp", clean_name));
    let dl_id = format!("dl-{}", mod_id);

    let client = reqwest::Client::builder()
        .user_agent("SculkDock-Rust/1.1.3 (https://sculkdock.vercel.app)")
        .build()
        .map_err(|e| e.to_string())?;

    let resp = client.get(url).send().await.map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("Modrinth download failed (HTTP {})", resp.status()));
    }

    let total = expected_size.max(resp.content_length().unwrap_or(0));
    let mut stream = resp.bytes_stream();
    let mut file = tokio::fs::File::create(&tmp).await.map_err(|e| e.to_string())?;
    let mut hasher = Sha1::new();
    let mut got: u64 = 0;
    let mut last_pct: u32 = 0;

    while let Some(chunk) = stream.next().await {
        let bytes = chunk.map_err(|e| e.to_string())?;
        hasher.update(&bytes);
        file.write_all(&bytes).await.map_err(|e| e.to_string())?;
        got += bytes.len() as u64;
        if total > 0 {
            let pct = ((got * 100) / total).min(100) as u32;
            if pct >= last_pct + 10 || pct == 100 {
                last_pct = pct;
                let _ = app.emit(
                    "download:progress",
                    json!({
                        "id": dl_id,
                        "modId": mod_id,
                        "modName": mod_name,
                        "fileName": clean_name,
                        "progress": pct,
                        "downloadedBytes": got,
                        "totalBytes": total,
                        "status": "downloading"
                    }),
                );
            }
        }
    }
    file.flush().await.map_err(|e| e.to_string())?;
    drop(file);

    let actual_sha1 = hex::encode(hasher.finalize()).to_lowercase();
    if !expected_sha1.is_empty() && actual_sha1 != expected_sha1.to_lowercase() {
        let _ = fs::remove_file(&tmp);
        return Err(format!("SHA-1 mismatch for {}", clean_name));
    }

    fs::rename(&tmp, &dest).map_err(|e| e.to_string())?;
    let _ = app.emit(
        "download:progress",
        json!({
            "id": dl_id,
            "modId": mod_id,
            "modName": mod_name,
            "fileName": clean_name,
            "progress": 100,
            "downloadedBytes": got,
            "totalBytes": got,
            "status": "completed"
        }),
    );

    Ok(dest.to_string_lossy().to_string())
}

#[tauri::command]
pub async fn installer_install_mod(
    app: AppHandle,
    version: Value,
    mod_id: String,
    mod_name: String,
    target_mods_dir: String,
    target_loader: String,
    target_game_version: String,
    auto_dependencies: bool,
) -> Result<Value, String> {
    let target_dir = PathBuf::from(&target_mods_dir);
    let mut installed_files: Vec<String> = Vec::new();
    let mut deps_installed: u32 = 0;

    let files = version
        .get("files")
        .and_then(|v| v.as_array())
        .ok_or("No downloadable files found for this mod version.")?;
    let primary = files
        .iter()
        .find(|f| f.get("primary").and_then(|p| p.as_bool()) == Some(true))
        .or_else(|| files.first())
        .ok_or("Empty file list for mod version.")?;

    let url = primary.get("url").and_then(|v| v.as_str()).ok_or("Missing URL")?;
    let fname = primary.get("filename").and_then(|v| v.as_str()).ok_or("Missing filename")?;
    let sha1 = primary.pointer("/hashes/sha1").and_then(|v| v.as_str()).unwrap_or("");
    let size = primary.get("size").and_then(|v| v.as_u64()).unwrap_or(0);

    let saved = download_verified_file(&app, url, fname, sha1, size, &target_dir, &mod_id, &mod_name).await?;
    installed_files.push(saved);

    // Optional 1-level required dependency fetch via Modrinth API
    if auto_dependencies {
        if let Some(deps) = version.get("dependencies").and_then(|v| v.as_array()) {
            let client = reqwest::Client::builder()
                .user_agent("SculkDock-Rust/1.1.3")
                .build()
                .ok();
            if let Some(cl) = client {
                for dep in deps {
                    if dep.get("dependency_type").and_then(|v| v.as_str()) != Some("required") {
                        continue;
                    }
                    let Some(dep_pid) = dep.get("project_id").and_then(|v| v.as_str()) else {
                        continue;
                    };
                    let loaders_json = format!("[\"{}\"]", target_loader);
                    let vers_json = format!("[\"{}\"]", target_game_version);
                    let api_url = if target_loader != "all" && target_game_version != "all" {
                        format!(
                            "https://api.modrinth.com/v2/project/{}/version?loaders={}&game_versions={}",
                            dep_pid, loaders_json, vers_json
                        )
                    } else {
                        format!("https://api.modrinth.com/v2/project/{}/version", dep_pid)
                    };
                    if let Ok(r) = cl.get(&api_url).send().await {
                        if let Ok(arr) = r.json::<Vec<Value>>().await {
                            if let Some(first_ver) = arr.first() {
                                if let Some(df) = first_ver.get("files").and_then(|v| v.as_array()).and_then(|a| a.first()) {
                                    if let (Some(du), Some(dn)) = (
                                        df.get("url").and_then(|v| v.as_str()),
                                        df.get("filename").and_then(|v| v.as_str()),
                                    ) {
                                        let ds = df.pointer("/hashes/sha1").and_then(|v| v.as_str()).unwrap_or("");
                                        let dsz = df.get("size").and_then(|v| v.as_u64()).unwrap_or(0);
                                        if let Ok(dp) = download_verified_file(
                                            &app, du, dn, ds, dsz, &target_dir, dep_pid, dn,
                                        )
                                        .await
                                        {
                                            installed_files.push(dp);
                                            deps_installed += 1;
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    Ok(json!({
        "installedFiles": installed_files,
        "dependenciesInstalled": deps_installed
    }))
}

#[tauri::command]
pub async fn content_install_pack(
    app: AppHandle,
    version: Value,
    project_id: String,
    project_title: String,
    root_path: String,
    content_type: String,
) -> Result<String, String> {
    let sub = if content_type == "shader" {
        "shaderpacks"
    } else {
        "resourcepacks"
    };
    let target_dir = PathBuf::from(&root_path).join(sub);
    let files = version
        .get("files")
        .and_then(|v| v.as_array())
        .ok_or("No downloadable pack files.")?;
    let primary = files.first().ok_or("Empty pack file list.")?;
    let url = primary.get("url").and_then(|v| v.as_str()).ok_or("Missing URL")?;
    let fname = primary.get("filename").and_then(|v| v.as_str()).ok_or("Missing filename")?;
    let sha1 = primary.pointer("/hashes/sha1").and_then(|v| v.as_str()).unwrap_or("");
    let size = primary.get("size").and_then(|v| v.as_u64()).unwrap_or(0);
    download_verified_file(&app, url, fname, sha1, size, &target_dir, &project_id, &project_title).await
}
