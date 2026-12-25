use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::fs;
use std::path::PathBuf;
use std::process::Stdio;
use std::sync::Arc;
use std::time::Instant;
use tauri::{AppHandle, Emitter, State};
use tokio::io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader};
use tokio::net::TcpStream;
use tokio::process::{Child, Command};
use tokio::sync::Mutex;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CoopTunnelState {
    pub status: String,
    pub provider: String,
    pub local_port: u16,
    pub public_address: Option<String>,
    pub started_at: Option<String>,
    pub expires_in_minutes: Option<u32>,
    pub active_connections: u32,
    pub total_connections: u32,
    pub error: Option<String>,
    pub logs: Vec<String>,
}

impl Default for CoopTunnelState {
    fn default() -> Self {
        Self {
            status: "idle".into(),
            provider: "pinggy".into(),
            local_port: 25565,
            public_address: None,
            started_at: None,
            expires_in_minutes: None,
            active_connections: 0,
            total_connections: 0,
            error: None,
            logs: Vec::new(),
        }
    }
}

pub struct CoopManager {
    pub state: Arc<Mutex<CoopTunnelState>>,
    pub child: Arc<Mutex<Option<Child>>>,
}

impl CoopManager {
    pub fn new() -> Self {
        Self {
            state: Arc::new(Mutex::new(CoopTunnelState::default())),
            child: Arc::new(Mutex::new(None)),
        }
    }

    pub async fn stop_internal(&self, app: Option<&AppHandle>) {
        if let Some(mut ch) = self.child.lock().await.take() {
            let _ = ch.kill().await;
        }
        {
            let mut st = self.state.lock().await;
            st.status = "idle".into();
            st.public_address = None;
            st.started_at = None;
            st.expires_in_minutes = None;
            st.active_connections = 0;
            st.error = None;
        }
        if let Some(a) = app {
            let snap = self.state.lock().await.clone();
            let _ = a.emit("coop:state", snap);
        }
    }
}

pub(crate) fn strip_ansi_sequences(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut chars = s.chars().peekable();
    while let Some(c) = chars.next() {
        if c == '\x1b' {
            if chars.peek() == Some(&'[') {
                chars.next();
                for nc in chars.by_ref() {
                    if nc.is_ascii_alphabetic() {
                        break;
                    }
                }
            }
            continue;
        }
        out.push(c);
    }
    out
}

pub(crate) fn extract_tcp_address(line: &str) -> Option<String> {
    let clean = strip_ansi_sequences(line);
    if let Some(idx) = clean.find("tcp://") {
        let rest = &clean[idx + 6..];
        let token: String = rest
            .chars()
            .take_while(|c| c.is_ascii_alphanumeric() || *c == '.' || *c == '-' || *c == ':')
            .collect();
        if token.contains(':') && token.contains('.') {
            return Some(token);
        }
    }
    if let Some(idx) = clean.find("bore.pub:") {
        let rest = &clean[idx..];
        let token: String = rest
            .chars()
            .take_while(|c| c.is_ascii_alphanumeric() || *c == '.' || *c == ':')
            .collect();
        if token.len() > 10 {
            return Some(token);
        }
    }
    None
}

fn ensure_empty_askpass_script() -> Result<PathBuf, String> {
    let dir = std::env::temp_dir().join("sculkdock-ssh");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    #[cfg(windows)]
    let script = {
        let p = dir.join("askpass-empty.cmd");
        fs::write(&p, "@echo off\r\necho.\r\n").map_err(|e| e.to_string())?;
        p
    };
    #[cfg(not(windows))]
    let script = {
        use std::os::unix::fs::PermissionsExt;
        let p = dir.join("askpass-empty.sh");
        fs::write(&p, "#!/bin/sh\necho \"\"\n").map_err(|e| e.to_string())?;
        let mut perms = fs::metadata(&p).map_err(|e| e.to_string())?.permissions();
        perms.set_mode(0o700);
        fs::set_permissions(&p, perms).map_err(|e| e.to_string())?;
        p
    };
    Ok(script)
}

