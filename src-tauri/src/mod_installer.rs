use futures_util::StreamExt;
use serde_json::{json, Value};
use sha1::{Digest, Sha1};
use sha2::Sha512;
use std::collections::{HashMap, HashSet, VecDeque};
use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Instant;
use tauri::{AppHandle, Emitter, State};
use tokio::io::AsyncWriteExt;

const ALLOWED_DOWNLOAD_HOSTS: &[&str] = &[
    "cdn.modrinth.com",
    "cdn-raw.modrinth.com",
    "github.com",
    "objects.githubusercontent.com",
];

const MAX_DEP_DEPTH: usize = 4;
const MAX_TOTAL_DEPS: usize = 20;

#[derive(Default)]
pub struct DownloadCancelManager {
    tokens: Mutex<HashMap<String, Arc<AtomicBool>>>,
}

impl DownloadCancelManager {
    pub fn new() -> Self {
        Self::default()
    }

    fn register(&self, download_id: &str) -> Arc<AtomicBool> {
        let token = Arc::new(AtomicBool::new(false));
        if let Ok(mut map) = self.tokens.lock() {
            map.insert(download_id.to_string(), token.clone());
        }
        token
    }

    fn remove(&self, download_id: &str) {
        if let Ok(mut map) = self.tokens.lock() {
            map.remove(download_id);
        }
    }

    pub fn cancel(&self, download_id: &str) -> bool {
        let mut hit = false;
        if let Ok(map) = self.tokens.lock() {
            if let Some(tok) = map.get(download_id) {
                tok.store(true, Ordering::SeqCst);
                hit = true;
            } else {
                // Match legacy dl-<modId> or <modId>-<filename> prefix safely
                let target_l = download_id.to_lowercase();
                for (k, tok) in map.iter() {
                    let kl = k.to_lowercase();
                    if kl == target_l || kl.starts_with(&format!("{}-", target_l)) {
                        tok.store(true, Ordering::SeqCst);
                        hit = true;
                    }
                }
            }
        }
        hit
    }
}

pub fn is_allowed_download_url(raw_url: &str) -> bool {
    let Ok(parsed) = reqwest::Url::parse(raw_url) else {
        return false;
    };
    if parsed.scheme() != "https" {
        return false;
    }
    let Some(host) = parsed.host_str().map(|h| h.to_lowercase()) else {
        return false;
    };
    ALLOWED_DOWNLOAD_HOSTS
        .iter()
        .any(|allowed| host == *allowed || host.ends_with(&format!(".{}", allowed)))
}

fn safe_filename(raw: &str) -> String {
    let base = Path::new(raw.trim())
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_default();
    base.chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_' || *c == '.' || *c == '+')
        .collect::<String>()
        .trim_matches('.')
        .to_string()
}

fn file_matches_hash(path: &Path, expected_sha512: &str, expected_sha1: &str) -> bool {
    if !path.exists() {
        return false;
    }
    let Ok(mut f) = fs::File::open(path) else {
        return false;
    };
    let mut buf = Vec::new();
    if f.read_to_end(&mut buf).is_err() {
        return false;
    }
    if !expected_sha512.is_empty() {
        let mut h = Sha512::new();
        h.update(&buf);
        return hex::encode(h.finalize()).eq_ignore_ascii_case(expected_sha512);
    }
    if !expected_sha1.is_empty() {
        let mut h = Sha1::new();
        h.update(&buf);
        return hex::encode(h.finalize()).eq_ignore_ascii_case(expected_sha1);
    }
    false
}

