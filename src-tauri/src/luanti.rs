use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::fs;
use std::io::Write;
use std::path::{Component, Path, PathBuf};
use std::process::Stdio;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, State};
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::{Child, Command};
use tokio::sync::Mutex;
use zip::ZipArchive;

const LUANTI_GITHUB_LATEST: &str = "https://api.github.com/repos/luanti-org/luanti/releases/latest";
const CONTENTDB_PACKAGES_API: &str = "https://content.luanti.org/api/packages/";
const LUANTI_SERVERS_API: &str = "https://servers.luanti.org/list";

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LuantiServerState {
    pub status: String,
    pub world_name: Option<String>,
    pub game_id: Option<String>,
    pub port: Option<u16>,
    pub pid: Option<u32>,
    pub logs: Vec<String>,
    pub error: Option<String>,
}

impl Default for LuantiServerState {
    fn default() -> Self {
        Self {
            status: "idle".into(),
            world_name: None,
            game_id: None,
            port: None,
            pid: None,
            logs: Vec::new(),
            error: None,
        }
    }
}

pub struct LuantiManager {
    pub server_state: Arc<Mutex<LuantiServerState>>,
    pub server_child: Arc<Mutex<Option<Child>>>,
}

impl LuantiManager {
    pub fn new() -> Self {
        Self {
            server_state: Arc::new(Mutex::new(LuantiServerState::default())),
            server_child: Arc::new(Mutex::new(None)),
        }
    }

    pub async fn stop_server_internal(&self, app: Option<&AppHandle>) {
        if let Some(mut ch) = self.server_child.lock().await.take() {
            let _ = ch.kill().await;
        }
        {
            let mut st = self.server_state.lock().await;
            st.status = "idle".into();
            st.pid = None;
            st.error = None;
        }
        if let Some(a) = app {
            let snap = self.server_state.lock().await.clone();
            let _ = a.emit("luanti:server_state", snap);
        }
    }
}

pub fn base_root() -> PathBuf {
    let local = std::env::var("LOCALAPPDATA").unwrap_or_else(|_| {
        let home = std::env::var("USERPROFILE").unwrap_or_else(|_| ".".into());
        format!("{}\\AppData\\Local", home)
    });
    PathBuf::from(local).join("SculkDock")
}

pub fn engine_dir() -> PathBuf {
    base_root().join("engines").join("luanti")
}

pub fn engine_exe() -> PathBuf {
    let primary = engine_dir().join("bin").join("luanti.exe");
    if primary.exists() {
        return primary;
    }
    engine_dir().join("bin").join("minetest.exe")
}

pub fn games_dir() -> PathBuf {
    base_root().join("games").join("luanti")
}

pub fn mods_dir() -> PathBuf {
    base_root().join("content").join("luanti").join("mods")
}

pub fn textures_dir() -> PathBuf {
    base_root().join("content").join("luanti").join("textures")
}

pub fn worlds_dir() -> PathBuf {
    base_root().join("worlds").join("luanti")
}

pub fn downloads_dir() -> PathBuf {
    base_root().join("downloads").join("luanti")
}

pub fn config_path() -> PathBuf {
    base_root().join("config").join("luanti").join("minetest.conf")
}

pub fn favorites_path() -> PathBuf {
    base_root().join("config").join("luanti").join("favorites.json")
}

pub fn logs_dir() -> PathBuf {
    base_root().join("logs").join("luanti")
}

pub fn client_log_path() -> PathBuf {
    logs_dir().join("client-debug.txt")
}

pub fn server_log_path() -> PathBuf {
    logs_dir().join("server-debug.txt")
}

pub fn meta_path() -> PathBuf {
    engine_dir().join("sculkdock-engine.json")
}

#[tauri::command]
pub fn luanti_check_engine_integrity() -> Value {
    let dir = engine_dir();
    let exe = engine_exe();
    let has_exe = exe.exists();
    let has_builtin = dir.join("builtin").is_dir();
    let has_textures = dir.join("textures").is_dir();
    let healthy = has_exe && has_builtin && has_textures;
    let mut missing = Vec::new();
    if !has_exe {
        missing.push("bin/luanti.exe");
    }
    if !has_builtin {
        missing.push("builtin/");
    }
    if !has_textures {
        missing.push("textures/");
    }
    json!({
        "healthy": healthy,
        "hasExe": has_exe,
        "hasBuiltin": has_builtin,
        "hasTextures": has_textures,
        "missing": missing
    })
}

pub fn is_safe_id(raw: &str) -> bool {
    !raw.is_empty()
        && raw.len() <= 64
        && raw
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

pub fn is_allowed_luanti_url(raw_url: &str) -> bool {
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
        "api.github.com",
        "github.com",
        "objects.githubusercontent.com",
        "release-assets.githubusercontent.com",
        "content.luanti.org",
        "content.minetest.net",
    ];
    allowed
        .iter()
        .any(|a| host == *a || host.ends_with(&format!(".{}", a)))
}

