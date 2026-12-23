use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::fs;
use std::path::{Path, PathBuf};

fn vault_dir(root: &Path) -> PathBuf {
    root.join(".modvault")
}

fn state_file(root: &Path) -> PathBuf {
    vault_dir(root).join("vault-state.json")
}

fn snapshots_dir(root: &Path) -> PathBuf {
    vault_dir(root).join("snapshots")
}

fn sha256_file(path: &Path) -> String {
    match fs::read(path) {
        Ok(b) => {
            let mut h = Sha256::new();
            h.update(&b);
            hex::encode(h.finalize())
        }
        Err(_) => String::new(),
    }
}

fn now_iso_approx() -> String {
    let secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    format!("unix-{}", secs)
}

fn calc_store_bytes(root: &Path) -> u64 {
    let dir = vault_dir(root);
    if !dir.exists() {
        return 0;
    }
    walkdir::WalkDir::new(dir)
        .into_iter()
        .flatten()
        .filter_map(|e| e.metadata().ok())
        .filter(|m| m.is_file())
        .map(|m| m.len())
        .sum()
}

fn read_state(root: &Path, loader: &str, game_version: &str) -> Value {
    let sf = state_file(root);
    if let Ok(raw) = fs::read_to_string(&sf) {
        if let Ok(mut parsed) = serde_json::from_str::<Value>(&raw) {
            if let Value::Object(map) = &mut parsed {
                map.insert("storeBytes".into(), json!(calc_store_bytes(root)));
            }
            return parsed;
        }
    }
    json!({
        "activeProfileId": "default",
        "profiles": [{
            "id": "default",
            "name": "Default Profile",
            "description": "Primary active instance profile",
            "loader": loader,
            "gameVersion": game_version,
            "createdAt": now_iso_approx(),
            "updatedAt": now_iso_approx(),
            "entries": []
        }],
        "snapshots": [],
        "storeBytes": calc_store_bytes(root)
    })
}