fn emit_progress(
    app: &AppHandle,
    dl_id: &str,
    mod_id: &str,
    mod_name: &str,
    file_name: &str,
    bytes_got: u64,
    total: u64,
    pct: u32,
    speed_bps: u64,
    status: &str,
    error: Option<&str>,
) {
    let mut payload = json!({
        "id": dl_id,
        "modId": mod_id,
        "modName": mod_name,
        "fileName": file_name,
        "bytesDownloaded": bytes_got,
        "downloadedBytes": bytes_got,
        "totalBytes": total,
        "progressPercentage": pct,
        "progress": pct,
        "speedBytesPerSec": speed_bps,
        "status": status
    });
    if let Some(err) = error {
        if let Some(obj) = payload.as_object_mut() {
            obj.insert("error".into(), json!(err));
        }
    }
    let _ = app.emit("download:progress", payload);
}

#[allow(clippy::too_many_arguments)]
async fn download_verified_file(
    app: &AppHandle,
    cancel_mgr: &DownloadCancelManager,
    url: &str,
    filename: &str,
    expected_sha512: &str,
    expected_sha1: &str,
    expected_size: u64,
    target_dir: &PathBuf,
    mod_id: &str,
    mod_name: &str,
) -> Result<(String, bool), String> {
    if !is_allowed_download_url(url) {
        return Err(format!("Blocked untrusted or non-HTTPS download URL: {}", url));
    }
    let clean_name = safe_filename(filename);
    let lower = clean_name.to_lowercase();
    if clean_name.is_empty() || (!lower.ends_with(".jar") && !lower.ends_with(".zip")) {
        return Err(format!("Invalid archive filename: {}", filename));
    }
    fs::create_dir_all(target_dir).map_err(|e| e.to_string())?;
    let dest = target_dir.join(&clean_name);
    let dl_id = format!("{}-{}", mod_id, clean_name);

    // Skip download when already installed cleanly with matching hash
    if file_matches_hash(&dest, expected_sha512, expected_sha1) {
        let existing_len = fs::metadata(&dest).map(|m| m.len()).unwrap_or(expected_size);
        emit_progress(
            app,
            &dl_id,
            mod_id,
            mod_name,
            &clean_name,
            existing_len,
            existing_len,
            100,
            0,
            "completed",
            None,
        );
        return Ok((dest.to_string_lossy().to_string(), true));
    }

    let tmp = target_dir.join(format!("{}.tmp", clean_name));
    let cancel_token = cancel_mgr.register(&dl_id);

    let client = reqwest::Client::builder()
        .user_agent("SculkDock-Rust/1.2.3 (https://github.com/saksham-kumar1621/sculkdock)")
        .build()
        .map_err(|e| {
            cancel_mgr.remove(&dl_id);
            e.to_string()
        })?;

    emit_progress(app, &dl_id, mod_id, mod_name, &clean_name, 0, expected_size, 0, 0, "downloading", None);

    let resp = match client.get(url).send().await {
        Ok(r) => r,
        Err(e) => {
            cancel_mgr.remove(&dl_id);
            let msg = e.to_string();
            emit_progress(app, &dl_id, mod_id, mod_name, &clean_name, 0, expected_size, 0, 0, "error", Some(&msg));
            return Err(msg);
        }
    };

    if !is_allowed_download_url(resp.url().as_str()) {
        cancel_mgr.remove(&dl_id);
        let msg = format!("Blocked redirect to untrusted host: {}", resp.url());
        emit_progress(app, &dl_id, mod_id, mod_name, &clean_name, 0, expected_size, 0, 0, "error", Some(&msg));
        return Err(msg);
    }

    if !resp.status().is_success() {
        cancel_mgr.remove(&dl_id);
        let msg = format!("Modrinth download failed (HTTP {})", resp.status());
        emit_progress(app, &dl_id, mod_id, mod_name, &clean_name, 0, expected_size, 0, 0, "error", Some(&msg));
        return Err(msg);
    }

    let total = expected_size.max(resp.content_length().unwrap_or(0));
    let mut stream = resp.bytes_stream();
    let mut file = tokio::fs::File::create(&tmp).await.map_err(|e| {
        cancel_mgr.remove(&dl_id);
        e.to_string()
    })?;
    let mut hasher_512 = Sha512::new();
    let mut hasher_1 = Sha1::new();
    let mut got: u64 = 0;
    let mut last_emit = Instant::now();
    let mut last_bytes: u64 = 0;

    while let Some(chunk) = stream.next().await {
        if cancel_token.load(Ordering::SeqCst) {
            drop(file);
            let _ = fs::remove_file(&tmp);
            cancel_mgr.remove(&dl_id);
            emit_progress(
                app,
                &dl_id,
                mod_id,
                mod_name,
                &clean_name,
                got,
                total,
                if total > 0 { ((got * 100) / total).min(100) as u32 } else { 0 },
                0,
                "cancelled",
                Some("Download cancelled by user"),
            );
            return Err("Download cancelled by user".into());
        }
        let bytes = match chunk {
            Ok(b) => b,
            Err(e) => {
                drop(file);
                let _ = fs::remove_file(&tmp);
                cancel_mgr.remove(&dl_id);
                let msg = e.to_string();
                emit_progress(app, &dl_id, mod_id, mod_name, &clean_name, got, total, 0, 0, "error", Some(&msg));
                return Err(msg);
            }
        };
        hasher_512.update(&bytes);
        hasher_1.update(&bytes);
        if let Err(e) = file.write_all(&bytes).await {
            drop(file);
            let _ = fs::remove_file(&tmp);
            cancel_mgr.remove(&dl_id);
            return Err(e.to_string());
        }
        got += bytes.len() as u64;
        let elapsed = last_emit.elapsed().as_secs_f64();
        if elapsed >= 0.12 || (total > 0 && got >= total) {
            let speed = if elapsed > 0.0 {
                ((got - last_bytes) as f64 / elapsed) as u64
            } else {
                0
            };
            let pct = if total > 0 { ((got * 100) / total).min(100) as u32 } else { 0 };
            last_emit = Instant::now();
            last_bytes = got;
            emit_progress(
                app,
                &dl_id,
                mod_id,
                mod_name,
                &clean_name,
                got,
                total,
                pct,
                speed,
                "downloading",
                None,
            );
        }
    }
    file.flush().await.map_err(|e| {
        let _ = fs::remove_file(&tmp);
        cancel_mgr.remove(&dl_id);
        e.to_string()
    })?;
    drop(file);
    cancel_mgr.remove(&dl_id);

    if !expected_sha512.is_empty() {
        let actual_512 = hex::encode(hasher_512.finalize());
        if !actual_512.eq_ignore_ascii_case(expected_sha512) {
            let _ = fs::remove_file(&tmp);
            let msg = format!("SHA-512 mismatch for {}", clean_name);
            emit_progress(app, &dl_id, mod_id, mod_name, &clean_name, got, total, 0, 0, "error", Some(&msg));
            return Err(msg);
        }
    } else if !expected_sha1.is_empty() {
        let actual_1 = hex::encode(hasher_1.finalize());
        if !actual_1.eq_ignore_ascii_case(expected_sha1) {
            let _ = fs::remove_file(&tmp);
            let msg = format!("SHA-1 mismatch for {}", clean_name);
            emit_progress(app, &dl_id, mod_id, mod_name, &clean_name, got, total, 0, 0, "error", Some(&msg));
            return Err(msg);
        }
    }

    fs::rename(&tmp, &dest).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        e.to_string()
    })?;
    emit_progress(
        app,
        &dl_id,
        mod_id,
        mod_name,
        &clean_name,
        got,
        got,
        100,
        0,
        "completed",
        None,
    );

    Ok((dest.to_string_lossy().to_string(), false))
}

