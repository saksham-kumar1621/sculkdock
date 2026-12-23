use serde_json::{json, Value};
use sha1::{Digest, Sha1};
use std::fs;
use std::path::{Path, PathBuf};

fn sha1_file(path: &Path) -> String {
    if !path.is_file() {
        return String::new();
    }
    match fs::read(path) {
        Ok(b) => {
            let mut h = Sha1::new();
            h.update(&b);
            hex::encode(h.finalize())
        }
        Err(_) => String::new(),
    }
}

fn dir_size(path: &Path) -> u64 {
    if path.is_file() {
        return fs::metadata(path).map(|m| m.len()).unwrap_or(0);
    }
    walkdir::WalkDir::new(path)
        .max_depth(3)
        .into_iter()
        .flatten()
        .filter_map(|e| e.metadata().ok())
        .filter(|m| m.is_file())
        .map(|m| m.len())
        .sum()
}

fn read_active_shader(root: &Path) -> (Option<String>, Option<String>) {
    let iris = root.join("config").join("iris.properties");
    if let Ok(raw) = fs::read_to_string(&iris) {
        for line in raw.lines() {
            if let Some(val) = line.strip_prefix("shaderPack=") {
                let clean = val.trim();
                let active = if clean.is_empty() || clean == "(internal)" || clean == "OFF" {
                    None
                } else {
                    Some(clean.to_string())
                };
                return (active, Some(iris.to_string_lossy().to_string()));
            }
        }
        return (None, Some(iris.to_string_lossy().to_string()));
    }
    let of = root.join("optionsshaders.txt");
    if let Ok(raw) = fs::read_to_string(&of) {
        for line in raw.lines() {
            if let Some(val) = line.strip_prefix("shaderPack=") {
                let clean = val.trim();
                let active = if clean.is_empty() || clean == "OFF" {
                    None
                } else {
                    Some(clean.to_string())
                };
                return (active, Some(of.to_string_lossy().to_string()));
            }
        }
    }
    (None, None)
}

fn read_resource_pack_order(root: &Path) -> Vec<String> {
    let options = root.join("options.txt");
    let Ok(raw) = fs::read_to_string(&options) else {
        return Vec::new();
    };
    for line in raw.lines() {
        if let Some(val) = line.strip_prefix("resourcePacks:") {
            if let Ok(arr) = serde_json::from_str::<Vec<String>>(val.trim()) {
                return arr;
            }
        }
    }
    Vec::new()
}

#[tauri::command]
pub fn content_get_shader_status(root_path: String) -> Value {
    let root = PathBuf::from(&root_path);
    let mods_dir = root.join("mods");
    let mut has_iris = false;
    let mut has_oculus = false;
    let mut has_optifine = false;

    if let Ok(entries) = fs::read_dir(&mods_dir) {
        for e in entries.flatten() {
            let n = e.file_name().to_string_lossy().to_lowercase();
            if !n.ends_with(".jar") {
                continue;
            }
            if n.contains("iris") {
                has_iris = true;
            }
            if n.contains("oculus") {
                has_oculus = true;
            }
            if n.contains("optifine") {
                has_optifine = true;
            }
        }
    }

    let (active_shader, cfg_path) = read_active_shader(&root);
    json!({
        "hasIris": has_iris,
        "hasOculus": has_oculus,
        "hasOptifine": has_optifine,
        "activeShaderName": active_shader,
        "configFilePath": cfg_path,
        "isGameRunning": false
    })
}

