use serde_json::{json, Value};
use std::fs;
use std::io::{Read, Write};
use std::path::{Component, Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use walkdir::WalkDir;
use zip::write::SimpleFileOptions;
use zip::{ZipArchive, ZipWriter};

fn backup_store_dir(root: &Path) -> PathBuf {
    root.join(".modvault").join("world-backups")
}

fn server_backups_dir() -> PathBuf {
    let local = std::env::var("LOCALAPPDATA").unwrap_or_else(|_| {
        let home = std::env::var("USERPROFILE").unwrap_or_else(|_| ".".into());
        format!("{}\\AppData\\Local", home)
    });
    PathBuf::from(local).join("SculkDock").join("world-backups")
}

fn index_file(dir: &Path) -> PathBuf {
    dir.join("world-backups-index.json")
}

fn read_index(dir: &Path) -> Vec<Value> {
    let p = index_file(dir);
    fs::read_to_string(&p)
        .ok()
        .and_then(|raw| serde_json::from_str::<Vec<Value>>(&raw).ok())
        .unwrap_or_default()
}

fn write_index(dir: &Path, items: &[Value]) -> Result<(), String> {
    fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    fs::write(
        index_file(dir),
        serde_json::to_string_pretty(items).unwrap_or_default(),
    )
    .map_err(|e| e.to_string())
}

fn dir_size_bytes(dir: &Path) -> u64 {
    WalkDir::new(dir)
        .into_iter()
        .flatten()
        .filter_map(|e| e.metadata().ok())
        .filter(|m| m.is_file())
        .map(|m| m.len())
        .sum()
}

fn is_safe_segment(raw: &str) -> bool {
    !raw.is_empty()
        && !raw.contains("..")
        && !raw.contains('/')
        && !raw.contains('\\')
        && !raw.contains(':')
        && raw != "."
}

fn zip_world_dir(world_dir: &Path, dest_zip: &Path) -> Result<u64, String> {
    if !world_dir.join("level.dat").exists() {
        return Err("World directory is missing level.dat — cannot create backup.".into());
    }
    if let Some(parent) = dest_zip.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let tmp_zip = dest_zip.with_extension("zip.tmp");
    let file = fs::File::create(&tmp_zip).map_err(|e| e.to_string())?;
    let mut zip = ZipWriter::new(file);
    let opts = SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);

    let mut buffer = Vec::new();
    for entry in WalkDir::new(world_dir).into_iter().flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let Ok(rel) = path.strip_prefix(world_dir) else {
            continue;
        };
        let rel_str = rel.to_string_lossy().replace('\\', "/");
        // Skip volatile session lock held while Minecraft runs
        if rel_str.eq_ignore_ascii_case("session.lock") || rel_str.ends_with("/session.lock") {
            continue;
        }
        let Ok(mut f) = fs::File::open(path) else {
            continue;
        };
        buffer.clear();
        if f.read_to_end(&mut buffer).is_err() {
            continue;
        }
        zip.start_file(&rel_str, opts).map_err(|e| e.to_string())?;
        zip.write_all(&buffer).map_err(|e| e.to_string())?;
    }
    zip.finish().map_err(|e| e.to_string())?;

    // Verify archive integrity and presence of level.dat
    {
        let vf = fs::File::open(&tmp_zip).map_err(|e| e.to_string())?;
        let mut archive = ZipArchive::new(vf).map_err(|e| format!("Backup archive verification failed: {}", e))?;
        let has_level_dat = archive.by_name("level.dat").is_ok();
        if !has_level_dat {
            let _ = fs::remove_file(&tmp_zip);
            return Err("Backup archive verification failed: missing level.dat.".into());
        }
    }

    if dest_zip.exists() {
        let _ = fs::remove_file(dest_zip);
    }
    fs::rename(&tmp_zip, dest_zip).map_err(|e| {
        let _ = fs::remove_file(&tmp_zip);
        e.to_string()
    })?;
    Ok(fs::metadata(dest_zip).map(|m| m.len()).unwrap_or(0))
}

