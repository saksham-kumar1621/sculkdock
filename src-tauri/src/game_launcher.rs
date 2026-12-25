use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha1::{Digest, Sha1};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tauri::{AppHandle, Emitter, State};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::process::{Child, Command};
use tokio::sync::{Mutex, Semaphore};

const MOJANG_MANIFEST_URL: &str = "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";

const TRUSTED_DOWNLOAD_HOSTS: &[&str] = &[
    "piston-meta.mojang.com",
    "piston-data.mojang.com",
    "launchermeta.mojang.com",
    "launcher.mojang.com",
    "libraries.minecraft.net",
    "resources.download.minecraft.net",
    "meta.fabricmc.net",
    "maven.fabricmc.net",
    "meta.quiltmc.org",
    "maven.quiltmc.org",
    "maven.neoforged.net",
    "files.minecraftforge.net",
    "maven.minecraftforge.net",
    "repo1.maven.org",
];

pub(crate) fn is_trusted_launcher_url(raw_url: &str) -> bool {
    let Ok(parsed) = reqwest::Url::parse(raw_url) else {
        return false;
    };
    if parsed.scheme() != "https" {
        return false;
    }
    let Some(host) = parsed.host_str().map(|h| h.to_lowercase()) else {
        return false;
    };
    TRUSTED_DOWNLOAD_HOSTS
        .iter()
        .any(|h| host == *h || host.ends_with(&format!(".{}", h)))
}

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LauncherProgressState {
    pub phase: String,
    pub message: String,
    pub completed_files: u32,
    pub total_files: u32,
    pub percentage: u32,
    pub version_id: Option<String>,
    pub instance_root: Option<String>,
    pub pid: Option<u32>,
    pub last_exit_code: Option<i32>,
    pub error: Option<String>,
}