fn http_client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .user_agent("SculkDock-Rust/1.2.3 (LuantiEngine; +https://sculkdock.vercel.app)")
        .connect_timeout(std::time::Duration::from_secs(20))
        .timeout(std::time::Duration::from_secs(120))
        .redirect(reqwest::redirect::Policy::custom(|attempt| {
            if attempt.previous().len() >= 8 {
                attempt.error("Too many redirects")
            } else if is_allowed_luanti_url(attempt.url().as_str()) {
                attempt.follow()
            } else {
                attempt.error("Blocked redirect to untrusted Luanti host")
            }
        }))
        .build()
        .map_err(|e| e.to_string())
}

fn safe_extract_zip(zip_path: &Path, dest_dir: &Path, strip_top_folder: bool) -> Result<(), String> {
    let f = fs::File::open(zip_path).map_err(|e| e.to_string())?;
    let mut archive = ZipArchive::new(f).map_err(|e| format!("Invalid ZIP archive: {}", e))?;
    fs::create_dir_all(dest_dir).map_err(|e| e.to_string())?;

    for i in 0..archive.len() {
        let mut entry = archive.by_index(i).map_err(|e| e.to_string())?;
        if entry.is_dir() {
            continue;
        }
        let norm = entry.name().replace('\\', "/");
        let parts: Vec<&str> = norm.split('/').filter(|p| !p.is_empty()).collect();
        if parts.is_empty() {
            continue;
        }
        let rel_parts = if strip_top_folder && parts.len() > 1 {
            &parts[1..]
        } else {
            &parts[..]
        };
        let mut target = dest_dir.to_path_buf();
        let mut safe = true;
        for part in rel_parts {
            let mut comps = Path::new(part).components();
            match comps.next() {
                Some(Component::Normal(seg)) if comps.next().is_none() => target.push(seg),
                _ => {
                    safe = false;
                    break;
                }
            }
        }
        if !safe {
            continue;
        }
        if let Some(parent) = target.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let mut out = fs::File::create(&target).map_err(|e| e.to_string())?;
        std::io::copy(&mut entry, &mut out).map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn read_installed_meta() -> Option<Value> {
    fs::read_to_string(meta_path())
        .ok()
        .and_then(|r| serde_json::from_str::<Value>(&r).ok())
}

#[tauri::command]
pub fn luanti_get_status() -> Value {
    let exe = engine_exe();
    let installed = exe.exists();
    let meta = read_installed_meta();
    let version = meta
        .as_ref()
        .and_then(|m| m.get("version").and_then(|v| v.as_str()))
        .map(String::from);
    let installed_games = luanti_list_installed_games();
    let worlds = luanti_list_worlds();
    json!({
        "installed": installed,
        "exePath": if installed { json!(exe.to_string_lossy()) } else { Value::Null },
        "version": version,
        "arch": std::env::consts::ARCH,
        "engineDir": engine_dir().to_string_lossy(),
        "gamesDir": games_dir().to_string_lossy(),
        "worldsDir": worlds_dir().to_string_lossy(),
        "gamesCount": installed_games.len(),
        "worldsCount": worlds.len()
    })
}

#[tauri::command]
pub async fn luanti_check_latest_release() -> Result<Value, String> {
    let client = http_client()?;
    let resp = client
        .get(LUANTI_GITHUB_LATEST)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| format!("Failed checking Luanti releases: {}", e))?;
    if !resp.status().is_success() {
        return Err(format!("GitHub returned HTTP {} for Luanti releases.", resp.status()));
    }
    let rel: Value = resp.json().await.map_err(|e| e.to_string())?;
    let tag = rel
        .get("tag_name")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let prefer_win64 = cfg!(target_pointer_width = "64");
    let asset = rel
        .get("assets")
        .and_then(|v| v.as_array())
        .and_then(|arr| {
            arr.iter().find(|a| {
                let n = a.get("name").and_then(|v| v.as_str()).unwrap_or("").to_lowercase();
                if prefer_win64 {
                    n.contains("win64") && n.ends_with(".zip")
                } else {
                    n.contains("win32") && n.ends_with(".zip")
                }
            })
        })
        .ok_or("No matching Windows ZIP release asset found for Luanti.")?;
    let sha256 = asset
        .get("digest")
        .and_then(|v| v.as_str())
        .and_then(|d| d.strip_prefix("sha256:").or(Some(d)))
        .map(|s| s.trim().to_lowercase());
    Ok(json!({
        "version": tag,
        "name": rel.get("name").and_then(|v| v.as_str()).unwrap_or(&tag),
        "assetName": asset.get("name").and_then(|v| v.as_str()).unwrap_or(""),
        "downloadUrl": asset.get("browser_download_url").and_then(|v| v.as_str()).unwrap_or(""),
        "sizeBytes": asset.get("size").and_then(|v| v.as_u64()).unwrap_or(0),
        "sha256": sha256
    }))
}

#[tauri::command]
pub async fn luanti_install_engine(force_repair: Option<bool>) -> Result<Value, String> {
    let repair = force_repair.unwrap_or(false);
    if !repair && engine_exe().exists() {
        return Ok(luanti_get_status());
    }
    let release = luanti_check_latest_release().await?;
    let dl_url = release
        .get("downloadUrl")
        .and_then(|v| v.as_str())
        .ok_or("Missing Luanti download URL.")?
        .to_string();
    let expected_sha256 = release
        .get("sha256")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_lowercase();
    let version = release
        .get("version")
        .and_then(|v| v.as_str())
        .unwrap_or("unknown")
        .to_string();
    if !is_allowed_luanti_url(&dl_url) {
        return Err(format!("Blocked untrusted Luanti URL: {}", dl_url));
    }

    let dl_dir = downloads_dir();
    fs::create_dir_all(&dl_dir).map_err(|e| e.to_string())?;
    crate::download_queue::check_disk_space(&dl_dir, 150 * 1024 * 1024)?;
    let zip_path = dl_dir.join(format!("luanti-{}.zip", version.replace('/', "_")));

    let client = http_client()?;
    let resp = client.get(&dl_url).send().await.map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("Failed downloading Luanti {} (HTTP {}).", version, resp.status()));
    }
    let mut file = fs::File::create(&zip_path).map_err(|e| e.to_string())?;
    let mut hasher = Sha256::new();
    let mut stream = resp.bytes_stream();
    while let Some(chunk) = stream.next().await {
        let bytes = match chunk {
            Ok(b) => b,
            Err(e) => {
                drop(file);
                let _ = fs::remove_file(&zip_path);
                return Err(format!("Luanti download interrupted: {}", e));
            }
        };
        hasher.update(&bytes);
        if let Err(e) = file.write_all(&bytes) {
            drop(file);
            let _ = fs::remove_file(&zip_path);
            return Err(e.to_string());
        }
    }
    file.flush().map_err(|e| e.to_string())?;
    drop(file);

    let actual_sha = hex::encode(hasher.finalize());
    if !expected_sha256.is_empty() && !actual_sha.eq_ignore_ascii_case(&expected_sha256) {
        let _ = fs::remove_file(&zip_path);
        return Err(format!(
            "Luanti SHA-256 verification failed (expected {}, got {}).",
            expected_sha256, actual_sha
        ));
    }

    let staging = base_root().join("engines").join("luanti.staging");
    let _ = fs::remove_dir_all(&staging);
    let zp = zip_path.clone();
    let st = staging.clone();
    tokio::task::spawn_blocking(move || safe_extract_zip(&zp, &st, true))
        .await
        .map_err(|e| e.to_string())??;
    let _ = fs::remove_file(&zip_path);

    if !staging.join("bin").join("luanti.exe").exists()
        && !staging.join("bin").join("minetest.exe").exists()
    {
        let _ = fs::remove_dir_all(&staging);
        return Err("Extracted Luanti archive is missing bin/luanti.exe.".into());
    }

    let target = engine_dir();
    if target.exists() {
        let _ = fs::remove_dir_all(&target);
    }
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    fs::rename(&staging, &target).map_err(|e| e.to_string())?;

    let _ = fs::write(
        meta_path(),
        serde_json::to_string_pretty(&json!({
            "version": version,
            "sha256": actual_sha,
            "installedAt": crate::accounts::utc_now_iso()
        }))
        .unwrap_or_default(),
    );

    Ok(luanti_get_status())
}

