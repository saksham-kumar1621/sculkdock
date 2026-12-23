use serde_json::{json, Value};
use std::fs;
use std::path::PathBuf;

fn friends_path() -> PathBuf {
    let app_data = std::env::var("APPDATA").unwrap_or_else(|_| {
        let home = std::env::var("USERPROFILE").unwrap_or_else(|_| ".".into());
        format!("{}\\AppData\\Roaming", home)
    });
    PathBuf::from(app_data)
        .join("SculkDock")
        .join("sculkdock-friends.json")
}

fn read_raw() -> Value {
    let p = friends_path();
    if let Ok(raw) = fs::read_to_string(&p) {
        if let Ok(parsed) = serde_json::from_str::<Value>(&raw) {
            return parsed;
        }
    }
    let code = format!("Player#{:04X}", (std::process::id() * 7919) & 0xFFFF);
    let def = json!({
        "friendCode": code,
        "displayName": "SculkPlayer",
        "sharePresence": true,
        "relayUrl": "",
        "friends": [],
        "incomingRequests": [],
        "outgoingRequests": [],
        "blockedCodes": []
    });
    write_raw(&def);
    def
}

fn write_raw(raw: &Value) {
    let p = friends_path();
    if let Some(parent) = p.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let _ = fs::write(p, serde_json::to_string_pretty(raw).unwrap_or_default());
}

fn to_ui_state(raw: &Value) -> Value {
    let friend_code = raw
        .get("friendCode")
        .or_else(|| raw.pointer("/identity/friendCode"))
        .and_then(|v| v.as_str())
        .unwrap_or("Player#0000");
    let display_name = raw
        .get("displayName")
        .or_else(|| raw.pointer("/identity/displayName"))
        .and_then(|v| v.as_str())
        .unwrap_or("SculkPlayer");
    let share_presence = raw
        .get("sharePresence")
        .or_else(|| raw.pointer("/identity/sharePresence"))
        .and_then(|v| v.as_bool())
        .unwrap_or(true);
    let relay_url = raw
        .get("relayUrl")
        .or_else(|| raw.pointer("/identity/relayUrl"))
        .and_then(|v| v.as_str())
        .unwrap_or("");

    json!({
        "identity": {
            "friendCode": friend_code,
            "displayName": display_name,
            "sharePresence": share_presence,
            "relayUrl": relay_url
        },
        "friends": raw.get("friends").cloned().unwrap_or_else(|| json!([])),
        "incomingRequests": raw.get("incomingRequests").cloned().unwrap_or_else(|| json!([])),
        "outgoingRequests": raw.get("outgoingRequests").cloned().unwrap_or_else(|| json!([])),
        "blockedCodes": raw.get("blockedCodes").cloned().unwrap_or_else(|| json!([])),
        "relayConnected": false
    })
}

#[tauri::command]
pub fn friends_get_state() -> Value {
    to_ui_state(&read_raw())
}

#[tauri::command]
pub fn friends_update_profile(display_name: Option<String>, share_presence: Option<bool>) -> Value {
    let mut raw = read_raw();
    if let Some(obj) = raw.as_object_mut() {
        if let Some(n) = display_name {
            let clean = n.trim();
            if !clean.is_empty() {
                obj.insert(
                    "displayName".into(),
                    json!(clean.chars().take(24).collect::<String>()),
                );
            }
        }
        if let Some(sp) = share_presence {
            obj.insert("sharePresence".into(), json!(sp));
        }
    }
    write_raw(&raw);
    to_ui_state(&raw)
}

#[tauri::command]
pub fn friends_configure_relay(relay_url: String) -> Value {
    let mut raw = read_raw();
    if let Some(obj) = raw.as_object_mut() {
        obj.insert("relayUrl".into(), json!(relay_url.trim()));
    }
    write_raw(&raw);
    to_ui_state(&raw)
}

#[tauri::command]
pub fn friends_remove_friend(friend_code: String, also_block: bool) -> Value {
    let mut raw = read_raw();
    if let Some(arr) = raw.get_mut("friends").and_then(|v| v.as_array_mut()) {
        arr.retain(|f| f.get("friendCode").and_then(|v| v.as_str()) != Some(&friend_code));
    }
    if also_block {
        if let Some(arr) = raw.get_mut("blockedCodes").and_then(|v| v.as_array_mut()) {
            arr.push(json!(friend_code));
        }
    }
    write_raw(&raw);
    to_ui_state(&raw)
}

