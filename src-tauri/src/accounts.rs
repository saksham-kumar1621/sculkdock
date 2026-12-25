use md5::{Digest as Md5Digest, Md5};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::fs;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

use std::sync::atomic::{AtomicBool, Ordering};

static MS_AUTH_CANCELLED: AtomicBool = AtomicBool::new(false);

const KEYRING_SERVICE: &str = "SculkDock.MinecraftAuth";
const MS_DEVICE_CODE_URL: &str =
    "https://login.microsoftonline.com/consumers/oauth2/v2.0/devicecode";
const MS_TOKEN_URL: &str = "https://login.microsoftonline.com/consumers/oauth2/v2.0/token";
const MS_SCOPE: &str = "XboxLive.signin offline_access";
const XBL_AUTH_URL: &str = "https://user.auth.xboxlive.com/user/authenticate";
const XSTS_AUTH_URL: &str = "https://xsts.auth.xboxlive.com/xsts/authorize";
const MC_LOGIN_URL: &str = "https://api.minecraftservices.com/authentication/login_with_xbox";
const MC_ENTITLEMENTS_URL: &str = "https://api.minecraftservices.com/entitlements/mcstore";
const MC_PROFILE_URL: &str = "https://api.minecraftservices.com/minecraft/profile";

const OFFICIAL_DEMO_URL: &str = "https://www.minecraft.net/en-us/free-trial";
const OFFICIAL_BUY_URL: &str =
    "https://www.minecraft.net/en-us/store/minecraft-deluxe-collection-pc";