#[tauri::command]
pub fn luanti_uninstall_engine() -> Result<Value, String> {
    // Only removes engine binaries — preserves games/, worlds/, content/, and minetest.conf!
    let dir = engine_dir();
    if dir.exists() {
        fs::remove_dir_all(&dir).map_err(|e| e.to_string())?;
    }
    Ok(luanti_get_status())
}

#[tauri::command]
pub async fn luanti_search_content(
    package_type: String,
    query: Option<String>,
    limit: Option<u32>,
) -> Result<Vec<Value>, String> {
    let ptype = match package_type.as_str() {
        "mod" | "txp" => package_type.as_str(),
        _ => "game",
    };
    let lim = limit.unwrap_or(24).clamp(1, 50);
    let q = query.unwrap_or_default().trim().to_string();
    let url = if q.is_empty() {
        format!(
            "{}?type={}&sort=score&order=desc&limit={}",
            CONTENTDB_PACKAGES_API, ptype, lim
        )
    } else {
        format!(
            "{}?type={}&q={}&sort=score&order=desc&limit={}",
            CONTENTDB_PACKAGES_API,
            ptype,
            urlencoding_simple(&q),
            lim
        )
    };
    let client = http_client()?;
    let resp = client.get(&url).send().await.map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("ContentDB returned HTTP {}.", resp.status()));
    }
    let items: Vec<Value> = resp.json().await.map_err(|e| e.to_string())?;
    Ok(items)
}

fn urlencoding_simple(s: &str) -> String {
    let mut out = String::new();
    for b in s.bytes() {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~') {
            out.push(b as char);
        } else if b == b' ' {
            out.push('+');
        } else {
            out.push_str(&format!("%{:02X}", b));
        }
    }
    out
}

