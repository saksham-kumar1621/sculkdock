use serde_json::{json, Value};
use sha1::{Digest, Sha1};
use std::fs;
use std::path::PathBuf;

fn accounts_path() -> PathBuf {
    let app_data = std::env::var("APPDATA").unwrap_or_else(|_| {
        let home = std::env::var("USERPROFILE").unwrap_or_else(|_| ".".into());
        format!("{}\\AppData\\Roaming", home)
    });
    PathBuf::from(app_data).join("SculkDock").join("sculkdock-accounts.json")
}

pub(crate) fn offline_uuid(username: &str) -> String {
    let mut h = Sha1::new();
    h.update(format!("OfflinePlayer:{}", username).as_bytes());
    let b = h.finalize();
    format!(
        "{:02x}{:02x}{:02x}{:02x}-{:02x}{:02x}-3{:x}{:02x}-{:02x}{:02x}-{:02x}{:02x}{:02x}{:02x}{:02x}{:02x}",
        b[0], b[1], b[2], b[3],
        b[4], b[5],
        b[6] & 0x0f, b[7],
        (b[8] & 0x3f) | 0x80, b[9],
        b[10], b[11], b[12], b[13], b[14], b[15]
    )
}

fn save_state(state: &Value) {
    let p = accounts_path();
    if let Some(parent) = p.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let _ = fs::write(p, serde_json::to_string_pretty(state).unwrap_or_default());
}

#[tauri::command]
pub fn accounts_get_state() -> Value {
    let p = accounts_path();
    if let Ok(raw) = fs::read_to_string(&p) {
        if let Ok(val) = serde_json::from_str::<Value>(&raw) {
            return val;
        }
    }
    json!({
        "activeAccountId": null,
        "accounts": []
    })
}

#[tauri::command]
pub fn accounts_add_offline(username: String) -> Result<Value, String> {
    let clean = username.trim().to_string();
    let valid = (3..=16).contains(&clean.len())
        && clean.chars().all(|c| c.is_ascii_alphanumeric() || c == '_');
    if !valid {
        return Err("Username must be 3–16 characters (letters, numbers, underscore).".into());
    }

    let mut state = accounts_get_state();
    let id = format!("offline_{}", clean.to_lowercase());
    let mut exists = false;
    if let Some(arr) = state.get("accounts").and_then(|v| v.as_array()) {
        exists = arr
            .iter()
            .any(|a| a.get("id").and_then(|v| v.as_str()) == Some(&id));
    }

    if !exists {
        let entry = json!({
            "id": id,
            "type": "offline",
            "username": clean,
            "uuid": offline_uuid(&clean),
            "avatarUrl": format!("https://minotar.net/helm/{}/64.png", clean),
            "addedAt": "2026-12-23T00:00:00.000Z"
        });
        if let Some(arr) = state.get_mut("accounts").and_then(|v| v.as_array_mut()) {
            arr.push(entry);
        }
    }
    if let Value::Object(map) = &mut state {
        map.insert("activeAccountId".into(), json!(id));
    }
    save_state(&state);
    Ok(state)
}

#[tauri::command]
pub fn accounts_select(account_id: String) -> Value {
    let mut state = accounts_get_state();
    if let Value::Object(map) = &mut state {
        map.insert("activeAccountId".into(), json!(account_id));
    }
    save_state(&state);
    state
}

#[tauri::command]
pub fn accounts_remove(account_id: String) -> Value {
    let mut state = accounts_get_state();
    if let Some(arr) = state.get_mut("accounts").and_then(|v| v.as_array_mut()) {
        arr.retain(|a| a.get("id").and_then(|v| v.as_str()) != Some(&account_id));
    }
    let fallback = state
        .get("accounts")
        .and_then(|v| v.as_array())
        .and_then(|a| a.first())
        .and_then(|f| f.get("id").and_then(|v| v.as_str()))
        .map(String::from);
    if state.get("activeAccountId").and_then(|v| v.as_str()) == Some(&account_id) {
        if let Value::Object(map) = &mut state {
            map.insert("activeAccountId".into(), json!(fallback));
        }
    }
    save_state(&state);
    state
}
