use serde_json::{json, Value};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

pub fn redact_sensitive_paths(text: &str) -> String {
    let mut out = text.to_string();
    if let Ok(user) = std::env::var("USERNAME") {
        if user.len() >= 2 {
            out = out.replace(&format!("\\Users\\{}\\", user), "\\Users\\<USER>\\");
            out = out.replace(&format!("/Users/{}/", user), "/Users/<USER>/");
        }
    }
    if let Ok(home) = std::env::var("USERPROFILE") {
        if home.len() >= 4 {
            out = out.replace(&home, "%USERPROFILE%");
        }
    }
    out
}

pub fn analyze_crash_text(
    source_file: &str,
    raw_text: &str,
    active_jars: &[String],
) -> Vec<Value> {
    let lower = raw_text.to_lowercase();
    let lines: Vec<&str> = raw_text.lines().collect();
    let mut findings: Vec<Value> = Vec::new();

    // Helper: grab excerpt centered around matching line
    let excerpt_around = |needle: &str| -> String {
        let needle_l = needle.to_lowercase();
        let idx = lines
            .iter()
            .position(|l| l.to_lowercase().contains(&needle_l))
            .unwrap_or(0);
        let start = idx.saturating_sub(2);
        let end = (idx + 6).min(lines.len());
        redact_sensitive_paths(&lines[start..end].join("\n"))
    };

    // Helper: try matching jar name referenced inside crash text
    let find_suspect_jar = |slice: &str| -> Option<String> {
        let sl = slice.to_lowercase();
        for jar in active_jars {
            let jl = jar.to_lowercase();
            let base: String = jl
                .trim_end_matches(".jar")
                .split(['-', '_'])
                .next()
                .unwrap_or("")
                .to_string();
            if sl.contains(&jl) || (base.len() >= 4 && sl.contains(&base)) {
                return Some(jar.clone());
            }
        }
        None
    };

    if lower.contains("outofmemoryerror") || lower.contains("java heap space") {
        findings.push(json!({
            "id": format!("oom-{}", source_file),
            "sourceFile": source_file,
            "title": "Out of Memory (Java Heap Space)",
            "summary": "Minecraft ran out of allocated RAM while loading mods, chunks, or textures.",
            "suggestedAction": "Increase RAM allocation slightly (safe max ~60% of PC RAM) and install FerriteCore.",
            "rawExcerpt": excerpt_around("outofmemoryerror")
        }));
    }

    if lower.contains("unsupportedclassversionerror") || lower.contains("class file version ") {
        let (needed_java, hint) = if lower.contains("version 65") {
            ("Java 21", "MC 1.20.5+ / 1.21+ / 26.x requires Eclipse Temurin Java 21.")
        } else if lower.contains("version 61") {
            ("Java 17", "MC 1.18–1.20.4 requires Eclipse Temurin Java 17.")
        } else if lower.contains("version 52") {
            ("Java 8", "MC 1.16.5 and older require Eclipse Temurin Java 8.")
        } else {
            ("Compatible Java", "Bind the matching portable Eclipse Temurin JRE in Runtime Setup.")
        };
        findings.push(json!({
            "id": format!("java-{}", source_file),
            "sourceFile": source_file,
            "title": format!("Java Version Mismatch (Needs {})", needed_java),
            "summary": hint,
            "suggestedAction": format!("Open Runtime Setup and install/bind portable {}.", needed_java),
            "rawExcerpt": excerpt_around("version")
        }));
    }

    if lower.contains("duplicatemodsfoundexception") || lower.contains("found duplicate mod") {
        findings.push(json!({
            "id": format!("dupmod-{}", source_file),
            "sourceFile": source_file,
            "title": "Duplicate Mod IDs Detected",
            "summary": "Two active JAR files declare the same mod ID.",
            "suggestedAction": "Run Health Scan and disable the older duplicate JAR.",
            "rawExcerpt": excerpt_around("duplicate")
        }));
    }

    if lower.contains("missing or unsupported mandatory dependencies")
        || lower.contains("requires any version of")
        || lower.contains("could not find required mod")
    {
        findings.push(json!({
            "id": format!("dep-{}", source_file),
            "sourceFile": source_file,
            "title": "Missing Required Mod Dependency",
            "summary": "One or more installed mods require a library mod that isn't in mods/.",
            "suggestedAction": "Re-install the mod with Auto-Dependencies enabled.",
            "rawExcerpt": excerpt_around("require")
        }));
    }

    if lower.contains("mixin") && (lower.contains("injection") || lower.contains("mixinapplyerror") || lower.contains("error")) {
        let excerpt = excerpt_around("mixin");
        let suspect = find_suspect_jar(&excerpt);
        let mut item = json!({
            "id": format!("mixin-{}", source_file),
            "sourceFile": source_file,
            "title": match &suspect {
                Some(j) => format!("Mixin Conflict — Suspect: {}", j),
                None => "Mixin Injection Crash".to_string(),
            },
            "summary": "A mod's bytecode patch collided with Minecraft or another mod.",
            "suggestedAction": match &suspect {
                Some(j) => format!("Try disabling {} or run the Automatic Mod Bisector.", j),
                None => "Use the Automatic Mod Bisector to isolate the conflicting mod in minutes.".to_string(),
            },
            "rawExcerpt": excerpt
        });
        if let Some(j) = suspect {
            if let Some(obj) = item.as_object_mut() {
                obj.insert(
                    "fixAction".into(),
                    json!({
                        "id": format!("disable-mixin-{}", j),
                        "label": format!("Disable {}", j),
                        "type": "disable_file",
                        "fileName": j
                    }),
                );
            }
        }
        findings.push(item);
    }

    if lower.contains("ig7icd")
        || lower.contains("nvoglv")
        || lower.contains("pixel format not accelerated")
        || lower.contains("glfw error")
    {
        findings.push(json!({
            "id": format!("gpu-{}", source_file),
            "sourceFile": source_file,
            "title": "GPU / OpenGL Driver Crash",
            "summary": "The graphics driver crashed or lacks required OpenGL support.",
            "suggestedAction": "Update GPU drivers, disable shaders, or lower rendering settings.",
            "rawExcerpt": excerpt_around("error")
        }));
    }

    findings
}