#[tauri::command]
pub fn luanti_list_installed_games() -> Vec<Value> {
    let dir = games_dir();
    let Ok(rd) = fs::read_dir(&dir) else {
        return Vec::new();
    };
    let mut out = Vec::new();
    for e in rd.flatten() {
        let p = e.path();
        if !p.is_dir() {
            continue;
        }
        let id = e.file_name().to_string_lossy().to_string();
        let meta_file = p.join("sculkdock-pkg.json");
        let meta = fs::read_to_string(&meta_file)
            .ok()
            .and_then(|r| serde_json::from_str::<Value>(&r).ok());
        let title = meta
            .as_ref()
            .and_then(|m| m.get("title").and_then(|v| v.as_str()))
            .unwrap_or(&id)
            .to_string();
        let author = meta
            .as_ref()
            .and_then(|m| m.get("author").and_then(|v| v.as_str()))
            .unwrap_or("Community")
            .to_string();
        let release = meta
            .as_ref()
            .and_then(|m| m.get("release").and_then(|v| v.as_u64()))
            .unwrap_or(0);
        out.push(json!({
            "id": id,
            "title": title,
            "author": author,
            "release": release,
            "path": p.to_string_lossy()
        }));
    }
    out.sort_by(|a, b| {
        a.get("title")
            .and_then(|v| v.as_str())
            .cmp(&b.get("title").and_then(|v| v.as_str()))
    });
    out
}

#[tauri::command]
pub async fn luanti_install_package(
    package_type: String,
    author: String,
    name: String,
    title: String,
    release_id: u64,
) -> Result<Value, String> {
    if !is_safe_id(&name) || !is_safe_id(&author) {
        return Err("Invalid package author or name.".into());
    }
    let ptype = match package_type.as_str() {
        "mod" | "txp" => package_type.as_str(),
        _ => "game",
    };

    // Auto-install Luanti engine seamlessly if installing a game
    if ptype == "game" && !engine_exe().exists() {
        luanti_install_engine(Some(false)).await?;
    }

    let dl_url = format!(
        "https://content.luanti.org/packages/{}/{}/releases/{}/download/",
        author, name, release_id
    );
    if !is_allowed_luanti_url(&dl_url) {
        return Err("Blocked untrusted ContentDB URL.".into());
    }

    let dl_dir = downloads_dir();
    fs::create_dir_all(&dl_dir).map_err(|e| e.to_string())?;
    crate::download_queue::check_disk_space(&dl_dir, 100 * 1024 * 1024)?;
    let zip_path = dl_dir.join(format!("pkg-{}-{}.zip", name, release_id));

    let client = http_client()?;
    let resp = client.get(&dl_url).send().await.map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("ContentDB download failed (HTTP {}).", resp.status()));
    }
    let bytes = resp.bytes().await.map_err(|e| e.to_string())?;
    if bytes.len() < 4 || &bytes[..2] != b"PK" {
        return Err("Downloaded ContentDB archive is not a valid ZIP.".into());
    }
    fs::write(&zip_path, &bytes).map_err(|e| e.to_string())?;

    let target_parent = match ptype {
        "mod" => mods_dir(),
        "txp" => textures_dir(),
        _ => games_dir(),
    };
    let dest = target_parent.join(&name);
    let _ = fs::remove_dir_all(&dest);
    let zp = zip_path.clone();
    let dst = dest.clone();
    tokio::task::spawn_blocking(move || safe_extract_zip(&zp, &dst, true))
        .await
        .map_err(|e| e.to_string())??;
    let _ = fs::remove_file(&zip_path);

    let _ = fs::write(
        dest.join("sculkdock-pkg.json"),
        serde_json::to_string_pretty(&json!({
            "id": name,
            "type": ptype,
            "author": author,
            "title": title,
            "release": release_id,
            "installedAt": crate::accounts::utc_now_iso()
        }))
        .unwrap_or_default(),
    );

    Ok(json!({
        "success": true,
        "id": name,
        "type": ptype,
        "path": dest.to_string_lossy()
    }))
}

#[tauri::command]
pub fn luanti_uninstall_package(package_type: String, name: String) -> Result<bool, String> {
    if !is_safe_id(&name) {
        return Err("Invalid package id.".into());
    }
    let parent = match package_type.as_str() {
        "mod" => mods_dir(),
        "txp" => textures_dir(),
        _ => games_dir(),
    };
    let dest = parent.join(&name);
    if dest.exists() {
        fs::remove_dir_all(&dest).map_err(|e| e.to_string())?;
    }
    Ok(true)
}

#[tauri::command]
pub fn luanti_list_worlds() -> Vec<Value> {
    let dir = worlds_dir();
    let Ok(rd) = fs::read_dir(&dir) else {
        return Vec::new();
    };
    let mut out = Vec::new();
    for e in rd.flatten() {
        let p = e.path();
        if !p.is_dir() {
            continue;
        }
        let name = e.file_name().to_string_lossy().to_string();
        let mt = fs::read_to_string(p.join("world.mt")).unwrap_or_default();
        let game_id = mt
            .lines()
            .find_map(|l| l.strip_prefix("gameid =").or_else(|| l.strip_prefix("gameid=")))
            .map(|s| s.trim().to_string())
            .unwrap_or_default();
        out.push(json!({
            "name": name,
            "gameId": game_id,
            "path": p.to_string_lossy()
        }));
    }
    out
}