/// Automatically disables any OTHER active `.jar` sharing the same real `modId` or normalized
/// base filename so installing/updating a mod never leaves duplicate active JARs behind.
pub fn disable_older_duplicates(target_dir: &Path, saved_path: &Path) -> Vec<String> {
    let saved_name = saved_path
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_default();
    let target_key = crate::mods::jar_identity_key(saved_path, &saved_name);
    if target_key.len() < 2 {
        return Vec::new();
    }
    let mut disabled = Vec::new();
    if let Ok(entries) = fs::read_dir(target_dir) {
        for e in entries.flatten() {
            let p = e.path();
            if p == saved_path || !p.is_file() {
                continue;
            }
            let fname = e.file_name().to_string_lossy().to_string();
            if !fname.to_lowercase().ends_with(".jar") {
                continue;
            }
            if crate::mods::jar_identity_key(&p, &fname) == target_key {
                let dest = target_dir.join(format!("{}.disabled", fname));
                if fs::rename(&p, &dest).is_ok() {
                    disabled.push(fname);
                }
            }
        }
    }
    disabled
}

#[tauri::command]
pub fn installer_cancel_download(cancel_mgr: State<'_, DownloadCancelManager>, download_id: String) -> bool {
    cancel_mgr.cancel(&download_id)
}