fn scan_recent_crash_logs(root: &Path, active_jars: &[String]) -> Vec<Value> {
    let mut findings: Vec<Value> = Vec::new();
    let crash_dir = root.join("crash-reports");
    if let Ok(rd) = fs::read_dir(&crash_dir) {
        let mut files: Vec<(SystemTime, PathBuf, String)> = rd
            .flatten()
            .filter_map(|e| {
                let p = e.path();
                let name = e.file_name().to_string_lossy().to_string();
                if p.is_file() && name.to_lowercase().ends_with(".txt") {
                    let mt = e.metadata().ok()?.modified().ok()?;
                    Some((mt, p, name))
                } else {
                    None
                }
            })
            .collect();
        files.sort_by(|a, b| b.0.cmp(&a.0));
        for (_, path, name) in files.into_iter().take(2) {
            if let Ok(raw) = fs::read_to_string(&path) {
                let snippet: String = raw.chars().take(20_000).collect();
                findings.extend(analyze_crash_text(&name, &snippet, active_jars));
            }
        }
    }

    let latest_log = root.join("logs").join("latest.log");
    if let Ok(raw) = fs::read_to_string(&latest_log) {
        let len = raw.len();
        let tail = if len > 24_000 { &raw[len - 24_000..] } else { &raw };
        if tail.contains("ERROR") || tail.contains("Exception") || tail.contains("Crash") {
            let log_findings = analyze_crash_text("logs/latest.log", tail, active_jars);
            for lf in log_findings {
                let title = lf.get("title").and_then(|v| v.as_str()).unwrap_or("");
                let dup = findings
                    .iter()
                    .any(|existing| existing.get("title").and_then(|v| v.as_str()) == Some(title));
                if !dup {
                    findings.push(lf);
                }
            }
        }
    }

    findings
}

