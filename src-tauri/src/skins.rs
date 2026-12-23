use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde_json::{json, Value};
use std::fs;
use std::path::PathBuf;

const PACK_NAME: &str = "SculkDock-Active-Skin.zip";

#[tauri::command]
pub fn skins_get_applied_status(root_path: String) -> Value {
    let root = PathBuf::from(&root_path);
    let pack = root.join("resourcepacks").join(PACK_NAME);
    let installed = pack.exists();
    let mut active = false;
    if installed {
        if let Ok(raw) = fs::read_to_string(root.join("options.txt")) {
            active = raw.contains(&format!("file/{}", PACK_NAME));
        }
    }
    json!({
        "installed": installed,
        "active": active
    })
}

#[tauri::command]
pub fn skins_remove_applied_pack(root_path: String) -> Result<bool, String> {
    let root = PathBuf::from(&root_path);
    let pack = root.join("resourcepacks").join(PACK_NAME);
    if pack.exists() {
        fs::remove_file(&pack).map_err(|e| e.to_string())?;
    }
    Ok(true)
}

#[tauri::command]
pub async fn skins_fetch_texture(texture_url: String) -> Result<String, String> {
    if texture_url.starts_with("data:image/png;base64,") {
        return Ok(texture_url);
    }
    let safe_url = texture_url.replace("http://", "https://");
    if !safe_url.starts_with("https://") {
        return Err("Only HTTPS skin texture URLs are allowed.".into());
    }
    let resp = reqwest::get(&safe_url).await.map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("Failed fetching skin texture (HTTP {})", resp.status()));
    }
    let bytes = resp.bytes().await.map_err(|e| e.to_string())?;
    Ok(format!("data:image/png;base64,{}", STANDARD.encode(bytes)))
}
