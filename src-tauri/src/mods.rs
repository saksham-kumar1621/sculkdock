use serde_json::{json, Value};
use sha1::{Digest, Sha1};
use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use zip::ZipArchive;

#[derive(Debug, Clone, Default)]
pub struct JarMeta {
    pub mod_id: Option<String>,
    pub name: Option<String>,
    pub version: Option<String>,
    pub loader: Option<String>,
}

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

/// Extracts a normalized mod base key from a JAR filename (e.g.
/// `iris-fabric-1.12.3+mc26.3.jar` and `iris-1.7.6+mc1.20.1.jar` both -> `"iris"`).
pub fn extract_jar_base_key(file_name: &str) -> String {
    let lower = file_name
        .to_lowercase()
        .trim_end_matches(".disabled")
        .trim_end_matches(".jar")
        .to_string();
    let skip_tokens = ["fabric", "forge", "neoforge", "quilt", "mc", "client", "universal", "release"];
    let mut parts: Vec<&str> = Vec::new();
    for seg in lower.split(['-', '_', '+']) {
        if seg.is_empty() {
            continue;
        }
        let first = seg.chars().next().unwrap_or(' ');
        if first.is_ascii_digit()
            || (seg.starts_with('v') && seg.chars().nth(1).map(|c| c.is_ascii_digit()).unwrap_or(false))
            || (seg.starts_with("mc") && seg.chars().nth(2).map(|c| c.is_ascii_digit()).unwrap_or(false))
        {
            break;
        }
        if skip_tokens.contains(&seg) {
            continue;
        }
        parts.push(seg);
    }
    if parts.is_empty() {
        lower
    } else {
        parts.join("-")
    }
}

/// Extracts an explicit Minecraft version tag embedded in a mod filename, if present
/// (e.g. `iris-1.7.6+mc1.20.1.jar` -> `Some("1.20.1")`, `iris-fabric-1.12.3+mc26.3.jar` -> `Some("26.3")`).
pub fn extract_jar_mc_version(file_name: &str) -> Option<String> {
    let lower = file_name
        .to_lowercase()
        .trim_end_matches(".disabled")
        .trim_end_matches(".jar")
        .to_string();
    for seg in lower.split(['+', '-', '_']) {
        let stripped = seg.strip_prefix("mc").unwrap_or(seg);
        let is_mc_token = seg.starts_with("mc")
            && stripped
                .chars()
                .next()
                .map(|c| c.is_ascii_digit())
                .unwrap_or(false);
        if is_mc_token {
            if let Some(ver) = crate::instances::extract_mc_version(stripped) {
                return Some(ver);
            }
        }
    }
    None
}

fn parse_toml_field(raw: &str, key: &str) -> Option<String> {
    for line in raw.lines() {
        let t = line.trim();
        if t.starts_with('#') {
            continue;
        }
        if let Some(rest) = t.strip_prefix(key) {
            let after_eq = rest.trim_start().strip_prefix('=')?;
            let val = after_eq.trim().trim_matches('"').trim_matches('\'').trim();
            if !val.is_empty() && !val.starts_with("${") {
                return Some(val.to_string());
            }
        }
    }
    None
}

/// Reads real mod metadata from `fabric.mod.json`, `quilt.mod.json`, or `META-INF/(neoforge.)mods.toml`.
pub fn read_jar_metadata(path: &Path) -> JarMeta {
    let Ok(f) = fs::File::open(path) else {
        return JarMeta::default();
    };
    let Ok(mut archive) = ZipArchive::new(f) else {
        return JarMeta::default();
    };

    // 1. Fabric
    if let Ok(mut entry) = archive.by_name("fabric.mod.json") {
        let mut raw = String::new();
        if entry.read_to_string(&mut raw).is_ok() {
            if let Ok(v) = serde_json::from_str::<Value>(&raw) {
                return JarMeta {
                    mod_id: v.get("id").and_then(|x| x.as_str()).map(|s| s.to_lowercase()),
                    name: v.get("name").and_then(|x| x.as_str()).map(String::from),
                    version: v.get("version").and_then(|x| x.as_str()).map(String::from),
                    loader: Some("fabric".into()),
                };
            }
        }
    }

    // 2. Quilt
    if let Ok(mut entry) = archive.by_name("quilt.mod.json") {
        let mut raw = String::new();
        if entry.read_to_string(&mut raw).is_ok() {
            if let Ok(v) = serde_json::from_str::<Value>(&raw) {
                return JarMeta {
                    mod_id: v
                        .pointer("/quilt_loader/id")
                        .and_then(|x| x.as_str())
                        .map(|s| s.to_lowercase()),
                    name: v
                        .pointer("/quilt_loader/metadata/name")
                        .and_then(|x| x.as_str())
                        .map(String::from),
                    version: v
                        .pointer("/quilt_loader/version")
                        .and_then(|x| x.as_str())
                        .map(String::from),
                    loader: Some("quilt".into()),
                };
            }
        }
    }

    // 3. NeoForge
    if let Ok(mut entry) = archive.by_name("META-INF/neoforge.mods.toml") {
        let mut raw = String::new();
        if entry.read_to_string(&mut raw).is_ok() {
            return JarMeta {
                mod_id: parse_toml_field(&raw, "modId").map(|s| s.to_lowercase()),
                name: parse_toml_field(&raw, "displayName"),
                version: parse_toml_field(&raw, "version"),
                loader: Some("neoforge".into()),
            };
        }
    }

    // 4. Forge
    if let Ok(mut entry) = archive.by_name("META-INF/mods.toml") {
        let mut raw = String::new();
        if entry.read_to_string(&mut raw).is_ok() {
            return JarMeta {
                mod_id: parse_toml_field(&raw, "modId").map(|s| s.to_lowercase()),
                name: parse_toml_field(&raw, "displayName"),
                version: parse_toml_field(&raw, "version"),
                loader: Some("forge".into()),
            };
        }
    }

    JarMeta::default()
}