#[tauri::command]
pub fn friends_add_from_input(raw_input: String) -> Result<Value, String> {
    let text = raw_input.trim();
    if text.is_empty() {
        return Err("Paste a SculkDock Friend Card or Friend Code first.".into());
    }
    let mut name = "Friend".to_string();
    let mut code = text.to_string();
    let mut live_addr: Option<String> = None;

    // Parse format: "SculkDock Friend: Name (Player#1234) | Server: host:port"
    if let Some((left, right)) = text.split_once('|') {
        if let Some(addr) = right.split_once(':').map(|(_, v)| v.trim()).filter(|s| s.contains(':')) {
            live_addr = Some(addr.to_string());
        }
        if let Some(rest) = left.trim().strip_prefix("SculkDock Friend:") {
            if let Some((n_part, c_part)) = rest.trim().split_once('(') {
                name = n_part.trim().to_string();
                code = c_part.trim_end_matches(')').trim().to_string();
            }
        }
    } else if let Some(rest) = text.strip_prefix("SculkDock Friend:") {
        if let Some((n_part, c_part)) = rest.trim().split_once('(') {
            name = n_part.trim().to_string();
            code = c_part.trim_end_matches(')').trim().to_string();
        }
    }

    let mut raw = read_raw();
    if let Some(arr) = raw.get_mut("friends").and_then(|v| v.as_array_mut()) {
        arr.retain(|f| f.get("friendCode").and_then(|c| c.as_str()) != Some(&code));
        arr.insert(
            0,
            json!({
                "friendCode": code,
                "displayName": name,
                "status": if live_addr.is_some() { "hosting" } else { "offline" },
                "liveAddress": live_addr,
                "lastSeenAt": "2026-12-23T00:00:00.000Z",
                "addedAt": "2026-12-23T00:00:00.000Z"
            }),
        );
    }
    write_raw(&raw);
    Ok(json!({
        "state": to_ui_state(&raw),
        "mode": "card"
    }))
}

#[tauri::command]
pub fn friends_sync_relay() -> Value {
    to_ui_state(&read_raw())
}

#[tauri::command]
pub fn friends_export_my_card(live_bundle: Option<Value>) -> String {
    let raw = read_raw();
    let code = raw.get("friendCode").and_then(|v| v.as_str()).unwrap_or("Player#0000");
    let name = raw.get("displayName").and_then(|v| v.as_str()).unwrap_or("Player");
    let addr = live_bundle
        .as_ref()
        .and_then(|b| b.get("liveAddress"))
        .and_then(|v| v.as_str())
        .unwrap_or("");
    if !addr.is_empty() {
        format!("SculkDock Friend: {} ({}) | Server: {}", name, code, addr)
    } else {
        format!("SculkDock Friend: {} ({})", name, code)
    }
}

#[tauri::command]
pub async fn friends_ping_friend(friend_code: String) -> Value {
    let mut raw = read_raw();
    let addr_opt = raw
        .get("friends")
        .and_then(|v| v.as_array())
        .and_then(|arr| {
            arr.iter()
                .find(|f| f.get("friendCode").and_then(|c| c.as_str()) == Some(&friend_code))
        })
        .and_then(|f| f.get("liveAddress"))
        .and_then(|a| a.as_str())
        .map(String::from);

    if let Some(addr) = addr_opt.filter(|a| a.contains(':')) {
        if let Some((host, port_s)) = addr.rsplit_once(':') {
            let port = port_s.parse::<u16>().unwrap_or(25565);
            let ping = crate::coop_tunnel::coop_ping_server(host.to_string(), Some(port)).await;
            if let Some(arr) = raw.get_mut("friends").and_then(|v| v.as_array_mut()) {
                for f in arr.iter_mut() {
                    if f.get("friendCode").and_then(|c| c.as_str()) == Some(&friend_code) {
                        if let Some(obj) = f.as_object_mut() {
                            let online = ping.get("online").and_then(|v| v.as_bool()).unwrap_or(false);
                            obj.insert("status".into(), json!(if online { "hosting" } else { "offline" }));
                            obj.insert(
                                "latencyMs".into(),
                                ping.get("latencyMs").cloned().unwrap_or(Value::Null),
                            );
                            if let Some(po) = ping.get("playersOnline") {
                                obj.insert("playersOnline".into(), po.clone());
                            }
                            if let Some(pm) = ping.get("playersMax") {
                                obj.insert("playersMax".into(), pm.clone());
                            }
                        }
                    }
                }
            }
            write_raw(&raw);
        }
    }
    to_ui_state(&raw)
}