#[tauri::command]
pub fn luanti_save_preset(preset: String) -> Result<Value, String> {
    let cfg = config_path();
    if let Some(parent) = cfg.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let (fps_max, viewing_range, mipmap, fullscreen, smooth) = match preset.as_str() {
        "potato" => (45, 60, false, false, false),
        "low" => (60, 80, false, false, true),
        "high" => (120, 160, true, false, true),
        "ultra" => (165, 240, true, true, true),
        _ => (60, 120, true, false, true),
    };
    let content = format!(
        "# Managed by SculkDock Performance Optimizer (reversible)\nfps_max = {}\nviewing_range = {}\nmip_map = {}\nfullscreen = {}\nsmooth_lighting = {}\n",
        fps_max, viewing_range, mipmap, fullscreen, smooth
    );
    fs::write(&cfg, content).map_err(|e| e.to_string())?;
    Ok(json!({ "success": true, "preset": preset, "path": cfg.to_string_lossy() }))
}

#[tauri::command]
pub fn luanti_launch_game(
    game_id: Option<String>,
    world_name: Option<String>,
    server_address: Option<String>,
    server_port: Option<u16>,
    player_name: Option<String>,
) -> Result<Value, String> {
    let exe = engine_exe();
    if !exe.exists() {
        return Err("Luanti engine is not installed yet. Click Install first.".into());
    }
    let cfg = config_path();
    if let Some(parent) = cfg.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let _ = fs::create_dir_all(worlds_dir());
    let _ = fs::create_dir_all(games_dir());
    let _ = fs::create_dir_all(logs_dir());

    let mut cmd = Command::new(&exe);
    cmd.env("LUANTI_GAME_PATH", games_dir())
        .env("LUANTI_MOD_PATH", mods_dir())
        .arg("--config")
        .arg(&cfg)
        .arg("--logfile")
        .arg(client_log_path());

    if let Some(addr) = server_address.filter(|s| !s.trim().is_empty()) {
        cmd.arg("--go")
            .arg("--address")
            .arg(addr.trim())
            .arg("--port")
            .arg(server_port.unwrap_or(30000).to_string());
        if let Some(name) = player_name.filter(|s| !s.trim().is_empty()) {
            cmd.arg("--name").arg(name.trim());
        }
    } else if let Some(gid) = game_id.filter(|s| is_safe_id(s)) {
        let wn = world_name
            .filter(|s| is_safe_id(s))
            .unwrap_or_else(|| format!("{}-world", gid));
        let wdir = worlds_dir().join(&wn);
        let _ = fs::create_dir_all(&wdir);
        cmd.arg("--go")
            .arg("--gameid")
            .arg(&gid)
            .arg("--world")
            .arg(&wdir);
    }

    let child = cmd
        .spawn()
        .map_err(|e| format!("Failed launching Luanti: {}", e))?;
    Ok(json!({ "launched": true, "pid": child.id() }))
}

#[tauri::command]
pub async fn luanti_list_servers(query: Option<String>) -> Result<Value, String> {
    let client = http_client()?;
    let resp = client
        .get(LUANTI_SERVERS_API)
        .send()
        .await
        .map_err(|e| format!("Failed loading Luanti server list: {}", e))?;
    if !resp.status().is_success() {
        return Err(format!("Luanti server list returned HTTP {}.", resp.status()));
    }
    let data: Value = resp.json().await.map_err(|e| e.to_string())?;
    let q = query.unwrap_or_default().trim().to_lowercase();
    let total_servers = data.pointer("/total/servers").and_then(|v| v.as_u64()).unwrap_or(0);
    let total_clients = data.pointer("/total/clients").and_then(|v| v.as_u64()).unwrap_or(0);
    let filtered: Vec<Value> = data
        .get("list")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter(|s| {
                    if q.is_empty() {
                        return true;
                    }
                    let name = s.get("name").and_then(|v| v.as_str()).unwrap_or("").to_lowercase();
                    let gid = s.get("gameid").and_then(|v| v.as_str()).unwrap_or("").to_lowercase();
                    let desc = s.get("description").and_then(|v| v.as_str()).unwrap_or("").to_lowercase();
                    name.contains(&q) || gid.contains(&q) || desc.contains(&q)
                })
                .take(40)
                .cloned()
                .collect()
        })
        .unwrap_or_default();
    Ok(json!({
        "totalServers": total_servers,
        "totalClients": total_clients,
        "servers": filtered
    }))
}