fn write_state(root: &Path, state: &Value) -> Result<(), String> {
    let dir = vault_dir(root);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    fs::write(state_file(root), serde_json::to_string_pretty(state).unwrap_or_default())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn profiles_get_state(root_path: String, loader: Option<String>, game_version: Option<String>) -> Value {
    let root = PathBuf::from(&root_path);
    read_state(
        &root,
        loader.as_deref().unwrap_or("fabric"),
        game_version.as_deref().unwrap_or("1.21.4"),
    )
}

#[tauri::command]
pub fn profiles_create_snapshot(
    root_path: String,
    label: String,
    reason: Option<String>,
    max_snapshots: Option<usize>,
) -> Result<Value, String> {
    let root = PathBuf::from(&root_path);
    let mods_dir = root.join("mods");
    let snap_id = format!(
        "snap-{:x}",
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(1)
    );
    let dest_mods = snapshots_dir(&root).join(&snap_id).join("mods");
    fs::create_dir_all(&dest_mods).map_err(|e| e.to_string())?;

    let mut entries: Vec<Value> = Vec::new();
    let mut total_bytes: u64 = 0;

    if let Ok(rd) = fs::read_dir(&mods_dir) {
        for e in rd.flatten() {
            let p = e.path();
            if !p.is_file() {
                continue;
            }
            let fname = e.file_name().to_string_lossy().to_string();
            let lower = fname.to_lowercase();
            if !lower.ends_with(".jar") && !lower.ends_with(".jar.disabled") {
                continue;
            }
            let sz = fs::metadata(&p).map(|m| m.len()).unwrap_or(0);
            total_bytes += sz;
            let _ = fs::copy(&p, dest_mods.join(&fname));
            entries.push(json!({
                "fileName": fname,
                "sha256": sha256_file(&p),
                "fileSize": sz,
                "enabled": lower.ends_with(".jar"),
                "contentType": "mod"
            }));
        }
    }

    let snapshot = json!({
        "id": snap_id,
        "label": label,
        "reason": reason.unwrap_or_else(|| "manual".into()),
        "createdAt": now_iso_approx(),
        "modsCount": entries.len(),
        "totalBytes": total_bytes,
        "entries": entries,
        "backedUpConfigs": []
    });

    let mut state = read_state(&root, "fabric", "1.21.4");
    if let Some(arr) = state.get_mut("snapshots").and_then(|v| v.as_array_mut()) {
        arr.insert(0, snapshot.clone());
        let cap = max_snapshots.unwrap_or(10).max(1);
        while arr.len() > cap {
            if let Some(old) = arr.pop() {
                if let Some(old_id) = old.get("id").and_then(|v| v.as_str()) {
                    let _ = fs::remove_dir_all(snapshots_dir(&root).join(old_id));
                }
            }
        }
    }
    write_state(&root, &state)?;
    Ok(snapshot)
}

#[tauri::command]
pub fn profiles_restore_snapshot(root_path: String, snapshot_id: String) -> Result<Value, String> {
    let root = PathBuf::from(&root_path);
    let snap_mods = snapshots_dir(&root).join(&snapshot_id).join("mods");
    if !snap_mods.exists() {
        return Err("Snapshot archive not found on disk.".into());
    }
    let mods_dir = root.join("mods");
    fs::create_dir_all(&mods_dir).map_err(|e| e.to_string())?;

    if let Ok(rd) = fs::read_dir(&mods_dir) {
        for e in rd.flatten() {
            let p = e.path();
            let lower = e.file_name().to_string_lossy().to_lowercase();
            if p.is_file() && (lower.ends_with(".jar") || lower.ends_with(".jar.disabled")) {
                let _ = fs::remove_file(&p);
            }
        }
    }
    if let Ok(rd) = fs::read_dir(&snap_mods) {
        for e in rd.flatten() {
            let p = e.path();
            if p.is_file() {
                let _ = fs::copy(&p, mods_dir.join(e.file_name()));
            }
        }
    }

    Ok(read_state(&root, "fabric", "1.21.4"))
}

#[tauri::command]
pub fn profiles_delete_snapshot(root_path: String, snapshot_id: String) -> Result<Value, String> {
    let root = PathBuf::from(&root_path);
    let _ = fs::remove_dir_all(snapshots_dir(&root).join(&snapshot_id));
    let mut state = read_state(&root, "fabric", "1.21.4");
    if let Some(arr) = state.get_mut("snapshots").and_then(|v| v.as_array_mut()) {
        arr.retain(|s| s.get("id").and_then(|v| v.as_str()) != Some(&snapshot_id));
    }
    write_state(&root, &state)?;
    Ok(state)
}

#[tauri::command]
pub fn profiles_prune_snapshots(root_path: String, keep_count: Option<usize>) -> Result<Value, String> {
    let root = PathBuf::from(&root_path);
    let keep = keep_count.unwrap_or(10).max(1);
    let mut state = read_state(&root, "fabric", "1.21.4");
    if let Some(arr) = state.get_mut("snapshots").and_then(|v| v.as_array_mut()) {
        while arr.len() > keep {
            if let Some(old) = arr.pop() {
                if let Some(old_id) = old.get("id").and_then(|v| v.as_str()) {
                    let _ = fs::remove_dir_all(snapshots_dir(&root).join(old_id));
                }
            }
        }
    }
    write_state(&root, &state)?;
    Ok(state)
}

#[tauri::command]
pub fn profiles_create(
    root_path: String,
    name: String,
    loader: String,
    game_version: String,
    clone_active_mods: bool,
) -> Result<Value, String> {
    let root = PathBuf::from(&root_path);
    let id = format!(
        "prof-{:x}",
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(1)
    );
    let mut entries: Vec<Value> = Vec::new();
    let prof_mods_dir = vault_dir(&root).join("profiles").join(&id).join("mods");
    fs::create_dir_all(&prof_mods_dir).map_err(|e| e.to_string())?;

    if clone_active_mods {
        let active_mods = root.join("mods");
        if let Ok(rd) = fs::read_dir(&active_mods) {
            for e in rd.flatten() {
                let p = e.path();
                let fname = e.file_name().to_string_lossy().to_string();
                let lower = fname.to_lowercase();
                if p.is_file() && (lower.ends_with(".jar") || lower.ends_with(".jar.disabled")) {
                    let sz = fs::metadata(&p).map(|m| m.len()).unwrap_or(0);
                    let _ = fs::copy(&p, prof_mods_dir.join(&fname));
                    entries.push(json!({
                        "fileName": fname,
                        "sha256": sha256_file(&p),
                        "fileSize": sz,
                        "enabled": lower.ends_with(".jar"),
                        "contentType": "mod"
                    }));
                }
            }
        }
    }

    let mut state = read_state(&root, &loader, &game_version);
    if let Some(arr) = state.get_mut("profiles").and_then(|v| v.as_array_mut()) {
        arr.push(json!({
            "id": id,
            "name": name.trim(),
            "loader": loader,
            "gameVersion": game_version,
            "createdAt": now_iso_approx(),
            "updatedAt": now_iso_approx(),
            "entries": entries
        }));
    }
    write_state(&root, &state)?;
    Ok(read_state(&root, &loader, &game_version))
}

#[tauri::command]
pub fn profiles_switch(
    root_path: String,
    profile_id: String,
    max_snapshots: Option<usize>,
) -> Result<Value, String> {
    let root = PathBuf::from(&root_path);
    let mut state = read_state(&root, "fabric", "1.21.4");
    let prev_id = state
        .get("activeProfileId")
        .and_then(|v| v.as_str())
        .unwrap_or("default")
        .to_string();
    if prev_id == profile_id {
        return Ok(json!({ "state": state, "warnings": [] }));
    }

    let _ = profiles_create_snapshot(
        root_path.clone(),
        format!("Pre-Switch ({})", prev_id),
        Some("pre-switch".into()),
        max_snapshots,
    );

    let mods_dir = root.join("mods");
    let prev_store = vault_dir(&root).join("profiles").join(&prev_id).join("mods");
    let _ = fs::remove_dir_all(&prev_store);
    fs::create_dir_all(&prev_store).map_err(|e| e.to_string())?;
    if let Ok(rd) = fs::read_dir(&mods_dir) {
        for e in rd.flatten() {
            let p = e.path();
            let lower = e.file_name().to_string_lossy().to_lowercase();
            if p.is_file() && (lower.ends_with(".jar") || lower.ends_with(".jar.disabled")) {
                let _ = fs::copy(&p, prev_store.join(e.file_name()));
                let _ = fs::remove_file(&p);
            }
        }
    }

    let next_store = vault_dir(&root).join("profiles").join(&profile_id).join("mods");
    if next_store.exists() {
        fs::create_dir_all(&mods_dir).map_err(|e| e.to_string())?;
        if let Ok(rd) = fs::read_dir(&next_store) {
            for e in rd.flatten() {
                if e.path().is_file() {
                    let _ = fs::copy(e.path(), mods_dir.join(e.file_name()));
                }
            }
        }
    }

    state = read_state(&root, "fabric", "1.21.4");
    if let Some(obj) = state.as_object_mut() {
        obj.insert("activeProfileId".into(), json!(profile_id));
    }
    write_state(&root, &state)?;
    Ok(json!({ "state": read_state(&root, "fabric", "1.21.4"), "warnings": [] }))
}

#[tauri::command]
pub fn profiles_delete(root_path: String, profile_id: String) -> Result<Value, String> {
    let root = PathBuf::from(&root_path);
    let mut state = read_state(&root, "fabric", "1.21.4");
    if state.get("activeProfileId").and_then(|v| v.as_str()) == Some(&profile_id) {
        return Err("Switch to another profile before deleting the active profile.".into());
    }
    let _ = fs::remove_dir_all(vault_dir(&root).join("profiles").join(&profile_id));
    if let Some(arr) = state.get_mut("profiles").and_then(|v| v.as_array_mut()) {
        arr.retain(|p| p.get("id").and_then(|v| v.as_str()) != Some(&profile_id));
    }
    write_state(&root, &state)?;
    Ok(read_state(&root, "fabric", "1.21.4"))
}
