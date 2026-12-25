use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha1::{Digest, Sha1};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, State};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::process::{Child, ChildStdin, Command};
use tokio::sync::Mutex;

const META_FILE: &str = "sculkdock-server.json";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalServerState {
    pub status: String,
    pub active_world_id: Option<String>,
    pub active_world_name: Option<String>,
    pub mc_version: Option<String>,
    pub port: Option<u16>,
    pub offline_mode: bool,
    pub players_online: u32,
    pub max_players: u32,
    pub started_at: Option<String>,
    pub download_progress: Option<u32>,
    pub logs: Vec<String>,
    pub error: Option<String>,
}

impl Default for LocalServerState {
    fn default() -> Self {
        Self {
            status: "idle".into(),
            active_world_id: None,
            active_world_name: None,
            mc_version: None,
            port: None,
            offline_mode: true,
            players_online: 0,
            max_players: 8,
            started_at: None,
            download_progress: None,
            logs: Vec::new(),
            error: None,
        }
    }
}

pub struct ServerManager {
    pub state: Arc<Mutex<LocalServerState>>,
    pub child: Arc<Mutex<Option<Child>>>,
    pub stdin: Arc<Mutex<Option<ChildStdin>>>,
}

impl ServerManager {
    pub fn new() -> Self {
        Self {
            state: Arc::new(Mutex::new(LocalServerState::default())),
            child: Arc::new(Mutex::new(None)),
            stdin: Arc::new(Mutex::new(None)),
        }
    }

    pub fn base_dir() -> PathBuf {
        let local = std::env::var("LOCALAPPDATA").unwrap_or_else(|_| {
            let home = std::env::var("USERPROFILE").unwrap_or_else(|_| ".".into());
            format!("{}\\AppData\\Local", home)
        });
        PathBuf::from(local).join("SculkDock").join("servers")
    }

    pub fn cache_dir() -> PathBuf {
        Self::base_dir().join("cache")
    }

    pub fn worlds_dir() -> PathBuf {
        Self::base_dir().join("worlds")
    }

    fn valid_world_id(id: &str) -> bool {
        (3..=48).contains(&id.len())
            && id
                .chars()
                .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-' || c == '_')
    }

    fn sanitize_id(name: &str) -> String {
        let base: String = name
            .to_lowercase()
            .chars()
            .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
            .collect();
        let trimmed = base.trim_matches('-').chars().take(32).collect::<String>();
        let suffix = format!("{:06x}", std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| (d.as_millis() & 0xFFFFFF) as u32)
            .unwrap_or(0xabc123));
        format!("{}-{}", if trimmed.is_empty() { "world" } else { &trimmed }, suffix)
    }

    pub async fn emit_state(&self, app: &AppHandle) {
        let snap = self.state.lock().await.clone();
        let _ = app.emit("localServer:state", snap);
    }

    pub async fn stop_internal(&self, app: Option<&AppHandle>) {
        if let Some(mut sin) = self.stdin.lock().await.take() {
            // Flush chunks safely before shutting down to prevent world corruption
            let _ = sin.write_all(b"save-all\n").await;
            let _ = sin.flush().await;
            let _ = tokio::time::sleep(std::time::Duration::from_millis(250)).await;
            let _ = sin.write_all(b"stop\n").await;
            let _ = sin.flush().await;
        }
        if let Some(mut ch) = self.child.lock().await.take() {
            let _ = tokio::time::timeout(std::time::Duration::from_secs(9), ch.wait()).await;
            let _ = ch.kill().await;
        }
        {
            let mut st = self.state.lock().await;
            st.status = "idle".into();
            st.players_online = 0;
            st.started_at = None;
            st.download_progress = None;
            st.error = None;
        }
        if let Some(a) = app {
            self.emit_state(a).await;
        }
    }
}

fn sha1_file(path: &Path) -> Option<String> {
    let bytes = fs::read(path).ok()?;
    let mut h = Sha1::new();
    h.update(&bytes);
    Some(hex::encode(h.finalize()))
}

pub fn sanitize_prop_value(raw: &str, max_len: usize) -> String {
    raw.chars()
        .filter(|c| !c.is_control() && *c != '\r' && *c != '\n')
        .take(max_len)
        .collect::<String>()
        .trim()
        .to_string()
}

pub fn is_valid_mc_username(name: &str) -> bool {
    let trimmed = name.trim();
    (3..=16).contains(&trimmed.len())
        && trimmed
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_')
}