#[tauri::command]
pub async fn luanti_start_server(
    app: AppHandle,
    mgr: State<'_, LuantiManager>,
    game_id: String,
    world_name: String,
    port: Option<u16>,
) -> Result<LuantiServerState, String> {
    if !is_safe_id(&game_id) || !is_safe_id(&world_name) {
        return Err("Invalid game ID or world name (use letters, numbers, - or _).".into());
    }
    let exe = engine_exe();
    if !exe.exists() {
        return Err("Luanti engine is not installed yet.".into());
    }
    let safe_port = port.unwrap_or(30000).clamp(1024, 65535);
    if std::net::UdpSocket::bind(("0.0.0.0", safe_port)).is_err() {
        return Err(format!("UDP port {} is already in use.", safe_port));
    }
    mgr.stop_server_internal(Some(&app)).await;

    let wdir = worlds_dir().join(&world_name);
    fs::create_dir_all(&wdir).map_err(|e| e.to_string())?;
    let _ = fs::create_dir_all(logs_dir());
    let mut cmd = Command::new(&exe);
    cmd.env("LUANTI_GAME_PATH", games_dir())
        .env("LUANTI_MOD_PATH", mods_dir())
        .arg("--server")
        .arg("--gameid")
        .arg(&game_id)
        .arg("--world")
        .arg(&wdir)
        .arg("--port")
        .arg(safe_port.to_string())
        .arg("--logfile")
        .arg(server_log_path())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Failed starting Luanti server: {}", e))?;
    let pid = child.id();
    let stderr = child.stderr.take();
    *mgr.server_child.lock().await = Some(child);

    let snap = {
        let mut st = mgr.server_state.lock().await;
        st.status = "online".into();
        st.world_name = Some(world_name);
        st.game_id = Some(game_id);
        st.port = Some(safe_port);
        st.pid = pid;
        st.error = None;
        st.logs = vec![format!("Luanti server started on UDP port {} (local network only).", safe_port)];
        st.clone()
    };
    let _ = app.emit("luanti:server_state", snap.clone());

    if let Some(err_stream) = stderr {
        let st_arc = mgr.server_state.clone();
        let app_c = app.clone();
        tokio::spawn(async move {
            let mut reader = BufReader::new(err_stream).lines();
            while let Ok(Some(line)) = reader.next_line().await {
                let mut st = st_arc.lock().await;
                st.logs.push(line);
                if st.logs.len() > 120 {
                    let extra = st.logs.len() - 120;
                    st.logs.drain(0..extra);
                }
                let copy = st.clone();
                drop(st);
                let _ = app_c.emit("luanti:server_state", copy);
            }
        });
    }

    Ok(snap)
}

#[tauri::command]
pub async fn luanti_stop_server(
    app: AppHandle,
    mgr: State<'_, LuantiManager>,
) -> Result<LuantiServerState, String> {
    mgr.stop_server_internal(Some(&app)).await;
    Ok(mgr.server_state.lock().await.clone())
}

#[tauri::command]
pub async fn luanti_get_server_state(mgr: State<'_, LuantiManager>) -> Result<LuantiServerState, String> {
    Ok(mgr.server_state.lock().await.clone())
}

// ============================================================
// Phase 2 Additions: Favorites, UDP Ping, Deps, Updates, Crash Doctor, 1-Click Install & Play
// ============================================================

#[tauri::command]
pub fn luanti_list_favorites() -> Vec<Value> {
    fs::read_to_string(favorites_path())
        .ok()
        .and_then(|r| serde_json::from_str::<Vec<Value>>(&r).ok())
        .unwrap_or_default()
}

#[tauri::command]
pub fn luanti_add_favorite(name: String, address: String, port: u16, game_id: Option<String>) -> Result<Vec<Value>, String> {
    let addr = address.trim().to_string();
    if addr.is_empty() || addr.len() > 128 {
        return Err("Invalid server address.".into());
    }
    let mut list = luanti_list_favorites();
    list.retain(|s| {
        !(s.get("address").and_then(|v| v.as_str()) == Some(&addr)
            && s.get("port").and_then(|v| v.as_u64()) == Some(port as u64))
    });
    list.push(json!({
        "name": if name.trim().is_empty() { addr.clone() } else { name.trim().to_string() },
        "address": addr,
        "port": port,
        "gameId": game_id.unwrap_or_default(),
        "addedAt": crate::accounts::utc_now_iso()
    }));
    let p = favorites_path();
    if let Some(parent) = p.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    fs::write(&p, serde_json::to_string_pretty(&list).unwrap_or_default()).map_err(|e| e.to_string())?;
    Ok(list)
}

#[tauri::command]
pub fn luanti_remove_favorite(address: String, port: u16) -> Result<Vec<Value>, String> {
    let mut list = luanti_list_favorites();
    list.retain(|s| {
        !(s.get("address").and_then(|v| v.as_str()) == Some(address.trim())
            && s.get("port").and_then(|v| v.as_u64()) == Some(port as u64))
    });
    let p = favorites_path();
    if let Some(parent) = p.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    fs::write(&p, serde_json::to_string_pretty(&list).unwrap_or_default()).map_err(|e| e.to_string())?;
    Ok(list)
}