#[derive(Debug, Clone, Serialize, Deserialize)]
struct StoredTokenBundle {
    mc_access_token: String,
    ms_refresh_token: Option<String>,
    expires_at_epoch_sec: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceCodeChallenge {
    pub device_code: String,
    pub user_code: String,
    pub verification_uri: String,
    pub expires_in: u64,
    pub interval: u64,
    pub message: String,
}

fn app_dir() -> PathBuf {
    let app_data = std::env::var("APPDATA").unwrap_or_else(|_| {
        let home = std::env::var("USERPROFILE").unwrap_or_else(|_| ".".into());
        format!("{}\\AppData\\Roaming", home)
    });
    PathBuf::from(app_data).join("SculkDock")
}

fn accounts_path() -> PathBuf {
    app_dir().join("sculkdock-accounts.json")
}

fn now_epoch_sec() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

/// Pure-std civil UTC timestamp (Howard Hinnant's algorithm) — zero chrono bloat.
pub(crate) fn utc_now_iso() -> String {
    let secs = now_epoch_sec();
    let days = (secs / 86400) as i64;
    let sod = secs % 86400;
    let hour = sod / 3600;
    let min = (sod % 3600) / 60;
    let sec = sod % 60;
    let z = days + 719468;
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = (z - era * 146097) as u64;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = yoe as i64 + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = if m <= 2 { y + 1 } else { y };
    format!(
        "{:04}-{:02}-{:02}T{:02}:{:02}:{:02}.000Z",
        year, m, d, hour, min, sec
    )
}

/// Standard Mojang/Bukkit Version-3 Offline UUID: MD5("OfflinePlayer:<username>").
/// Matches Java's `UUID.nameUUIDFromBytes` and Electron's `computeOfflineMinecraftUuid`.
pub(crate) fn offline_uuid(username: &str) -> String {
    let mut h = Md5::new();
    h.update(format!("OfflinePlayer:{}", username).as_bytes());
    let mut b = h.finalize();
    b[6] = (b[6] & 0x0f) | 0x30; // Version 3 (MD5 name-based)
    b[8] = (b[8] & 0x3f) | 0x80; // RFC 4122 variant
    format!(
        "{:02x}{:02x}{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}{:02x}{:02x}{:02x}{:02x}",
        b[0], b[1], b[2], b[3],
        b[4], b[5],
        b[6], b[7],
        b[8], b[9],
        b[10], b[11], b[12], b[13], b[14], b[15]
    )
}

fn save_state(state: &Value) {
    let p = accounts_path();
    if let Some(parent) = p.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let tmp = p.with_extension("json.tmp");
    if fs::write(&tmp, serde_json::to_string_pretty(state).unwrap_or_default()).is_ok() {
        let _ = fs::rename(&tmp, &p);
    }
}

/// Reads the user's or builder's own registered Azure App Client ID.
/// Never embeds or reuses another launcher's Client ID.
pub fn resolve_ms_client_id() -> Option<String> {
    if let Ok(env_id) = std::env::var("SCULKDOCK_MS_CLIENT_ID") {
        let clean = env_id.trim().to_string();
        if clean.len() >= 16 {
            return Some(clean);
        }
    }
    let cfg_path = app_dir().join("config.json");
    if let Ok(raw) = fs::read_to_string(cfg_path) {
        if let Ok(val) = serde_json::from_str::<Value>(&raw) {
            if let Some(id) = val.get("microsoftClientId").and_then(|v| v.as_str()) {
                let clean = id.trim().to_string();
                if clean.len() >= 16 {
                    return Some(clean);
                }
            }
        }
    }
    None
}

fn store_secret_bundle(account_id: &str, bundle: &StoredTokenBundle) -> Result<(), String> {
    let entry = keyring::Entry::new(KEYRING_SERVICE, account_id)
        .map_err(|e| format!("Windows Credential Manager unavailable: {}", e))?;
    let serialized = serde_json::to_string(bundle).map_err(|e| e.to_string())?;
    entry
        .set_password(&serialized)
        .map_err(|e| format!("Failed saving session to Windows Credential Manager: {}", e))
}

fn load_secret_bundle(account_id: &str) -> Result<StoredTokenBundle, String> {
    let entry = keyring::Entry::new(KEYRING_SERVICE, account_id)
        .map_err(|e| format!("Windows Credential Manager unavailable: {}", e))?;
    let raw = entry
        .get_password()
        .map_err(|_| "Session token not found in Windows Credential Manager. Please sign in again.".to_string())?;
    serde_json::from_str::<StoredTokenBundle>(&raw)
        .map_err(|_| "Stored session token is corrupted. Please sign in again.".to_string())
}

fn delete_secret_bundle(account_id: &str) {
    if let Ok(entry) = keyring::Entry::new(KEYRING_SERVICE, account_id) {
        let _ = entry.delete_credential();
    }
}

pub(crate) fn map_xsts_error(xerr: u64) -> String {
    match xerr {
        2148916233 => "This Microsoft account does not have an Xbox Live profile yet. Sign in at xbox.com once to create it.".into(),
        2148916235 => "Xbox Live is not available in this account's region.".into(),
        2148916238 => "Child accounts must be added to a Microsoft Family before signing in to Minecraft.".into(),
        _ => format!("Xbox XSTS authorization failed (XErr {}).", xerr),
    }
}

pub(crate) fn has_minecraft_entitlement(entitlements_json: &Value) -> bool {
    entitlements_json
        .get("items")
        .and_then(|v| v.as_array())
        .map(|items| {
            items.iter().any(|i| {
                let name = i.get("name").and_then(|v| v.as_str()).unwrap_or("");
                name == "product_minecraft" || name == "game_minecraft"
            })
        })
        .unwrap_or(false)
}

pub(crate) fn map_oauth_poll_response(data: &Value) -> Result<Option<String>, String> {
    if let Some(err) = data.get("error").and_then(|v| v.as_str()) {
        return match err {
            "authorization_pending" => Ok(Some("pending".into())),
            "slow_down" => Ok(Some("slow_down".into())),
            "expired_token" => Err("Sign-in code expired. Click Sign in with Microsoft to get a new code.".into()),
            "access_denied" | "authorization_declined" => Err("Sign-in was declined or cancelled in your browser.".into()),
            _ => Err(
                data.get("error_description")
                    .and_then(|v| v.as_str())
                    .unwrap_or(err)
                    .to_string(),
            ),
        };
    }
    Ok(None)
}

pub(crate) fn is_token_expiring(expires_at_epoch_sec: u64, now_epoch_sec: u64) -> bool {
    expires_at_epoch_sec <= now_epoch_sec + 120
}

pub(crate) fn redact_account_state(val: &mut Value) {
    if let Some(obj) = val.as_object_mut() {
        obj.remove("secrets");
        obj.remove("accessToken");
        obj.remove("refreshToken");
        obj.remove("mc_access_token");
        obj.remove("ms_refresh_token");
        if let Some(arr) = obj.get_mut("accounts").and_then(|v| v.as_array_mut()) {
            for acc in arr.iter_mut() {
                if let Some(aobj) = acc.as_object_mut() {
                    aobj.remove("accessToken");
                    aobj.remove("refreshToken");
                    aobj.remove("mc_access_token");
                    aobj.remove("ms_refresh_token");
                    aobj.remove("token");
                    if aobj.get("type").and_then(|v| v.as_str()) == Some("offline") {
                        let name = aobj
                            .get("username")
                            .and_then(|v| v.as_str())
                            .unwrap_or("Player")
                            .to_string();
                        aobj.insert("uuid".into(), json!(offline_uuid(&name)));
                    }
                }
            }
        }
    }
}

fn format_uuid(raw: &str) -> String {
    let stripped: String = raw.chars().filter(|c| c.is_ascii_hexdigit()).collect();
    if stripped.len() == 32 {
        format!(
            "{}-{}-{}-{}-{}",
            &stripped[0..8],
            &stripped[8..12],
            &stripped[12..16],
            &stripped[16..20],
            &stripped[20..32]
        )
    } else {
        raw.to_string()
    }
}

async fn exchange_ms_token_for_minecraft(
    client: &reqwest::Client,
    ms_access_token: &str,
) -> Result<(String, String, String, u64, bool), String> {
    // 1. Xbox Live User Authenticate
    let xbl_resp = client
        .post(XBL_AUTH_URL)
        .header("Accept", "application/json")
        .json(&json!({
            "Properties": {
                "AuthMethod": "RPS",
                "SiteName": "user.auth.xboxlive.com",
                "RpsTicket": format!("d={}", ms_access_token)
            },
            "RelyingParty": "http://auth.xboxlive.com",
            "TokenType": "JWT"
        }))
        .send()
        .await
        .map_err(|e| format!("Xbox Live authentication request failed: {}", e))?;
    if !xbl_resp.status().is_success() {
        return Err(format!("Xbox Live authentication failed (HTTP {}).", xbl_resp.status()));
    }
    let xbl: Value = xbl_resp.json().await.map_err(|e| e.to_string())?;
    let xbl_token = xbl
        .get("Token")
        .and_then(|v| v.as_str())
        .ok_or("Xbox Live response missing Token.")?;
    let user_hash = xbl
        .pointer("/DisplayClaims/xui/0/uhs")
        .and_then(|v| v.as_str())
        .ok_or("Xbox Live response missing user hash (uhs).")?;

    // 2. XSTS Authorize for Minecraft Services
    let xsts_resp = client
        .post(XSTS_AUTH_URL)
        .header("Accept", "application/json")
        .json(&json!({
            "Properties": {
                "SandboxId": "RETAIL",
                "UserTokens": [xbl_token]
            },
            "RelyingParty": "rp://api.minecraftservices.com/",
            "TokenType": "JWT"
        }))
        .send()
        .await
        .map_err(|e| format!("XSTS authorization request failed: {}", e))?;
    if !xsts_resp.status().is_success() {
        let err_json: Value = xsts_resp.json().await.unwrap_or(Value::Null);
        let xerr = err_json.get("XErr").and_then(|v| v.as_u64()).unwrap_or(0);
        return Err(map_xsts_error(xerr));
    }
    let xsts: Value = xsts_resp.json().await.map_err(|e| e.to_string())?;
    let xsts_token = xsts
        .get("Token")
        .and_then(|v| v.as_str())
        .ok_or("XSTS response missing Token.")?;

    // 3. Minecraft Services Login with Xbox
    let mc_resp = client
        .post(MC_LOGIN_URL)
        .header("Accept", "application/json")
        .json(&json!({
            "identityToken": format!("XBL3.0 x={};{}", user_hash, xsts_token)
        }))
        .send()
        .await
        .map_err(|e| format!("Minecraft Services login failed: {}", e))?;
    if !mc_resp.status().is_success() {
        return Err(format!("Minecraft Services rejected login (HTTP {}).", mc_resp.status()));
    }
    let mc: Value = mc_resp.json().await.map_err(|e| e.to_string())?;
    let mc_token = mc
        .get("access_token")
        .and_then(|v| v.as_str())
        .ok_or("Minecraft Services response missing access_token.")?
        .to_string();
    let expires_in = mc.get("expires_in").and_then(|v| v.as_u64()).unwrap_or(86400);

    // 4. Verify Minecraft Java Edition entitlement
    let mut owns_game: Option<bool> = None;
    if let Ok(ent_resp) = client
        .get(MC_ENTITLEMENTS_URL)
        .bearer_auth(&mc_token)
        .send()
        .await
    {
        if ent_resp.status().is_success() {
            if let Ok(ent) = ent_resp.json::<Value>().await {
                owns_game = Some(has_minecraft_entitlement(&ent));
            }
        }
    }

    // 5. Fetch Minecraft profile (also confirms Java Edition ownership)
    let prof_resp = client
        .get(MC_PROFILE_URL)
        .bearer_auth(&mc_token)
        .send()
        .await
        .map_err(|e| format!("Could not load Minecraft profile: {}", e))?;
    if prof_resp.status().as_u16() == 404 {
        return Err("This Microsoft account does not own Minecraft: Java Edition. Use 'Try Minecraft Demo' or 'Free Games' (Luanti) instead.".into());
    }
    if !prof_resp.status().is_success() {
        return Err(format!("Failed retrieving Minecraft profile (HTTP {}).", prof_resp.status()));
    }
    let prof: Value = prof_resp.json().await.map_err(|e| e.to_string())?;
    let username = prof
        .get("name")
        .and_then(|v| v.as_str())
        .ok_or("Profile missing username.")?
        .to_string();
    let uuid = prof
        .get("id")
        .and_then(|v| v.as_str())
        .map(format_uuid)
        .ok_or("Profile missing UUID.")?;

    Ok((username, uuid, mc_token, expires_in, owns_game.unwrap_or(true)))
}

/// Resolves real runtime credentials for game launch.
/// NEVER returns a placeholder `"0"` token for Microsoft accounts.
pub async fn resolve_launch_credentials(
    client: &reqwest::Client,
) -> Result<(String, String, String, String), String> {
    let mut state = accounts_get_state();
    let active_id = state.get("activeAccountId").and_then(|v| v.as_str()).map(String::from);
    let acct = state
        .get("accounts")
        .and_then(|v| v.as_array())
        .and_then(|arr| {
            arr.iter()
                .find(|a| active_id.as_deref().map(|id| a.get("id").and_then(|x| x.as_str()) == Some(id)).unwrap_or(false))
                .or_else(|| arr.first())
        })
        .cloned();

    let Some(a) = acct else {
        let name = "Player";
        return Ok((name.into(), offline_uuid(name), "0".into(), "legacy".into()));
    };

    let acct_type = a.get("type").and_then(|v| v.as_str()).unwrap_or("offline");
    let username = a.get("username").and_then(|v| v.as_str()).unwrap_or("Player").to_string();
    let acct_id = a.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();

    if acct_type != "microsoft" {
        // Always recompute standard MD5 offline UUID so legacy SHA-1 records self-heal cleanly
        return Ok((username.clone(), offline_uuid(&username), "0".into(), "legacy".into()));
    }

    let uuid = a
        .get("uuid")
        .and_then(|v| v.as_str())
        .ok_or("Microsoft account is missing UUID. Please sign in again.")?
        .to_string();

    let mut bundle = load_secret_bundle(&acct_id)?;
    let now = now_epoch_sec();

    // Auto-refresh expired Microsoft/Minecraft session using refresh token
    if is_token_expiring(bundle.expires_at_epoch_sec, now) {
        let client_id = resolve_ms_client_id().ok_or(
            "Microsoft session expired and no SCULKDOCK_MS_CLIENT_ID is configured to refresh it. Sign in again or configure your Azure App Client ID.",
        )?;
        let refresh = bundle.ms_refresh_token.clone().ok_or(
            "Microsoft session expired. Please sign in with Microsoft again.",
        )?;
        let token_resp = client
            .post(MS_TOKEN_URL)
            .form(&[
                ("grant_type", "refresh_token"),
                ("client_id", client_id.as_str()),
                ("refresh_token", refresh.as_str()),
                ("scope", MS_SCOPE),
            ])
            .send()
            .await
            .map_err(|e| format!("Failed refreshing Microsoft token: {}", e))?;
        if !token_resp.status().is_success() {
            return Err("Microsoft session expired. Please sign in again.".into());
        }
        let tokens: Value = token_resp.json().await.map_err(|e| e.to_string())?;
        let ms_access = tokens
            .get("access_token")
            .and_then(|v| v.as_str())
            .ok_or("Token refresh response missing access_token.")?;
        let new_refresh = tokens
            .get("refresh_token")
            .and_then(|v| v.as_str())
            .map(String::from)
            .or(bundle.ms_refresh_token);

        let (new_name, new_uuid, new_mc_token, expires_in, _owns) =
            exchange_ms_token_for_minecraft(client, ms_access).await?;
        let new_exp = now + expires_in.saturating_sub(120);
        bundle = StoredTokenBundle {
            mc_access_token: new_mc_token,
            ms_refresh_token: new_refresh,
            expires_at_epoch_sec: new_exp,
        };
        store_secret_bundle(&acct_id, &bundle)?;

        if let Some(arr) = state.get_mut("accounts").and_then(|v| v.as_array_mut()) {
            if let Some(entry) = arr
                .iter_mut()
                .find(|x| x.get("id").and_then(|v| v.as_str()) == Some(&acct_id))
            {
                if let Some(obj) = entry.as_object_mut() {
                    obj.insert("username".into(), json!(new_name));
                    obj.insert("uuid".into(), json!(new_uuid));
                    obj.insert("lastUsedAt".into(), json!(utc_now_iso()));
                }
            }
        }
        save_state(&state);
        return Ok((new_name, new_uuid, bundle.mc_access_token, "msa".into()));
    }

    if bundle.mc_access_token.is_empty() || bundle.mc_access_token == "0" {
        return Err("Stored Microsoft session token is invalid. Please sign in again.".into());
    }
    Ok((username, uuid, bundle.mc_access_token, "msa".into()))
}

#[tauri::command]
pub fn accounts_get_state() -> Value {
    let p = accounts_path();
    let mut val = if let Ok(raw) = fs::read_to_string(&p) {
        serde_json::from_str::<Value>(&raw)
            .unwrap_or_else(|_| json!({ "activeAccountId": null, "accounts": [] }))
    } else {
        json!({ "activeAccountId": null, "accounts": [] })
    };

    // Never expose any legacy plaintext secrets or tokens to the frontend
    redact_account_state(&mut val);
    val
}

#[tauri::command]
pub fn accounts_get_auth_status() -> Value {
    let configured = resolve_ms_client_id().is_some();
    json!({
        "microsoftAuthConfigured": configured,
        "authFlow": "device_code_oauth2",
        "credentialStore": "Windows Credential Manager (keyring)",
        "setupHint": if configured {
            Value::Null
        } else {
            json!("Register a free Microsoft Azure App (Mobile & Desktop, Personal Microsoft Accounts / consumers tenant, XboxLive.signin + offline_access scopes) and save its Client ID in Settings or SCULKDOCK_MS_CLIENT_ID env var.")
        }
    })
}

#[tauri::command]
pub fn accounts_configure_ms_client_id(client_id: String) -> Result<Value, String> {
    let clean = client_id.trim().to_string();
    if !clean.is_empty() && (clean.len() < 16 || !clean.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')) {
        return Err("Invalid Azure Application (client) ID format.".into());
    }
    let cfg_path = app_dir().join("config.json");
    let mut data = fs::read_to_string(&cfg_path)
        .ok()
        .and_then(|r| serde_json::from_str::<Value>(&r).ok())
        .unwrap_or_else(|| json!({}));
    if let Some(obj) = data.as_object_mut() {
        if clean.is_empty() {
            obj.remove("microsoftClientId");
        } else {
            obj.insert("microsoftClientId".into(), json!(clean));
        }
    }
    if let Some(parent) = cfg_path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let tmp = cfg_path.with_extension("json.tmp");
    fs::write(&tmp, serde_json::to_string_pretty(&data).unwrap_or_default())
        .map_err(|e| e.to_string())?;
    fs::rename(&tmp, &cfg_path).map_err(|e| e.to_string())?;
    Ok(accounts_get_auth_status())
}

#[tauri::command]
pub fn accounts_ms_cancel_device_code() -> bool {
    MS_AUTH_CANCELLED.store(true, Ordering::Relaxed);
    true
}

#[tauri::command]
pub async fn accounts_ms_start_device_code() -> Result<DeviceCodeChallenge, String> {
    MS_AUTH_CANCELLED.store(false, Ordering::Relaxed);
    let client_id = resolve_ms_client_id().ok_or(
        "Microsoft sign-in requires your own registered Azure App Client ID. Open the setup box in Accounts or set SCULKDOCK_MS_CLIENT_ID.",
    )?;
    let client = reqwest::Client::builder()
        .user_agent("SculkDock-Rust/1.2.3")
        .timeout(std::time::Duration::from_secs(20))
        .build()
        .map_err(|e| e.to_string())?;

    let resp = client
        .post(MS_DEVICE_CODE_URL)
        .form(&[("client_id", client_id.as_str()), ("scope", MS_SCOPE)])
        .send()
        .await
        .map_err(|e| format!("Could not reach Microsoft login service: {}", e))?;
    if !resp.status().is_success() {
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("Microsoft device-code request rejected: {}", body.chars().take(240).collect::<String>()));
    }
    let data: Value = resp.json().await.map_err(|e| e.to_string())?;
    Ok(DeviceCodeChallenge {
        device_code: data.get("device_code").and_then(|v| v.as_str()).unwrap_or("").to_string(),
        user_code: data.get("user_code").and_then(|v| v.as_str()).unwrap_or("").to_string(),
        verification_uri: data
            .get("verification_uri")
            .and_then(|v| v.as_str())
            .unwrap_or("https://www.microsoft.com/link")
            .to_string(),
        expires_in: data.get("expires_in").and_then(|v| v.as_u64()).unwrap_or(900),
        interval: data.get("interval").and_then(|v| v.as_u64()).unwrap_or(5).clamp(3, 15),
        message: data
            .get("message")
            .and_then(|v| v.as_str())
            .unwrap_or("Open the link and enter the code to sign in.")
            .to_string(),
    })
}