pub fn sanitize_server_command(cmd: &str) -> Result<String, String> {
    let clean: String = cmd
        .trim()
        .trim_start_matches('/')
        .chars()
        .filter(|c| !c.is_control())
        .take(256)
        .collect();
    if clean.is_empty() {
        return Err("Empty command.".into());
    }
    Ok(clean)
}

pub fn is_allowed_server_jar_url(raw_url: &str) -> bool {
    let Ok(parsed) = reqwest::Url::parse(raw_url) else {
        return false;
    };
    if parsed.scheme() != "https" {
        return false;
    }
    let Some(host) = parsed.host_str().map(|h| h.to_lowercase()) else {
        return false;
    };
    matches!(
        host.as_str(),
        "piston-meta.mojang.com" | "piston-data.mojang.com" | "launcher.mojang.com" | "libraries.minecraft.net"
    ) || host.ends_with(".mojang.com")
}

pub fn evaluate_security_posture(cfg: &Value) -> Vec<String> {
    let offline = cfg.get("offlineMode").and_then(|v| v.as_bool()).unwrap_or(true);
    let whitelist = cfg.get("whitelistEnabled").and_then(|v| v.as_bool()).unwrap_or(false);
    let tunnel = cfg.get("autoStartTunnel").and_then(|v| v.as_bool()).unwrap_or(false);
    let allow_cmds = cfg.get("allowCommands").and_then(|v| v.as_bool()).unwrap_or(false);
    let mut warnings = Vec::new();
    if offline && tunnel && !whitelist {
        warnings.push(
            "Offline Mode + Public Tunnel without Whitelist allows username spoofing. Enable Whitelist to restrict who can join."
                .to_string(),
        );
    }
    if offline && allow_cmds && !whitelist {
        warnings.push(
            "Auto-OP with Offline Mode and no Whitelist is risky on public links — only share the address with trusted friends."
                .to_string(),
        );
    }
    warnings
}

pub fn build_whitelist_json(usernames: &[String], host_username: &str) -> Value {
    let mut seen: std::collections::HashSet<String> = std::collections::HashSet::new();
    let mut entries: Vec<Value> = Vec::new();
    let all = std::iter::once(host_username.to_string()).chain(usernames.iter().cloned());
    for raw in all {
        let name = raw.trim();
        if !is_valid_mc_username(name) {
            continue;
        }
        if seen.insert(name.to_lowercase()) {
            entries.push(json!({
                "uuid": crate::accounts::offline_uuid(name),
                "name": name
            }));
        }
    }
    Value::Array(entries)
}

#[tauri::command]
pub async fn local_server_get_versions() -> Result<Vec<String>, String> {
    let resp = reqwest::get("https://piston-meta.mojang.com/mc/game/version_manifest_v2.json")
        .await
        .map_err(|e| e.to_string())?;
    let data: Value = resp.json().await.map_err(|e| e.to_string())?;
    let out = data
        .get("versions")
        .and_then(|v| v.as_array())
        .map(|arr| {
            let mut sorted: Vec<&Value> = arr.iter().collect();
            sorted.sort_by(|a, b| {
                let ta = a.get("releaseTime").and_then(|v| v.as_str()).unwrap_or("");
                let tb = b.get("releaseTime").and_then(|v| v.as_str()).unwrap_or("");
                tb.cmp(ta)
            });
            sorted
                .iter()
                .filter_map(|i| i.get("id").and_then(|s| s.as_str()).map(String::from))
                .collect::<Vec<String>>()
        })
        .unwrap_or_default();
    Ok(out)
}

#[tauri::command]
pub fn local_server_list_worlds() -> Vec<Value> {
    let worlds_dir = ServerManager::worlds_dir();
    let _ = fs::create_dir_all(&worlds_dir);
    let mut out = Vec::new();
    if let Ok(entries) = fs::read_dir(&worlds_dir) {
        for e in entries.flatten() {
            if !e.path().is_dir() {
                continue;
            }
            let meta = e.path().join(META_FILE);
            if let Ok(raw) = fs::read_to_string(&meta) {
                if let Ok(mut parsed) = serde_json::from_str::<Value>(&raw) {
                    let initialized = e.path().join("world").join("level.dat").exists();
                    if let Value::Object(map) = &mut parsed {
                        map.insert("initialized".into(), json!(initialized));
                    }
                    out.push(parsed);
                }
            }
        }
    }
    out
}