#[allow(clippy::too_many_arguments)]
#[tauri::command]
pub async fn installer_install_mod(
    app: AppHandle,
    cancel_mgr: State<'_, DownloadCancelManager>,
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
    let sha512 = primary.pointer("/hashes/sha512").and_then(|v| v.as_str()).unwrap_or("");
    let sha1 = primary.pointer("/hashes/sha1").and_then(|v| v.as_str()).unwrap_or("");
    let size = primary.get("size").and_then(|v| v.as_u64()).unwrap_or(0);

    let (saved, _) = download_verified_file(
        &app,
        &cancel_mgr,
        url,
        fname,
        sha512,
        sha1,
        size,
        &target_dir,
        &mod_id,
        &mod_name,
    )
    .await?;
    let mut replaced_duplicates = disable_older_duplicates(&target_dir, Path::new(&saved));
    installed_files.push(saved);

    // Multi-level recursive required dependency resolver with cycle guard & depth limit
    if auto_dependencies {
        let client = reqwest::Client::builder()
            .user_agent("SculkDock-Rust/1.2.3 (https://github.com/saksham-kumar1621/sculkdock)")
            .build()
            .ok();

        if let Some(cl) = client {
            let mut visited: HashSet<String> = HashSet::new();
            visited.insert(mod_id.to_lowercase());
            let mut queue: VecDeque<(String, Option<String>, usize)> = VecDeque::new();

            if let Some(deps) = version.get("dependencies").and_then(|v| v.as_array()) {
                for dep in deps {
                    if dep.get("dependency_type").and_then(|v| v.as_str()) != Some("required") {
                        continue;
                    }
                    let dep_pid = dep.get("project_id").and_then(|v| v.as_str()).map(String::from);
                    let dep_vid = dep.get("version_id").and_then(|v| v.as_str()).map(String::from);
                    if let Some(pid) = dep_pid {
                        if visited.insert(pid.to_lowercase()) {
                            queue.push_back((pid, dep_vid, 1));
                        }
                    }
                }
            }

            let effective_loader = target_loader.trim().to_lowercase();
            let clean_game_ver = target_game_version
                .split('(')
                .next()
                .unwrap_or(&target_game_version)
                .trim()
                .to_string();

            while let Some((dep_pid, dep_vid, depth)) = queue.pop_front() {
                if depth > MAX_DEP_DEPTH || (deps_installed as usize) >= MAX_TOTAL_DEPS {
                    break;
                }

                // Resolve exact pinned version_id first, otherwise query loader+game_version match
                let resolved_ver: Option<Value> = if let Some(ref vid) = dep_vid {
                    let vurl = format!("https://api.modrinth.com/v2/version/{}", vid);
                    match cl.get(&vurl).send().await {
                        Ok(r) if r.status().is_success() => r.json::<Value>().await.ok(),
                        _ => None,
                    }
                } else {
                    None
                };

                let chosen_ver = match resolved_ver {
                    Some(v) => Some(v),
                    None => {
                        let api_url = if !effective_loader.is_empty()
                            && effective_loader != "all"
                            && !clean_game_ver.is_empty()
                            && clean_game_ver != "all"
                        {
                            let loaders_param = if effective_loader == "quilt" {
                                "[\"quilt\",\"fabric\"]".to_string()
                            } else {
                                format!("[\"{}\"]", effective_loader)
                            };
                            format!(
                                "https://api.modrinth.com/v2/project/{}/version?loaders={}&game_versions=[\"{}\"]",
                                dep_pid, loaders_param, clean_game_ver
                            )
                        } else {
                            format!("https://api.modrinth.com/v2/project/{}/version", dep_pid)
                        };
                        match cl.get(&api_url).send().await {
                            Ok(r) if r.status().is_success() => r
                                .json::<Vec<Value>>()
                                .await
                                .ok()
                                .and_then(|mut arr| if arr.is_empty() { None } else { Some(arr.remove(0)) }),
                            _ => None,
                        }
                    }
                };

                let Some(dep_ver) = chosen_ver else {
                    continue;
                };

                // Download primary file for this dependency
                if let Some(dfiles) = dep_ver.get("files").and_then(|v| v.as_array()) {
                    if let Some(df) = dfiles
                        .iter()
                        .find(|f| f.get("primary").and_then(|p| p.as_bool()) == Some(true))
                        .or_else(|| dfiles.first())
                    {
                        if let (Some(du), Some(dn)) = (
                            df.get("url").and_then(|v| v.as_str()),
                            df.get("filename").and_then(|v| v.as_str()),
                        ) {
                            let d512 = df.pointer("/hashes/sha512").and_then(|v| v.as_str()).unwrap_or("");
                            let d1 = df.pointer("/hashes/sha1").and_then(|v| v.as_str()).unwrap_or("");
                            let dsz = df.get("size").and_then(|v| v.as_u64()).unwrap_or(0);
                            if let Ok((dp, skipped)) = download_verified_file(
                                &app,
                                &cancel_mgr,
                                du,
                                dn,
                                d512,
                                d1,
                                dsz,
                                &target_dir,
                                &dep_pid,
                                dn,
                            )
                            .await
                            {
                                replaced_duplicates.extend(disable_older_duplicates(&target_dir, Path::new(&dp)));
                                installed_files.push(dp);
                                if !skipped {
                                    deps_installed += 1;
                                }
                            }
                        }
                    }
                }

                // Enqueue nested required dependencies
                if depth < MAX_DEP_DEPTH {
                    if let Some(nested) = dep_ver.get("dependencies").and_then(|v| v.as_array()) {
                        for nd in nested {
                            if nd.get("dependency_type").and_then(|v| v.as_str()) != Some("required") {
                                continue;
                            }
                            if let Some(npid) = nd.get("project_id").and_then(|v| v.as_str()) {
                                if visited.insert(npid.to_lowercase()) {
                                    let nvid = nd.get("version_id").and_then(|v| v.as_str()).map(String::from);
                                    queue.push_back((npid.to_string(), nvid, depth + 1));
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
        "dependenciesInstalled": deps_installed,
        "replacedDuplicates": replaced_duplicates
    }))
}

#[tauri::command]
pub async fn content_install_pack(
    app: AppHandle,
    cancel_mgr: State<'_, DownloadCancelManager>,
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
    let sha512 = primary.pointer("/hashes/sha512").and_then(|v| v.as_str()).unwrap_or("");
    let sha1 = primary.pointer("/hashes/sha1").and_then(|v| v.as_str()).unwrap_or("");
    let size = primary.get("size").and_then(|v| v.as_u64()).unwrap_or(0);
    let (path, _) = download_verified_file(
        &app,
        &cancel_mgr,
        url,
        fname,
        sha512,
        sha1,
        size,
        &target_dir,
        &project_id,
        &project_title,
    )
    .await?;
    Ok(path)
}
