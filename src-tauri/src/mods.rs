use serde_json::{json, Value};
use sha1::{Digest, Sha1};
use std::fs;
use std::path::{Path, PathBuf};

fn compute_sha1(path: &Path) -> String {
    match fs::read(path) {
        Ok(bytes) => {
            let mut h = Sha1::new();
            h.update(&bytes);
            hex::encode(h.finalize())
        }
        Err(_) => String::new(),
    }
}

fn clean_mod_name(file_name: &str) -> String {
    let stem = file_name
        .trim_end_matches(".disabled")
        .trim_end_matches(".jar");
    stem.replace(['-', '_'], " ")
}

#[tauri::command]
pub fn mods_get_installed(mods_dir: String) -> Vec<Value> {
    let dir = PathBuf::from(&mods_dir);
    let mut out = Vec::new();
    let Ok(entries) = fs::read_dir(&dir) else {
        return out;
    };

    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let file_name = entry.file_name().to_string_lossy().to_string();
        let lower = file_name.to_lowercase();
        let enabled = lower.ends_with(".jar");
        if !enabled && !lower.ends_with(".jar.disabled") {
            continue;
        }
        let meta = fs::metadata(&path).ok();
        let size = meta.as_ref().map(|m| m.len()).unwrap_or(0);
        let modified = meta
            .and_then(|m| m.modified().ok())
            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|d| d.as_secs().to_string())
            .unwrap_or_default();

        out.push(json!({
            "fileName": file_name,
            "filePath": path.to_string_lossy(),
            "fileSize": size,
            "name": clean_mod_name(&file_name),
            "enabled": enabled,
            "dateModified": modified,
            "sha1": compute_sha1(&path)
        }));
    }

    out.sort_by(|a, b| {
        a.get("fileName")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_lowercase()
            .cmp(&b.get("fileName").and_then(|v| v.as_str()).unwrap_or("").to_lowercase())
    });
    out
}

#[tauri::command]
pub fn mods_toggle(file_path: String) -> Result<Value, String> {
    let src = PathBuf::from(&file_path);
    if !src.exists() {
        return Err("Mod file not found.".into());
    }
    let name = src.file_name().and_then(|n| n.to_str()).ok_or("Invalid filename")?;
    let (new_name, enabled) = if name.to_lowercase().ends_with(".jar.disabled") {
        (name[..name.len() - ".disabled".len()].to_string(), true)
    } else if name.to_lowercase().ends_with(".jar") {
        (format!("{}.disabled", name), false)
    } else {
        return Err("Only .jar mod files can be toggled.".into());
    };
    let dest = src.parent().ok_or("Invalid parent dir")?.join(&new_name);
    fs::rename(&src, &dest).map_err(|e| e.to_string())?;
    let size = fs::metadata(&dest).map(|m| m.len()).unwrap_or(0);
    Ok(json!({
        "fileName": new_name,
        "filePath": dest.to_string_lossy(),
        "fileSize": size,
        "name": clean_mod_name(&new_name),
        "enabled": enabled,
        "dateModified": "",
        "sha1": compute_sha1(&dest)
    }))
}

#[tauri::command]
pub fn mods_uninstall(file_path: String) -> Result<bool, String> {
    let path = PathBuf::from(&file_path);
    let lower = path.to_string_lossy().to_lowercase();
    if !lower.ends_with(".jar") && !lower.ends_with(".jar.disabled") {
        return Err("Refused to delete non-mod file.".into());
    }
    if path.exists() {
        fs::remove_file(&path).map_err(|e| e.to_string())?;
    }
    Ok(true)
}

#[tauri::command]
pub fn mods_open_folder(mods_dir: String) -> Result<(), String> {
    let path = PathBuf::from(&mods_dir);
    let _ = fs::create_dir_all(&path);
    open::that(&path).map_err(|e| e.to_string())
}
