use serde_json::{json, Value};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;

#[tauri::command]
pub fn doctor_scan_health(root_path: String, loader: String, game_version: String) -> Value {
    let mods_dir = PathBuf::from(&root_path).join("mods");
    let mut issues: Vec<Value> = Vec::new();
    let mut seen_bases: HashMap<String, Vec<String>> = HashMap::new();
    let mut mod_count: usize = 0;

    if let Ok(entries) = fs::read_dir(&mods_dir) {
        for e in entries.flatten() {
            let fname = e.file_name().to_string_lossy().to_string();
            let lower = fname.to_lowercase();
            if !lower.ends_with(".jar") {
                continue;
            }
            mod_count += 1;

            // Detect base mod name before version digits (e.g., sodium-fabric-0.9.3 -> sodium)
            let base: String = lower
                .trim_end_matches(".jar")
                .split(['-', '_'])
                .take_while(|seg| !seg.chars().next().map(|c| c.is_ascii_digit()).unwrap_or(false))
                .filter(|seg| *seg != "fabric" && *seg != "forge" && *seg != "neoforge" && *seg != "quilt")
                .collect::<Vec<_>>()
                .join("-");
            if base.len() >= 3 {
                seen_bases.entry(base).or_default().push(fname.clone());
            }

            // Detect obvious loader mismatch
            let loader_l = loader.to_lowercase();
            if loader_l == "fabric" && lower.contains("forge") && !lower.contains("fabric") && !lower.contains("forgified") {
                issues.push(json!({
                    "id": format!("loader-{}", fname),
                    "severity": "critical",
                    "category": "loader_mismatch",
                    "title": format!("Possible Forge mod in Fabric instance: {}", fname),
                    "description": "This jar appears built for Forge, which will crash on Fabric.",
                    "affectedFiles": [fname],
                    "suggestedAction": "Disable or replace with the Fabric build."
                }));
            }
        }
    }

    for (base, files) in seen_bases {
        if files.len() > 1 {
            issues.push(json!({
                "id": format!("dup-{}", base),
                "severity": "warning",
                "category": "duplicate",
                "title": format!("Duplicate mod detected: {}", base),
                "description": format!("Found {} active jars matching \"{}\". Keep only the version for MC {}.", files.len(), base, game_version),
                "affectedFiles": files,
                "suggestedAction": "Disable the older copy in Installed Library."
            }));
        }
    }

    let status = if issues.iter().any(|i| i.get("severity").and_then(|s| s.as_str()) == Some("critical")) {
        "critical"
    } else if !issues.is_empty() {
        "warning"
    } else {
        "healthy"
    };

    json!({
        "scannedAt": "2026-12-23T00:00:00.000Z",
        "instanceRoot": root_path,
        "detectedLoader": loader,
        "detectedVersion": game_version,
        "scannedModsCount": mod_count,
        "status": status,
        "issues": issues,
        "crashFindings": []
    })
}

#[tauri::command]
pub fn doctor_apply_fix(root_path: String, action: Value, _loader: String, _game_version: String) -> Result<Value, String> {
    let root = PathBuf::from(&root_path);
    let mods_dir = root.join("mods");
    let kind = action.get("type").and_then(|v| v.as_str()).unwrap_or("");
    if kind == "disable_file" {
        if let Some(fname) = action.get("fileName").and_then(|v| v.as_str()) {
            let src = mods_dir.join(fname);
            if src.exists() && src.starts_with(&mods_dir) && fname.to_lowercase().ends_with(".jar") {
                let dest = mods_dir.join(format!("{}.disabled", fname));
                fs::rename(&src, &dest).map_err(|e| e.to_string())?;
                return Ok(json!({ "applied": true, "snapshotId": "rust-inline" }));
            }
        }
    }
    Ok(json!({ "applied": false, "snapshotId": "" }))
}
