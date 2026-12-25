use serde_json::{json, Value};
use std::fs;
use std::path::PathBuf;

pub fn config_path() -> PathBuf {
    let app_data = std::env::var("APPDATA").unwrap_or_else(|_| {
        let home = std::env::var("USERPROFILE").unwrap_or_else(|_| ".".into());
        format!("{}\\AppData\\Roaming", home)
    });
    PathBuf::from(app_data).join("SculkDock").join("config.json")
}

fn default_settings() -> Value {
    json!({
        "selectedInstanceId": null,
        "customInstances": [],
        "theme": "dark",
        "maxConcurrentDownloads": 3,
        "autoResolveDependencies": true,
        "checkUpdatesOnLaunch": true,
        "activeGameVersion": "1.21.4",
        "activeLoader": "fabric",
        "firstLaunchDone": false,
        "ramAllocationMB": 4096,
        "keepLauncherOpen": true,
        "lowRamMode": "auto",
        "startupAnimation": true
    })
}

#[tauri::command]
pub fn settings_get() -> Value {
    let path = config_path();
    let mut base = default_settings();
    if let Ok(raw) = fs::read_to_string(&path) {
        if let Ok(Value::Object(map)) = serde_json::from_str::<Value>(&raw) {
            if let Value::Object(base_map) = &mut base {
                for (k, v) in map {
                    base_map.insert(k, v);
                }
            }
        }
    } else if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
        let _ = fs::write(&path, serde_json::to_string_pretty(&base).unwrap_or_default());
    }
    base
}

#[tauri::command]
pub fn settings_save(patch: Value) -> Result<Value, String> {
    let path = config_path();
    let mut current = settings_get();
    if let (Value::Object(cur), Value::Object(p)) = (&mut current, patch) {
        for (k, v) in p {
            cur.insert(k, v);
        }
    }
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let body = serde_json::to_string_pretty(&current).map_err(|e| e.to_string())?;
    fs::write(&path, body).map_err(|e| e.to_string())?;
    Ok(current)
}