/// Real UDP Luanti/Minetest protocol peer-hello probe (`PROTOCOL_ID = 0x4f457403`).
/// Connects directly to `address:port`, sends a CONTROLTYPE_DISCO/HELLO style init packet,
/// and measures round-trip latency until the server replies with its UDP peer assignment.
#[tauri::command]
pub async fn luanti_ping_server(address: String, port: u16) -> Result<Value, String> {
    let target = format!("{}:{}", address.trim(), port);
    let sock = tokio::net::UdpSocket::bind("0.0.0.0:0")
        .await
        .map_err(|e| format!("Could not open UDP socket: {}", e))?;
    let start = std::time::Instant::now();
    if let Err(e) = sock.connect(&target).await {
        return Ok(json!({
            "address": address,
            "port": port,
            "reachable": false,
            "latencyMs": Value::Null,
            "error": format!("Address resolution failed: {}", e)
        }));
    }
    // Luanti/Minetest UDP header: protocol_id (4B BE) + sender_peer_id=0 (2B) + channel=0 (1B)
    // + PACKET_TYPE_ORIGINAL (0x01) + dummy 0x0000 seq -> triggers immediate PEER_ID reply from Luanti server.
    // Standard Luanti connect packet: 0x4f457403, peer 0, ch 0, type 0x03 (RELIABLE), seq 65500 (0xffdc), type 0x01 (ORIG), 0x00, 0x00
    let hello: [u8; 12] = [0x4f, 0x45, 0x74, 0x03, 0x00, 0x00, 0x00, 0x03, 0xff, 0xdc, 0x01, 0x00];
    let _ = sock.send(&hello).await;
    let mut buf = [0u8; 128];
    match tokio::time::timeout(std::time::Duration::from_millis(1800), sock.recv(&mut buf)).await {
        Ok(Ok(n)) if n >= 4 && buf[0..4] == [0x4f, 0x45, 0x74, 0x03] => {
            let ms = start.elapsed().as_millis() as u64;
            Ok(json!({
                "address": address,
                "port": port,
                "reachable": true,
                "latencyMs": ms,
                "protocol": "luanti-udp",
                "error": Value::Null
            }))
        }
        Ok(Ok(_)) => {
            let ms = start.elapsed().as_millis() as u64;
            Ok(json!({
                "address": address,
                "port": port,
                "reachable": true,
                "latencyMs": ms,
                "protocol": "udp-reply",
                "error": Value::Null
            }))
        }
        _ => Ok(json!({
            "address": address,
            "port": port,
            "reachable": false,
            "latencyMs": Value::Null,
            "protocol": "luanti-udp",
            "error": "No UDP response within 1.8s (server offline, filtered, or wrong port)."
        })),
    }
}

#[tauri::command]
pub async fn luanti_inspect_package_deps(author: String, name: String) -> Result<Value, String> {
    if !is_safe_id(&author) || !is_safe_id(&name) {
        return Err("Invalid package author or name.".into());
    }
    let url = format!("https://content.luanti.org/api/packages/{}/{}/dependencies/", author, name);
    let client = http_client()?;
    let resp = client.get(&url).send().await.map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Ok(json!({ "hard": [], "optional": [], "missingHard": [] }));
    }
    let raw: Value = resp.json().await.map_err(|e| e.to_string())?;
    let key = format!("{}/{}", author, name);
    let deps = raw
        .get(&key)
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    let installed_mods: Vec<String> = fs::read_dir(mods_dir())
        .ok()
        .map(|rd| {
            rd.flatten()
                .filter(|e| e.path().is_dir())
                .map(|e| e.file_name().to_string_lossy().to_lowercase())
                .collect()
        })
        .unwrap_or_default();
    let mut hard = Vec::new();
    let mut optional = Vec::new();
    let mut missing_hard = Vec::new();
    for d in deps {
        let is_opt = d.get("is_optional").and_then(|v| v.as_bool()).unwrap_or(false);
        let dname = d.get("name").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let pkg_list = d.get("packages").and_then(|v| v.as_array()).cloned().unwrap_or_default();
        if is_opt {
            optional.push(json!({ "name": dname, "packages": pkg_list }));
        } else {
            let found = installed_mods.iter().any(|m| m == &dname.to_lowercase());
            if !found {
                missing_hard.push(json!({ "name": dname, "packages": pkg_list }));
            }
            hard.push(json!({ "name": dname, "installed": found, "packages": pkg_list }));
        }
    }
    Ok(json!({
        "hard": hard,
        "optional": optional,
        "missingHard": missing_hard
    }))
}

#[tauri::command]
pub async fn luanti_check_game_updates() -> Result<Vec<Value>, String> {
    let installed = luanti_list_installed_games();
    if installed.is_empty() {
        return Ok(Vec::new());
    }
    let client = http_client()?;
    let mut updates = Vec::new();
    for g in installed {
        let id = g.get("id").and_then(|v| v.as_str()).unwrap_or("");
        let author = g.get("author").and_then(|v| v.as_str()).unwrap_or("");
        let cur_rel = g.get("release").and_then(|v| v.as_u64()).unwrap_or(0);
        if !is_safe_id(id) || !is_safe_id(author) || cur_rel == 0 {
            continue;
        }
        let url = format!("https://content.luanti.org/api/packages/{}/{}/", author, id);
        if let Ok(resp) = client.get(&url).send().await {
            if resp.status().is_success() {
                if let Ok(pkg) = resp.json::<Value>().await {
                    let latest_rel = pkg.get("release").and_then(|v| v.as_u64()).unwrap_or(0);
                    if latest_rel > cur_rel {
                        updates.push(json!({
                            "id": id,
                            "author": author,
                            "title": pkg.get("title").and_then(|v| v.as_str()).unwrap_or(id),
                            "installedRelease": cur_rel,
                            "latestRelease": latest_rel
                        }));
                    }
                }
            }
        }
    }
    Ok(updates)
}