#[tauri::command]
pub fn local_server_save_world(config: Value) -> Result<Value, String> {
    let mut cfg = config;
    let name = cfg
        .get("name")
        .and_then(|v| v.as_str())
        .unwrap_or("SculkDock Co-Op World")
        .trim()
        .to_string();
    let raw_id = cfg.get("id").and_then(|v| v.as_str()).unwrap_or("");
    let id = if ServerManager::valid_world_id(raw_id) {
        raw_id.to_string()
    } else {
        ServerManager::sanitize_id(&name)
    };
    let dir = ServerManager::worlds_dir().join(&id);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let initialized = dir.join("world").join("level.dat").exists();
    if let Value::Object(map) = &mut cfg {
        map.insert("id".into(), json!(id));
        map.insert("initialized".into(), json!(initialized));
    }
    fs::write(dir.join(META_FILE), serde_json::to_string_pretty(&cfg).unwrap_or_default())
        .map_err(|e| e.to_string())?;
    Ok(cfg)
}

#[tauri::command]
pub fn local_server_delete_world(world_id: String) -> Result<bool, String> {
    if !ServerManager::valid_world_id(&world_id) {
        return Err("Invalid world identifier.".into());
    }
    let dir = ServerManager::worlds_dir().join(&world_id);
    if dir.exists() {
        fs::remove_dir_all(&dir).map_err(|e| e.to_string())?;
        return Ok(true);
    }
    Ok(false)
}