fn safe_extract_world_zip(zip_path: &Path, target_dir: &Path) -> Result<(), String> {
    let f = fs::File::open(zip_path).map_err(|e| e.to_string())?;
    let mut archive = ZipArchive::new(f).map_err(|e| format!("Invalid backup archive: {}", e))?;
    fs::create_dir_all(target_dir).map_err(|e| e.to_string())?;

    for i in 0..archive.len() {
        let mut entry = archive.by_index(i).map_err(|e| e.to_string())?;
        if entry.is_dir() {
            continue;
        }
        let norm = entry.name().replace('\\', "/");
        if norm.eq_ignore_ascii_case("session.lock") || norm.ends_with("/session.lock") {
            continue;
        }
        let mut dest = target_dir.to_path_buf();
        let mut safe = true;
        for part in norm.split('/').filter(|p| !p.is_empty()) {
            let mut comps = Path::new(part).components();
            match comps.next() {
                Some(Component::Normal(seg)) if comps.next().is_none() => dest.push(seg),
                _ => {
                    safe = false;
                    break;
                }
            }
        }
        if !safe {
            continue;
        }
        if let Some(parent) = dest.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let mut out = fs::File::create(&dest).map_err(|e| e.to_string())?;
        std::io::copy(&mut entry, &mut out).map_err(|e| e.to_string())?;
    }

    if !target_dir.join("level.dat").exists() {
        return Err("Restored backup is missing level.dat.".into());
    }
    Ok(())
}

pub fn create_world_backup_internal(
    store_dir: &Path,
    world_dir: &Path,
    world_name: &str,
    source: &str,
    label: Option<String>,
    reason: &str,
    max_backups: usize,
) -> Result<Value, String> {
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(1);
    let safe_slug: String = world_name
        .to_lowercase()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
        .collect::<String>()
        .trim_matches('-')
        .chars()
        .take(24)
        .collect();
    let backup_id = format!("wb-{}-{:x}", if safe_slug.is_empty() { "world" } else { &safe_slug }, stamp);
    let archive_path = store_dir.join(format!("{}.zip", backup_id));
    let archive_size = zip_world_dir(world_dir, &archive_path)?;

    let entry = json!({
        "id": backup_id,
        "worldName": world_name,
        "source": source,
        "label": label.unwrap_or_else(|| format!("{} ({})", world_name, reason)),
        "reason": reason,
        "createdAt": crate::vault_profiles::iso_utc_now(),
        "sizeBytes": archive_size,
        "archivePath": archive_path.to_string_lossy().to_string(),
        "worldPath": world_dir.to_string_lossy().to_string()
    });

    let mut list = read_index(store_dir);
    list.insert(0, entry.clone());

    // Prune oldest backups beyond max_backups for this world+source
    let mut kept_for_world = 0usize;
    let mut retained: Vec<Value> = Vec::new();
    for item in list {
        let same_world = item.get("worldName").and_then(|v| v.as_str()) == Some(world_name)
            && item.get("source").and_then(|v| v.as_str()) == Some(source);
        if same_world {
            if kept_for_world < max_backups.max(1) {
                kept_for_world += 1;
                retained.push(item);
            } else if let Some(ap) = item.get("archivePath").and_then(|v| v.as_str()) {
                let _ = fs::remove_file(ap);
            }
        } else {
            retained.push(item);
        }
    }
    write_index(store_dir, &retained)?;
    Ok(entry)
}

pub fn backup_server_world_before_start(world_id: &str, world_name: &str, world_dir: &Path) -> Option<Value> {
    if !world_dir.join("level.dat").exists() {
        return None;
    }
    let store = server_backups_dir();
    create_world_backup_internal(
        &store,
        world_dir,
        world_name,
        "local-server",
        Some(format!("Pre-Start ({})", world_id)),
        "pre-start",
        5,
    )
    .ok()
}

