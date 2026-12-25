use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

fn options_path(root: &Path) -> PathBuf {
    root.join("options.txt")
}

fn backup_path(root: &Path) -> PathBuf {
    root.join(".modvault").join("options.txt.bak")
}

pub fn preset_entries(preset: &str) -> Result<Vec<(&'static str, &'static str)>, String> {
    match preset.trim().to_lowercase().as_str() {
        "potato" => Ok(vec![
            ("renderDistance", "6"),
            ("simulationDistance", "5"),
            ("graphicsMode", "0"),
            ("particles", "2"),
            ("entityDistanceScaling", "0.5"),
            ("renderClouds", "false"),
            ("biomeBlendRadius", "0"),
            ("mipmapLevels", "0"),
            ("ao", "false"),
            ("enableVsync", "false"),
            ("maxFps", "120"),
            ("entityShadows", "false"),
        ]),
        "balanced" => Ok(vec![
            ("renderDistance", "10"),
            ("simulationDistance", "8"),
            ("graphicsMode", "1"),
            ("particles", "1"),
            ("entityDistanceScaling", "0.75"),
            ("renderClouds", "fast"),
            ("biomeBlendRadius", "2"),
            ("mipmapLevels", "2"),
            ("ao", "true"),
            ("enableVsync", "false"),
            ("maxFps", "120"),
            ("entityShadows", "true"),
        ]),
        "pvp" => Ok(vec![
            ("renderDistance", "8"),
            ("simulationDistance", "6"),
            ("graphicsMode", "0"),
            ("particles", "1"),
            ("entityDistanceScaling", "1.0"),
            ("renderClouds", "false"),
            ("biomeBlendRadius", "0"),
            ("mipmapLevels", "0"),
            ("ao", "false"),
            ("enableVsync", "false"),
            ("maxFps", "260"),
            ("entityShadows", "false"),
        ]),
        "quality" => Ok(vec![
            ("renderDistance", "16"),
            ("simulationDistance", "12"),
            ("graphicsMode", "1"),
            ("particles", "0"),
            ("entityDistanceScaling", "1.0"),
            ("renderClouds", "true"),
            ("biomeBlendRadius", "5"),
            ("mipmapLevels", "4"),
            ("ao", "true"),
            ("enableVsync", "true"),
            ("maxFps", "120"),
            ("entityShadows", "true"),
        ]),
        other => Err(format!("Unknown FPS preset: {} (use potato, balanced, pvp, or quality).", other)),
    }
}

/// Applies preset key:value overrides while preserving every unknown line and keybind intact.
pub fn patch_options_txt(existing: &str, updates: &[(&str, &str)]) -> String {
    let mut order: Vec<String> = Vec::new();
    let mut map: BTreeMap<String, String> = BTreeMap::new();

    for line in existing.lines() {
        let trimmed = line.trim_end_matches('\r');
        if trimmed.is_empty() {
            continue;
        }
        if let Some((k, v)) = trimmed.split_once(':') {
            let key = k.trim().to_string();
            if !map.contains_key(&key) {
                order.push(key.clone());
            }
            map.insert(key, v.to_string());
        }
    }

    for (k, v) in updates {
        let key = (*k).to_string();
        if !map.contains_key(&key) {
            order.push(key.clone());
        }
        map.insert(key, (*v).to_string());
    }

    let mut out = String::new();
    for key in order {
        if let Some(val) = map.get(&key) {
            out.push_str(&key);
            out.push(':');
            out.push_str(val);
            out.push('\n');
        }
    }
    out
}