#[tauri::command]
pub fn local_server_open_world_folder(world_id: String) -> Result<bool, String> {
    if !ServerManager::valid_world_id(&world_id) {
        return Err("Invalid world identifier.".into());
    }
    let dir = ServerManager::worlds_dir().join(&world_id);
    let _ = fs::create_dir_all(&dir);
    open::that(&dir).map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
pub async fn local_server_get_state(mgr: State<'_, ServerManager>) -> Result<LocalServerState, String> {
    Ok(mgr.state.lock().await.clone())
}

#[tauri::command]
pub async fn local_server_send_command(
    mgr: State<'_, ServerManager>,
    cmd: String,
) -> Result<bool, String> {
    let Ok(clean) = sanitize_server_command(&cmd) else {
        return Ok(false);
    };
    if let Some(sin) = mgr.stdin.lock().await.as_mut() {
        sin.write_all(format!("{}\n", clean).as_bytes())
            .await
            .map_err(|e| e.to_string())?;
        sin.flush().await.map_err(|e| e.to_string())?;
        return Ok(true);
    }
    Ok(false)
}

#[tauri::command]
pub async fn local_server_manage_player(
    mgr: State<'_, ServerManager>,
    action: String,
    username: String,
) -> Result<bool, String> {
    let clean_user = username.trim();
    if !is_valid_mc_username(clean_user) {
        return Err("Enter a valid Minecraft username (3-16 letters, numbers, or _).".into());
    }
    let command = match action.trim().to_lowercase().as_str() {
        "whitelist-add" => format!("whitelist add {}", clean_user),
        "whitelist-remove" => format!("whitelist remove {}", clean_user),
        "kick" => format!("kick {}", clean_user),
        "ban" => format!("ban {}", clean_user),
        "pardon" => format!("pardon {}", clean_user),
        "op" => format!("op {}", clean_user),
        "deop" => format!("deop {}", clean_user),
        _ => return Err(format!("Unsupported player action: {}", action)),
    };
    if let Some(sin) = mgr.stdin.lock().await.as_mut() {
        sin.write_all(format!("{}\n", command).as_bytes())
            .await
            .map_err(|e| e.to_string())?;
        sin.flush().await.map_err(|e| e.to_string())?;
        return Ok(true);
    }
    Err("Server is not currently running.".into())
}

#[tauri::command]
pub async fn local_server_stop(
    app: AppHandle,
    mgr: State<'_, ServerManager>,
) -> Result<LocalServerState, String> {
    mgr.stop_internal(Some(&app)).await;
    Ok(mgr.state.lock().await.clone())
}

pub fn is_likely_client_only_mod(file_name: &str) -> bool {
    let low = file_name.to_lowercase();
    const CLIENT_ONLY_PATTERNS: &[&str] = &[
        "sodium",
        "iris",
        "oculus",
        "embeddium",
        "rubidium",
        "entityculling",
        "entity_culling",
        "immediatelyfast",
        "replaymod",
        "zoomify",
        "okzoomer",
        "ok-zoomer",
        "modmenu",
        "lambdynamiclights",
        "dynamiclights",
        "continuity",
        "indium",
        "cullleaves",
        "sound-physics",
        "presencefootsteps",
        "betterf3",
        "xaerominimap",
        "xaero_minimap",
        "firstperson",
        "eatinganimation",
        "blur",
        "waveycapes",
        "notenoughanimations",
        "chatanimation",
        "controllable",
        "controlify",
    ];
    CLIENT_ONLY_PATTERNS.iter().any(|pat| low.contains(pat))
}

async fn resolve_server_jar_download(
    server_type: &str,
    mc_version: &str,
) -> Result<(String, String, u64, PathBuf, Option<String>), String> {
    let client = reqwest::Client::builder()
        .user_agent("SculkDock-Rust/1.2.3 (https://github.com/saksham-kumar1621/sculkdock)")
        .build()
        .map_err(|e| e.to_string())?;

    if server_type == "paper" {
        let builds_url = format!(
            "https://fill.papermc.io/v3/projects/paper/versions/{}/builds",
            mc_version
        );
        let resp = client.get(&builds_url).send().await.map_err(|e| e.to_string())?;
        if !resp.status().is_success() {
            return Err(format!("PaperMC does not have builds for MC {}.", mc_version));
        }
        let builds: Vec<Value> = resp.json().await.map_err(|e| e.to_string())?;
        let latest = builds
            .iter()
            .find(|b| {
                b.get("channel")
                    .and_then(|c| c.as_str())
                    .map(|s| s.eq_ignore_ascii_case("STABLE"))
                    .unwrap_or(false)
            })
            .or_else(|| builds.first())
            .ok_or_else(|| format!("No Paper builds available for MC {}.", mc_version))?;
        let build_num = latest.get("id").and_then(|v| v.as_u64()).ok_or("Missing Paper build id")?;
        let srv_dl = latest
            .pointer("/downloads/server:default")
            .ok_or("Paper build missing server:default download")?;
        let dl_url = srv_dl
            .get("url")
            .and_then(|v| v.as_str())
            .ok_or("Paper build missing download URL")?
            .to_string();
        if !dl_url.starts_with("https://fill-data.papermc.io/") && !dl_url.starts_with("https://api.papermc.io/") {
            return Err(format!("Blocked unexpected PaperMC download URL: {}", dl_url));
        }
        let total_bytes = srv_dl.get("size").and_then(|v| v.as_u64()).unwrap_or(0);
        let expected_sha256 = srv_dl
            .pointer("/checksums/sha256")
            .and_then(|v| v.as_str())
            .map(|s| s.to_lowercase());
        let jar_path = ServerManager::cache_dir().join(format!("paper-{}-{}.jar", mc_version, build_num));
        return Ok((dl_url, String::new(), total_bytes, jar_path, expected_sha256));
    }

    if server_type == "fabric" {
        let loader_url = format!("https://meta.fabricmc.net/v2/versions/loader/{}", mc_version);
        let loaders: Vec<Value> = client
            .get(&loader_url)
            .send()
            .await
            .map_err(|e| e.to_string())?
            .json()
            .await
            .map_err(|e| e.to_string())?;
        let loader_ver = loaders
            .iter()
            .find(|i| i.pointer("/loader/stable").and_then(|v| v.as_bool()) == Some(true))
            .or_else(|| loaders.first())
            .and_then(|i| i.pointer("/loader/version").and_then(|v| v.as_str()))
            .ok_or_else(|| format!("No Fabric loader builds found for MC {}.", mc_version))?
            .to_string();
        let installers: Vec<Value> = client
            .get("https://meta.fabricmc.net/v2/versions/installer")
            .send()
            .await
            .map_err(|e| e.to_string())?
            .json()
            .await
            .map_err(|e| e.to_string())?;
        let installer_ver = installers
            .iter()
            .find(|i| i.get("stable").and_then(|v| v.as_bool()) == Some(true))
            .or_else(|| installers.first())
            .and_then(|i| i.get("version").and_then(|v| v.as_str()))
            .ok_or("No Fabric installer version found.")?
            .to_string();
        let dl_url = format!(
            "https://meta.fabricmc.net/v2/versions/loader/{}/{}/{}/server/jar",
            mc_version, loader_ver, installer_ver
        );
        let jar_path = ServerManager::cache_dir().join(format!(
            "fabric-server-{}-{}.jar",
            mc_version, loader_ver
        ));
        return Ok((dl_url, String::new(), 0, jar_path, None));
    }

    // Default: Official Mojang Vanilla server.jar
    let manifest: Value = client
        .get("https://piston-meta.mojang.com/mc/game/version_manifest_v2.json")
        .send()
        .await
        .map_err(|e| e.to_string())?
        .json()
        .await
        .map_err(|e| e.to_string())?;
    let meta_url = manifest
        .get("versions")
        .and_then(|v| v.as_array())
        .and_then(|arr| arr.iter().find(|i| i.get("id").and_then(|s| s.as_str()) == Some(mc_version)))
        .and_then(|i| i.get("url").and_then(|s| s.as_str()))
        .ok_or_else(|| format!("MC version {} not found in Mojang manifest.", mc_version))?
        .to_string();
    let meta: Value = client
        .get(&meta_url)
        .send()
        .await
        .map_err(|e| e.to_string())?
        .json()
        .await
        .map_err(|e| e.to_string())?;
    let dl = meta
        .pointer("/downloads/server")
        .ok_or("No server.jar download found for this version.")?;
    let dl_url = dl
        .get("url")
        .and_then(|v| v.as_str())
        .ok_or("Missing server.jar URL")?
        .to_string();
    if !is_allowed_server_jar_url(&dl_url) {
        return Err(format!("Blocked untrusted server.jar host: {}", dl_url));
    }
    let expected_sha1 = dl.get("sha1").and_then(|v| v.as_str()).unwrap_or("").to_lowercase();
    let total_bytes = dl.get("size").and_then(|v| v.as_u64()).unwrap_or(0);
    let jar_path = ServerManager::cache_dir().join(format!("server-{}.jar", mc_version));
    Ok((dl_url, expected_sha1, total_bytes, jar_path, None))
}

#[tauri::command]
pub async fn local_server_start_world(
    app: AppHandle,
    mgr: State<'_, ServerManager>,
    config: Value,
) -> Result<Value, String> {
    let eula = config.get("eulaAccepted").and_then(|v| v.as_bool()).unwrap_or(false);
    if !eula {
        return Err("Accept the Mojang EULA before starting the local server.".into());
    }
    let saved = local_server_save_world(config)?;
    mgr.stop_internal(Some(&app)).await;

    let world_id = saved.get("id").and_then(|v| v.as_str()).unwrap().to_string();
    let world_name = saved.get("name").and_then(|v| v.as_str()).unwrap_or("World").to_string();
    let mc_version = saved.get("mcVersion").and_then(|v| v.as_str()).unwrap_or("26.3").to_string();
    let port = saved.get("port").and_then(|v| v.as_u64()).unwrap_or(7979) as u16;
    let ram_gb = saved.get("ramGB").and_then(|v| v.as_u64()).unwrap_or(2).clamp(1, 12);
    let offline = saved.get("offlineMode").and_then(|v| v.as_bool()).unwrap_or(true);
    let max_players = saved.get("maxPlayers").and_then(|v| v.as_u64()).unwrap_or(8) as u32;
    let allow_commands = saved.get("allowCommands").and_then(|v| v.as_bool()).unwrap_or(true);
    let host_user = saved.get("hostUsername").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let bonus_chest = saved.get("bonusChest").and_then(|v| v.as_bool()).unwrap_or(false);

    let world_dir = ServerManager::worlds_dir().join(&world_id);
    let is_first_boot = !world_dir.join("world").join("level.dat").exists();
    let _ = fs::create_dir_all(ServerManager::cache_dir());

    let raw_server_type = saved
        .get("serverType")
        .and_then(|v| v.as_str())
        .unwrap_or("vanilla")
        .to_lowercase();
    let server_type = match raw_server_type.as_str() {
        "fabric" | "paper" => raw_server_type.as_str(),
        _ => "vanilla",
    };
    let source_mods_dir = saved
        .get("sourceModsDir")
        .and_then(|v| v.as_str())
        .map(String::from);

    {
        let mut st = mgr.state.lock().await;
        st.status = "downloading".into();
        st.active_world_id = Some(world_id.clone());
        st.active_world_name = Some(world_name.clone());
        st.mc_version = Some(mc_version.clone());
        st.port = Some(port);
        st.offline_mode = offline;
        st.max_players = max_players;
        st.download_progress = Some(0);
        st.error = None;
        st.logs = vec![format!(
            "Preparing \"{}\" ({}, MC {}, port {})...",
            world_name,
            server_type.to_uppercase(),
            mc_version,
            port
        )];
    }
    mgr.emit_state(&app).await;

    // Resolve & download verified server.jar (Vanilla / Fabric / Paper)
    let (dl_url, expected_sha1, total_bytes, jar_path, expected_sha256) =
        resolve_server_jar_download(server_type, &mc_version).await?;
    let need_dl = if !jar_path.exists() {
        true
    } else if !expected_sha1.is_empty() {
        sha1_file(&jar_path).as_deref() != Some(expected_sha1.as_str())
    } else if let Some(exp256) = expected_sha256.as_deref() {
        use sha2::{Digest as _, Sha256};
        fs::read(&jar_path)
            .ok()
            .map(|b| {
                let mut h = Sha256::new();
                h.update(&b);
                hex::encode(h.finalize()) == exp256
            })
            .unwrap_or(false)
            == false
    } else {
        false
    };

    if need_dl {
        let resp = reqwest::get(&dl_url).await.map_err(|e| e.to_string())?;
        if !resp.status().is_success() {
            return Err(format!("Failed downloading {} server.jar (HTTP {}).", server_type, resp.status()));
        }
        let mut stream = resp.bytes_stream();
        let tmp = jar_path.with_extension("jar.tmp");
        let mut file = tokio::fs::File::create(&tmp).await.map_err(|e| e.to_string())?;
        let mut hasher = Sha1::new();
        use sha2::Sha256;
        let mut hasher256 = Sha256::new();
        let mut got: u64 = 0;
        let mut last_pct: u32 = 0;
        while let Some(chunk) = stream.next().await {
            let bytes = chunk.map_err(|e| e.to_string())?;
            hasher.update(&bytes);
            hasher256.update(&bytes);
            file.write_all(&bytes).await.map_err(|e| e.to_string())?;
            got += bytes.len() as u64;
            if total_bytes > 0 {
                let pct = ((got * 100) / total_bytes).min(100) as u32;
                if pct >= last_pct + 5 || pct == 100 {
                    last_pct = pct;
                    mgr.state.lock().await.download_progress = Some(pct);
                    mgr.emit_state(&app).await;
                }
            }
        }
        file.flush().await.map_err(|e| e.to_string())?;
        drop(file);
        let actual_sha1 = hex::encode(hasher.finalize());
        if !expected_sha1.is_empty() && actual_sha1 != expected_sha1 {
            let _ = fs::remove_file(&tmp);
            return Err("SHA-1 verification failed for downloaded server.jar.".into());
        }
        if let Some(exp256) = expected_sha256.as_deref() {
            let actual_sha256 = hex::encode(hasher256.finalize());
            if actual_sha256 != exp256 {
                let _ = fs::remove_file(&tmp);
                return Err("SHA-256 verification failed for downloaded Paper server.jar.".into());
            }
        }
        fs::rename(&tmp, &jar_path).map_err(|e| e.to_string())?;
    }

    // Fabric modded hosting: sync server mods automatically while skipping client-only jars!
    if server_type == "fabric" {
        if let Some(src_dir_str) = source_mods_dir.as_deref().filter(|s| !s.trim().is_empty()) {
            let src_mods = PathBuf::from(src_dir_str);
            let dst_mods = world_dir.join("mods");
            let _ = fs::remove_dir_all(&dst_mods);
            let _ = fs::create_dir_all(&dst_mods);
            let mut copied = 0u32;
            let mut skipped_client = 0u32;
            if let Ok(rd) = fs::read_dir(&src_mods) {
                for e in rd.flatten() {
                    let p = e.path();
                    let fname = e.file_name().to_string_lossy().to_string();
                    if !p.is_file() || !fname.to_lowercase().ends_with(".jar") {
                        continue;
                    }
                    if is_likely_client_only_mod(&fname) {
                        skipped_client += 1;
                        continue;
                    }
                    if fs::copy(&p, dst_mods.join(&fname)).is_ok() {
                        copied += 1;
                    }
                }
            }
            mgr.state.lock().await.logs.push(format!(
                "Fabric server mods synced: {} server-compatible jar(s) copied, {} client-only jar(s) skipped.",
                copied, skipped_client
            ));
            mgr.emit_state(&app).await;
        }
    }

    // Automatic pre-start World Backup for already-initialized worlds
    if !is_first_boot {
        if let Some(bk) = crate::world_backups::backup_server_world_before_start(
            &world_id,
            &world_name,
            &world_dir.join("world"),
        ) {
            let label = bk.get("label").and_then(|v| v.as_str()).unwrap_or("backup");
            mgr.state
                .lock()
                .await
                .logs
                .push(format!("Created safety world backup: {}", label));
            mgr.emit_state(&app).await;
        }
    }

    // Write hardened eula.txt & server.properties (sanitized values, RCON/Query disabled, 127.0.0.1 loopback!)
    fs::write(world_dir.join("eula.txt"), "eula=true\n").map_err(|e| e.to_string())?;
    let raw_gm = saved.get("gameMode").and_then(|v| v.as_str()).unwrap_or("survival");
    let gamemode = match raw_gm {
        "creative" | "adventure" | "spectator" => raw_gm,
        _ => "survival",
    };
    let raw_diff = saved.get("difficulty").and_then(|v| v.as_str()).unwrap_or("normal");
    let difficulty = match raw_diff {
        "peaceful" | "easy" | "hard" => raw_diff,
        _ => "normal",
    };
    let raw_wt = saved.get("worldType").and_then(|v| v.as_str()).unwrap_or("minecraft:normal");
    let world_type = match raw_wt {
        "minecraft:flat"
        | "minecraft:large_biomes"
        | "minecraft:amplified"
        | "minecraft:single_biome_surface" => raw_wt,
        _ => "minecraft:normal",
    };
    let safe_port = port.clamp(1024, 65535);
    let seed = sanitize_prop_value(saved.get("seed").and_then(|v| v.as_str()).unwrap_or(""), 64);
    let structures = saved.get("generateStructures").and_then(|v| v.as_bool()).unwrap_or(true);
    let hardcore = saved.get("hardcore").and_then(|v| v.as_bool()).unwrap_or(false);
    let pvp = saved.get("pvp").and_then(|v| v.as_bool()).unwrap_or(true);
    let view_dist = saved.get("viewDistance").and_then(|v| v.as_u64()).unwrap_or(10).clamp(2, 32);
    let sim_dist = saved.get("simulationDistance").and_then(|v| v.as_u64()).unwrap_or(8).clamp(2, 32);
    let motd = sanitize_prop_value(
        saved
            .get("motd")
            .and_then(|v| v.as_str())
            .unwrap_or("SculkDock Offline Co-Op Server"),
        59,
    );
    let whitelist = saved.get("whitelistEnabled").and_then(|v| v.as_bool()).unwrap_or(false);
    let whitelist_players: Vec<String> = saved
        .get("whitelistPlayers")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|v| v.as_str().map(String::from))
                .collect()
        })
        .unwrap_or_default();

    let props = format!(
        "level-name=world\ngamemode={}\nhardcore={}\ndifficulty={}\nenable-command-block={}\nlevel-type={}\nlevel-seed={}\ngenerate-structures={}\nonline-mode={}\nenforce-secure-profile={}\nserver-port={}\nserver-ip=127.0.0.1\nenable-rcon=false\nenable-query=false\nenable-status=true\nspawn-protection=0\npvp={}\nmax-players={}\nview-distance={}\nsimulation-distance={}\nwhite-list={}\nenforce-whitelist={}\nmotd={}\n",
        gamemode, hardcore, difficulty, allow_commands, world_type, seed, structures, !offline, !offline, safe_port, pvp, max_players.clamp(1, 100), view_dist, sim_dist, whitelist, whitelist, motd
    );
    fs::write(world_dir.join("server.properties"), props).map_err(|e| e.to_string())?;

    // Write verified whitelist.json when enabled (auto-includes valid host username)
    if whitelist {
        let wl = build_whitelist_json(&whitelist_players, &host_user);
        fs::write(
            world_dir.join("whitelist.json"),
            serde_json::to_string_pretty(&wl).unwrap_or_else(|_| "[]".into()),
        )
        .map_err(|e| e.to_string())?;
    }

    let security_warnings = evaluate_security_posture(&saved);
    if !security_warnings.is_empty() {
        let mut st = mgr.state.lock().await;
        for w in &security_warnings {
            st.logs.push(format!("[SECURITY] {}", w));
        }
    }

    // Preflight TCP port conflict check on loopback before launching server.jar
    if std::net::TcpListener::bind(("127.0.0.1", safe_port)).is_err() {
        return Err(format!(
            "Port {} is already in use on this computer. Stop the other server or pick a different port in Server settings.",
            safe_port
        ));
    }

    // Version-aware Java runtime selection (falls back to PATH "java" if none detected)
    let required_java = if mc_version.starts_with("26.") || mc_version.starts_with("25.") {
        25
    } else if mc_version.starts_with("1.16")
        || mc_version.starts_with("1.12")
        || mc_version.starts_with("1.8")
        || mc_version.starts_with("1.7")
    {
        8
    } else if mc_version.starts_with("1.17")
        || mc_version.starts_with("1.18")
        || mc_version.starts_with("1.19")
        || mc_version.starts_with("1.20.1")
        || mc_version.starts_with("1.20.4")
    {
        17
    } else {
        21
    };
    let java_bin = crate::game_launcher::resolve_java_exe_for_version(&world_dir, required_java, None)
        .unwrap_or_else(|_| "java".to_string());

    // Low-RAM JVM flags: SerialGC for <=2GB servers, compact G1GC for 3GB+
    let max_mb = ram_gb * 1024;
    let min_mb = max_mb.min(256);
    let mut cmd = Command::new(&java_bin);
    cmd.current_dir(&world_dir)
        .arg(format!("-Xms{}M", min_mb))
        .arg(format!("-Xmx{}M", max_mb));
    if ram_gb <= 2 {
        cmd.arg("-XX:+UseSerialGC").arg("-XX:+CompactStrings");
    } else {
        cmd.arg("-XX:+UseG1GC")
            .arg("-XX:G1HeapRegionSize=8M")
            .arg("-XX:G1ReservePercent=10")
            .arg("-XX:MaxGCPauseMillis=100")
            .arg("-XX:+CompactStrings");
    }
    cmd.arg("-jar")
        .arg(&jar_path)
        .arg("--nogui")
        .arg("--port")
        .arg(port.to_string());
    if is_first_boot && bonus_chest {
        cmd.arg("--bonusChest");
    }

    #[cfg(windows)]
    {
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let mut child = cmd
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Failed starting Java server: {}. Make sure Java is installed.", e))?;

    let stdout = child.stdout.take();
    let child_stdin = child.stdin.take();
    *mgr.stdin.lock().await = child_stdin;
    *mgr.child.lock().await = Some(child);

    {
        let mut st = mgr.state.lock().await;
        st.status = "starting".into();
        st.download_progress = None;
        st.logs.push(format!("Launching server.jar with -Xmx{}G (Rust supervisor)...", ram_gb));
    }
    mgr.emit_state(&app).await;

    let state_arc = mgr.state.clone();
    let stdin_arc = mgr.stdin.clone();
    let app_clone = app.clone();
    let host_clone = host_user.clone();
    if let Some(out) = stdout {
        tokio::spawn(async move {
            let mut reader = BufReader::new(out).lines();
            while let Ok(Some(line)) = reader.next_line().await {
                let mut emit_now = false;
                {
                    let mut st = state_arc.lock().await;
                    st.logs.push(line.clone());
                    if st.logs.len() > 120 {
                        let extra = st.logs.len() - 120;
                        st.logs.drain(0..extra);
                    }
                    if line.contains("Done (") && st.status != "online" {
                        st.status = "online".into();
                        emit_now = true;
                        if allow_commands && is_valid_mc_username(&host_clone) {
                            if let Some(sin) = stdin_arc.lock().await.as_mut() {
                                let _ = sin.write_all(format!("op {}\n", host_clone.trim()).as_bytes()).await;
                                let _ = sin.flush().await;
                            }
                        }
                    } else if line.contains("joined the game") {
                        st.players_online += 1;
                        emit_now = true;
                        // Case-insensitive auto-op for offline UUIDs (strict username check!)
                        if allow_commands && is_valid_mc_username(&host_clone) {
                            if let Some(part) = line.split("joined the game").next() {
                                if let Some(joined) = part.split_whitespace().last() {
                                    if is_valid_mc_username(joined) && joined.eq_ignore_ascii_case(&host_clone) {
                                        if let Some(sin) = stdin_arc.lock().await.as_mut() {
                                            let _ = sin.write_all(format!("op {}\n", joined).as_bytes()).await;
                                            let _ = sin.flush().await;
                                        }
                                    }
                                }
                            }
                        }
                    } else if line.contains("left the game") {
                        st.players_online = st.players_online.saturating_sub(1);
                        emit_now = true;
                    }
                }
                let snap = state_arc.lock().await.clone();
                let _ = app_clone.emit("localServer:state", snap);
                let _ = emit_now;
            }
        });
    }

    Ok(json!({
        "serverState": mgr.state.lock().await.clone(),
        "tunnelState": null,
        "securityWarnings": security_warnings
    }))
}