fn write_varint(buf: &mut Vec<u8>, mut val: u32) {
    loop {
        let mut temp = (val & 0x7F) as u8;
        val >>= 7;
        if val != 0 {
            temp |= 0x80;
        }
        buf.push(temp);
        if val == 0 {
            break;
        }
    }
}

async fn read_varint(stream: &mut TcpStream) -> Result<u32, String> {
    let mut num_read = 0;
    let mut result = 0u32;
    loop {
        let mut byte = [0u8; 1];
        stream.read_exact(&mut byte).await.map_err(|e| e.to_string())?;
        let val = (byte[0] & 0x7F) as u32;
        result |= val << (7 * num_read);
        num_read += 1;
        if num_read > 5 {
            return Err("VarInt too large".into());
        }
        if (byte[0] & 0x80) == 0 {
            return Ok(result);
        }
    }
}

#[tauri::command]
pub fn coop_get_tools_status() -> Value {
    let bore_ok = std::process::Command::new("where")
        .arg("bore")
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map(|s| s.success())
        .unwrap_or(false);
    json!({
        "pinggyBuiltinReady": true,
        "boreInstalled": bore_ok,
        "borePath": if bore_ok { json!("bore") } else { Value::Null },
        "playitInstalled": false,
        "playitPath": Value::Null
    })
}

#[tauri::command]
pub async fn coop_ping_server(host: String, port: Option<u16>) -> Value {
    let target_port = port.unwrap_or(25565);
    let addr = format!("{}:{}", host.trim(), target_port);
    let t0 = Instant::now();

    let connect = tokio::time::timeout(
        std::time::Duration::from_secs(4),
        TcpStream::connect(&addr),
    )
    .await;

    let Ok(Ok(mut stream)) = connect else {
        return json!({
            "online": false,
            "host": host,
            "port": target_port,
            "latencyMs": Value::Null,
            "error": "Could not reach server."
        });
    };

    let latency_ms = t0.elapsed().as_millis() as u64;

    // Build Minecraft Status Handshake packet (protocol 767, next_state=1)
    let mut payload = Vec::new();
    write_varint(&mut payload, 0x00);
    write_varint(&mut payload, 767);
    let host_bytes = host.as_bytes();
    write_varint(&mut payload, host_bytes.len() as u32);
    payload.extend_from_slice(host_bytes);
    payload.extend_from_slice(&target_port.to_be_bytes());
    write_varint(&mut payload, 1);

    let mut pkt = Vec::new();
    write_varint(&mut pkt, payload.len() as u32);
    pkt.extend_from_slice(&payload);
    // Status Request packet (len=1, id=0x00)
    pkt.push(1);
    pkt.push(0);

    if stream.write_all(&pkt).await.is_err() {
        return json!({
            "online": true,
            "host": host,
            "port": target_port,
            "latencyMs": latency_ms
        });
    }

    let read_res = tokio::time::timeout(std::time::Duration::from_secs(3), async {
        let _len = read_varint(&mut stream).await?;
        let _id = read_varint(&mut stream).await?;
        let json_len = read_varint(&mut stream).await? as usize;
        if json_len > 128_000 {
            return Err("Response too large".into());
        }
        let mut buf = vec![0u8; json_len];
        stream.read_exact(&mut buf).await.map_err(|e| e.to_string())?;
        let parsed: Value = serde_json::from_slice(&buf).map_err(|e| e.to_string())?;
        Ok::<Value, String>(parsed)
    })
    .await;

    if let Ok(Ok(parsed)) = read_res {
        let motd = parsed
            .get("description")
            .map(|d| {
                d.as_str()
                    .map(String::from)
                    .or_else(|| d.get("text").and_then(|t| t.as_str()).map(String::from))
                    .unwrap_or_default()
            })
            .unwrap_or_default();
        return json!({
            "online": true,
            "host": host,
            "port": target_port,
            "latencyMs": latency_ms,
            "versionName": parsed.pointer("/version/name").and_then(|v| v.as_str()),
            "protocol": parsed.pointer("/version/protocol").and_then(|v| v.as_i64()),
            "playersOnline": parsed.pointer("/players/online").and_then(|v| v.as_u64()),
            "playersMax": parsed.pointer("/players/max").and_then(|v| v.as_u64()),
            "motd": motd
        });
    }

    json!({
        "online": true,
        "host": host,
        "port": target_port,
        "latencyMs": latency_ms
    })
}