pub fn analyze_luanti_log_text(source_file: &str, raw: &str) -> Vec<Value> {
    let lower = raw.to_lowercase();
    let mut findings = Vec::new();
    let redact = |s: &str| crate::crash_doctor::redact_sensitive_paths(s);

    if lower.contains("failed to bind socket") || lower.contains("address already in use") {
        findings.push(json!({
            "id": format!("luanti-port-{}", source_file),
            "sourceFile": source_file,
            "title": "Server Port Already in Use",
            "summary": "Another program or Luanti server is already using that UDP port.",
            "suggestedAction": "Pick a different port (e.g. 30001) or stop the existing server first.",
            "rawExcerpt": redact(&raw.lines().filter(|l| l.to_lowercase().contains("bind") || l.to_lowercase().contains("port")).take(4).collect::<Vec<_>>().join("\n"))
        }));
    }
    if lower.contains("unresolved dependencies") || lower.contains("some mods have unsatisfied dependencies") {
        findings.push(json!({
            "id": format!("luanti-dep-{}", source_file),
            "sourceFile": source_file,
            "title": "Missing Luanti Mod Dependency",
            "summary": "An installed Luanti mod requires another mod that is missing.",
            "suggestedAction": "Check missing dependencies in Free Games → Mods & Textures and install them.",
            "rawExcerpt": redact(&raw.lines().filter(|l| l.to_lowercase().contains("depend")).take(6).collect::<Vec<_>>().join("\n"))
        }));
    }
    if lower.contains("lua error") || lower.contains("moderror") {
        findings.push(json!({
            "id": format!("luanti-lua-{}", source_file),
            "sourceFile": source_file,
            "title": "Luanti Game / Mod Script Error",
            "summary": "A Lua script inside a game or mod hit a runtime error.",
            "suggestedAction": "Update the game/mod or disable the most recently installed mod.",
            "rawExcerpt": redact(&raw.lines().filter(|l| l.to_lowercase().contains("error")).take(6).collect::<Vec<_>>().join("\n"))
        }));
    }
    if lower.contains("opengl") || lower.contains("irrlicht") && lower.contains("error") || lower.contains("failed to create window") {
        findings.push(json!({
            "id": format!("luanti-gpu-{}", source_file),
            "sourceFile": source_file,
            "title": "Graphics / OpenGL Initialization Issue",
            "summary": "Luanti could not initialize graphics rendering properly.",
            "suggestedAction": "Apply the Potato PC preset in Free Games → Host & Settings and update GPU drivers.",
            "rawExcerpt": redact(&raw.lines().filter(|l| {
                let ll = l.to_lowercase();
                ll.contains("opengl") || ll.contains("irrlicht") || ll.contains("window")
            }).take(5).collect::<Vec<_>>().join("\n"))
        }));
    }
    if lower.contains("world does not exist") || lower.contains("unknown gameid") {
        findings.push(json!({
            "id": format!("luanti-game-{}", source_file),
            "sourceFile": source_file,
            "title": "Missing Game Files",
            "summary": "The selected Luanti game could not be found in SculkDock's games folder.",
            "suggestedAction": "Reinstall the game from Free Games (your worlds remain preserved).",
            "rawExcerpt": redact(&raw.lines().filter(|l| l.to_lowercase().contains("game")).take(4).collect::<Vec<_>>().join("\n"))
        }));
    }
    findings
}

#[tauri::command]
pub fn luanti_get_crash_diagnosis() -> Value {
    let mut findings = Vec::new();
    for (label, path) in [
        ("client-debug.txt", client_log_path()),
        ("server-debug.txt", server_log_path()),
    ] {
        if let Ok(raw) = fs::read_to_string(&path) {
            let tail = if raw.len() > 24_000 {
                &raw[raw.len() - 24_000..]
            } else {
                &raw
            };
            findings.extend(analyze_luanti_log_text(label, tail));
        }
    }
    let integrity = luanti_check_engine_integrity();
    json!({
        "engineIntegrity": integrity,
        "findings": findings,
        "status": if !findings.is_empty() { "warning" } else if integrity.get("healthy").and_then(|v| v.as_bool()) == Some(false) { "missing_engine" } else { "healthy" },
        "clientLogPath": client_log_path().to_string_lossy(),
        "serverLogPath": server_log_path().to_string_lossy()
    })
}

/// Beginner 1-click flow: ensures Luanti engine is installed, installs the game, and launches it.
#[tauri::command]
pub async fn luanti_install_and_play(
    author: String,
    name: String,
    title: String,
    release_id: u64,
) -> Result<Value, String> {
    if !engine_exe().exists() {
        luanti_install_engine(Some(false)).await?;
    }
    let game_dir = games_dir().join(&name);
    if !game_dir.exists() {
        luanti_install_package("game".into(), author, name.clone(), title, release_id).await?;
    }
    luanti_launch_game(
        Some(name.clone()),
        Some(format!("{}-world", name)),
        None,
        None,
        None,
    )
}
