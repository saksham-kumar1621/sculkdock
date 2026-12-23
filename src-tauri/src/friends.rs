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
    let code = format!(
        "Player#{:04X}",
        (std::process::id() * 7919) & 0xFFFF
    );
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

/// Converts Electron's flat `sculkdock-friends.json` into the UI's `FriendsState` shape cleanly.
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