#[tauri::command]
pub async fn accounts_ms_poll_device_code(device_code: String) -> Result<Value, String> {
    if MS_AUTH_CANCELLED.load(Ordering::Relaxed) {
        return Err("Sign-in cancelled.".into());
    }
    let client_id = resolve_ms_client_id().ok_or("Missing Azure App Client ID.")?;
    let client = reqwest::Client::builder()
        .user_agent("SculkDock-Rust/1.2.3")
        .timeout(std::time::Duration::from_secs(20))
        .build()
        .map_err(|e| e.to_string())?;

    let resp = client
        .post(MS_TOKEN_URL)
        .form(&[
            ("grant_type", "urn:ietf:params:oauth:grant-type:device_code"),
            ("client_id", client_id.as_str()),
            ("device_code", device_code.as_str()),
        ])
        .send()
        .await
        .map_err(|e| format!("Network error polling Microsoft login: {}", e))?;

    let data: Value = resp.json().await.map_err(|e| e.to_string())?;
    if let Some(status) = map_oauth_poll_response(&data)? {
        return Ok(json!({ "status": "pending", "hint": status }));
    }

    let ms_access = data
        .get("access_token")
        .and_then(|v| v.as_str())
        .ok_or("Microsoft response missing access_token.")?;
    let ms_refresh = data.get("refresh_token").and_then(|v| v.as_str()).map(String::from);

    let (username, uuid, mc_token, expires_in, owns_game) =
        exchange_ms_token_for_minecraft(&client, ms_access).await?;

    let acct_id = format!("ms_{}", uuid);
    let bundle = StoredTokenBundle {
        mc_access_token: mc_token,
        ms_refresh_token: ms_refresh,
        expires_at_epoch_sec: now_epoch_sec() + expires_in.saturating_sub(120),
    };
    store_secret_bundle(&acct_id, &bundle)?;

    let mut state = accounts_get_state();
    let now_iso = utc_now_iso();
    let entry = json!({
        "id": acct_id,
        "type": "microsoft",
        "username": username,
        "uuid": uuid,
        "ownsGame": owns_game,
        "avatarUrl": format!("https://mc-heads.net/avatar/{}/64", uuid.replace('-', "")),
        "addedAt": now_iso,
        "lastUsedAt": now_iso
    });
    if let Some(arr) = state.get_mut("accounts").and_then(|v| v.as_array_mut()) {
        arr.retain(|a| a.get("id").and_then(|v| v.as_str()) != Some(&acct_id));
        arr.push(entry);
    }
    if let Some(obj) = state.as_object_mut() {
        obj.insert("activeAccountId".into(), json!(acct_id));
    }
    save_state(&state);
    Ok(json!({ "status": "complete", "state": accounts_get_state() }))
}