impl Default for LauncherProgressState {
    fn default() -> Self {
        Self {
            phase: "idle".into(),
            message: "Ready to launch Minecraft".into(),
            completed_files: 0,
            total_files: 0,
            percentage: 0,
            version_id: None,
            instance_root: None,
            pid: None,
            last_exit_code: None,
            error: None,
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QuickPlayServer {
    pub host: String,
    pub port: u16,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LaunchGameRequest {
    pub instance_root: String,
    pub version_id: String,
    pub flavor: Option<String>,
    #[serde(rename = "ramAllocationMB")]
    pub ram_allocation_mb: Option<u64>,
    pub custom_java_path: Option<String>,
    pub quick_play_server: Option<QuickPlayServer>,
}

#[derive(Debug, Clone)]
struct DownloadTask {
    url: String,
    dest_path: PathBuf,
    sha1: Option<String>,
    expected_size: Option<u64>,
    rel_path: Option<PathBuf>,
}

pub struct GameLauncherManager {
    pub state: Arc<Mutex<LauncherProgressState>>,
    pub logs: Arc<Mutex<Vec<String>>>,
    pub child: Arc<Mutex<Option<Child>>>,
    pub cancel_flag: Arc<AtomicBool>,
}

impl GameLauncherManager {
    pub fn new() -> Self {
        Self {
            state: Arc::new(Mutex::new(LauncherProgressState::default())),
            logs: Arc::new(Mutex::new(Vec::new())),
            child: Arc::new(Mutex::new(None)),
            cancel_flag: Arc::new(AtomicBool::new(false)),
        }
    }

    async fn emit_log_inner(logs: &Arc<Mutex<Vec<String>>>, app: &AppHandle, line: impl Into<String>) {
        let clean = line.into().trim_end_matches('\r').to_string();
        if clean.is_empty() {
            return;
        }
        {
            let mut buf = logs.lock().await;
            buf.push(clean.clone());
            if buf.len() > 400 {
                let extra = buf.len() - 400;
                buf.drain(0..extra);
            }
        }
        let _ = app.emit("launcher:log", clean);
    }

    async fn emit_progress_inner(
        state: &Arc<Mutex<LauncherProgressState>>,
        app: &AppHandle,
        patch_fn: impl FnOnce(&mut LauncherProgressState),
    ) -> LauncherProgressState {
        let snap = {
            let mut st = state.lock().await;
            patch_fn(&mut st);
            st.clone()
        };
        let _ = app.emit("launcher:progress", snap.clone());
        snap
    }
}

fn sha1_matches(path: &Path, expected_sha1: Option<&str>, expected_size: Option<u64>) -> bool {
    let Ok(meta) = fs::metadata(path) else {
        return false;
    };
    if !meta.is_file() {
        return false;
    }
    if let Some(sz) = expected_size {
        if meta.len() != sz {
            return false;
        }
    }
    let Some(exp) = expected_sha1.filter(|s| !s.is_empty()) else {
        return meta.len() > 0;
    };
    let Ok(mut file) = fs::File::open(path) else {
        return false;
    };
    let mut hasher = Sha1::new();
    let mut buf = [0u8; 32768];
    loop {
        match file.read(&mut buf) {
            Ok(0) => break,
            Ok(n) => hasher.update(&buf[..n]),
            Err(_) => return false,
        }
    }
    hex::encode(hasher.finalize()).eq_ignore_ascii_case(exp)
}

pub(crate) fn maven_to_rel_path(coord: &str) -> Option<String> {
    let mut ext_split = coord.split('@');
    let main_part = ext_split.next()?;
    let ext = ext_split.next().unwrap_or("jar");
    let parts: Vec<&str> = main_part.split(':').collect();
    if parts.len() < 3 {
        return None;
    }
    let group = parts[0].replace('.', "/");
    let artifact = parts[1];
    let version = parts[2];
    let classifier = if parts.len() >= 4 && !parts[3].is_empty() {
        format!("-{}", parts[3])
    } else {
        String::new()
    };
    Some(format!(
        "{}/{}/{}/{}-{}{}.{}",
        group, artifact, version, artifact, version, classifier, ext
    ))
}

pub(crate) fn is_mojang_rule_allowed(rules: Option<&Vec<Value>>) -> bool {
    let Some(rules) = rules else {
        return true;
    };
    if rules.is_empty() {
        return true;
    }
    let mut allowed = false;
    for rule in rules {
        let mut matches = true;
        if let Some(os_obj) = rule.get("os").and_then(|v| v.as_object()) {
            if let Some(name) = os_obj.get("name").and_then(|v| v.as_str()) {
                if !name.eq_ignore_ascii_case("windows") {
                    matches = false;
                }
            }
            if let Some(arch) = os_obj.get("arch").and_then(|v| v.as_str()) {
                let a = arch.to_lowercase();
                if a != "x64" && a != "amd64" && a != "x86_64" {
                    matches = false;
                }
            }
        }
        // Skip feature-gated demo/resolution/quickplay rules
        if rule.get("features").is_some() {
            matches = false;
        }
        if matches {
            allowed = rule.get("action").and_then(|v| v.as_str()) == Some("allow");
        }
    }
    allowed
}

fn shared_resource_roots(instance_root: &Path) -> Vec<PathBuf> {
    let app_data = std::env::var("APPDATA").unwrap_or_else(|_| {
        let home = std::env::var("USERPROFILE").unwrap_or_else(|_| ".".into());
        format!("{}\\AppData\\Roaming", home)
    });
    let app_data_path = PathBuf::from(app_data);
    let mut candidates = vec![instance_root.to_path_buf()];
    if let Some(parent) = instance_root.parent() {
        candidates.push(parent.to_path_buf());
    }
    candidates.push(app_data_path.join(".tlauncher").join("legacy").join("Minecraft"));
    candidates.push(
        app_data_path
            .join(".tlauncher")
            .join("legacy")
            .join("Minecraft")
            .join("game"),
    );
    candidates.push(app_data_path.join(".minecraft"));
    candidates.push(app_data_path.join("ModrinthApp").join("meta"));

    let mut seen = HashSet::new();
    let mut out = Vec::new();
    for c in candidates {
        let key = c.to_string_lossy().to_lowercase();
        if seen.insert(key) && c.exists() {
            out.push(c);
        }
    }
    out
}

fn try_reuse_cached(task: &DownloadTask, shared_roots: &[PathBuf]) -> bool {
    let Some(rel) = &task.rel_path else {
        return false;
    };
    let dest_lower = task.dest_path.to_string_lossy().to_lowercase();
    for root in shared_roots {
        let src = root.join(rel);
        if src.to_string_lossy().to_lowercase() == dest_lower {
            continue;
        }
        if sha1_matches(&src, task.sha1.as_deref(), task.expected_size) {
            if let Some(parent) = task.dest_path.parent() {
                let _ = fs::create_dir_all(parent);
            }
            if fs::copy(&src, &task.dest_path).is_ok() {
                return true;
            }
        }
    }
    false
}

async fn download_one(
    client: &reqwest::Client,
    task: &DownloadTask,
    shared_roots: &[PathBuf],
    cancel: &AtomicBool,
) -> Result<(), String> {
    if cancel.load(Ordering::Relaxed) {
        return Err("Launch cancelled by user.".into());
    }
    if sha1_matches(&task.dest_path, task.sha1.as_deref(), task.expected_size) {
        return Ok(());
    }
    if try_reuse_cached(task, shared_roots) {
        return Ok(());
    }
    if !is_trusted_launcher_url(&task.url) {
        return Err(format!("Blocked untrusted launcher download URL: {}", task.url));
    }
    let mut last_err = String::new();
    for attempt in 0..3u32 {
        if cancel.load(Ordering::Relaxed) {
            return Err("Launch cancelled by user.".into());
        }
        if attempt > 0 {
            let delay_ms = 400 * (1u64 << attempt);
            tokio::time::sleep(std::time::Duration::from_millis(delay_ms)).await;
        }
        let resp = match client.get(&task.url).send().await {
            Ok(r) => r,
            Err(e) => {
                last_err = format!("Network error downloading {}: {}", task.url, e);
                continue;
            }
        };
        if !resp.status().is_success() {
            last_err = format!("HTTP {} downloading {}", resp.status(), task.url);
            if resp.status().is_client_error() && resp.status().as_u16() != 429 {
                return Err(last_err);
            }
            continue;
        }
        if let Some(parent) = task.dest_path.parent() {
            tokio::fs::create_dir_all(parent)
                .await
                .map_err(|e| e.to_string())?;
        }
        let tmp = task.dest_path.with_extension("sd_tmp");
        let mut file = tokio::fs::File::create(&tmp)
            .await
            .map_err(|e| e.to_string())?;
        let mut stream = resp.bytes_stream();
        let mut hasher = Sha1::new();
        let mut stream_failed = false;
        while let Some(chunk) = stream.next().await {
            if cancel.load(Ordering::Relaxed) {
                let _ = tokio::fs::remove_file(&tmp).await;
                return Err("Launch cancelled by user.".into());
            }
            let bytes = match chunk {
                Ok(b) => b,
                Err(e) => {
                    last_err = format!("Stream interrupted for {}: {}", task.url, e);
                    stream_failed = true;
                    break;
                }
            };
            hasher.update(&bytes);
            if let Err(e) = file.write_all(&bytes).await {
                let _ = tokio::fs::remove_file(&tmp).await;
                return Err(e.to_string());
            }
        }
        if stream_failed {
            let _ = tokio::fs::remove_file(&tmp).await;
            continue;
        }
        file.flush().await.map_err(|e| e.to_string())?;
        drop(file);

        if let Some(exp) = task.sha1.as_deref().filter(|s| !s.is_empty()) {
            let actual = hex::encode(hasher.finalize());
            if !actual.eq_ignore_ascii_case(exp) {
                let _ = tokio::fs::remove_file(&tmp).await;
                last_err = format!("SHA-1 mismatch for {:?}", task.dest_path.file_name());
                continue;
            }
        }
        tokio::fs::rename(&tmp, &task.dest_path)
            .await
            .map_err(|e| e.to_string())?;
        return Ok(());
    }
    Err(if last_err.is_empty() {
        format!("Download failed after 3 attempts: {}", task.url)
    } else {
        last_err
    })
}

async fn run_download_pool(
    client: &reqwest::Client,
    tasks: Vec<DownloadTask>,
    shared_roots: &[PathBuf],
    concurrency: usize,
    phase: &str,
    label: &str,
    state: &Arc<Mutex<LauncherProgressState>>,
    app: &AppHandle,
    cancel: &Arc<AtomicBool>,
) -> Result<(), String> {
    if tasks.is_empty() {
        return Ok(());
    }
    let total = tasks.len() as u32;
    let completed = Arc::new(std::sync::atomic::AtomicU32::new(0));
    let sem = Arc::new(Semaphore::new(concurrency.max(1)));
    let roots = Arc::new(shared_roots.to_vec());
    let mut handles = Vec::with_capacity(tasks.len());

    let p_start = if phase == "downloading_libs" { 10 } else { 52 };
    let p_span = if phase == "downloading_libs" { 38 } else { 38 };

    GameLauncherManager::emit_progress_inner(state, app, |st| {
        st.phase = phase.into();
        st.message = format!("{} (0/{})", label, total);
        st.completed_files = 0;
        st.total_files = total;
        st.percentage = p_start;
    })
    .await;

    for task in tasks {
        let permit = sem.clone().acquire_owned().await.map_err(|e| e.to_string())?;
        if cancel.load(Ordering::Relaxed) {
            return Err("Launch cancelled by user.".into());
        }
        let cl = client.clone();
        let rt = roots.clone();
        let cf = cancel.clone();
        let comp = completed.clone();
        let st_arc = state.clone();
        let app_c = app.clone();
        let ph = phase.to_string();
        let lb = label.to_string();

        handles.push(tokio::spawn(async move {
            let _permit = permit;
            let res = download_one(&cl, &task, &rt, &cf).await;
            let done = comp.fetch_add(1, Ordering::Relaxed) + 1;
            if done == total || done % 15 == 0 {
                let pct = p_start + ((done * p_span) / total);
                let _ = GameLauncherManager::emit_progress_inner(&st_arc, &app_c, |st| {
                    st.phase = ph.clone();
                    st.message = format!("{} ({}/{})", lb, done, total);
                    st.completed_files = done;
                    st.total_files = total;
                    st.percentage = pct.min(90);
                })
                .await;
            }
            res
        }));
    }

    let mut first_err: Option<String> = None;
    for h in handles {
        match h.await {
            Ok(Ok(())) => {}
            Ok(Err(e)) => {
                if first_err.is_none() {
                    first_err = Some(e);
                }
            }
            Err(e) => {
                if first_err.is_none() {
                    first_err = Some(e.to_string());
                }
            }
        }
    }
    if let Some(err) = first_err {
        return Err(err);
    }
    Ok(())
}

async fn load_version_json(
    client: &reqwest::Client,
    versions_dir: &Path,
    version_id: &str,
    shared_roots: &[PathBuf],
    manifest_cache: &mut Option<Value>,
) -> Result<Value, String> {
    let local_json = versions_dir.join(version_id).join(format!("{}.json", version_id));
    if local_json.exists() {
        let raw = fs::read_to_string(&local_json).map_err(|e| e.to_string())?;
        return serde_json::from_str::<Value>(&raw).map_err(|e| e.to_string());
    }

    // Check shared roots (e.g. Legacy Launcher / .minecraft)
    let rel = PathBuf::from("versions")
        .join(version_id)
        .join(format!("{}.json", version_id));
    for root in shared_roots {
        let cand = root.join(&rel);
        if cand.exists() {
            if let Some(parent) = local_json.parent() {
                let _ = fs::create_dir_all(parent);
            }
            let _ = fs::copy(&cand, &local_json);
            let raw = fs::read_to_string(&cand).map_err(|e| e.to_string())?;
            return serde_json::from_str::<Value>(&raw).map_err(|e| e.to_string());
        }
    }

    // Fetch from official Mojang manifest
    if manifest_cache.is_none() {
        let resp = client
            .get(MOJANG_MANIFEST_URL)
            .send()
            .await
            .map_err(|e| e.to_string())?;
        let data: Value = resp.json().await.map_err(|e| e.to_string())?;
        *manifest_cache = Some(data);
    }
    let meta_url = manifest_cache
        .as_ref()
        .and_then(|m| m.get("versions"))
        .and_then(|v| v.as_array())
        .and_then(|arr| {
            arr.iter()
                .find(|i| i.get("id").and_then(|s| s.as_str()) == Some(version_id))
        })
        .and_then(|i| i.get("url").and_then(|s| s.as_str()))
        .ok_or_else(|| format!("Version '{}' not found locally or in Mojang manifest.", version_id))?
        .to_string();

    let resp = client.get(&meta_url).send().await.map_err(|e| e.to_string())?;
    let json_val: Value = resp.json().await.map_err(|e| e.to_string())?;
    if let Some(parent) = local_json.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let _ = fs::write(
        &local_json,
        serde_json::to_string_pretty(&json_val).unwrap_or_default(),
    );
    Ok(json_val)
}

fn merge_version_chain(chain_root_first: &[Value]) -> Result<Value, String> {
    if chain_root_first.is_empty() {
        return Err("Empty version JSON chain.".into());
    }
    let mut merged = chain_root_first[0].clone();
    let mut combined_libs: Vec<Value> = Vec::new();
    let mut combined_game_args: Vec<Value> = Vec::new();
    let mut combined_jvm_args: Vec<Value> = Vec::new();

    // Child libs override parent libs, so collect reverse for priority
    for node in chain_root_first.iter().rev() {
        if let Some(libs) = node.get("libraries").and_then(|v| v.as_array()) {
            combined_libs.extend(libs.iter().cloned());
        }
    }
    for (i, node) in chain_root_first.iter().enumerate() {
        if let Some(g) = node.pointer("/arguments/game").and_then(|v| v.as_array()) {
            combined_game_args.extend(g.iter().cloned());
        }
        if let Some(j) = node.pointer("/arguments/jvm").and_then(|v| v.as_array()) {
            combined_jvm_args.extend(j.iter().cloned());
        }
        if i > 0 {
            if let (Some(base_obj), Some(child_obj)) = (merged.as_object_mut(), node.as_object()) {
                for (k, v) in child_obj {
                    if k != "libraries" && k != "arguments" {
                        base_obj.insert(k.clone(), v.clone());
                    }
                }
            }
        }
    }

    // Deduplicate libraries respecting Windows x64 rules
    let mut seen: HashSet<String> = HashSet::new();
    let mut deduped_libs: Vec<Value> = Vec::new();
    for lib in combined_libs {
        let rules = lib.get("rules").and_then(|v| v.as_array());
        if !is_mojang_rule_allowed(rules) {
            continue;
        }
        let name = lib.get("name").and_then(|v| v.as_str()).unwrap_or("");
        let parts: Vec<&str> = name.split(':').collect();
        let key = if parts.len() >= 4 {
            format!("{}:{}:{}", parts[0], parts[1], parts[3])
        } else if parts.len() >= 2 {
            format!("{}:{}", parts[0], parts[1])
        } else {
            name.to_string()
        };
        if seen.insert(key) {
            deduped_libs.push(lib);
        }
    }

    let root_id = chain_root_first[0]
        .get("id")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let leaf = chain_root_first.last().unwrap();
    let resolved_jar_id = leaf
        .get("jar")
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .unwrap_or(&root_id)
        .to_string();

    if let Some(obj) = merged.as_object_mut() {
        obj.insert("libraries".into(), json!(deduped_libs));
        obj.insert(
            "arguments".into(),
            json!({
                "game": combined_game_args,
                "jvm": combined_jvm_args
            }),
        );
        obj.insert("_baseGameVersion".into(), json!(root_id));
        obj.insert("_resolvedJarId".into(), json!(resolved_jar_id));
    }
    Ok(merged)
}

fn probe_java_major(exe: &str) -> Option<u32> {
    let mut cmd = std::process::Command::new(exe);
    cmd.arg("-version");
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    let output = cmd.output().ok()?;
    let combined = format!(
        "{}\n{}",
        String::from_utf8_lossy(&output.stdout),
        String::from_utf8_lossy(&output.stderr)
    );
    let start = combined.find("version \"")? + "version \"".len();
    let end = combined[start..].find('"')?;
    let label = &combined[start..start + end];
    let mut parts = label.split(['.', '_', '-']);
    let first: u32 = parts.next()?.parse().ok()?;
    if first == 1 {
        parts.next().and_then(|s| s.parse().ok())
    } else {
        Some(first)
    }
}

pub(crate) fn resolve_java_exe_for_version(
    instance_root: &Path,
    required_major: u32,
    custom_java_path: Option<&str>,
) -> Result<String, String> {
    resolve_java_exe(instance_root, required_major, custom_java_path)
}

fn resolve_java_exe(
    instance_root: &Path,
    required_major: u32,
    custom_java_path: Option<&str>,
) -> Result<String, String> {
    if let Some(custom) = custom_java_path.filter(|s| !s.is_empty() && Path::new(s).exists()) {
        return Ok(custom.to_string());
    }

    let mut candidates: Vec<(u32, String)> = Vec::new();
    let scan_root = |parent: PathBuf, list: &mut Vec<(u32, String)>| {
        if let Ok(entries) = fs::read_dir(parent) {
            for e in entries.flatten() {
                let exe = e.path().join("bin").join("java.exe");
                if exe.exists() {
                    let s = exe.to_string_lossy().to_string();
                    if let Some(maj) = probe_java_major(&s) {
                        list.push((maj, s));
                    }
                }
            }
        }
    };

    // 1. Instance portable runtimes
    scan_root(instance_root.join(".modvault").join("runtimes"), &mut candidates);

    // 2. Check launcher_profiles.json bound javaDir
    if let Ok(raw) = fs::read_to_string(instance_root.join("launcher_profiles.json")) {
        if let Ok(parsed) = serde_json::from_str::<Value>(&raw) {
            if let Some(profiles) = parsed.get("profiles").and_then(|p| p.as_object()) {
                for (_, prof) in profiles {
                    if let Some(jd) = prof.get("javaDir").and_then(|v| v.as_str()) {
                        if !jd.is_empty() && Path::new(jd).exists() {
                            if let Some(maj) = probe_java_major(jd) {
                                candidates.push((maj, jd.to_string()));
                            }
                        }
                    }
                }
            }
        }
    }

    // 3. System Windows Java folders
    let pf = std::env::var("ProgramFiles").unwrap_or_else(|_| "C:\\Program Files".into());
    for sub in ["Eclipse Adoptium", "Java", "Microsoft", "Zulu", "BellSoft"] {
        scan_root(PathBuf::from(&pf).join(sub), &mut candidates);
    }

    // 4. PATH java
    if let Some(maj) = probe_java_major("java") {
        candidates.push((maj, "java".to_string()));
    }

    // Pick exact match first, otherwise smallest compatible >= required_major
    if let Some((_, exact)) = candidates.iter().find(|(m, _)| *m == required_major) {
        return Ok(exact.clone());
    }
    candidates.sort_by_key(|(m, _)| *m);
    if let Some((_, best)) = candidates.iter().find(|(m, _)| *m >= required_major) {
        return Ok(best.clone());
    }

    Err(format!(
        "Java {}+ is required to launch this Minecraft version. Install Eclipse Temurin {}+ (or pick a Java binary) and retry.",
        required_major, required_major
    ))
}

fn replace_vars(raw: &str, vars: &HashMap<&str, String>) -> String {
    let mut out = raw.to_string();
    for (k, v) in vars {
        let token = format!("${{{}}}", k);
        if out.contains(&token) {
            out = out.replace(&token, v);
        }
    }
    out
}

fn expand_arg_items(items: &[Value], vars: &HashMap<&str, String>) -> Vec<String> {
    let mut out = Vec::new();
    for item in items {
        if let Some(s) = item.as_str() {
            out.push(replace_vars(s, vars));
        } else if let Some(obj) = item.as_object() {
            let rules = obj.get("rules").and_then(|v| v.as_array());
            if !is_mojang_rule_allowed(rules) {
                continue;
            }
            if let Some(val) = obj.get("value") {
                if let Some(s) = val.as_str() {
                    out.push(replace_vars(s, vars));
                } else if let Some(arr) = val.as_array() {
                    for v in arr {
                        if let Some(s) = v.as_str() {
                            out.push(replace_vars(s, vars));
                        }
                    }
                }
            }
        }
    }
    out
}

fn extract_native_dlls(native_jars: &[PathBuf], natives_dir: &Path) {
    let _ = fs::create_dir_all(natives_dir);
    for jar_path in native_jars {
        let Ok(file) = fs::File::open(jar_path) else {
            continue;
        };
        let Ok(mut archive) = zip::ZipArchive::new(file) else {
            continue;
        };
        for i in 0..archive.len() {
            let Ok(mut entry) = archive.by_index(i) else {
                continue;
            };
            if entry.is_dir() {
                continue;
            }
            let norm = entry.name().replace('\\', "/");
            if norm.starts_with("META-INF/") || !norm.to_lowercase().ends_with(".dll") {
                continue;
            }
            let Some(fname) = Path::new(&norm).file_name() else {
                continue;
            };
            let dest = natives_dir.join(fname);
            if dest.exists() {
                continue;
            }
            if let Ok(mut out_file) = fs::File::create(&dest) {
                let _ = std::io::copy(&mut entry, &mut out_file);
            }
        }
    }
}

async fn ensure_fabric_profile_if_needed(
    client: &reqwest::Client,
    versions_dir: &Path,
    version_id: &str,
    flavor: Option<&str>,
    logs: &Arc<Mutex<Vec<String>>>,
    app: &AppHandle,
) -> String {
    let want_fabric = matches!(flavor, Some("fabric-sodium") | Some("fabric-iris"));
    if !want_fabric || version_id.to_lowercase().contains("fabric") {
        return version_id.to_string();
    }

    // Reuse existing local fabric profile for this exact base version if installed
    if let Ok(entries) = fs::read_dir(versions_dir) {
        for e in entries.flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            let lower = name.to_lowercase();
            if lower.contains("fabric") && lower.ends_with(&format!("-{}", version_id.to_lowercase())) {
                let json_file = e.path().join(format!("{}.json", name));
                if json_file.exists() {
                    return name;
                }
            }
        }
    }

    // Otherwise auto-fetch latest Fabric loader profile JSON from meta.fabricmc.net
    let meta_url = format!("https://meta.fabricmc.net/v2/versions/loader/{}", version_id);
    if let Ok(resp) = client.get(&meta_url).send().await {
        if let Ok(list) = resp.json::<Vec<Value>>().await {
            let chosen = list
                .iter()
                .find(|x| x.pointer("/loader/stable").and_then(|v| v.as_bool()) == Some(true))
                .or_else(|| list.first());
            if let Some(loader_ver) = chosen
                .and_then(|x| x.pointer("/loader/version"))
                .and_then(|v| v.as_str())
            {
                let profile_url = format!(
                    "https://meta.fabricmc.net/v2/versions/loader/{}/{}/profile/json",
                    version_id, loader_ver
                );
                if let Ok(pr) = client.get(&profile_url).send().await {
                    if pr.status().is_success() {
                        if let Ok(profile_json) = pr.json::<Value>().await {
                            let prof_id = profile_json
                                .get("id")
                                .and_then(|v| v.as_str())
                                .map(String::from)
                                .unwrap_or_else(|| format!("fabric-loader-{}-{}", loader_ver, version_id));
                            let dest = versions_dir.join(&prof_id).join(format!("{}.json", prof_id));
                            if let Some(parent) = dest.parent() {
                                let _ = fs::create_dir_all(parent);
                            }
                            if fs::write(&dest, serde_json::to_string_pretty(&profile_json).unwrap_or_default()).is_ok() {
                                GameLauncherManager::emit_log_inner(
                                    logs,
                                    app,
                                    format!("[SculkDock] Prepared Fabric profile: {}", prof_id),
                                )
                                .await;
                                return prof_id;
                            }
                        }
                    }
                }
            }
        }
    }

    GameLauncherManager::emit_log_inner(
        logs,
        app,
        format!(
            "[SculkDock] Fabric meta unavailable for '{}'; launching base version directly.",
            version_id
        ),
    )
    .await;
    version_id.to_string()
}

#[tauri::command]
pub async fn launcher_get_progress(mgr: State<'_, GameLauncherManager>) -> Result<LauncherProgressState, String> {
    Ok(mgr.state.lock().await.clone())
}

#[tauri::command]
pub async fn launcher_get_logs(mgr: State<'_, GameLauncherManager>) -> Result<Vec<String>, String> {
    Ok(mgr.logs.lock().await.clone())
}

#[tauri::command]
pub async fn launcher_clear_logs(app: AppHandle, mgr: State<'_, GameLauncherManager>) -> Result<(), String> {
    mgr.logs.lock().await.clear();
    GameLauncherManager::emit_log_inner(&mgr.logs, &app, "[SculkDock] Console cleared.").await;
    Ok(())
}

#[tauri::command]
pub async fn launcher_stop(app: AppHandle, mgr: State<'_, GameLauncherManager>) -> Result<LauncherProgressState, String> {
    mgr.cancel_flag.store(true, Ordering::Relaxed);
    if let Some(mut child) = mgr.child.lock().await.take() {
        let _ = child.kill().await;
    }
    let snap = GameLauncherManager::emit_progress_inner(&mgr.state, &app, |st| {
        st.phase = "idle".into();
        st.message = "Minecraft stopped.".into();
        st.percentage = 0;
        st.pid = None;
    })
    .await;
    GameLauncherManager::emit_log_inner(&mgr.logs, &app, "[SculkDock] Game process stopped.").await;
    Ok(snap)
}

#[tauri::command]
pub async fn launcher_launch(
    app: AppHandle,
    mgr: State<'_, GameLauncherManager>,
    request: LaunchGameRequest,
) -> Result<LauncherProgressState, String> {
    if mgr.child.lock().await.is_some() {
        return Err("Minecraft is already running. Stop the current session first.".into());
    }

    mgr.cancel_flag.store(false, Ordering::Relaxed);
    mgr.logs.lock().await.clear();

    let initial = GameLauncherManager::emit_progress_inner(&mgr.state, &app, |st| {
        st.phase = "resolving".into();
        st.message = format!("Resolving {}...", request.version_id);
        st.completed_files = 0;
        st.total_files = 0;
        st.percentage = 4;
        st.version_id = Some(request.version_id.clone());
        st.instance_root = Some(request.instance_root.clone());
        st.pid = None;
        st.last_exit_code = None;
        st.error = None;
    })
    .await;

    let state_arc = mgr.state.clone();
    let logs_arc = mgr.logs.clone();
    let child_arc = mgr.child.clone();
    let cancel_arc = mgr.cancel_flag.clone();
    let app_c = app.clone();

    tokio::spawn(async move {
        let res = run_launch_pipeline(
            &app_c,
            &request,
            &state_arc,
            &logs_arc,
            &child_arc,
            &cancel_arc,
        )
        .await;
        if let Err(err) = res {
            let was_cancelled = cancel_arc.load(Ordering::Relaxed);
            GameLauncherManager::emit_log_inner(
                &logs_arc,
                &app_c,
                format!("[SculkDock] Launch error: {}", err),
            )
            .await;
            GameLauncherManager::emit_progress_inner(&state_arc, &app_c, |st| {
                st.phase = if was_cancelled { "idle".into() } else { "error".into() };
                st.message = if was_cancelled {
                    "Launch cancelled.".into()
                } else {
                    format!("Launch failed: {}", err)
                };
                st.percentage = 0;
                st.pid = None;
                st.error = if was_cancelled { None } else { Some(err) };
            })
            .await;
        }
    });

    Ok(initial)
}

async fn run_launch_pipeline(
    app: &AppHandle,
    request: &LaunchGameRequest,
    state: &Arc<Mutex<LauncherProgressState>>,
    logs: &Arc<Mutex<Vec<String>>>,
    child_slot: &Arc<Mutex<Option<Child>>>,
    cancel: &Arc<AtomicBool>,
) -> Result<(), String> {
    let instance_root = PathBuf::from(&request.instance_root);
    let versions_dir = instance_root.join("versions");
    let libraries_dir = instance_root.join("libraries");
    let assets_dir = instance_root.join("assets");
    fs::create_dir_all(&versions_dir).map_err(|e| e.to_string())?;
    fs::create_dir_all(&libraries_dir).map_err(|e| e.to_string())?;
    fs::create_dir_all(&assets_dir).map_err(|e| e.to_string())?;

    let client = reqwest::Client::builder()
        .user_agent("SculkDock-Rust/1.2.3 (GameLauncher; +https://sculkdock.vercel.app)")
        .connect_timeout(std::time::Duration::from_secs(20))
        .timeout(std::time::Duration::from_secs(90))
        .redirect(reqwest::redirect::Policy::custom(|attempt| {
            if attempt.previous().len() >= 6 {
                attempt.error("Too many redirects")
            } else if is_trusted_launcher_url(attempt.url().as_str()) {
                attempt.follow()
            } else {
                attempt.error("Blocked redirect to untrusted launcher host")
            }
        }))
        .build()
        .map_err(|e| e.to_string())?;

    let (username, uuid, access_token, user_type) =
        crate::accounts::resolve_launch_credentials(&client).await?;
    GameLauncherManager::emit_log_inner(
        logs,
        app,
        format!("[SculkDock] Player: {} ({})", username, user_type.to_uppercase()),
    )
    .await;

    let effective_id = ensure_fabric_profile_if_needed(
        &client,
        &versions_dir,
        &request.version_id,
        request.flavor.as_deref(),
        logs,
        app,
    )
    .await;

    GameLauncherManager::emit_progress_inner(state, app, |st| {
        st.version_id = Some(effective_id.clone());
        st.message = format!("Reading version manifest for {}...", effective_id);
        st.percentage = 6;
    })
    .await;

    let shared_roots = shared_resource_roots(&instance_root);
    let mut manifest_cache: Option<Value> = None;

    // Walk inheritsFrom chain (leaf -> root), then reverse to root-first
    let mut chain_leaf_first: Vec<Value> = Vec::new();
    let mut current_id = effective_id.clone();
    let mut visited = HashSet::new();
    loop {
        if !visited.insert(current_id.clone()) {
            return Err(format!("Circular inheritsFrom detected at {}", current_id));
        }
        let vjson = load_version_json(
            &client,
            &versions_dir,
            &current_id,
            &shared_roots,
            &mut manifest_cache,
        )
        .await?;
        let next_parent = vjson
            .get("inheritsFrom")
            .and_then(|v| v.as_str())
            .map(String::from);
        chain_leaf_first.push(vjson);
        match next_parent {
            Some(p) if !p.is_empty() => current_id = p,
            _ => break,
        }
    }
    chain_leaf_first.reverse();

    let merged = merge_version_chain(&chain_leaf_first)?;
    let merged_id = merged
        .get("id")
        .and_then(|v| v.as_str())
        .unwrap_or(&effective_id)
        .to_string();
    let base_game_version = merged
        .get("_baseGameVersion")
        .and_then(|v| v.as_str())
        .unwrap_or(&merged_id)
        .to_string();
    let resolved_jar_id = merged
        .get("_resolvedJarId")
        .and_then(|v| v.as_str())
        .unwrap_or(&base_game_version)
        .to_string();
    let main_class = merged
        .get("mainClass")
        .and_then(|v| v.as_str())
        .unwrap_or("net.minecraft.client.main.Main")
        .to_string();

    GameLauncherManager::emit_log_inner(logs, app, format!("[SculkDock] MainClass: {}", main_class)).await;

    // 1. Collect client jar + library downloads + native jars
    let mut lib_tasks: Vec<DownloadTask> = Vec::new();
    let mut native_jars: Vec<PathBuf> = Vec::new();
    let mut cp_entries: Vec<String> = Vec::new();

    let client_jar_path = versions_dir
        .join(&resolved_jar_id)
        .join(format!("{}.jar", resolved_jar_id));
    if let Some(client_url) = merged.pointer("/downloads/client/url").and_then(|v| v.as_str()) {
        lib_tasks.push(DownloadTask {
            url: client_url.to_string(),
            dest_path: client_jar_path.clone(),
            sha1: merged
                .pointer("/downloads/client/sha1")
                .and_then(|v| v.as_str())
                .map(String::from),
            expected_size: merged.pointer("/downloads/client/size").and_then(|v| v.as_u64()),
            rel_path: Some(
                PathBuf::from("versions")
                    .join(&resolved_jar_id)
                    .join(format!("{}.jar", resolved_jar_id)),
            ),
        });
    }

    if let Some(libs) = merged.get("libraries").and_then(|v| v.as_array()) {
        for lib in libs {
            let name = lib.get("name").and_then(|v| v.as_str()).unwrap_or("");
            if let Some(artifact) = lib.pointer("/downloads/artifact") {
                if let Some(url) = artifact.get("url").and_then(|v| v.as_str()) {
                    let rel_posix = artifact
                        .get("path")
                        .and_then(|v| v.as_str())
                        .map(String::from)
                        .or_else(|| maven_to_rel_path(name))
                        .unwrap_or_default();
                    if !rel_posix.is_empty() {
                        let rel_win = rel_posix.replace('/', "\\");
                        let dest = libraries_dir.join(&rel_win);
                        let dest_str = dest.to_string_lossy().to_string();
                        if !cp_entries.contains(&dest_str) {
                            cp_entries.push(dest_str);
                        }
                        lib_tasks.push(DownloadTask {
                            url: url.to_string(),
                            dest_path: dest.clone(),
                            sha1: artifact.get("sha1").and_then(|v| v.as_str()).map(String::from),
                            expected_size: artifact.get("size").and_then(|v| v.as_u64()),
                            rel_path: Some(PathBuf::from("libraries").join(&rel_win)),
                        });
                        if name.contains(":natives-windows") {
                            native_jars.push(dest);
                        }
                    }
                }
            } else if let Some(base_url) = lib.get("url").and_then(|v| v.as_str()) {
                if let Some(rel_posix) = maven_to_rel_path(name) {
                    let rel_win = rel_posix.replace('/', "\\");
                    let dest = libraries_dir.join(&rel_win);
                    let dest_str = dest.to_string_lossy().to_string();
                    if !cp_entries.contains(&dest_str) {
                        cp_entries.push(dest_str);
                    }
                    let base = if base_url.ends_with('/') {
                        base_url.to_string()
                    } else {
                        format!("{}/", base_url)
                    };
                    lib_tasks.push(DownloadTask {
                        url: format!("{}{}", base, rel_posix),
                        dest_path: dest,
                        sha1: None,
                        expected_size: None,
                        rel_path: Some(PathBuf::from("libraries").join(&rel_win)),
                    });
                }
            } else if let Some(rel_posix) = maven_to_rel_path(name) {
                let rel_win = rel_posix.replace('/', "\\");
                let dest = libraries_dir.join(&rel_win);
                let dest_str = dest.to_string_lossy().to_string();
                if !cp_entries.contains(&dest_str) {
                    cp_entries.push(dest_str);
                }
            }

            // Legacy natives classifier format (1.12.2 / 1.8.9 etc.)
            if let Some(win_key_raw) = lib.pointer("/natives/windows").and_then(|v| v.as_str()) {
                let win_key = win_key_raw.replace("${arch}", "64");
                if let Some(clf) = lib.pointer(&format!("/downloads/classifiers/{}", win_key)) {
                    if let Some(url) = clf.get("url").and_then(|v| v.as_str()) {
                        let rel_posix = clf
                            .get("path")
                            .and_then(|v| v.as_str())
                            .map(String::from)
                            .or_else(|| maven_to_rel_path(&format!("{}:{}", name, win_key)))
                            .unwrap_or_default();
                        if !rel_posix.is_empty() {
                            let rel_win = rel_posix.replace('/', "\\");
                            let dest = libraries_dir.join(&rel_win);
                            lib_tasks.push(DownloadTask {
                                url: url.to_string(),
                                dest_path: dest.clone(),
                                sha1: clf.get("sha1").and_then(|v| v.as_str()).map(String::from),
                                expected_size: clf.get("size").and_then(|v| v.as_u64()),
                                rel_path: Some(PathBuf::from("libraries").join(&rel_win)),
                            });
                            native_jars.push(dest);
                        }
                    }
                }
            }
        }
    }

    let client_jar_str = client_jar_path.to_string_lossy().to_string();
    if !cp_entries.contains(&client_jar_str) {
        cp_entries.push(client_jar_str);
    }

    run_download_pool(
        &client,
        lib_tasks,
        &shared_roots,
        8,
        "downloading_libs",
        "Downloading game libraries",
        state,
        app,
        cancel,
    )
    .await?;

    // Extract Windows native DLLs
    let natives_dir = versions_dir.join(&merged_id).join("natives");
    let nj_clone = native_jars.clone();
    let nd_clone = natives_dir.clone();
    tokio::task::spawn_blocking(move || extract_native_dlls(&nj_clone, &nd_clone))
        .await
        .map_err(|e| e.to_string())?;

    // 2. Asset index & objects
    let asset_index_id = merged
        .pointer("/assetIndex/id")
        .or_else(|| merged.get("assets"))
        .and_then(|v| v.as_str())
        .unwrap_or(&base_game_version)
        .to_string();

    if let Some(index_url) = merged.pointer("/assetIndex/url").and_then(|v| v.as_str()) {
        let index_path = assets_dir
            .join("indexes")
            .join(format!("{}.json", asset_index_id));
        let idx_task = DownloadTask {
            url: index_url.to_string(),
            dest_path: index_path.clone(),
            sha1: merged
                .pointer("/assetIndex/sha1")
                .and_then(|v| v.as_str())
                .map(String::from),
            expected_size: merged.pointer("/assetIndex/size").and_then(|v| v.as_u64()),
            rel_path: Some(
                PathBuf::from("assets")
                    .join("indexes")
                    .join(format!("{}.json", asset_index_id)),
            ),
        };
        download_one(&client, &idx_task, &shared_roots, cancel).await?;

        if let Ok(raw_idx) = fs::read_to_string(&index_path) {
            if let Ok(idx_json) = serde_json::from_str::<Value>(&raw_idx) {
                if let Some(objs) = idx_json.get("objects").and_then(|v| v.as_object()) {
                    let objects_dir = assets_dir.join("objects");
                    let mut asset_tasks = Vec::with_capacity(objs.len());
                    for obj in objs.values() {
                        if let Some(hash) = obj.get("hash").and_then(|v| v.as_str()) {
                            if hash.len() >= 2 {
                                let prefix = &hash[..2];
                                let dest = objects_dir.join(prefix).join(hash);
                                asset_tasks.push(DownloadTask {
                                    url: format!(
                                        "https://resources.download.minecraft.net/{}/{}",
                                        prefix, hash
                                    ),
                                    dest_path: dest,
                                    sha1: Some(hash.to_string()),
                                    expected_size: obj.get("size").and_then(|v| v.as_u64()),
                                    rel_path: Some(
                                        PathBuf::from("assets")
                                            .join("objects")
                                            .join(prefix)
                                            .join(hash),
                                    ),
                                });
                            }
                        }
                    }
                    run_download_pool(
                        &client,
                        asset_tasks,
                        &shared_roots,
                        8,
                        "downloading_assets",
                        "Verifying Minecraft assets",
                        state,
                        app,
                        cancel,
                    )
                    .await?;
                }
            }
        }
    }

    // 2.5 Download official Log4j2 logging config XML if declared in version JSON
    let mut logging_jvm_arg: Option<String> = None;
    if let (Some(log_url), Some(log_id), Some(log_arg)) = (
        merged.pointer("/logging/client/file/url").and_then(|v| v.as_str()),
        merged.pointer("/logging/client/file/id").and_then(|v| v.as_str()),
        merged.pointer("/logging/client/argument").and_then(|v| v.as_str()),
    ) {
        let log_dest = assets_dir.join("log_configs").join(log_id);
        let log_task = DownloadTask {
            url: log_url.to_string(),
            dest_path: log_dest.clone(),
            sha1: merged
                .pointer("/logging/client/file/sha1")
                .and_then(|v| v.as_str())
                .map(String::from),
            expected_size: merged
                .pointer("/logging/client/file/size")
                .and_then(|v| v.as_u64()),
            rel_path: Some(PathBuf::from("assets").join("log_configs").join(log_id)),
        };
        if download_one(&client, &log_task, &shared_roots, cancel).await.is_ok() {
            logging_jvm_arg = Some(log_arg.replace("${path}", &log_dest.to_string_lossy()));
        }
    }

    // 3. Java runtime resolution (auto-installs portable Temurin 8/17/21 when missing)
    let required_major = merged
        .pointer("/javaVersion/majorVersion")
        .and_then(|v| v.as_u64())
        .map(|n| n as u32)
        .unwrap_or_else(|| {
            if base_game_version.starts_with("26.") || base_game_version.starts_with("25.") {
                25
            } else if base_game_version.starts_with("1.16")
                || base_game_version.starts_with("1.12")
                || base_game_version.starts_with("1.8")
                || base_game_version.starts_with("1.7")
            {
                8
            } else if base_game_version.starts_with("1.17")
                || base_game_version.starts_with("1.18")
                || base_game_version.starts_with("1.19")
                || base_game_version.starts_with("1.20.1")
                || base_game_version.starts_with("1.20.4")
            {
                17
            } else {
                21
            }
        });

    GameLauncherManager::emit_progress_inner(state, app, |st| {
        st.phase = "preparing_java".into();
        st.message = format!("Checking Java {}+ runtime...", required_major);
        st.percentage = 92;
    })
    .await;

    let java_exe = match resolve_java_exe(
        &instance_root,
        required_major,
        request.custom_java_path.as_deref(),
    ) {
        Ok(p) => p,
        Err(e) => {
            if matches!(required_major, 8 | 17 | 21) {
                GameLauncherManager::emit_progress_inner(state, app, |st| {
                    st.phase = "preparing_java".into();
                    st.message = format!("Installing portable Java {} (Eclipse Temurin)...", required_major);
                    st.percentage = 93;
                })
                .await;
                let installed = crate::runtime::runtime_install_portable_java(
                    request.instance_root.clone(),
                    required_major,
                    Some(true),
                )
                .await?;
                installed
                    .get("javaExePath")
                    .and_then(|v| v.as_str())
                    .map(String::from)
                    .ok_or(e)?
            } else {
                return Err(e);
            }
        }
    };

    // 4. Build JVM + Game CLI arguments
    let classpath = cp_entries.join(";");
    let mut vars: HashMap<&str, String> = HashMap::new();
    vars.insert("auth_player_name", username.clone());
    vars.insert("version_name", merged_id.clone());
    vars.insert("game_directory", instance_root.to_string_lossy().to_string());
    vars.insert("assets_root", assets_dir.to_string_lossy().to_string());
    vars.insert("game_assets", assets_dir.to_string_lossy().to_string());
    vars.insert("assets_index_name", asset_index_id);
    vars.insert("auth_uuid", uuid);
    vars.insert("auth_access_token", access_token);
    vars.insert("user_type", user_type);
    vars.insert(
        "version_type",
        merged
            .get("type")
            .and_then(|v| v.as_str())
            .unwrap_or("release")
            .to_string(),
    );
    vars.insert("user_properties", "{}".into());
    vars.insert("natives_directory", natives_dir.to_string_lossy().to_string());
    vars.insert("launcher_name", "SculkDock".into());
    vars.insert("launcher_version", "1.2.3".into());
    vars.insert("classpath", classpath.clone());
    vars.insert("library_directory", libraries_dir.to_string_lossy().to_string());
    vars.insert("classpath_separator", ";".into());

    let ram_mb = request.ram_allocation_mb.unwrap_or(4096).clamp(1024, 32768);
    let region_size = if ram_mb <= 4096 {
        "8M"
    } else if ram_mb <= 8192 {
        "16M"
    } else {
        "32M"
    };
    let mut args = vec![
        format!("-Xmx{}M", ram_mb),
        format!("-Xms{}M", ram_mb.min(256)),
        "-XX:+UnlockExperimentalVMOptions".to_string(),
        "-XX:+UseG1GC".to_string(),
        "-XX:G1NewSizePercent=20".to_string(),
        "-XX:G1ReservePercent=15".to_string(),
        "-XX:MaxGCPauseMillis=50".to_string(),
        format!("-XX:G1HeapRegionSize={}", region_size),
        "-XX:+CompactStrings".to_string(),
    ];

    if let Some(la) = logging_jvm_arg {
        args.push(la);
    }

    if let Some(jvm_items) = merged.pointer("/arguments/jvm").and_then(|v| v.as_array()) {
        args.extend(expand_arg_items(jvm_items, &vars));
    }
    if !args.iter().any(|a| a.starts_with("-Djava.library.path=")) {
        args.push(format!("-Djava.library.path={}", natives_dir.to_string_lossy()));
    }
    if !args.iter().any(|a| a == "-cp" || a == "-classpath") {
        args.push("-cp".into());
        args.push(classpath);
    }

    args.push(main_class);

    if let Some(game_items) = merged.pointer("/arguments/game").and_then(|v| v.as_array()) {
        if !game_items.is_empty() {
            args.extend(expand_arg_items(game_items, &vars));
        } else if let Some(legacy) = merged.get("minecraftArguments").and_then(|v| v.as_str()) {
            for tok in legacy.split_whitespace() {
                args.push(replace_vars(tok, &vars));
            }
        }
    } else if let Some(legacy) = merged.get("minecraftArguments").and_then(|v| v.as_str()) {
        for tok in legacy.split_whitespace() {
            args.push(replace_vars(tok, &vars));
        }
    }

    if let Some(qp) = &request.quick_play_server {
        if !qp.host.is_empty() {
            let is_old = base_game_version.starts_with("1.19")
                || base_game_version.starts_with("1.18")
                || base_game_version.starts_with("1.17")
                || base_game_version.starts_with("1.16")
                || base_game_version.starts_with("1.12")
                || base_game_version.starts_with("1.8")
                || base_game_version.starts_with("1.7");
            if is_old {
                args.push("--server".into());
                args.push(qp.host.clone());
                args.push("--port".into());
                args.push(qp.port.to_string());
            } else {
                args.push("--quickPlayMultiplayer".into());
                args.push(format!("{}:{}", qp.host, qp.port));
            }
        }
    }

    if cancel.load(Ordering::Relaxed) {
        return Err("Launch cancelled by user.".into());
    }

    GameLauncherManager::emit_progress_inner(state, app, |st| {
        st.phase = "launching".into();
        st.message = format!("Starting Minecraft {}...", merged_id);
        st.percentage = 98;
    })
    .await;
    GameLauncherManager::emit_log_inner(logs, app, format!("[SculkDock] Java: {}", java_exe)).await;
    GameLauncherManager::emit_log_inner(
        logs,
        app,
        format!("[SculkDock] Launching {} ({} MB RAM)...", merged_id, ram_mb),
    )
    .await;

    let mut cmd = Command::new(&java_exe);
    cmd.current_dir(&instance_root)
        .args(&args)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Failed spawning Java process: {}", e))?;
    let pid = child.id();
    let stdout = child.stdout.take();
    let stderr = child.stderr.take();
    *child_slot.lock().await = Some(child);

    GameLauncherManager::emit_progress_inner(state, app, |st| {
        st.phase = "running".into();
        st.message = format!("Minecraft {} is running", merged_id);
        st.percentage = 100;
        st.pid = pid;
        st.error = None;
    })
    .await;

    // Stream game logs in background
    if let Some(out) = stdout {
        let l_arc = logs.clone();
        let a_c = app.clone();
        tokio::spawn(async move {
            let mut reader = BufReader::new(out).lines();
            while let Ok(Some(line)) = reader.next_line().await {
                GameLauncherManager::emit_log_inner(&l_arc, &a_c, line).await;
            }
        });
    }
    if let Some(err_out) = stderr {
        let l_arc = logs.clone();
        let a_c = app.clone();
        tokio::spawn(async move {
            let mut reader = BufReader::new(err_out).lines();
            while let Ok(Some(line)) = reader.next_line().await {
                GameLauncherManager::emit_log_inner(&l_arc, &a_c, format!("[STDERR] {}", line)).await;
            }
        });
    }

    // Monitor game exit cleanly
    let slot_mon = child_slot.clone();
    let st_mon = state.clone();
    let logs_mon = logs.clone();
    let app_mon = app.clone();
    let ver_label = merged_id.clone();
    tokio::spawn(async move {
        loop {
            tokio::time::sleep(std::time::Duration::from_millis(800)).await;
            let mut guard = slot_mon.lock().await;
            let Some(ch) = guard.as_mut() else {
                break;
            };
            match ch.try_wait() {
                Ok(Some(status)) => {
                    let code = status.code().unwrap_or(0);
                    *guard = None;
                    drop(guard);
                    GameLauncherManager::emit_log_inner(
                        &logs_mon,
                        &app_mon,
                        format!("[SculkDock] Minecraft {} exited with code {}.", ver_label, code),
                    )
                    .await;
                    GameLauncherManager::emit_progress_inner(&st_mon, &app_mon, |st| {
                        st.phase = if code == 0 { "idle".into() } else { "error".into() };
                        st.message = if code == 0 {
                            format!("Minecraft {} closed.", ver_label)
                        } else {
                            format!("Minecraft exited with code {}", code)
                        };
                        st.percentage = 0;
                        st.pid = None;
                        st.last_exit_code = Some(code);
                        st.error = if code == 0 {
                            None
                        } else {
                            Some(format!("Process exited with code {}", code))
                        };
                    })
                    .await;
                    break;
                }
                Ok(None) => continue,
                Err(_) => {
                    *guard = None;
                    break;
                }
            }
        }
    });

    Ok(())
}
