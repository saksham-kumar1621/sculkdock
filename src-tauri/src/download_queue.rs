use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};
use sysinfo::Disks;
use tauri::{AppHandle, Emitter, State};
use tokio::sync::Mutex;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum QueuePriority {
    Low,
    Normal,
    High,
}

impl QueuePriority {
    pub fn rank(self) -> u8 {
        match self {
            QueuePriority::High => 0,
            QueuePriority::Normal => 1,
            QueuePriority::Low => 2,
        }
    }
}

impl Default for QueuePriority {
    fn default() -> Self {
        Self::Normal
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PersistentDownloadItem {
    pub id: String,
    pub label: String,
    pub game_name: String,
    pub url: String,
    pub dest_path: String,
    pub expected_sha256: Option<String>,
    pub priority: QueuePriority,
    pub status: String, // queued | downloading | paused | verifying | completed | error | cancelled
    pub bytes_downloaded: u64,
    pub total_bytes: Option<u64>,
    pub speed_bps: u64,
    pub error: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PersistentQueueFile {
    pub bandwidth_limit_kbps: u64, // 0 = unlimited
    pub items: Vec<PersistentDownloadItem>,
}

pub struct DownloadQueueManager {
    pub state: Arc<Mutex<PersistentQueueFile>>,
    pub store_path: PathBuf,
    cancel_flags: Arc<Mutex<HashMap<String, Arc<AtomicBool>>>>,
}

impl DownloadQueueManager {
    pub fn new() -> Self {
        let store_path = default_store_path();
        let mut loaded = load_queue_file(&store_path);
        // Cross-restart recovery: any task left mid-download becomes resumable `paused`
        // while keeping its real `.part` byte offset on disk!
        if Self::recover_interrupted(&mut loaded) > 0 {
            let _ = save_queue_file(&store_path, &loaded);
        }
        Self {
            state: Arc::new(Mutex::new(loaded)),
            store_path,
            cancel_flags: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    pub fn recover_interrupted(file: &mut PersistentQueueFile) -> usize {
        let mut recovered = 0;
        for item in &mut file.items {
            if item.status == "downloading" || item.status == "verifying" {
                let part = part_path_for(Path::new(&item.dest_path));
                item.bytes_downloaded = fs::metadata(&part).map(|m| m.len()).unwrap_or(0);
                item.status = "paused".into();
                item.speed_bps = 0;
                item.error = Some("Interrupted by restart — click Resume to continue.".into());
                item.updated_at = crate::accounts::utc_now_iso();
                recovered += 1;
            }
        }
        recovered
    }
}

pub fn default_store_path() -> PathBuf {
    let app_data = std::env::var("APPDATA").unwrap_or_else(|_| {
        let home = std::env::var("USERPROFILE").unwrap_or_else(|_| ".".into());
        format!("{}\\AppData\\Roaming", home)
    });
    PathBuf::from(app_data).join("SculkDock").join("download-queue.json")
}

pub fn part_path_for(dest: &Path) -> PathBuf {
    let mut name = dest
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "download".into());
    name.push_str(".part");
    dest.with_file_name(name)
}

pub fn load_queue_file(path: &Path) -> PersistentQueueFile {
    fs::read_to_string(path)
        .ok()
        .and_then(|r| serde_json::from_str::<PersistentQueueFile>(&r).ok())
        .unwrap_or_default()
}

pub fn save_queue_file(path: &Path, data: &PersistentQueueFile) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let tmp = path.with_extension("json.tmp");
    let serialized = serde_json::to_string_pretty(data).map_err(|e| e.to_string())?;
    fs::write(&tmp, serialized).map_err(|e| e.to_string())?;
    fs::rename(&tmp, path).map_err(|e| e.to_string())
}

pub fn is_allowed_queue_url(raw_url: &str, allow_loopback_for_tests: bool) -> bool {
    let Ok(parsed) = reqwest::Url::parse(raw_url) else {
        return false;
    };
    if allow_loopback_for_tests
        && parsed.scheme() == "http"
        && matches!(parsed.host_str(), Some("127.0.0.1") | Some("localhost"))
    {
        return true;
    }
    crate::game_launcher::is_trusted_launcher_url(raw_url)
        || crate::luanti::is_allowed_luanti_url(raw_url)
        || raw_url.starts_with("https://cdn.modrinth.com/")
}

/// Checks available disk space on the mount containing `target_path`.
/// Returns `Ok(available_bytes)` if enough space exists, or `Err(friendly_message)`.
pub fn check_disk_space(target_path: &Path, required_bytes: u64) -> Result<u64, String> {
    let disks = Disks::new_with_refreshed_list();
    let probe = if target_path.exists() {
        target_path.to_path_buf()
    } else {
        target_path
            .ancestors()
            .find(|a| a.exists())
            .map(Path::to_path_buf)
            .unwrap_or_else(|| PathBuf::from("."))
    };
    let probe_norm = probe.to_string_lossy().to_lowercase();

    let best = disks
        .list()
        .iter()
        .filter(|d| {
            let mp = d.mount_point().to_string_lossy().to_lowercase();
            !mp.is_empty() && probe_norm.starts_with(&mp)
        })
        .max_by_key(|d| d.mount_point().as_os_str().len());

    let Some(disk) = best else {
        // Unable to map mount cleanly; do not falsely block downloads.
        return Ok(u64::MAX);
    };
    let avail = disk.available_space();
    if avail < required_bytes {
        let need_mb = required_bytes / (1024 * 1024);
        let have_mb = avail / (1024 * 1024);
        return Err(format!(
            "Not enough free disk space on {} (need ~{} MB, have {} MB).",
            disk.mount_point().to_string_lossy(),
            need_mb,
            have_mb
        ));
    }
    Ok(avail)
}

pub fn sort_items_by_priority(items: &mut [PersistentDownloadItem]) {
    items.sort_by(|a, b| {
        let active_rank = |st: &str| match st {
            "downloading" | "verifying" => 0,
            "queued" => 1,
            "paused" => 2,
            "error" => 3,
            "completed" => 4,
            _ => 5,
        };
        active_rank(&a.status)
            .cmp(&active_rank(&b.status))
            .then_with(|| a.priority.rank().cmp(&b.priority.rank()))
            .then_with(|| a.created_at.cmp(&b.created_at))
    });
}

fn emit_snapshot(app: Option<&AppHandle>, file: &PersistentQueueFile) {
    if let Some(a) = app {
        let _ = a.emit("queue:updated", file.clone());
    }
}

fn verify_file_sha256(path: &Path, expected: &str) -> Result<(), String> {
    let mut f = fs::File::open(path).map_err(|e| e.to_string())?;
    let mut hasher = Sha256::new();
    std::io::copy(&mut f, &mut hasher).map_err(|e| e.to_string())?;
    let actual = hex::encode(hasher.finalize());
    if !actual.eq_ignore_ascii_case(expected.trim()) {
        return Err(format!(
            "SHA-256 verification failed (expected {}, got {}).",
            expected.trim(),
            actual
        ));
    }
    Ok(())
}

/// Executes a resumable download using HTTP `Range: bytes=<offset>-`, `.part` files,
/// SHA-256 verification, atomic rename, pause/cancel flag, and real KB/s throttling.
pub async fn download_with_resume(
    item_id: String,
    mgr_state: Arc<Mutex<PersistentQueueFile>>,
    store_path: PathBuf,
    cancel_flag: Arc<AtomicBool>,
    app: Option<AppHandle>,
    allow_loopback_for_tests: bool,
) -> Result<PersistentDownloadItem, String> {
    let (url, dest_str, expected_sha, limit_kbps) = {
        let mut st = mgr_state.lock().await;
        let limit = st.bandwidth_limit_kbps;
        let Some(it) = st.items.iter_mut().find(|i| i.id == item_id) else {
            return Err("Download item not found.".into());
        };
        if !is_allowed_queue_url(&it.url, allow_loopback_for_tests) {
            it.status = "error".into();
            it.error = Some("Blocked untrusted download URL.".into());
            let _ = save_queue_file(&store_path, &st);
            emit_snapshot(app.as_ref(), &st);
            return Err("Blocked untrusted download URL.".into());
        }
        it.status = "downloading".into();
        it.error = None;
        it.updated_at = crate::accounts::utc_now_iso();
        let tup = (
            it.url.clone(),
            it.dest_path.clone(),
            it.expected_sha256.clone(),
            limit,
        );
        let _ = save_queue_file(&store_path, &st);
        emit_snapshot(app.as_ref(), &st);
        tup
    };

    let dest = PathBuf::from(&dest_str);
    if let Some(parent) = dest.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let part = part_path_for(&dest);
    let existing_len = fs::metadata(&part).map(|m| m.len()).unwrap_or(0);

    // Require at least 32 MB free space for safety unless tiny loopback test.
    if !allow_loopback_for_tests {
        check_disk_space(&dest, 32 * 1024 * 1024)?;
    }

    let client = reqwest::Client::builder()
        .user_agent("SculkDock-Queue/1.2.3")
        .connect_timeout(Duration::from_secs(20))
        .timeout(Duration::from_secs(180))
        .build()
        .map_err(|e| e.to_string())?;

    let mut req = client.get(&url);
    if existing_len > 0 {
        req = req.header("Range", format!("bytes={}-", existing_len));
    }

    let resp = req
        .send()
        .await
        .map_err(|e| format!("Network error downloading file: {}", e))?;
    let status = resp.status();
    if status.as_u16() == 416 {
        // Range not satisfiable usually means `.part` already holds the complete file.
    } else if !status.is_success() {
        let msg = format!("Server returned HTTP {}.", status);
        let mut st = mgr_state.lock().await;
        if let Some(it) = st.items.iter_mut().find(|i| i.id == item_id) {
            it.status = "error".into();
            it.speed_bps = 0;
            it.error = Some(msg.clone());
            it.updated_at = crate::accounts::utc_now_iso();
        }
        let _ = save_queue_file(&store_path, &st);
        emit_snapshot(app.as_ref(), &st);
        return Err(msg);
    }

    let resuming = status.as_u16() == 206 && existing_len > 0;
    let total_bytes = if resuming {
        resp.headers()
            .get("content-range")
            .and_then(|h| h.to_str().ok())
            .and_then(|s| s.split('/').nth(1))
            .and_then(|n| n.parse::<u64>().ok())
            .or_else(|| resp.content_length().map(|c| existing_len + c))
    } else {
        resp.content_length()
    };

    let mut downloaded = if resuming { existing_len } else { 0 };
    if status.as_u16() != 416 {
        let mut file = if resuming {
            OpenOptions::new()
                .create(true)
                .append(true)
                .open(&part)
                .map_err(|e| e.to_string())?
        } else {
            fs::File::create(&part).map_err(|e| e.to_string())?
        };

        let mut stream = resp.bytes_stream();
        let start = Instant::now();
        let mut window_bytes: u64 = 0;
        let mut last_emit = Instant::now();

        while let Some(chunk_res) = stream.next().await {
            if cancel_flag.load(Ordering::Relaxed) {
                let _ = file.flush();
                let mut st = mgr_state.lock().await;
                if let Some(it) = st.items.iter_mut().find(|i| i.id == item_id) {
                    if it.status != "cancelled" {
                        it.status = "paused".into();
                    }
                    it.bytes_downloaded = downloaded;
                    it.total_bytes = total_bytes;
                    it.speed_bps = 0;
                    it.updated_at = crate::accounts::utc_now_iso();
                }
                let _ = save_queue_file(&store_path, &st);
                emit_snapshot(app.as_ref(), &st);
                return Err("Download paused or cancelled.".into());
            }

            let chunk = match chunk_res {
                Ok(b) => b,
                Err(e) => {
                    let _ = file.flush();
                    let msg = format!("Download interrupted: {}", e);
                    let mut st = mgr_state.lock().await;
                    if let Some(it) = st.items.iter_mut().find(|i| i.id == item_id) {
                        it.status = "paused".into();
                        it.bytes_downloaded = downloaded;
                        it.total_bytes = total_bytes;
                        it.speed_bps = 0;
                        it.error = Some(msg.clone());
                        it.updated_at = crate::accounts::utc_now_iso();
                    }
                    let _ = save_queue_file(&store_path, &st);
                    emit_snapshot(app.as_ref(), &st);
                    return Err(msg);
                }
            };

            file.write_all(&chunk).map_err(|e| e.to_string())?;
            downloaded += chunk.len() as u64;
            window_bytes += chunk.len() as u64;

            // Real KB/s bandwidth cap throttling
            let current_limit_kbps = if limit_kbps > 0 {
                limit_kbps
            } else {
                mgr_state.lock().await.bandwidth_limit_kbps
            };
            if current_limit_kbps > 0 {
                let target_bps = (current_limit_kbps as f64) * 1024.0;
                let elapsed = start.elapsed().as_secs_f64().max(0.001);
                let written_since_start = downloaded.saturating_sub(if resuming { existing_len } else { 0 });
                let expected_secs = (written_since_start as f64) / target_bps;
                if expected_secs > elapsed {
                    let wait = (expected_secs - elapsed).min(1.5);
                    tokio::time::sleep(Duration::from_secs_f64(wait)).await;
                }
            }

            if last_emit.elapsed() >= Duration::from_millis(250) {
                let secs = last_emit.elapsed().as_secs_f64().max(0.001);
                let speed = (window_bytes as f64 / secs) as u64;
                window_bytes = 0;
                last_emit = Instant::now();
                let mut st = mgr_state.lock().await;
                if let Some(it) = st.items.iter_mut().find(|i| i.id == item_id) {
                    it.bytes_downloaded = downloaded;
                    it.total_bytes = total_bytes;
                    it.speed_bps = speed;
                    it.updated_at = crate::accounts::utc_now_iso();
                }
                emit_snapshot(app.as_ref(), &st);
            }
        }
        file.flush().map_err(|e| e.to_string())?;
    }

    if let Some(ref exp) = expected_sha {
        if !exp.trim().is_empty() {
            {
                let mut st = mgr_state.lock().await;
                if let Some(it) = st.items.iter_mut().find(|i| i.id == item_id) {
                    it.status = "verifying".into();
                    it.bytes_downloaded = downloaded;
                    it.total_bytes = total_bytes.or(Some(downloaded));
                    it.speed_bps = 0;
                }
                emit_snapshot(app.as_ref(), &st);
            }
            if let Err(err) = verify_file_sha256(&part, exp) {
                let _ = fs::remove_file(&part);
                let mut st = mgr_state.lock().await;
                if let Some(it) = st.items.iter_mut().find(|i| i.id == item_id) {
                    it.status = "error".into();
                    it.error = Some(err.clone());
                    it.updated_at = crate::accounts::utc_now_iso();
                }
                let _ = save_queue_file(&store_path, &st);
                emit_snapshot(app.as_ref(), &st);
                return Err(err);
            }
        }
    }

    if dest.exists() {
        let _ = fs::remove_file(&dest);
    }
    fs::rename(&part, &dest).map_err(|e| e.to_string())?;

    let completed = {
        let mut st = mgr_state.lock().await;
        let out = if let Some(it) = st.items.iter_mut().find(|i| i.id == item_id) {
            it.status = "completed".into();
            it.bytes_downloaded = downloaded;
            it.total_bytes = total_bytes.or(Some(downloaded));
            it.speed_bps = 0;
            it.error = None;
            it.updated_at = crate::accounts::utc_now_iso();
            it.clone()
        } else {
            return Err("Item disappeared after completion.".into());
        };
        sort_items_by_priority(&mut st.items);
        let _ = save_queue_file(&store_path, &st);
        emit_snapshot(app.as_ref(), &st);
        out
    };
    Ok(completed)
}

#[tauri::command]
pub async fn queue_get_state(mgr: State<'_, DownloadQueueManager>) -> Result<PersistentQueueFile, String> {
    Ok(mgr.state.lock().await.clone())
}

#[tauri::command]
pub async fn queue_enqueue(
    app: AppHandle,
    mgr: State<'_, DownloadQueueManager>,
    label: String,
    game_name: String,
    url: String,
    dest_path: String,
    expected_sha256: Option<String>,
    priority: Option<QueuePriority>,
) -> Result<PersistentDownloadItem, String> {
    if !is_allowed_queue_url(&url, false) {
        return Err("Blocked untrusted download URL.".into());
    }
    let id = format!(
        "dl-{}-{}",
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0),
        label.chars().take(12).filter(|c| c.is_ascii_alphanumeric()).collect::<String>()
    );
    let now = crate::accounts::utc_now_iso();
    let item = PersistentDownloadItem {
        id: id.clone(),
        label,
        game_name,
        url,
        dest_path,
        expected_sha256,
        priority: priority.unwrap_or_default(),
        status: "queued".into(),
        bytes_downloaded: 0,
        total_bytes: None,
        speed_bps: 0,
        error: None,
        created_at: now.clone(),
        updated_at: now,
    };
    {
        let mut st = mgr.state.lock().await;
        st.items.push(item.clone());
        sort_items_by_priority(&mut st.items);
        save_queue_file(&mgr.store_path, &st)?;
        emit_snapshot(Some(&app), &st);
    }

    let flag = Arc::new(AtomicBool::new(false));
    mgr.cancel_flags.lock().await.insert(id.clone(), flag.clone());
    let state_arc = mgr.state.clone();
    let sp = mgr.store_path.clone();
    let flags_arc = mgr.cancel_flags.clone();
    let app_c = app.clone();
    tokio::spawn(async move {
        let _ = download_with_resume(id.clone(), state_arc, sp, flag, Some(app_c), false).await;
        flags_arc.lock().await.remove(&id);
    });

    Ok(item)
}

#[tauri::command]
pub async fn queue_pause(
    app: AppHandle,
    mgr: State<'_, DownloadQueueManager>,
    id: String,
) -> Result<PersistentQueueFile, String> {
    if let Some(flag) = mgr.cancel_flags.lock().await.get(&id) {
        flag.store(true, Ordering::Relaxed);
    }
    let mut st = mgr.state.lock().await;
    if let Some(it) = st.items.iter_mut().find(|i| i.id == id) {
        if it.status == "queued" || it.status == "downloading" {
            it.status = "paused".into();
            it.speed_bps = 0;
            it.updated_at = crate::accounts::utc_now_iso();
        }
    }
    save_queue_file(&mgr.store_path, &st)?;
    emit_snapshot(Some(&app), &st);
    Ok(st.clone())
}

#[tauri::command]
pub async fn queue_resume(
    app: AppHandle,
    mgr: State<'_, DownloadQueueManager>,
    id: String,
) -> Result<PersistentQueueFile, String> {
    let exists = {
        let st = mgr.state.lock().await;
        st.items.iter().any(|i| i.id == id && (i.status == "paused" || i.status == "error" || i.status == "queued"))
    };
    if !exists {
        return Err("Item is not resumable.".into());
    }
    let flag = Arc::new(AtomicBool::new(false));
    mgr.cancel_flags.lock().await.insert(id.clone(), flag.clone());
    let state_arc = mgr.state.clone();
    let sp = mgr.store_path.clone();
    let flags_arc = mgr.cancel_flags.clone();
    let app_c = app.clone();
    tokio::spawn(async move {
        let _ = download_with_resume(id.clone(), state_arc, sp, flag, Some(app_c), false).await;
        flags_arc.lock().await.remove(&id);
    });
    Ok(mgr.state.lock().await.clone())
}

#[tauri::command]
pub async fn queue_cancel(
    app: AppHandle,
    mgr: State<'_, DownloadQueueManager>,
    id: String,
) -> Result<PersistentQueueFile, String> {
    if let Some(flag) = mgr.cancel_flags.lock().await.get(&id) {
        flag.store(true, Ordering::Relaxed);
    }
    let mut st = mgr.state.lock().await;
    if let Some(it) = st.items.iter_mut().find(|i| i.id == id) {
        let part = part_path_for(Path::new(&it.dest_path));
        let _ = fs::remove_file(&part);
        it.status = "cancelled".into();
        it.speed_bps = 0;
        it.updated_at = crate::accounts::utc_now_iso();
    }
    save_queue_file(&mgr.store_path, &st)?;
    emit_snapshot(Some(&app), &st);
    Ok(st.clone())
}

#[tauri::command]
pub async fn queue_set_priority(
    app: AppHandle,
    mgr: State<'_, DownloadQueueManager>,
    id: String,
    priority: QueuePriority,
) -> Result<PersistentQueueFile, String> {
    let mut st = mgr.state.lock().await;
    if let Some(it) = st.items.iter_mut().find(|i| i.id == id) {
        it.priority = priority;
        it.updated_at = crate::accounts::utc_now_iso();
    }
    sort_items_by_priority(&mut st.items);
    save_queue_file(&mgr.store_path, &st)?;
    emit_snapshot(Some(&app), &st);
    Ok(st.clone())
}

#[tauri::command]
pub async fn queue_set_bandwidth_limit(
    app: AppHandle,
    mgr: State<'_, DownloadQueueManager>,
    limit_kbps: u64,
) -> Result<PersistentQueueFile, String> {
    let mut st = mgr.state.lock().await;
    st.bandwidth_limit_kbps = limit_kbps.min(100_000);
    save_queue_file(&mgr.store_path, &st)?;
    emit_snapshot(Some(&app), &st);
    Ok(st.clone())
}

#[tauri::command]
pub async fn queue_clear_completed(
    app: AppHandle,
    mgr: State<'_, DownloadQueueManager>,
) -> Result<PersistentQueueFile, String> {
    let mut st = mgr.state.lock().await;
    st.items.retain(|i| !matches!(i.status.as_str(), "completed" | "cancelled"));
    save_queue_file(&mgr.store_path, &st)?;
    emit_snapshot(Some(&app), &st);
    Ok(st.clone())
}