#[tauri::command]
pub fn worlds_list(root_path: String) -> Vec<Value> {
    let mut out: Vec<Value> = Vec::new();
    let root = PathBuf::from(&root_path);
    let inst_backups = read_index(&backup_store_dir(&root));
    let srv_backups = read_index(&server_backups_dir());

    // 1. Singleplayer instance worlds
    let saves_dir = root.join("saves");
    if let Ok(rd) = fs::read_dir(&saves_dir) {
        for e in rd.flatten() {
            let p = e.path();
            if !p.is_dir() || !p.join("level.dat").exists() {
                continue;
            }
            let name = e.file_name().to_string_lossy().to_string();
            let count = inst_backups
                .iter()
                .filter(|b| b.get("worldName").and_then(|v| v.as_str()) == Some(&name))
                .count();
            out.push(json!({
                "id": name,
                "name": name,
                "source": "instance",
                "path": p.to_string_lossy().to_string(),
                "sizeBytes": dir_size_bytes(&p),
                "backupCount": count
            }));
        }
    }

    // 2. Built-in Local Server worlds
    let srv_worlds = crate::local_server::ServerManager::worlds_dir();
    if let Ok(rd) = fs::read_dir(&srv_worlds) {
        for e in rd.flatten() {
            let dir = e.path();
            let wdir = dir.join("world");
            if !dir.is_dir() || !wdir.join("level.dat").exists() {
                continue;
            }
            let wid = e.file_name().to_string_lossy().to_string();
            let label = fs::read_to_string(dir.join("sculkdock-server.json"))
                .ok()
                .and_then(|raw| serde_json::from_str::<Value>(&raw).ok())
                .and_then(|v| v.get("name").and_then(|n| n.as_str()).map(String::from))
                .unwrap_or_else(|| wid.clone());
            let count = srv_backups
                .iter()
                .filter(|b| {
                    b.get("worldName").and_then(|v| v.as_str()) == Some(&label)
                        || b.get("worldName").and_then(|v| v.as_str()) == Some(&wid)
                })
                .count();
            out.push(json!({
                "id": wid,
                "name": label,
                "source": "local-server",
                "path": wdir.to_string_lossy().to_string(),
                "sizeBytes": dir_size_bytes(&wdir),
                "backupCount": count
            }));
        }
    }

    out
}

#[tauri::command]
pub fn worlds_list_backups(root_path: String) -> Vec<Value> {
    let root = PathBuf::from(&root_path);
    let mut all = read_index(&backup_store_dir(&root));
    all.extend(read_index(&server_backups_dir()));
    all.sort_by(|a, b| {
        let ta = a.get("createdAt").and_then(|v| v.as_str()).unwrap_or("");
        let tb = b.get("createdAt").and_then(|v| v.as_str()).unwrap_or("");
        tb.cmp(ta)
    });
    all
}

#[tauri::command]
pub fn worlds_backup(
    root_path: String,
    world_id: String,
    source: String,
    label: Option<String>,
    reason: Option<String>,
    max_backups: Option<usize>,
) -> Result<Value, String> {
    if !is_safe_segment(&world_id) {
        return Err("Invalid world name.".into());
    }
    let root = PathBuf::from(&root_path);
    let (store_dir, world_dir, world_name) = if source == "local-server" {
        let base = crate::local_server::ServerManager::worlds_dir().join(&world_id);
        let wname = fs::read_to_string(base.join("sculkdock-server.json"))
            .ok()
            .and_then(|raw| serde_json::from_str::<Value>(&raw).ok())
            .and_then(|v| v.get("name").and_then(|n| n.as_str()).map(String::from))
            .unwrap_or_else(|| world_id.clone());
        (server_backups_dir(), base.join("world"), wname)
    } else {
        (
            backup_store_dir(&root),
            root.join("saves").join(&world_id),
            world_id.clone(),
        )
    };
    if !world_dir.join("level.dat").exists() {
        return Err(format!("World '{}' not found or missing level.dat.", world_name));
    }
    create_world_backup_internal(
        &store_dir,
        &world_dir,
        &world_name,
        &source,
        label,
        reason.as_deref().unwrap_or("manual"),
        max_backups.unwrap_or(10),
    )
}

