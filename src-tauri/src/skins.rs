use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde_json::{json, Value};
use std::fs;
use std::io::Write;
use std::path::PathBuf;
use zip::write::SimpleFileOptions;
use zip::ZipWriter;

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

#[tauri::command]
pub async fn skins_lookup_username(username: String) -> Result<Value, String> {
    let clean = username.trim();
    if clean.is_empty() || clean.len() > 16 || !clean.chars().all(|c| c.is_ascii_alphanumeric() || c == '_') {
        return Err("Enter a valid Minecraft Java username (3–16 chars).".into());
    }

    let client = reqwest::Client::builder()
        .user_agent("SculkDock-Rust/1.2.3")
        .build()
        .map_err(|e| e.to_string())?;

    let profile_url = format!("https://api.mojang.com/users/profiles/minecraft/{}", clean);
    let resp = client.get(&profile_url).send().await.map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("Player '{}' not found on Mojang.", clean));
    }
    let profile: Value = resp.json().await.map_err(|e| e.to_string())?;
    let uuid = profile
        .get("id")
        .and_then(|v| v.as_str())
        .ok_or("Missing player UUID.")?;
    let exact_name = profile
        .get("name")
        .and_then(|v| v.as_str())
        .unwrap_or(clean);

    let session_url = format!(
        "https://sessionserver.mojang.com/session/minecraft/profile/{}",
        uuid
    );
    let sresp = client.get(&session_url).send().await.map_err(|e| e.to_string())?;
    let sjson: Value = sresp.json().await.map_err(|e| e.to_string())?;
    let prop_val = sjson
        .get("properties")
        .and_then(|v| v.as_array())
        .and_then(|arr| {
            arr.iter()
                .find(|p| p.get("name").and_then(|n| n.as_str()) == Some("textures"))
        })
        .and_then(|p| p.get("value"))
        .and_then(|v| v.as_str())
        .ok_or("No skin texture found for this player.")?;

    let decoded = STANDARD.decode(prop_val).map_err(|e| e.to_string())?;
    let tex_meta: Value = serde_json::from_slice(&decoded).map_err(|e| e.to_string())?;
    let skin_url = tex_meta
        .pointer("/textures/SKIN/url")
        .and_then(|v| v.as_str())
        .ok_or("Player has no custom skin URL.")?
        .replace("http://", "https://");
    let variant = if tex_meta
        .pointer("/textures/SKIN/metadata/model")
        .and_then(|v| v.as_str())
        == Some("slim")
    {
        "slim"
    } else {
        "classic"
    };

    let data_url = skins_fetch_texture(skin_url.clone()).await?;
    Ok(json!({
        "name": exact_name,
        "username": exact_name,
        "variant": variant,
        "dataUrl": data_url,
        "sourceUrl": skin_url
    }))
}

#[tauri::command]
pub fn skins_apply_resource_pack(
    root_path: String,
    data_url: String,
    skin_name: String,
    variant: String,
) -> Result<Value, String> {
    let root = PathBuf::from(&root_path);
    let rp_dir = root.join("resourcepacks");
    fs::create_dir_all(&rp_dir).map_err(|e| e.to_string())?;

    let b64 = data_url
        .split_once("base64,")
        .map(|(_, rest)| rest)
        .unwrap_or(&data_url);
    let png_bytes = STANDARD
        .decode(b64.trim())
        .map_err(|e| format!("Invalid skin PNG data: {}", e))?;

    let pack_path = rp_dir.join(PACK_NAME);
    let file = fs::File::create(&pack_path).map_err(|e| e.to_string())?;
    let mut zip = ZipWriter::new(file);
    let opts = SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);

    let mcmeta = json!({
        "pack": {
            "pack_format": 34,
            "supported_formats": [15, 99],
            "description": format!("SculkDock Skin: {} ({})", skin_name, variant)
        }
    });
    zip.start_file("pack.mcmeta", opts).map_err(|e| e.to_string())?;
    zip.write_all(serde_json::to_string_pretty(&mcmeta).unwrap_or_default().as_bytes())
        .map_err(|e| e.to_string())?;

    // Cover both modern 1.19.3+ (player/wide|slim/) and legacy (steve.png/alex.png) paths
    let tex_paths = [
        "assets/minecraft/textures/entity/player/wide/steve.png",
        "assets/minecraft/textures/entity/player/slim/alex.png",
        "assets/minecraft/textures/entity/steve.png",
        "assets/minecraft/textures/entity/alex.png",
    ];
    for tp in tex_paths {
        zip.start_file(tp, opts).map_err(|e| e.to_string())?;
        zip.write_all(&png_bytes).map_err(|e| e.to_string())?;
    }
    zip.finish().map_err(|e| e.to_string())?;

    // Activate resource pack in options.txt if present
    let options_path = root.join("options.txt");
    let pack_key = format!("file/{}", PACK_NAME);
    let mut options_updated = false;
    if options_path.exists() {
        if let Ok(raw) = fs::read_to_string(&options_path) {
            let mut found = false;
            let lines: Vec<String> = raw
                .lines()
                .map(|l| {
                    if let Some(rest) = l.strip_prefix("resourcePacks:") {
                        found = true;
                        let mut arr: Vec<String> =
                            serde_json::from_str(rest.trim()).unwrap_or_else(|_| vec!["vanilla".into()]);
                        if !arr.contains(&pack_key) {
                            arr.push(pack_key.clone());
                        }
                        options_updated = true;
                        format!("resourcePacks:{}", serde_json::to_string(&arr).unwrap_or_default())
                    } else {
                        l.to_string()
                    }
                })
                .collect();
            let final_text = if found {
                format!("{}\n", lines.join("\n"))
            } else {
                options_updated = true;
                format!("{}\nresourcePacks:[\"vanilla\",\"{}\"]\n", raw.trim_end(), pack_key)
            };
            let _ = fs::write(&options_path, final_text);
        }
    }

    Ok(json!({
        "success": true,
        "packFileName": PACK_NAME,
        "packPath": pack_path.to_string_lossy(),
        "optionsUpdated": options_updated,
        "message": format!("Applied \"{}\" ({}) via {}.", skin_name, variant, PACK_NAME)
    }))
}