#[tauri::command]
pub fn doctor_scan_health(root_path: String, loader: String, game_version: String) -> Value {
    let root = PathBuf::from(&root_path);
    let mods_dir = root.join("mods");
    let mut issues: Vec<Value> = Vec::new();
    let mut seen_bases: HashMap<String, Vec<String>> = HashMap::new();
    let mut active_jars: Vec<String> = Vec::new();
    let mut mod_count: usize = 0;

    let clean_target_mc = game_version
        .split('(')
        .next()
        .unwrap_or(&game_version)
        .trim()
        .to_string();

    if let Ok(entries) = fs::read_dir(&mods_dir) {
        for e in entries.flatten() {
            let p = e.path();
            let fname = e.file_name().to_string_lossy().to_string();
            let lower = fname.to_lowercase();
            if !lower.ends_with(".jar") {
                continue;
            }
            mod_count += 1;
            active_jars.push(fname.clone());

            // Group by TRUE JAR modId (fabric.mod.json / mods.toml) or normalized filename base key
            let identity_key = crate::mods::jar_identity_key(&p, &fname);
            if identity_key.len() >= 2 {
                seen_bases.entry(identity_key).or_default().push(fname.clone());
            }

            // Detect explicit wrong Minecraft version tag (e.g. iris-1.7.6+mc1.20.1.jar in MC 26.3!)
            if !clean_target_mc.is_empty() && clean_target_mc != "all" {
                if let Some(mod_mc) = crate::mods::extract_jar_mc_version(&fname) {
                    if mod_mc != clean_target_mc {
                        issues.push(json!({
                            "id": format!("mcver-{}", fname),
                            "severity": "critical",
                            "category": "version_mismatch",
                            "title": format!("Wrong MC version mod: {} (MC {} ≠ {})", fname, mod_mc, clean_target_mc),
                            "description": format!("This JAR targets Minecraft {}, while your instance is running MC {}.", mod_mc, clean_target_mc),
                            "affectedFiles": [fname],
                            "suggestedAction": "Disable or replace with the version matching your instance.",
                            "recommendedFix": {
                                "id": format!("fix-mcver-{}", fname),
                                "label": "Disable Wrong Version",
                                "type": "disable_file",
                                "fileName": fname
                            }
                        }));
                    }
                }
            }

            let loader_l = loader.to_lowercase();
            if loader_l == "fabric" && lower.contains("forge") && !lower.contains("fabric") && !lower.contains("forgified") {
                issues.push(json!({
                    "id": format!("loader-{}", fname),
                    "severity": "critical",
                    "category": "loader_mismatch",
                    "title": format!("Possible Forge mod in Fabric instance: {}", fname),
                    "description": "This jar appears built for Forge, which will crash on Fabric.",
                    "affectedFiles": [fname],
                    "suggestedAction": "Disable or replace with the Fabric build.",
                    "recommendedFix": {
                        "id": format!("fix-loader-{}", fname),
                        "label": "Disable JAR",
                        "type": "disable_file",
                        "fileName": fname
                    }
                }));
            }
        }
    }

    for (base, mut files) in seen_bases {
        if files.len() > 1 {
            // Prefer disabling the copy whose embedded MC tag does NOT match the active instance
            files.sort();
            let disable_candidate = files
                .iter()
                .find(|f| {
                    crate::mods::extract_jar_mc_version(f)
                        .map(|mv| !clean_target_mc.is_empty() && clean_target_mc != "all" && mv != clean_target_mc)
                        .unwrap_or(false)
                })
                .cloned()
                .unwrap_or_else(|| files[0].clone());
            issues.push(json!({
                "id": format!("dup-{}", base),
                "severity": "critical",
                "category": "duplicate",
                "title": format!("Duplicate mod active: {} ({} copies)", base, files.len()),
                "description": format!("Both {} are enabled — Minecraft will crash on launch with DuplicateModException.", files.join(" & ")),
                "affectedFiles": files,
                "suggestedAction": format!("Disable {} and keep only the copy for MC {}.", disable_candidate, clean_target_mc),
                "recommendedFix": {
                    "id": format!("fix-dup-{}", base),
                    "label": format!("Disable {}", disable_candidate),
                    "type": "disable_file",
                    "fileName": disable_candidate
                }
            }));
        }
    }

    let crash_findings = scan_recent_crash_logs(&root, &active_jars);

    let status = if issues.iter().any(|i| i.get("severity").and_then(|s| s.as_str()) == Some("critical"))
        || !crash_findings.is_empty()
    {
        "critical"
    } else if !issues.is_empty() {
        "warning"
    } else {
        "healthy"
    };

    json!({
        "scannedAt": crate::vault_profiles::iso_utc_now(),
        "instanceRoot": root_path,
        "detectedLoader": loader,
        "detectedVersion": game_version,
        "scannedModsCount": mod_count,
        "status": status,
        "issues": issues,
        "crashFindings": crash_findings
    })
}