#[tauri::command]
pub fn content_get_installed_packs(root_path: String, content_type: String) -> Vec<Value> {
    let root = PathBuf::from(&root_path);
    let is_shader = content_type == "shader";
    let dir = root.join(if is_shader { "shaderpacks" } else { "resourcepacks" });
    let (active_shader, _) = read_active_shader(&root);
    let rp_order = read_resource_pack_order(&root);

    let mut out = Vec::new();
    let Ok(entries) = fs::read_dir(&dir) else {
        return out;
    };

    for e in entries.flatten() {
        let p = e.path();
        let file_name = e.file_name().to_string_lossy().to_string();
        let lower = file_name.to_lowercase();
        let is_dir = p.is_dir();
        if !is_dir && !lower.ends_with(".zip") && !lower.ends_with(".zip.disabled") {
            continue;
        }
        let enabled = !lower.ends_with(".disabled");
        let clean_name = file_name
            .trim_end_matches(".disabled")
            .trim_end_matches(".zip")
            .to_string();

        let (is_active, priority_idx) = if is_shader {
            (
                active_shader
                    .as_deref()
                    .map(|a| a.eq_ignore_ascii_case(&file_name) || a.eq_ignore_ascii_case(&clean_name))
                    .unwrap_or(false),
                None,
            )
        } else {
            let key = format!("file/{}", file_name);
            let idx = rp_order.iter().position(|r| r == &key);
            (idx.is_some(), idx)
        };

        out.push(json!({
            "fileName": file_name,
            "filePath": p.to_string_lossy(),
            "fileSize": dir_size(&p),
            "contentType": content_type,
            "name": clean_name,
            "enabled": enabled,
            "isActive": is_active,
            "isDirectory": is_dir,
            "priorityIndex": priority_idx,
            "dateModified": "",
            "sha1": sha1_file(&p)
        }));
    }

    out
}

#[tauri::command]
pub fn content_toggle_pack(root_path: String, file_path: String) -> Result<bool, String> {
    let root = PathBuf::from(&root_path);
    let src = PathBuf::from(&file_path);
    if !src.starts_with(&root) {
        return Err("Access denied: path outside instance root.".into());
    }
    let name = src.file_name().and_then(|n| n.to_str()).ok_or("Invalid filename")?;
    let (next_name, enabled) = if name.to_lowercase().ends_with(".disabled") {
        (name[..name.len() - ".disabled".len()].to_string(), true)
    } else {
        (format!("{}.disabled", name), false)
    };
    let dest = src.parent().ok_or("Invalid parent")?.join(next_name);
    fs::rename(&src, &dest).map_err(|e| e.to_string())?;
    Ok(enabled)
}

#[tauri::command]
pub fn content_set_active_shader(root_path: String, shader_file_name: Option<String>) -> Result<Value, String> {
    let root = PathBuf::from(&root_path);
    let cfg_dir = root.join("config");
    fs::create_dir_all(&cfg_dir).map_err(|e| e.to_string())?;
    let iris_path = cfg_dir.join("iris.properties");
    let target = shader_file_name.unwrap_or_default();

    let existing = fs::read_to_string(&iris_path).unwrap_or_default();
    let mut found = false;
    let mut lines: Vec<String> = existing
        .lines()
        .map(|l| {
            if l.starts_with("shaderPack=") {
                found = true;
                format!("shaderPack={}", target)
            } else {
                l.to_string()
            }
        })
        .collect();
    if !found {
        lines.push(format!("shaderPack={}", target));
    }
    fs::write(&iris_path, format!("{}\n", lines.join("\n"))).map_err(|e| e.to_string())?;
    Ok(content_get_shader_status(root_path))
}

#[tauri::command]
pub fn content_reorder_resource_packs(root_path: String, ordered_filenames: Vec<String>) -> Result<Vec<String>, String> {
    let root = PathBuf::from(&root_path);
    let options = root.join("options.txt");
    let formatted: Vec<String> = ordered_filenames
        .iter()
        .map(|n| if n.starts_with("file/") || n == "vanilla" { n.clone() } else { format!("file/{}", n) })
        .collect();
    let serialized = serde_json::to_string(&formatted).map_err(|e| e.to_string())?;

    let existing = fs::read_to_string(&options).unwrap_or_default();
    let mut found = false;
    let mut lines: Vec<String> = existing
        .lines()
        .map(|l| {
            if l.starts_with("resourcePacks:") {
                found = true;
                format!("resourcePacks:{}", serialized)
            } else {
                l.to_string()
            }
        })
        .collect();
    if !found {
        lines.push(format!("resourcePacks:{}", serialized));
    }
    fs::write(&options, format!("{}\n", lines.join("\n"))).map_err(|e| e.to_string())?;
    Ok(ordered_filenames)
}

#[tauri::command]
pub fn content_delete_pack(root_path: String, file_path: String) -> Result<bool, String> {
    let root = PathBuf::from(&root_path);
    let target = PathBuf::from(&file_path);
    if !target.starts_with(&root) {
        return Err("Access denied: path outside instance root.".into());
    }
    if target.is_dir() {
        fs::remove_dir_all(&target).map_err(|e| e.to_string())?;
    } else if target.is_file() {
        fs::remove_file(&target).map_err(|e| e.to_string())?;
    }
    Ok(true)
}