pub fn jar_identity_key(path: &Path, file_name: &str) -> String {
    let meta = read_jar_metadata(path);
    meta.mod_id
        .filter(|id| !id.trim().is_empty())
        .unwrap_or_else(|| extract_jar_base_key(file_name))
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

        let jm = read_jar_metadata(&path);
        let display_name = jm
            .name
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| clean_mod_name(&file_name));
        let mod_id = jm.mod_id;
        let mc_ver = extract_jar_mc_version(&file_name);

        let mut obj = json!({
            "fileName": file_name,
            "filePath": path.to_string_lossy(),
            "fileSize": size,
            "name": display_name,
            "enabled": enabled,
            "dateModified": modified,
            "sha1": compute_sha1(&path)
        });
        if let Some(m) = obj.as_object_mut() {
            if let Some(id) = mod_id {
                m.insert("modId".into(), json!(id));
            }
            if let Some(ver) = jm.version {
                m.insert("version".into(), json!(ver));
            }
            if let Some(ld) = jm.loader {
                m.insert("loader".into(), json!(ld));
            }
            if let Some(mv) = mc_ver {
                m.insert("mcVersion".into(), json!(mv));
            }
        }
        out.push(obj);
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
    let parent = src.parent().ok_or("Invalid parent dir")?;
    let name = src.file_name().and_then(|n| n.to_str()).ok_or("Invalid filename")?;
    let (new_name, enabled) = if name.to_lowercase().ends_with(".jar.disabled") {
        (name[..name.len() - ".disabled".len()].to_string(), true)
    } else if name.to_lowercase().ends_with(".jar") {
        (format!("{}.disabled", name), false)
    } else {
        return Err("Only .jar mod files can be toggled.".into());
    };
    let dest = parent.join(&new_name);
    fs::rename(&src, &dest).map_err(|e| e.to_string())?;

    // When enabling a mod, auto-disable any other active duplicate JAR with the same modId/base key
    // so Minecraft never crashes with DuplicateModException!
    if enabled {
        let my_key = jar_identity_key(&dest, &new_name);
        if my_key.len() >= 2 {
            if let Ok(entries) = fs::read_dir(parent) {
                for e in entries.flatten() {
                    let other_path = e.path();
                    if other_path == dest || !other_path.is_file() {
                        continue;
                    }
                    let other_name = e.file_name().to_string_lossy().to_string();
                    if !other_name.to_lowercase().ends_with(".jar") {
                        continue;
                    }
                    if jar_identity_key(&other_path, &other_name) == my_key {
                        let _ = fs::rename(&other_path, parent.join(format!("{}.disabled", other_name)));
                    }
                }
            }
        }
    }

    let size = fs::metadata(&dest).map(|m| m.len()).unwrap_or(0);
    let jm = read_jar_metadata(&dest);
    let mut obj = json!({
        "fileName": new_name,
        "filePath": dest.to_string_lossy(),
        "fileSize": size,
        "name": jm.name.unwrap_or_else(|| clean_mod_name(&new_name)),
        "enabled": enabled,
        "dateModified": "",
        "sha1": compute_sha1(&dest)
    });
    if let Some(m) = obj.as_object_mut() {
        if let Some(id) = jm.mod_id {
            m.insert("modId".into(), json!(id));
        }
        if let Some(ver) = jm.version {
            m.insert("version".into(), json!(ver));
        }
        if let Some(ld) = jm.loader {
            m.insert("loader".into(), json!(ld));
        }
    }
    Ok(obj)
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