fn bisect_state_path(root: &Path) -> PathBuf {
    root.join(".modvault").join("bisect-state.json")
}

fn apply_bisect_enabled_set(mods_dir: &Path, all_mods: &[String], enabled_subset: &[String]) {
    for fname in all_mods {
        let on_path = mods_dir.join(fname);
        let off_path = mods_dir.join(format!("{}.disabled", fname));
        let should_enable = enabled_subset.iter().any(|s| s == fname);
        if should_enable {
            if off_path.exists() && !on_path.exists() {
                let _ = fs::rename(&off_path, &on_path);
            }
        } else if on_path.exists() && !off_path.exists() {
            let _ = fs::rename(&on_path, &off_path);
        }
    }
}

fn format_bisect_public(raw: &Value) -> Value {
    let suspects = raw.get("suspects").and_then(|v| v.as_array()).map(|a| a.len()).unwrap_or(0);
    let testing = raw.get("testing").and_then(|v| v.as_array()).map(|a| a.len()).unwrap_or(0);
    let total = raw.get("allMods").and_then(|v| v.as_array()).map(|a| a.len()).unwrap_or(0);
    let est = if suspects <= 1 {
        0
    } else {
        (suspects as f64).log2().ceil() as u32
    };
    json!({
        "active": raw.get("active").and_then(|v| v.as_bool()).unwrap_or(false),
        "done": raw.get("done").and_then(|v| v.as_bool()).unwrap_or(false),
        "step": raw.get("step").and_then(|v| v.as_u64()).unwrap_or(0),
        "totalMods": total,
        "remainingCount": suspects,
        "testingCount": testing,
        "estimatedStepsLeft": est,
        "culprit": raw.get("culprit").cloned().unwrap_or(Value::Null)
    })
}

#[tauri::command]
pub fn doctor_bisect_get_state(root_path: String) -> Option<Value> {
    let p = bisect_state_path(Path::new(&root_path));
    let raw = fs::read_to_string(&p).ok()?;
    let parsed = serde_json::from_str::<Value>(&raw).ok()?;
    Some(format_bisect_public(&parsed))
}

#[tauri::command]
pub fn doctor_bisect_start(root_path: String) -> Result<Value, String> {
    let root = PathBuf::from(&root_path);
    let mods_dir = root.join("mods");
    let mut all_mods: Vec<String> = fs::read_dir(&mods_dir)
        .map_err(|e| e.to_string())?
        .flatten()
        .filter_map(|e| {
            let fname = e.file_name().to_string_lossy().to_string();
            if e.path().is_file() && fname.to_lowercase().ends_with(".jar") {
                Some(fname)
            } else {
                None
            }
        })
        .collect();
    all_mods.sort();
    if all_mods.len() < 2 {
        return Err("Need at least 2 active .jar mods to run the Automatic Mod Bisector.".into());
    }
    let mid = all_mods.len() / 2;
    let testing: Vec<String> = all_mods[..mid].to_vec();
    apply_bisect_enabled_set(&mods_dir, &all_mods, &testing);

    let state = json!({
        "active": true,
        "done": false,
        "step": 1,
        "allMods": all_mods,
        "suspects": all_mods,
        "testing": testing,
        "culprit": Value::Null
    });
    let sp = bisect_state_path(&root);
    if let Some(parent) = sp.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    fs::write(&sp, serde_json::to_string_pretty(&state).unwrap_or_default())
        .map_err(|e| e.to_string())?;
    Ok(format_bisect_public(&state))
}

