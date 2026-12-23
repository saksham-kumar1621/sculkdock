use serde_json::{json, Value};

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

#[tauri::command]
pub async fn app_update_check() -> Result<Value, String> {
    let client = reqwest::Client::builder()
        .user_agent("SculkDock-Rust/1.2.0")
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
        "releaseNotes": data.get("body").and_then(|v| v.as_str()).unwrap_or(""),
        "checkedAt": "2026-12-23T00:00:00.000Z"
    }))
}
