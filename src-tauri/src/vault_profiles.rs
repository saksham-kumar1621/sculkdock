use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

const ISOLATED_DIRS: &[&str] = &["config", "resourcepacks", "shaderpacks"];
const ISOLATED_FILES: &[&str] = &["options.txt", "servers.dat"];

fn vault_dir(root: &Path) -> PathBuf {
    root.join(".modvault")
}

fn state_file(root: &Path) -> PathBuf {
    vault_dir(root).join("vault-state.json")
}

fn snapshots_dir(root: &Path) -> PathBuf {
    vault_dir(root).join("snapshots")
}

fn is_safe_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 64
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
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

pub fn iso_utc_now() -> String {
    let dur = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default();
    let secs = dur.as_secs() as i64;
    let millis = dur.subsec_millis();
    let days = secs.div_euclid(86_400);
    let secs_of_day = secs.rem_euclid(86_400);
    let hour = secs_of_day / 3600;
    let min = (secs_of_day % 3600) / 60;
    let sec = secs_of_day % 60;

    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe as i64 + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = y + if m <= 2 { 1 } else { 0 };
    format!("{:04}-{:02}-{:02}T{:02}:{:02}:{:02}.{:03}Z", year, m, d, hour, min, sec, millis)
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

fn copy_dir_recursive(src: &Path, dst: &Path) -> Result<(), String> {
    if !src.exists() {
        return Ok(());
    }
    fs::create_dir_all(dst).map_err(|e| e.to_string())?;
    for entry in fs::read_dir(src).map_err(|e| e.to_string())?.flatten() {
        let from = entry.path();
        let to = dst.join(entry.file_name());
        if from.is_dir() {
            copy_dir_recursive(&from, &to)?;
        } else if from.is_file() {
            let _ = fs::copy(&from, &to);
        }
    }
    Ok(())
}

fn save_isolated_layers(root: &Path, store_dir: &Path, clear_live: bool) -> Vec<String> {
    let mut saved: Vec<String> = Vec::new();
    let _ = fs::create_dir_all(store_dir);

    for dir_name in ISOLATED_DIRS {
        let live = root.join(dir_name);
        let dest = store_dir.join(dir_name);
        let _ = fs::remove_dir_all(&dest);
        if live.exists() {
            if copy_dir_recursive(&live, &dest).is_ok() {
                saved.push((*dir_name).to_string());
                if clear_live {
                    let _ = fs::remove_dir_all(&live);
                }
            }
        }
    }

    for file_name in ISOLATED_FILES {
        let live = root.join(file_name);
        let dest = store_dir.join(file_name);
        let _ = fs::remove_file(&dest);
        if live.is_file() {
            if fs::copy(&live, &dest).is_ok() {
                saved.push((*file_name).to_string());
                if clear_live {
                    let _ = fs::remove_file(&live);
                }
            }
        }
    }

    saved
}

fn restore_isolated_layers(store_dir: &Path, root: &Path) -> Vec<String> {
    let mut restored: Vec<String> = Vec::new();
    if !store_dir.exists() {
        return restored;
    }

    for dir_name in ISOLATED_DIRS {
        let stored = store_dir.join(dir_name);
        let live = root.join(dir_name);
        if stored.exists() {
            let _ = fs::remove_dir_all(&live);
            if copy_dir_recursive(&stored, &live).is_ok() {
                restored.push((*dir_name).to_string());
            }
        }
    }

    for file_name in ISOLATED_FILES {
        let stored = store_dir.join(file_name);
        let live = root.join(file_name);
        if stored.is_file() {
            if fs::copy(&stored, &live).is_ok() {
                restored.push((*file_name).to_string());
            }
        }
    }

    restored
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
    let now = iso_utc_now();
    json!({
        "activeProfileId": "default",
        "profiles": [{
            "id": "default",
            "name": "Default Profile",
            "description": "Primary active instance profile",
            "loader": loader,
            "gameVersion": game_version,
            "isolatedLayers": ["mods", "config", "resourcepacks", "shaderpacks", "options.txt", "servers.dat"],
            "createdAt": now,
            "updatedAt": now,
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
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(1)
    );
    let snap_root = snapshots_dir(&root).join(&snap_id);
    let dest_mods = snap_root.join("mods");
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

    // Also snapshot configs, packs, options.txt & servers.dat for true full rollback
    let backed_up_configs = save_isolated_layers(&root, &snap_root, false);

    let snapshot = json!({
        "id": snap_id,
        "label": label,
        "reason": reason.unwrap_or_else(|| "manual".into()),
        "createdAt": iso_utc_now(),
        "modsCount": entries.len(),
        "totalBytes": total_bytes,
        "entries": entries,
        "backedUpConfigs": backed_up_configs
    });

    let mut state = read_state(&root, "fabric", "1.21.4");
    if let Some(arr) = state.get_mut("snapshots").and_then(|v| v.as_array_mut()) {
        arr.insert(0, snapshot.clone());
        let cap = max_snapshots.unwrap_or(10).max(1);
        while arr.len() > cap {
            if let Some(old) = arr.pop() {
                if let Some(old_id) = old.get("id").and_then(|v| v.as_str()) {
                    if is_safe_id(old_id) {
                        let _ = fs::remove_dir_all(snapshots_dir(&root).join(old_id));
                    }
                }
            }
        }
    }
    write_state(&root, &state)?;
    Ok(snapshot)
}

#[tauri::command]
pub fn profiles_restore_snapshot(root_path: String, snapshot_id: String) -> Result<Value, String> {
    if !is_safe_id(&snapshot_id) {
        return Err("Invalid snapshot identifier.".into());
    }
    let root = PathBuf::from(&root_path);
    let snap_root = snapshots_dir(&root).join(&snapshot_id);
    let snap_mods = snap_root.join("mods");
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

    // Restore isolated config/pack/options/servers layers when present in snapshot
    let _ = restore_isolated_layers(&snap_root, &root);

    Ok(read_state(&root, "fabric", "1.21.4"))
}

#[tauri::command]
pub fn profiles_delete_snapshot(root_path: String, snapshot_id: String) -> Result<Value, String> {
    if !is_safe_id(&snapshot_id) {
        return Err("Invalid snapshot identifier.".into());
    }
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
                    if is_safe_id(old_id) {
                        let _ = fs::remove_dir_all(snapshots_dir(&root).join(old_id));
                    }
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
    let clean_name = name.trim();
    if clean_name.is_empty() {
        return Err("Profile name cannot be empty.".into());
    }
    let root = PathBuf::from(&root_path);
    let id = format!(
        "prof-{:x}",
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(1)
    );
    let mut entries: Vec<Value> = Vec::new();
    let prof_store = vault_dir(&root).join("profiles").join(&id);
    let prof_mods_dir = prof_store.join("mods");
    fs::create_dir_all(&prof_mods_dir).map_err(|e| e.to_string())?;

    let mut isolated_layers = vec!["mods".to_string()];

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
        // Clone configs, packs, options.txt & servers.dat for true isolation parity
        let saved = save_isolated_layers(&root, &prof_store, false);
        for layer in saved {
            if !isolated_layers.contains(&layer) {
                isolated_layers.push(layer);
            }
        }
    } else {
        // Prepare clean empty isolated directories
        for d in ISOLATED_DIRS {
            let _ = fs::create_dir_all(prof_store.join(d));
            isolated_layers.push((*d).to_string());
        }
    }

    let now = iso_utc_now();
    let mut state = read_state(&root, &loader, &game_version);
    if let Some(arr) = state.get_mut("profiles").and_then(|v| v.as_array_mut()) {
        arr.push(json!({
            "id": id,
            "name": clean_name,
            "loader": loader,
            "gameVersion": game_version,
            "isolatedLayers": isolated_layers,
            "createdAt": now,
            "updatedAt": now,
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
    if !is_safe_id(&profile_id) {
        return Err("Invalid profile identifier.".into());
    }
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

    let exists = state
        .get("profiles")
        .and_then(|v| v.as_array())
        .map(|arr| arr.iter().any(|p| p.get("id").and_then(|v| v.as_str()) == Some(&profile_id)))
        .unwrap_or(false);
    if !exists {
        return Err("Target profile not found.".into());
    }

    // 1. Capture full pre-switch recovery snapshot (mods + configs + options.txt + servers.dat)
    let _ = profiles_create_snapshot(
        root_path.clone(),
        format!("Pre-Switch ({})", prev_id),
        Some("pre-switch".into()),
        max_snapshots,
    );

    // 2. Archive previous profile's mods + isolated configs/packs/options/servers
    let mods_dir = root.join("mods");
    let prev_store = vault_dir(&root).join("profiles").join(&prev_id);
    let prev_mods = prev_store.join("mods");
    let _ = fs::remove_dir_all(&prev_mods);
    fs::create_dir_all(&prev_mods).map_err(|e| e.to_string())?;
    let mut prev_entries: Vec<Value> = Vec::new();
    if let Ok(rd) = fs::read_dir(&mods_dir) {
        for e in rd.flatten() {
            let p = e.path();
            let fname = e.file_name().to_string_lossy().to_string();
            let lower = fname.to_lowercase();
            if p.is_file() && (lower.ends_with(".jar") || lower.ends_with(".jar.disabled")) {
                let sz = fs::metadata(&p).map(|m| m.len()).unwrap_or(0);
                let _ = fs::copy(&p, prev_mods.join(&fname));
                prev_entries.push(json!({
                    "fileName": fname,
                    "sha256": sha256_file(&p),
                    "fileSize": sz,
                    "enabled": lower.ends_with(".jar"),
                    "contentType": "mod"
                }));
                let _ = fs::remove_file(&p);
            }
        }
    }
    let prev_layers = save_isolated_layers(&root, &prev_store, true);

    // 3. Mount next profile's mods + isolated configs/packs/options/servers (never touches saves/!)
    let next_store = vault_dir(&root).join("profiles").join(&profile_id);
    let next_mods = next_store.join("mods");
    fs::create_dir_all(&mods_dir).map_err(|e| e.to_string())?;
    if next_mods.exists() {
        if let Ok(rd) = fs::read_dir(&next_mods) {
            for e in rd.flatten() {
                if e.path().is_file() {
                    let _ = fs::copy(e.path(), mods_dir.join(e.file_name()));
                }
            }
        }
    }
    let next_layers = restore_isolated_layers(&next_store, &root);

    let now = iso_utc_now();
    state = read_state(&root, "fabric", "1.21.4");
    if let Some(obj) = state.as_object_mut() {
        obj.insert("activeProfileId".into(), json!(profile_id));
    }
    if let Some(arr) = state.get_mut("profiles").and_then(|v| v.as_array_mut()) {
        for prof in arr.iter_mut() {
            let pid = prof.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
            if let Some(pmap) = prof.as_object_mut() {
                if pid == prev_id {
                    let mut layers = vec!["mods".to_string()];
                    layers.extend(prev_layers.clone());
                    pmap.insert("entries".into(), Value::Array(prev_entries.clone()));
                    pmap.insert("isolatedLayers".into(), json!(layers));
                    pmap.insert("updatedAt".into(), json!(now));
                } else if pid == profile_id {
                    let mut layers = vec!["mods".to_string()];
                    layers.extend(next_layers.clone());
                    pmap.insert("isolatedLayers".into(), json!(layers));
                    pmap.insert("updatedAt".into(), json!(now));
                }
            }
        }
    }
    write_state(&root, &state)?;
    Ok(json!({
        "state": read_state(&root, "fabric", "1.21.4"),
        "warnings": [],
        "isolatedSwapped": next_layers
    }))
}

#[tauri::command]
pub fn profiles_delete(root_path: String, profile_id: String) -> Result<Value, String> {
    if !is_safe_id(&profile_id) {
        return Err("Invalid profile identifier.".into());
    }
    let root = PathBuf::from(&root_path);
    let mut state = read_state(&root, "fabric", "1.21.4");
    if state.get("activeProfileId").and_then(|v| v.as_str()) == Some(&profile_id) {
        return Err("Switch to another profile before deleting the active profile.".into());
    }
    if profile_id == "default" {
        return Err("Cannot delete the default profile.".into());
    }
    let _ = fs::remove_dir_all(vault_dir(&root).join("profiles").join(&profile_id));
    if let Some(arr) = state.get_mut("profiles").and_then(|v| v.as_array_mut()) {
        arr.retain(|p| p.get("id").and_then(|v| v.as_str()) != Some(&profile_id));
    }
    write_state(&root, &state)?;
    Ok(read_state(&root, "fabric", "1.21.4"))
}