#[tauri::command]
pub fn doctor_bisect_answer(root_path: String, crashed: bool) -> Result<Value, String> {
    let root = PathBuf::from(&root_path);
    let mods_dir = root.join("mods");
    let sp = bisect_state_path(&root);
    let raw = fs::read_to_string(&sp).map_err(|_| "No active bisect session found.")?;
    let state: Value = serde_json::from_str(&raw).map_err(|e| e.to_string())?;

    let all_mods: Vec<String> = state["allMods"]
        .as_array()
        .map(|a| a.iter().filter_map(|v| v.as_str().map(String::from)).collect())
        .unwrap_or_default();
    let suspects: Vec<String> = state["suspects"]
        .as_array()
        .map(|a| a.iter().filter_map(|v| v.as_str().map(String::from)).collect())
        .unwrap_or_default();
    let testing: Vec<String> = state["testing"]
        .as_array()
        .map(|a| a.iter().filter_map(|v| v.as_str().map(String::from)).collect())
        .unwrap_or_default();
    let step = state["step"].as_u64().unwrap_or(1) + 1;

    let narrowed: Vec<String> = if crashed {
        testing
    } else {
        suspects
            .into_iter()
            .filter(|m| !testing.iter().any(|t| t == m))
            .collect()
    };

    if narrowed.len() <= 1 {
        let culprit = narrowed.first().cloned();
        // Restore every mod EXCEPT the culprit so the user can launch immediately!
        let keep_enabled: Vec<String> = all_mods
            .iter()
            .filter(|m| culprit.as_deref() != Some(m.as_str()))
            .cloned()
            .collect();
        apply_bisect_enabled_set(&mods_dir, &all_mods, &keep_enabled);
        let done_state = json!({
            "active": false,
            "done": true,
            "step": step - 1,
            "allMods": all_mods,
            "suspects": narrowed,
            "testing": [],
            "culprit": culprit
        });
        let _ = fs::remove_file(&sp);
        return Ok(format_bisect_public(&done_state));
    }

    let mid = narrowed.len() / 2;
    let next_testing: Vec<String> = narrowed[..mid].to_vec();
    apply_bisect_enabled_set(&mods_dir, &all_mods, &next_testing);

    let next_state = json!({
        "active": true,
        "done": false,
        "step": step,
        "allMods": all_mods,
        "suspects": narrowed,
        "testing": next_testing,
        "culprit": Value::Null
    });
    fs::write(&sp, serde_json::to_string_pretty(&next_state).unwrap_or_default())
        .map_err(|e| e.to_string())?;
    Ok(format_bisect_public(&next_state))
}