#[tauri::command]
pub fn worlds_restore(root_path: String, backup_id: String) -> Result<Value, String> {
    if !is_safe_segment(&backup_id) {
        return Err("Invalid backup identifier.".into());
    }
    let root = PathBuf::from(&root_path);
    let inst_store = backup_store_dir(&root);
    let srv_store = server_backups_dir();

    let found_inst = read_index(&inst_store)
        .into_iter()
        .find(|b| b.get("id").and_then(|v| v.as_str()) == Some(&backup_id))
        .map(|b| (inst_store.clone(), b));
    let (store_dir, entry) = match found_inst {
        Some(v) => v,
        None => read_index(&srv_store)
            .into_iter()
            .find(|b| b.get("id").and_then(|v| v.as_str()) == Some(&backup_id))
            .map(|b| (srv_store.clone(), b))
            .ok_or("Backup entry not found.")?,
    };

    let archive_path = entry
        .get("archivePath")
        .and_then(|v| v.as_str())
        .map(PathBuf::from)
        .ok_or("Backup archive path missing.")?;
    if !archive_path.exists() {
        return Err("Backup ZIP file no longer exists on disk.".into());
    }
    let world_path = entry
        .get("worldPath")
        .and_then(|v| v.as_str())
        .map(PathBuf::from)
        .ok_or("Backup world path missing.")?;
    let world_name = entry
        .get("worldName")
        .and_then(|v| v.as_str())
        .unwrap_or("world");
    let source = entry
        .get("source")
        .and_then(|v| v.as_str())
        .unwrap_or("instance");

    // Safety-first: auto-backup current world state before overwriting!
    if world_path.join("level.dat").exists() {
        let _ = create_world_backup_internal(
            &store_dir,
            &world_path,
            world_name,
            source,
            Some(format!("Pre-Restore ({})", world_name)),
            "pre-restore",
            10,
        );
    }

    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(1);
    let staging = world_path.with_extension(format!("restore-{}", stamp));
    if let Err(e) = safe_extract_world_zip(&archive_path, &staging) {
        let _ = fs::remove_dir_all(&staging);
        return Err(e);
    }
    if world_path.exists() {
        fs::remove_dir_all(&world_path).map_err(|e| {
            let _ = fs::remove_dir_all(&staging);
            format!("Close Minecraft / stop the server before restoring: {}", e)
        })?;
    }
    fs::rename(&staging, &world_path).map_err(|e| {
        let _ = fs::remove_dir_all(&staging);
        e.to_string()
    })?;

    Ok(json!({
        "restored": true,
        "worldName": world_name,
        "backupId": backup_id,
        "source": source
    }))
}

#[tauri::command]
pub fn worlds_delete_backup(root_path: String, backup_id: String) -> Result<bool, String> {
    if !is_safe_segment(&backup_id) {
        return Err("Invalid backup identifier.".into());
    }
    let root = PathBuf::from(&root_path);
    for store in [backup_store_dir(&root), server_backups_dir()] {
        let mut list = read_index(&store);
        let before = list.len();
        list.retain(|item| {
            if item.get("id").and_then(|v| v.as_str()) == Some(&backup_id) {
                if let Some(ap) = item.get("archivePath").and_then(|v| v.as_str()) {
                    let _ = fs::remove_file(ap);
                }
                false
            } else {
                true
            }
        });
        if list.len() != before {
            write_index(&store, &list)?;
            return Ok(true);
        }
    }
    Ok(false)
}