#[tauri::command]
pub async fn coop_detect_lan_ports(instance_root: Option<String>) -> Vec<Value> {
    let mut ports: Vec<(u16, &str, &str)> = Vec::new();
    if let Some(root) = instance_root {
        let log_path = PathBuf::from(root).join("logs").join("latest.log");
        if let Ok(content) = fs::read_to_string(&log_path) {
            for line in content.lines().rev().take(200) {
                if let Some(pos) = line.find("Local game hosted on port ") {
                    let rest = &line[pos + "Local game hosted on port ".len()..];
                    let digits: String = rest.chars().take_while(|c| c.is_ascii_digit()).collect();
                    if let Ok(p) = digits.parse::<u16>() {
                        if !ports.iter().any(|x| x.0 == p) {
                            ports.push((p, "latest_log", "Open to LAN (latest.log)"));
                        }
                        break;
                    }
                }
            }
        }
    }
    for p in [7979u16, 25565u16] {
        if !ports.iter().any(|x| x.0 == p) {
            ports.push((p, "local_server", "Local MC Server Port"));
        }
    }

    let mut out = Vec::new();
    for (p, src, label) in ports {
        let online = tokio::time::timeout(
            std::time::Duration::from_millis(300),
            TcpStream::connect(format!("127.0.0.1:{}", p)),
        )
        .await
        .map(|r| r.is_ok())
        .unwrap_or(false);
        out.push(json!({
            "port": p,
            "source": src,
            "label": label,
            "online": online
        }));
    }
    out
}

#[tauri::command]
pub async fn coop_get_tunnel_state(mgr: State<'_, CoopManager>) -> Result<CoopTunnelState, String> {
    Ok(mgr.state.lock().await.clone())
}

#[tauri::command]
pub async fn coop_stop_tunnel(app: AppHandle, mgr: State<'_, CoopManager>) -> Result<CoopTunnelState, String> {
    mgr.stop_internal(Some(&app)).await;
    Ok(mgr.state.lock().await.clone())
}