#[tauri::command]
pub fn doctor_bisect_cancel(root_path: String) -> Result<bool, String> {
    let root = PathBuf::from(&root_path);
    let sp = bisect_state_path(&root);
    if let Ok(raw) = fs::read_to_string(&sp) {
        if let Ok(state) = serde_json::from_str::<Value>(&raw) {
            let all_mods: Vec<String> = state["allMods"]
                .as_array()
                .map(|a| a.iter().filter_map(|v| v.as_str().map(String::from)).collect())
                .unwrap_or_default();
            apply_bisect_enabled_set(&root.join("mods"), &all_mods, &all_mods);
        }
    }
    let _ = fs::remove_file(&sp);
    Ok(true)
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

const KNOWN_INCOMPATIBLE_PAIRS: &[(&str, &str, &str)] = &[
    ("optifine", "sodium", "OptiFine conflicts directly with Sodium rendering engine."),
    ("optifine", "iris", "OptiFine conflicts with Iris Shaders."),
    ("sodium", "rubidium", "Sodium and Rubidium provide duplicate rendering engines."),
    ("sodium", "embeddium", "Sodium and Embeddium provide duplicate rendering engines."),
];

pub fn check_known_pair_conflicts(mod_title: &str, active_jar_names: &[String]) -> Vec<String> {
    let title_l = mod_title.to_lowercase();
    let mut warnings = Vec::new();
    for (a, b, msg) in KNOWN_INCOMPATIBLE_PAIRS {
        if title_l.contains(a) && active_jar_names.iter().any(|n| n.contains(b)) {
            warnings.push((*msg).to_string());
        } else if title_l.contains(b) && active_jar_names.iter().any(|n| n.contains(a)) {
            warnings.push((*msg).to_string());
        }
    }
    warnings
}

#[tauri::command]
pub async fn doctor_check_compatibility(
    version: Value,
    mod_id: String,
    mod_title: String,
    target_mods_dir: String,
    target_loader: String,
    target_game_version: String,
) -> Value {
    let mut reasons: Vec<String> = Vec::new();
    let effective_loader = if target_loader.eq_ignore_ascii_case("all") || target_loader.trim().is_empty() {
        "fabric".to_string()
    } else {
        target_loader.trim().to_lowercase()
    };
    let clean_ver = target_game_version
        .split('(')
        .next()
        .unwrap_or(&target_game_version)
        .trim()
        .to_string();
    let ver_num = version
        .get("version_number")
        .and_then(|v| v.as_str())
        .unwrap_or("selected");

    let mut blocked = false;
    let mut warning = false;

    let ver_loaders: Vec<String> = version
        .get("loaders")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|x| x.as_str().map(|s| s.to_lowercase()))
                .collect()
        })
        .unwrap_or_default();

    if !ver_loaders.is_empty()
        && !ver_loaders.iter().any(|l| l == &effective_loader)
        && !(effective_loader == "quilt" && ver_loaders.iter().any(|l| l == "fabric"))
        && !ver_loaders.iter().any(|l| l == "minecraft" || l == "iris" || l == "optifine")
    {
        blocked = true;
        reasons.push(format!(
            "{} ({}) targets {}, not your {} instance.",
            mod_title,
            ver_num,
            ver_loaders.join(", ").to_uppercase(),
            effective_loader.to_uppercase()
        ));
    }

    let ver_games: Vec<String> = version
        .get("game_versions")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|x| x.as_str().map(String::from))
                .collect()
        })
        .unwrap_or_default();

    if !clean_ver.is_empty()
        && clean_ver != "all"
        && !ver_games.is_empty()
        && !ver_games.iter().any(|g| g == &clean_ver)
    {
        blocked = true;
        let sample: Vec<String> = ver_games.iter().take(4).cloned().collect();
        reasons.push(format!(
            "{} ({}) only supports MC {}, not MC {}.",
            mod_title,
            ver_num,
            sample.join(", "),
            clean_ver
        ));
    }

    // Check incompatible active jars inside target_mods_dir
    if let Ok(entries) = fs::read_dir(&target_mods_dir) {
        let active_names: Vec<String> = entries
            .flatten()
            .filter_map(|e| {
                let n = e.file_name().to_string_lossy().to_lowercase();
                if n.ends_with(".jar") { Some(n) } else { None }
            })
            .collect();
        let pair_warnings = check_known_pair_conflicts(&mod_title, &active_names);
        if !pair_warnings.is_empty() {
            warning = true;
            reasons.extend(pair_warnings);
        }
    }

    // Suggest closest compatible alternative version from Modrinth if blocked
    let mut alternative_version: Option<Value> = None;
    if blocked && !mod_id.trim().is_empty() {
        if let Ok(client) = reqwest::Client::builder()
            .user_agent("SculkDock-Rust/1.2.3")
            .build()
        {
            let loaders_param = if effective_loader == "quilt" {
                "[\"quilt\",\"fabric\"]".to_string()
            } else {
                format!("[\"{}\"]", effective_loader)
            };
            let api_url = if !clean_ver.is_empty() && clean_ver != "all" {
                format!(
                    "https://api.modrinth.com/v2/project/{}/version?loaders={}&game_versions=[\"{}\"]",
                    mod_id, loaders_param, clean_ver
                )
            } else {
                format!(
                    "https://api.modrinth.com/v2/project/{}/version?loaders={}",
                    mod_id, loaders_param
                )
            };
            if let Ok(resp) = client.get(&api_url).send().await {
                if resp.status().is_success() {
                    if let Ok(mut arr) = resp.json::<Vec<Value>>().await {
                        if !arr.is_empty() {
                            alternative_version = Some(arr.remove(0));
                        }
                    }
                }
            }
        }
    }

    let severity = if blocked {
        "blocked"
    } else if warning {
        "warning"
    } else {
        "ok"
    };

    json!({
        "allowed": !blocked,
        "requiresConfirmation": !blocked && warning,
        "severity": severity,
        "reasons": reasons,
        "alternativeVersion": alternative_version
    })
}