pub fn recommend_jvm_flags_for_ram(total_ram_gb: f64, cpu_cores: usize) -> Value {
    let alloc_mb: u64 = if total_ram_gb <= 4.5 {
        2048
    } else if total_ram_gb <= 8.5 {
        3584
    } else if total_ram_gb <= 16.5 {
        6144
    } else {
        8192
    };
    let min_mb = (alloc_mb / 2).max(1024);

    let (gc_profile, flags, note) = if total_ram_gb <= 4.5 || cpu_cores <= 2 {
        (
            "Low-RAM SerialGC",
            format!("-Xms{}M -Xmx{}M -XX:+UseSerialGC -XX:+CompactStrings", min_mb, alloc_mb),
            "Minimal GC thread overhead for budget/dual-core PCs while leaving headroom for Windows.",
        )
    } else {
        (
            "Balanced G1GC",
            format!(
                "-Xms{}M -Xmx{}M -XX:+UseG1GC -XX:+ParallelRefProcEnabled -XX:MaxGCPauseMillis=50 -XX:+UnlockExperimentalVMOptions -XX:G1NewSizePercent=20 -XX:G1ReservePercent=20 -XX:G1HeapRegionSize=32M",
                min_mb, alloc_mb
            ),
            "Smooth low-stutter garbage collection without over-allocating memory away from the OS.",
        )
    };

    json!({
        "totalRamGB": (total_ram_gb * 10.0).round() / 10.0,
        "cpuCores": cpu_cores,
        "recommendedMinMB": min_mb,
        "recommendedMaxMB": alloc_mb,
        "gcProfile": gc_profile,
        "jvmArgs": flags,
        "explanation": note
    })
}

#[tauri::command]
pub fn fps_get_status(root_path: String) -> Value {
    let root = PathBuf::from(&root_path);
    let opt = options_path(&root);
    let bak = backup_path(&root);
    let mut current: serde_json::Map<String, Value> = serde_json::Map::new();
    if let Ok(raw) = fs::read_to_string(&opt) {
        for line in raw.lines() {
            if let Some((k, v)) = line.split_once(':') {
                let key = k.trim();
                if matches!(
                    key,
                    "renderDistance" | "simulationDistance" | "graphicsMode" | "particles" | "maxFps" | "enableVsync" | "renderClouds" | "mipmapLevels"
                ) {
                    current.insert(key.to_string(), json!(v.trim()));
                }
            }
        }
    }

    let mut sys = sysinfo::System::new();
    sys.refresh_memory();
    sys.refresh_cpu_list(sysinfo::CpuRefreshKind::nothing());
    let total_gb = sys.total_memory() as f64 / (1024.0 * 1024.0 * 1024.0);
    let cores = sys.cpus().len().max(1);

    json!({
        "hasOptionsTxt": opt.exists(),
        "hasBackup": bak.exists(),
        "currentSettings": current,
        "jvmRecommendation": recommend_jvm_flags_for_ram(total_gb, cores)
    })
}

#[tauri::command]
pub fn fps_apply_preset(root_path: String, preset: String) -> Result<Value, String> {
    let updates = preset_entries(&preset)?;
    let root = PathBuf::from(&root_path);
    fs::create_dir_all(&root).map_err(|e| e.to_string())?;
    let opt = options_path(&root);
    let bak = backup_path(&root);

    let existing = if opt.exists() {
        let raw = fs::read_to_string(&opt).map_err(|e| e.to_string())?;
        // Always keep original pre-optimizer options.txt safely backed up once
        if !bak.exists() {
            if let Some(parent) = bak.parent() {
                fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            let _ = fs::write(&bak, &raw);
        }
        raw
    } else {
        String::new()
    };

    let patched = patch_options_txt(&existing, &updates);
    fs::write(&opt, patched).map_err(|e| e.to_string())?;
    Ok(json!({
        "applied": true,
        "preset": preset,
        "settingsCount": updates.len(),
        "backupPath": if bak.exists() { Some(bak.to_string_lossy().to_string()) } else { None },
        "status": fps_get_status(root_path)
    }))
}

#[tauri::command]
pub fn fps_restore_options(root_path: String) -> Result<Value, String> {
    let root = PathBuf::from(&root_path);
    let bak = backup_path(&root);
    if !bak.exists() {
        return Err("No options.txt backup found to restore.".into());
    }
    let raw = fs::read_to_string(&bak).map_err(|e| e.to_string())?;
    fs::write(options_path(&root), raw).map_err(|e| e.to_string())?;
    Ok(json!({
        "restored": true,
        "status": fps_get_status(root_path)
    }))
}