#[tauri::command]
pub fn accounts_get_demo_info() -> Value {
    let local_app = std::env::var("LOCALAPPDATA").unwrap_or_default();
    let pf86 = std::env::var("ProgramFiles(x86)").unwrap_or_else(|_| "C:\\Program Files (x86)".into());
    let official_paths = [
        PathBuf::from(&pf86).join("Minecraft Launcher\\MinecraftLauncher.exe"),
        PathBuf::from(&local_app).join("Microsoft\\WindowsApps\\Minecraft.exe"),
    ];
    let detected = official_paths.iter().find(|p| p.exists());
    json!({
        "officialDemoUrl": OFFICIAL_DEMO_URL,
        "officialBuyUrl": OFFICIAL_BUY_URL,
        "officialLauncherDetected": detected.is_some(),
        "officialLauncherPath": detected.map(|p| p.to_string_lossy().to_string()),
        "trialDurationNote": "Official Minecraft: Java Edition demo lasts approximately 5 in-game days (~100 minutes) per world and is managed directly by Mojang/Microsoft.",
        "freeAlternativeNote": "Want unlimited free voxel gameplay with multiplayer? Try Free Games (Luanti — Mineclonia, VoxeLibre, Minetest Game)."
    })
}

#[tauri::command]
pub fn accounts_add_offline(username: String) -> Result<Value, String> {
    let clean = username.trim().to_string();
    let valid = (3..=16).contains(&clean.len())
        && clean.chars().all(|c| c.is_ascii_alphanumeric() || c == '_');
    if !valid {
        return Err("Username must be 3–16 characters (letters, numbers, underscore).".into());
    }

    let mut state = accounts_get_state();
    let uuid = offline_uuid(&clean);
    let id = format!("offline_{}", uuid);
    let now_iso = utc_now_iso();
    let mut exists = false;
    if let Some(arr) = state.get_mut("accounts").and_then(|v| v.as_array_mut()) {
        for a in arr.iter_mut() {
            if a.get("type").and_then(|v| v.as_str()) == Some("offline")
                && a.get("username")
                    .and_then(|v| v.as_str())
                    .map(|s| s.eq_ignore_ascii_case(&clean))
                    .unwrap_or(false)
            {
                exists = true;
                if let Some(obj) = a.as_object_mut() {
                    obj.insert("uuid".into(), json!(uuid));
                    obj.insert("lastUsedAt".into(), json!(now_iso));
                }
                if let Some(existing_id) = a.get("id").and_then(|v| v.as_str()).map(String::from) {
                    if let Value::Object(map) = &mut state {
                        map.insert("activeAccountId".into(), json!(existing_id));
                    }
                    save_state(&state);
                    return Ok(state);
                }
            }
        }
        if !exists {
            arr.push(json!({
                "id": id,
                "type": "offline",
                "username": clean,
                "uuid": uuid,
                "avatarUrl": format!("https://minotar.net/helm/{}/64.png", clean),
                "addedAt": now_iso,
                "lastUsedAt": now_iso
            }));
        }
    }
    if let Value::Object(map) = &mut state {
        map.insert("activeAccountId".into(), json!(id));
    }
    save_state(&state);
    Ok(state)
}

#[tauri::command]
pub fn accounts_select(account_id: String) -> Value {
    let mut state = accounts_get_state();
    if let Value::Object(map) = &mut state {
        map.insert("activeAccountId".into(), json!(account_id));
    }
    save_state(&state);
    state
}

#[tauri::command]
pub fn accounts_remove(account_id: String) -> Value {
    delete_secret_bundle(&account_id);
    let mut state = accounts_get_state();
    if let Some(arr) = state.get_mut("accounts").and_then(|v| v.as_array_mut()) {
        arr.retain(|a| a.get("id").and_then(|v| v.as_str()) != Some(&account_id));
    }
    let fallback = state
        .get("accounts")
        .and_then(|v| v.as_array())
        .and_then(|a| a.first())
        .and_then(|f| f.get("id").and_then(|v| v.as_str()))
        .map(String::from);
    if state.get("activeAccountId").and_then(|v| v.as_str()) == Some(&account_id) {
        if let Value::Object(map) = &mut state {
            map.insert("activeAccountId".into(), json!(fallback));
        }
    }
    save_state(&state);
    state
}