#[tauri::command]
pub async fn coop_start_tunnel(
    app: AppHandle,
    mgr: State<'_, CoopManager>,
    provider: String,
    local_port: u16,
    pinggy_token: Option<String>,
) -> Result<CoopTunnelState, String> {
    mgr.stop_internal(Some(&app)).await;
    {
        let mut st = mgr.state.lock().await;
        st.status = "connecting".into();
        st.provider = provider.clone();
        st.local_port = local_port;
        st.public_address = None;
        st.error = None;
        st.logs = vec![format!("Starting {} tunnel to 127.0.0.1:{}...", provider, local_port)];
    }
    let _ = app.emit("coop:state", mgr.state.lock().await.clone());

    let mut cmd = if provider == "bore" {
        let mut c = Command::new("bore");
        c.arg("local")
            .arg(local_port.to_string())
            .arg("--to")
            .arg("bore.pub");
        c
    } else {
        let askpass_path = ensure_empty_askpass_script()?;
        let mut c = Command::new("ssh");
        let clean_tok = pinggy_token.filter(|t| !t.trim().is_empty());
        let (target, expires) = if let Some(ref tok) = clean_tok {
            (format!("{}+tcp@a.pinggy.io", tok.trim()), None)
        } else {
            ("qr+tcp@free.pinggy.io".to_string(), Some(60))
        };
        {
            let mut st = mgr.state.lock().await;
            st.expires_in_minutes = expires;
        }
        c.arg("-T")
            .arg("-p")
            .arg("443")
            .arg("-o")
            .arg("PubkeyAuthentication=no")
            .arg("-o")
            .arg("PreferredAuthentications=keyboard-interactive,password")
            .arg("-o")
            .arg("StrictHostKeyChecking=no")
            .arg("-o")
            .arg(if cfg!(windows) {
                "UserKnownHostsFile=NUL"
            } else {
                "UserKnownHostsFile=/dev/null"
            })
            .arg("-o")
            .arg("ServerAliveInterval=15")
            .arg("-o")
            .arg("ServerAliveCountMax=3")
            .arg("-o")
            .arg("ExitOnForwardFailure=yes")
            .arg("-o")
            .arg("ConnectTimeout=10")
            .arg(format!("-R0:127.0.0.1:{}", local_port))
            .arg(target)
            .env("SSH_ASKPASS", &askpass_path)
            .env("SSH_ASKPASS_REQUIRE", "force")
            .env("DISPLAY", "none:0");
        c
    };

    #[cfg(windows)]
    {
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let mut child = cmd
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .stdin(Stdio::null())
        .spawn()
        .map_err(|e| format!("Failed starting tunnel command: {}", e))?;

    let stdout = child.stdout.take();
    let stderr = child.stderr.take();
    *mgr.child.lock().await = Some(child);

    let spawn_reader = |stream_opt: Option<tokio::process::ChildStdout>,
                        err_opt: Option<tokio::process::ChildStderr>,
                        state_arc: Arc<Mutex<CoopTunnelState>>,
                        app_clone: AppHandle| {
        tokio::spawn(async move {
            let mut lines_buf: Vec<String> = Vec::new();
            let _ = &mut lines_buf;
            if let Some(out) = stream_opt {
                let mut reader = BufReader::new(out).lines();
                while let Ok(Some(line)) = reader.next_line().await {
                    let found = extract_tcp_address(&line);
                    let mut st = state_arc.lock().await;
                    st.logs.push(line);
                    if st.logs.len() > 80 {
                        let extra = st.logs.len() - 80;
                        st.logs.drain(0..extra);
                    }
                    if let Some(addr) = found {
                        st.status = "online".into();
                        st.public_address = Some(addr);
                    }
                    let snap = st.clone();
                    drop(st);
                    let _ = app_clone.emit("coop:state", snap);
                }
            }
            if let Some(err) = err_opt {
                let mut reader = BufReader::new(err).lines();
                while let Ok(Some(line)) = reader.next_line().await {
                    let found = extract_tcp_address(&line);
                    let mut st = state_arc.lock().await;
                    st.logs.push(line);
                    if let Some(addr) = found {
                        st.status = "online".into();
                        st.public_address = Some(addr);
                    }
                    let snap = st.clone();
                    drop(st);
                    let _ = app_clone.emit("coop:state", snap);
                }
            }
        });
    };

    spawn_reader(stdout, None, mgr.state.clone(), app.clone());
    spawn_reader(None, stderr, mgr.state.clone(), app.clone());

    // Wait up to 14s for public tcp:// address to appear
    let mut found_online = false;
    for _ in 0..28 {
        tokio::time::sleep(std::time::Duration::from_millis(500)).await;
        if mgr.state.lock().await.public_address.is_some() {
            found_online = true;
            break;
        }
        // Check if ssh/bore exited early
        let exited = {
            let mut guard = mgr.child.lock().await;
            match guard.as_mut() {
                Some(ch) => matches!(ch.try_wait(), Ok(Some(_))),
                None => true,
            }
        };
        if exited {
            break;
        }
    }

    if !found_online {
        let mut st = mgr.state.lock().await;
        if st.public_address.is_none() && st.status == "connecting" {
            st.status = "error".into();
            st.error = Some(
                "Timed out waiting for Pinggy public TCP link. Click Retry Tunnel or check your internet connection.".into()
            );
            let snap = st.clone();
            drop(st);
            let _ = app.emit("coop:state", snap);
        }
    }

    Ok(mgr.state.lock().await.clone())
}
