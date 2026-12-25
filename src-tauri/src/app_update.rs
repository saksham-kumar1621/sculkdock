use futures_util::StreamExt;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::fs;
use std::io::Write;
use std::path::Path;
use std::process::Command;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter};

const CURRENT_VERSION: &str = env!("CARGO_PKG_VERSION");

#[tauri::command]
pub fn app_update_get_current_version() -> String {
    CURRENT_VERSION.to_string()
}

fn ver_tuple(v: &str) -> (u32, u32, u32) {
    let clean = v.trim().trim_start_matches('v').trim_start_matches('V');
    let mut parts = clean.split('.').map(|s| s.parse::<u32>().unwrap_or(0));
    (
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
    )
}

fn iso_utc_now() -> String {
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

pub fn extract_sha256_hex(text: &str) -> Option<String> {
    let bytes = text.as_bytes();
    let mut i = 0;
    while i + 64 <= bytes.len() {
        let slice = &bytes[i..i + 64];
        if slice.iter().all(|b| b.is_ascii_hexdigit()) {
            let left_ok = i == 0 || !bytes[i - 1].is_ascii_hexdigit();
            let right_ok = i + 64 == bytes.len() || !bytes[i + 64].is_ascii_hexdigit();
            if left_ok && right_ok {
                return Some(String::from_utf8_lossy(slice).to_uppercase());
            }
        }
        i += 1;
    }
    None
}

pub fn is_allowed_update_url(raw_url: &str) -> bool {
    let Ok(parsed) = reqwest::Url::parse(raw_url) else {
        return false;
    };
    if parsed.scheme() != "https" {
        return false;
    }
    let Some(host) = parsed.host_str().map(|h| h.to_lowercase()) else {
        return false;
    };
    if host == "github.com" {
        return parsed
            .path()
            .to_lowercase()
            .starts_with("/saksham-kumar1621/sculkdock/");
    }
    host == "objects.githubusercontent.com"
        || host == "release-assets.githubusercontent.com"
        || host.ends_with(".githubusercontent.com")
}

fn emit_update_progress(
    app: &AppHandle,
    status: &str,
    downloaded: u64,
    total: u64,
    error: Option<&str>,
) {
    let pct = total
        .checked_div(1)
        .filter(|t| *t > 0)
        .map(|t| ((downloaded.saturating_mul(100)) / t).min(100) as u32)
        .unwrap_or(0);
    let mut payload = json!({
        "status": status,
        "downloadedBytes": downloaded,
        "totalBytes": total,
        "progressPercentage": pct
    });
    if let Some(err) = error {
        if let Some(obj) = payload.as_object_mut() {
            obj.insert("error".into(), json!(err));
        }
    }
    let _ = app.emit("app-update:progress", payload);
}

#[tauri::command]
pub async fn app_update_check() -> Result<Value, String> {
    let client = reqwest::Client::builder()
        .user_agent("SculkDock-Rust/1.2.3")
        .build()
        .map_err(|e| e.to_string())?;
    let resp = client
        .get("https://api.github.com/repos/saksham-kumar1621/sculkdock/releases/latest")
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("GitHub update check returned HTTP {}", resp.status()));
    }
    let data: Value = resp.json().await.map_err(|e| e.to_string())?;
    let tag = data
        .get("tag_name")
        .and_then(|v| v.as_str())
        .unwrap_or(CURRENT_VERSION);
    let latest = tag.trim_start_matches('v').trim_start_matches('V');
    let has_update = ver_tuple(latest) > ver_tuple(CURRENT_VERSION);
    let release_url = data
        .get("html_url")
        .and_then(|v| v.as_str())
        .unwrap_or("https://github.com/saksham-kumar1621/sculkdock/releases");
    let asset = data
        .get("assets")
        .and_then(|v| v.as_array())
        .and_then(|arr| {
            arr.iter().find(|a| {
                a.get("name")
                    .and_then(|n| n.as_str())
                    .map(|s| s.to_lowercase().ends_with(".exe"))
                    .unwrap_or(false)
            })
        });
    let download_url = asset
        .and_then(|a| a.get("browser_download_url").and_then(|v| v.as_str()))
        .unwrap_or(release_url);
    let release_notes = data.get("body").and_then(|v| v.as_str()).unwrap_or("");
    let asset_digest = asset
        .and_then(|a| a.get("digest").and_then(|v| v.as_str()))
        .and_then(|d| d.strip_prefix("sha256:").or(Some(d)))
        .and_then(extract_sha256_hex);
    let sha256 = asset_digest.or_else(|| extract_sha256_hex(release_notes));

    Ok(json!({
        "currentVersion": CURRENT_VERSION,
        "latestVersion": latest,
        "hasUpdate": has_update,
        "releaseName": data.get("name").and_then(|v| v.as_str()).unwrap_or(tag),
        "releaseTag": tag,
        "releaseUrl": release_url,
        "downloadUrl": download_url,
        "assetName": asset.and_then(|a| a.get("name").and_then(|v| v.as_str())),
        "assetSizeBytes": asset.and_then(|a| a.get("size").and_then(|v| v.as_u64())),
        "publishedAt": data.get("published_at").and_then(|v| v.as_str()),
        "releaseNotes": release_notes,
        "sha256": sha256,
        "checkedAt": iso_utc_now()
    }))
}

#[tauri::command]
pub async fn app_update_install_update(
    app: AppHandle,
    download_url: String,
    expected_sha256: Option<String>,
    asset_name: Option<String>,
) -> Result<Value, String> {
    if !is_allowed_update_url(&download_url) {
        let msg = format!("Blocked untrusted update URL: {}", download_url);
        emit_update_progress(&app, "error", 0, 0, Some(&msg));
        return Err(msg);
    }

    let raw_name = asset_name
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or("SculkDock-Setup-Update.exe");
    let safe_name: String = Path::new(raw_name)
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "SculkDock-Setup-Update.exe".into())
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_' || *c == '.')
        .collect();
    let final_name = if safe_name.to_lowercase().ends_with(".exe") {
        safe_name
    } else {
        format!("{}.exe", safe_name)
    };

    let updates_dir = std::env::temp_dir().join("SculkDock-Updates");
    fs::create_dir_all(&updates_dir).map_err(|e| e.to_string())?;
    let dest = updates_dir.join(&final_name);
    let tmp = dest.with_extension("exe.tmp");

    emit_update_progress(&app, "downloading", 0, 0, None);

    let client = reqwest::Client::builder()
        .user_agent("SculkDock-Rust/1.2.3")
        .redirect(reqwest::redirect::Policy::custom(|attempt| {
            if attempt.previous().len() >= 8 {
                attempt.error("Too many redirects")
            } else if is_allowed_update_url(attempt.url().as_str()) {
                attempt.follow()
            } else {
                attempt.error("Blocked redirect to untrusted update host")
            }
        }))
        .build()
        .map_err(|e| e.to_string())?;

    let resp = client.get(&download_url).send().await.map_err(|e| {
        let msg = format!("Failed downloading update: {}", e);
        emit_update_progress(&app, "error", 0, 0, Some(&msg));
        msg
    })?;
    if !resp.status().is_success() {
        let msg = format!("Update download failed (HTTP {}).", resp.status());
        emit_update_progress(&app, "error", 0, 0, Some(&msg));
        return Err(msg);
    }

    let total = resp.content_length().unwrap_or(0);
    let mut out = fs::File::create(&tmp).map_err(|e| e.to_string())?;
    let mut hasher = Sha256::new();
    let mut got: u64 = 0;
    let mut last_emit = Instant::now();
    let mut stream = resp.bytes_stream();

    while let Some(chunk) = stream.next().await {
        let bytes = match chunk {
            Ok(b) => b,
            Err(e) => {
                drop(out);
                let _ = fs::remove_file(&tmp);
                let msg = format!("Update download interrupted: {}", e);
                emit_update_progress(&app, "error", got, total, Some(&msg));
                return Err(msg);
            }
        };
        hasher.update(&bytes);
        if let Err(e) = out.write_all(&bytes) {
            drop(out);
            let _ = fs::remove_file(&tmp);
            return Err(e.to_string());
        }
        got += bytes.len() as u64;
        if last_emit.elapsed().as_secs_f64() >= 0.12 || (total > 0 && got >= total) {
            last_emit = Instant::now();
            emit_update_progress(&app, "downloading", got, total, None);
        }
    }
    out.flush().map_err(|e| e.to_string())?;
    drop(out);

    emit_update_progress(&app, "verifying", got, total.max(got), None);

    // Basic PE executable sanity check (MZ header & >= 64 KB)
    let file_bytes = fs::read(&tmp).map_err(|e| e.to_string())?;
    if file_bytes.len() < 65_536 || &file_bytes[..2] != b"MZ" {
        let _ = fs::remove_file(&tmp);
        let msg = "Downloaded file is not a valid Windows installer executable.".to_string();
        emit_update_progress(&app, "error", got, total, Some(&msg));
        return Err(msg);
    }

    let actual_sha256 = hex::encode(hasher.finalize()).to_uppercase();
    let expected_clean = expected_sha256
        .as_deref()
        .map(|s| s.trim().to_uppercase())
        .filter(|s| !s.is_empty());
    if let Some(exp) = expected_clean.as_deref() {
        if actual_sha256 != exp {
            let _ = fs::remove_file(&tmp);
            let msg = format!(
                "Installer failed SHA-256 verification (expected {}, got {}). Aborted for safety.",
                exp, actual_sha256
            );
            emit_update_progress(&app, "error", got, total, Some(&msg));
            return Err(msg);
        }
    }

    if dest.exists() {
        let _ = fs::remove_file(&dest);
    }
    fs::rename(&tmp, &dest).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        e.to_string()
    })?;

    emit_update_progress(&app, "launching", got, got, None);

    Command::new(&dest)
        .spawn()
        .map_err(|e| {
            let msg = format!("Failed launching installer: {}", e);
            emit_update_progress(&app, "error", got, got, Some(&msg));
            msg
        })?;

    let app_for_exit = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(550));
        app_for_exit.exit(0);
    });

    Ok(json!({
        "launched": true,
        "installerPath": dest.to_string_lossy().to_string(),
        "sha256": actual_sha256,
        "sha256Verified": expected_clean.is_some()
    }))
}
