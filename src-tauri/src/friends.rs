use base64::{
    engine::general_purpose::{STANDARD as B64_STD, URL_SAFE_NO_PAD as B64_URL},
    Engine as _,
};
use ed25519_dalek::pkcs8::{DecodePrivateKey, EncodePrivateKey, EncodePublicKey};
use ed25519_dalek::{Signer, SigningKey};
use rand_core::OsRng;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::State;

pub const DEFAULT_FRIENDS_RELAY_URL: &str =
    "https://sculkdock-friends-relay.sakshamkumar1621.workers.dev";

#[derive(Default)]
struct RelayStatusInner {
    relay_connected: bool,
    last_sync_at: Option<String>,
    last_sync_error: Option<String>,
}

#[derive(Default)]
pub struct FriendsRuntimeState {
    inner: Mutex<RelayStatusInner>,
}

impl FriendsRuntimeState {
    pub fn new() -> Self {
        Self::default()
    }

    fn set_connected(&self, synced_at: String) {
        if let Ok(mut g) = self.inner.lock() {
            g.relay_connected = true;
            g.last_sync_at = Some(synced_at);
            g.last_sync_error = None;
        }
    }

    fn set_error(&self, err: String) {
        if let Ok(mut g) = self.inner.lock() {
            g.relay_connected = false;
            g.last_sync_error = Some(err);
        }
    }

    fn snapshot(&self) -> (bool, Option<String>, Option<String>) {
        if let Ok(g) = self.inner.lock() {
            (g.relay_connected, g.last_sync_at.clone(), g.last_sync_error.clone())
        } else {
            (false, None, None)
        }
    }
}

fn unix_ms_now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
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

    // Howard Hinnant civil-from-days algorithm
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

fn sanitize_display_name(raw: &str) -> String {
    let clean: String = raw
        .trim()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_')
        .take(16)
        .collect();
    if clean.len() >= 3 {
        clean
    } else {
        "Player".to_string()
    }
}

pub fn compute_friend_code_suffix(spki_bytes: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(spki_bytes);
    let digest = hasher.finalize();
    hex::encode(digest)
        .chars()
        .take(4)
        .collect::<String>()
        .to_uppercase()
}

pub fn validate_relay_url(raw_url: &str) -> Result<String, String> {
    let trimmed = raw_url.trim().trim_end_matches('/');
    if trimmed.is_empty() {
        return Ok(String::new());
    }
    let parsed = reqwest::Url::parse(trimmed)
        .map_err(|_| "Relay URL must be a valid https:// endpoint.".to_string())?;
    let host = parsed.host_str().unwrap_or("");
    let is_local_http = parsed.scheme() == "http" && (host == "127.0.0.1" || host == "localhost");
    if parsed.scheme() != "https" && !is_local_http {
        return Err("Relay endpoint must use HTTPS.".to_string());
    }
    Ok(trimmed.to_string())
}

fn is_valid_friend_code(code: &str) -> bool {
    let Some((name, tag)) = code.split_once('#') else {
        return false;
    };
    if name.len() < 3 || name.len() > 16 || tag.len() != 4 {
        return false;
    }
    name.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
        && tag.chars().all(|c| c.is_ascii_alphanumeric())
}

fn generate_ed25519_identity(display_name: &str) -> (String, String, String) {
    let sk = SigningKey::generate(&mut OsRng);
    let vk = sk.verifying_key();
    let spki_der = vk.to_public_key_der().expect("SPKI encoding failed");
    let pkcs8_der = sk.to_pkcs8_der().expect("PKCS8 encoding failed");
    let suffix = compute_friend_code_suffix(spki_der.as_bytes());
    let friend_code = format!("{}#{}", sanitize_display_name(display_name), suffix);
    (
        friend_code,
        B64_STD.encode(spki_der.as_bytes()),
        B64_STD.encode(pkcs8_der.as_bytes()),
    )
}

pub fn sign_ed25519_body(priv_pkcs8_b64: &str, raw_body: &str) -> Result<String, String> {
    let der = B64_STD
        .decode(priv_pkcs8_b64.trim())
        .map_err(|e| format!("Invalid private key encoding: {}", e))?;
    let sk = SigningKey::from_pkcs8_der(&der)
        .map_err(|e| format!("Invalid Ed25519 PKCS#8 key: {}", e))?;
    let sig = sk.sign(raw_body.as_bytes());
    Ok(B64_URL.encode(sig.to_bytes()))
}

#[cfg(test)]
pub fn verify_ed25519_roundtrip_test() -> Result<(), String> {
    use ed25519_dalek::pkcs8::DecodePublicKey;
    use ed25519_dalek::{Signature, Verifier, VerifyingKey};

    let (code, spki_b64, pkcs8_b64) = generate_ed25519_identity("Saksham");
    let spki_bytes = B64_STD.decode(&spki_b64).map_err(|e| e.to_string())?;
    let expected_suffix = compute_friend_code_suffix(&spki_bytes);
    let (_, tag) = code.split_once('#').ok_or("missing #")?;
    if tag != expected_suffix {
        return Err(format!("Suffix mismatch: {} vs {}", tag, expected_suffix));
    }

    let body = r#"{"friendCode":"test","timestamp":123}"#;
    let sig_b64 = sign_ed25519_body(&pkcs8_b64, body)?;
    let sig_bytes = B64_URL.decode(&sig_b64).map_err(|e| e.to_string())?;
    let sig = Signature::from_slice(&sig_bytes).map_err(|e| e.to_string())?;
    let vk = VerifyingKey::from_public_key_der(&spki_bytes).map_err(|e| e.to_string())?;
    vk.verify(body.as_bytes(), &sig).map_err(|e| e.to_string())?;
    Ok(())
}

fn friends_path() -> PathBuf {
    let app_data = std::env::var("APPDATA").unwrap_or_else(|_| {
        let home = std::env::var("USERPROFILE").unwrap_or_else(|_| ".".into());
        format!("{}\\AppData\\Roaming", home)
    });
    PathBuf::from(app_data)
        .join("SculkDock")
        .join("sculkdock-friends.json")
}

fn has_valid_rust_keypair(raw: &Value) -> bool {
    let Some(spki_b64) = raw.get("publicKeySpki").and_then(|v| v.as_str()) else {
        return false;
    };
    let Some(priv_b64) = raw.get("privateKeyPkcs8B64").and_then(|v| v.as_str()) else {
        return false;
    };
    if spki_b64.is_empty() || priv_b64.is_empty() {
        return false;
    }
    let Ok(der) = B64_STD.decode(priv_b64.trim()) else {
        return false;
    };
    let Ok(sk) = SigningKey::from_pkcs8_der(&der) else {
        return false;
    };
    let Ok(spki_der) = sk.verifying_key().to_public_key_der() else {
        return false;
    };
    B64_STD.encode(spki_der.as_bytes()) == spki_b64
}

fn read_raw() -> Value {
    let p = friends_path();
    let mut parsed = if let Ok(raw) = fs::read_to_string(&p) {
        serde_json::from_str::<Value>(&raw).unwrap_or_else(|_| json!({}))
    } else {
        json!({})
    };

    let mut dirty = !p.exists();
    if !parsed.is_object() {
        parsed = json!({});
        dirty = true;
    }

    let obj = parsed.as_object_mut().unwrap();
    let display_name = obj
        .get("displayName")
        .and_then(|v| v.as_str())
        .map(sanitize_display_name)
        .unwrap_or_else(|| "Player".to_string());

    if obj.get("displayName").and_then(|v| v.as_str()) != Some(&display_name) {
        obj.insert("displayName".into(), json!(display_name));
        dirty = true;
    }

    if !has_valid_rust_keypair(&Value::Object(obj.clone())) {
        let (friend_code, public_key_spki, private_key_pkcs8_b64) =
            generate_ed25519_identity(&display_name);
        obj.insert("friendCode".into(), json!(friend_code));
        obj.insert("publicKeySpki".into(), json!(public_key_spki));
        obj.insert("privateKeyPkcs8B64".into(), json!(private_key_pkcs8_b64));
        dirty = true;
    }

    let relay_customized = obj
        .get("relayCustomized")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);
    let existing_relay = obj
        .get("relayUrl")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim()
        .to_string();
    if existing_relay.is_empty() && !relay_customized {
        obj.insert("relayUrl".into(), json!(DEFAULT_FRIENDS_RELAY_URL));
        dirty = true;
    }

    if !obj.contains_key("sharePresence") {
        obj.insert("sharePresence".into(), json!(true));
        dirty = true;
    }
    for key in ["friends", "incomingRequests", "outgoingRequests", "blockedCodes"] {
        if !obj.get(key).map(|v| v.is_array()).unwrap_or(false) {
            obj.insert(key.into(), json!([]));
            dirty = true;
        }
    }

    if dirty {
        write_raw(&parsed);
    }
    parsed
}

fn write_raw(raw: &Value) {
    let p = friends_path();
    if let Some(parent) = p.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let _ = fs::write(p, serde_json::to_string_pretty(raw).unwrap_or_default());
}

fn to_ui_state(raw: &Value, rt: &FriendsRuntimeState) -> Value {
    let friend_code = raw
        .get("friendCode")
        .or_else(|| raw.pointer("/identity/friendCode"))
        .and_then(|v| v.as_str())
        .unwrap_or("Player#0000");
    let display_name = raw
        .get("displayName")
        .or_else(|| raw.pointer("/identity/displayName"))
        .and_then(|v| v.as_str())
        .unwrap_or("Player");
    let public_key_spki = raw
        .get("publicKeySpki")
        .or_else(|| raw.pointer("/identity/publicKeySpki"))
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let share_presence = raw
        .get("sharePresence")
        .or_else(|| raw.pointer("/identity/sharePresence"))
        .and_then(|v| v.as_bool())
        .unwrap_or(true);
    let relay_url = raw
        .get("relayUrl")
        .or_else(|| raw.pointer("/identity/relayUrl"))
        .and_then(|v| v.as_str())
        .unwrap_or("");

    let (relay_connected, last_sync_at, last_sync_error) = rt.snapshot();

    json!({
        "identity": {
            "friendCode": friend_code,
            "displayName": display_name,
            "publicKeySpki": public_key_spki,
            "sharePresence": share_presence,
            "relayUrl": relay_url
        },
        "friends": raw.get("friends").cloned().unwrap_or_else(|| json!([])),
        "incomingRequests": raw.get("incomingRequests").cloned().unwrap_or_else(|| json!([])),
        "outgoingRequests": raw.get("outgoingRequests").cloned().unwrap_or_else(|| json!([])),
        "blockedCodes": raw.get("blockedCodes").cloned().unwrap_or_else(|| json!([])),
        "relayConnected": !relay_url.is_empty() && relay_connected,
        "lastSyncAt": last_sync_at,
        "lastSyncError": last_sync_error
    })
}

async fn call_signed_relay(raw: &Value, endpoint_path: &str, mut body_obj: serde_json::Map<String, Value>) -> Result<Value, String> {
    let relay_url = raw
        .get("relayUrl")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim()
        .trim_end_matches('/');
    if relay_url.is_empty() {
        return Err("No Relay Server URL configured. Running in Zero-Server Friend Card mode.".into());
    }
    let validated_base = validate_relay_url(relay_url)?;

    let friend_code = raw
        .get("friendCode")
        .and_then(|v| v.as_str())
        .ok_or("Missing friendCode identity")?;
    let public_key_spki = raw
        .get("publicKeySpki")
        .and_then(|v| v.as_str())
        .ok_or("Missing publicKeySpki identity")?;
    let priv_pkcs8_b64 = raw
        .get("privateKeyPkcs8B64")
        .and_then(|v| v.as_str())
        .ok_or("Missing privateKeyPkcs8B64 identity")?;

    body_obj.insert("friendCode".into(), json!(friend_code));
    body_obj.insert("publicKeySpki".into(), json!(public_key_spki));
    body_obj.insert("timestamp".into(), json!(unix_ms_now()));

    let body_string = serde_json::to_string(&Value::Object(body_obj)).map_err(|e| e.to_string())?;
    let sig = sign_ed25519_body(priv_pkcs8_b64, &body_string)?;

    let client = reqwest::Client::builder()
        .user_agent("SculkDock-Rust/1.2.3")
        .timeout(Duration::from_secs(7))
        .build()
        .map_err(|e| e.to_string())?;

    let url = format!("{}{}", validated_base, endpoint_path);
    let resp = client
        .post(&url)
        .header("Content-Type", "application/json")
        .header("X-Sculk-Signature", sig)
        .body(body_string)
        .send()
        .await
        .map_err(|e| format!("Could not reach Relay server: {}", e))?;

    if !resp.status().is_success() {
        let status = resp.status();
        let err_text = resp.text().await.unwrap_or_default();
        return Err(if !err_text.trim().is_empty() {
            err_text.trim().to_string()
        } else {
            format!("Relay returned HTTP {}", status)
        });
    }
    resp.json::<Value>().await.map_err(|e| format!("Invalid relay JSON response: {}", e))
}

async fn sync_relay_internal(rt: &FriendsRuntimeState, override_heartbeat: Option<Value>) -> Value {
    let mut raw = read_raw();
    let relay_url = raw
        .get("relayUrl")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim()
        .to_string();
    if relay_url.is_empty() {
        return to_ui_state(&raw, rt);
    }

    let share_presence = raw
        .get("sharePresence")
        .and_then(|v| v.as_bool())
        .unwrap_or(true);
    let display_name = raw
        .get("displayName")
        .and_then(|v| v.as_str())
        .unwrap_or("Player")
        .to_string();
    let friend_codes: Vec<Value> = raw
        .get("friends")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|f| f.get("friendCode").and_then(|v| v.as_str()).map(|s| json!(s)))
                .collect()
        })
        .unwrap_or_default();

    let heartbeat = if share_presence {
        override_heartbeat.unwrap_or_else(|| json!({ "status": "online" }))
    } else {
        json!({ "status": "offline", "liveAddress": Value::Null, "syncCode": Value::Null })
    };

    let mut body = serde_json::Map::new();
    body.insert("displayName".into(), json!(display_name));
    body.insert("friendCodes".into(), Value::Array(friend_codes));
    body.insert("heartbeat".into(), heartbeat);

    match call_signed_relay(&raw, "/api/presence/sync", body).await {
        Ok(resp) => {
            let now = iso_utc_now();
            if let Some(remote_friends) = resp.get("friends").and_then(|v| v.as_array()) {
                let mut remote_map: HashMap<String, &Value> = HashMap::new();
                for rf in remote_friends {
                    if let Some(code) = rf.get("friendCode").and_then(|v| v.as_str()) {
                        remote_map.insert(code.to_lowercase(), rf);
                    }
                }
                if let Some(local_friends) = raw.get_mut("friends").and_then(|v| v.as_array_mut()) {
                    for local_f in local_friends.iter_mut() {
                        let key = local_f
                            .get("friendCode")
                            .and_then(|v| v.as_str())
                            .map(|s| s.to_lowercase())
                            .unwrap_or_default();
                        if let Some(rf) = remote_map.get(&key) {
                            if let Some(obj) = local_f.as_object_mut() {
                                if let Some(dn) = rf.get("displayName").and_then(|v| v.as_str()) {
                                    obj.insert("displayName".into(), json!(dn));
                                }
                                let status = rf
                                    .get("status")
                                    .and_then(|v| v.as_str())
                                    .unwrap_or("offline");
                                obj.insert("status".into(), json!(status));
                                match rf.get("liveAddress").and_then(|v| v.as_str()) {
                                    Some(addr) if !addr.is_empty() => {
                                        obj.insert("liveAddress".into(), json!(addr));
                                    }
                                    _ => {
                                        obj.remove("liveAddress");
                                    }
                                }
                                if let Some(sc) = rf.get("syncCode").and_then(|v| v.as_str()) {
                                    obj.insert("syncCode".into(), json!(sc));
                                }
                                if let Some(mv) = rf.get("mcVersion").and_then(|v| v.as_str()) {
                                    obj.insert("mcVersion".into(), json!(mv));
                                }
                                if let Some(ld) = rf.get("loader").and_then(|v| v.as_str()) {
                                    obj.insert("loader".into(), json!(ld));
                                }
                                let seen = rf
                                    .get("lastSeenAt")
                                    .and_then(|v| v.as_str())
                                    .unwrap_or(&now);
                                obj.insert("lastSeenAt".into(), json!(seen));
                            }
                        }
                    }
                }
            }

            if let Some(reqs) = resp.get("incomingRequests").and_then(|v| v.as_array()) {
                let blocked: Vec<String> = raw
                    .get("blockedCodes")
                    .and_then(|v| v.as_array())
                    .map(|arr| {
                        arr.iter()
                            .filter_map(|v| v.as_str().map(|s| s.to_lowercase()))
                            .collect()
                    })
                    .unwrap_or_default();
                let filtered: Vec<Value> = reqs
                    .iter()
                    .filter(|r| {
                        let c = r
                            .get("friendCode")
                            .and_then(|v| v.as_str())
                            .unwrap_or("")
                            .to_lowercase();
                        !c.is_empty() && !blocked.contains(&c)
                    })
                    .cloned()
                    .collect();
                if let Some(obj) = raw.as_object_mut() {
                    obj.insert("incomingRequests".into(), Value::Array(filtered));
                }
            }

            write_raw(&raw);
            rt.set_connected(now);
        }
        Err(err) => {
            rt.set_error(err);
        }
    }

    to_ui_state(&raw, rt)
}

#[tauri::command]
pub fn friends_get_state(rt: State<'_, FriendsRuntimeState>) -> Value {
    to_ui_state(&read_raw(), &rt)
}

#[tauri::command]
pub fn friends_update_profile(
    rt: State<'_, FriendsRuntimeState>,
    display_name: Option<String>,
    share_presence: Option<bool>,
) -> Value {
    let mut raw = read_raw();
    if let Some(obj) = raw.as_object_mut() {
        if let Some(n) = display_name {
            let clean = sanitize_display_name(&n);
            obj.insert("displayName".into(), json!(clean));
            // Keep friendCode suffix strictly bound to Ed25519 SPKI hash
            if let Some(spki_b64) = obj.get("publicKeySpki").and_then(|v| v.as_str()) {
                if let Ok(spki_bytes) = B64_STD.decode(spki_b64.trim()) {
                    let suffix = compute_friend_code_suffix(&spki_bytes);
                    obj.insert("friendCode".into(), json!(format!("{}#{}", clean, suffix)));
                }
            }
        }
        if let Some(sp) = share_presence {
            obj.insert("sharePresence".into(), json!(sp));
        }
    }
    write_raw(&raw);
    to_ui_state(&raw, &rt)
}

#[tauri::command]
pub fn friends_configure_relay(
    rt: State<'_, FriendsRuntimeState>,
    relay_url: String,
) -> Result<Value, String> {
    let clean = validate_relay_url(&relay_url)?;
    let mut raw = read_raw();
    if let Some(obj) = raw.as_object_mut() {
        obj.insert("relayUrl".into(), json!(clean));
        obj.insert("relayCustomized".into(), json!(true));
    }
    write_raw(&raw);
    Ok(to_ui_state(&raw, &rt))
}

#[tauri::command]
pub fn friends_remove_friend(
    rt: State<'_, FriendsRuntimeState>,
    friend_code: String,
    also_block: bool,
) -> Value {
    let mut raw = read_raw();
    let target_l = friend_code.to_lowercase();
    if let Some(arr) = raw.get_mut("friends").and_then(|v| v.as_array_mut()) {
        arr.retain(|f| {
            f.get("friendCode")
                .and_then(|v| v.as_str())
                .map(|s| s.to_lowercase() != target_l)
                .unwrap_or(true)
        });
    }
    if also_block {
        if let Some(arr) = raw.get_mut("blockedCodes").and_then(|v| v.as_array_mut()) {
            let exists = arr
                .iter()
                .any(|v| v.as_str().map(|s| s.eq_ignore_ascii_case(&friend_code)).unwrap_or(false));
            if !exists {
                arr.push(json!(friend_code));
            }
        }
    }
    write_raw(&raw);
    to_ui_state(&raw, &rt)
}

#[tauri::command]
pub fn friends_add_from_input(
    rt: State<'_, FriendsRuntimeState>,
    raw_input: String,
) -> Result<Value, String> {
    let text = raw_input.trim();
    if text.is_empty() {
        return Err("Paste a SculkDock Friend Card, Name#XXXX code, or Server IP:Port.".into());
    }
    let mut name = String::new();
    let mut code = String::new();
    let mut live_addr: Option<String> = None;

    // 1. Parse format: "SculkDock Friend: Name (Player#1234) | Server: host:port"
    if let Some(rest_all) = text.strip_prefix("SculkDock Friend:") {
        let (left, right_opt) = match rest_all.split_once('|') {
            Some((l, r)) => (l.trim(), Some(r.trim())),
            None => (rest_all.trim(), None),
        };
        if let Some((n_part, c_part)) = left.split_once('(') {
            name = sanitize_display_name(n_part);
            code = c_part.trim_end_matches(')').trim().to_string();
        }
        if let Some(right) = right_opt {
            if let Some(addr) = right.split_once(':').map(|(_, v)| v.trim()).filter(|s| s.contains(':')) {
                live_addr = Some(addr.to_string());
            }
        }
        if !is_valid_friend_code(&code) {
            return Err("Invalid SculkDock Friend Card code format.".into());
        }
    } else if is_valid_friend_code(text) {
        // 2. Valid plain Friend Code (Name#XXXX)
        let (n, _) = text.split_once('#').unwrap();
        name = sanitize_display_name(n);
        code = text.to_string();
    } else if let Some((host, port_s)) = text.rsplit_once(':') {
        // 3. Valid Server IP:Port (must have dot or be localhost, and valid numeric port)
        let clean_host = host
            .trim()
            .trim_start_matches("tcp://")
            .trim_start_matches("https://")
            .trim_start_matches("http://");
        let port = port_s.trim().parse::<u16>().unwrap_or(0);
        let looks_like_host = clean_host.eq_ignore_ascii_case("localhost") || clean_host.contains('.');
        let valid_chars = !clean_host.is_empty()
            && clean_host
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-');
        if looks_like_host && valid_chars && port >= 1 {
            let short_name = clean_host.split('.').next().unwrap_or("CoOp");
            name = sanitize_display_name(short_name);
            let suffix = format!("{:04}", port % 10000);
            code = format!("{}#{}", name, suffix);
            live_addr = Some(format!("{}:{}", clean_host, port));
        } else {
            return Err(
                "Invalid input. Paste a Friend Card (SculkDock Friend: ...), Name#XXXX code, or a real Server IP:Port (e.g. abc.pinggy.link:12345)."
                    .into(),
            );
        }
    } else {
        return Err(
            "Invalid input. Paste a Friend Card (SculkDock Friend: ...), Name#XXXX code, or a real Server IP:Port (e.g. abc.pinggy.link:12345)."
                .into(),
        );
    }

    let now = iso_utc_now();
    let mut raw = read_raw();
    if let Some(arr) = raw.get_mut("friends").and_then(|v| v.as_array_mut()) {
        arr.retain(|f| {
            f.get("friendCode")
                .and_then(|c| c.as_str())
                .map(|s| !s.eq_ignore_ascii_case(&code))
                .unwrap_or(true)
        });
        arr.insert(
            0,
            json!({
                "friendCode": code,
                "displayName": name,
                "status": if live_addr.is_some() { "hosting" } else { "offline" },
                "liveAddress": live_addr,
                "lastSeenAt": now,
                "addedAt": now
            }),
        );
    }
    write_raw(&raw);
    Ok(json!({
        "state": to_ui_state(&raw, &rt),
        "mode": "card"
    }))
}

#[tauri::command]
pub async fn friends_sync_relay(
    rt: State<'_, FriendsRuntimeState>,
    heartbeat: Option<Value>,
) -> Result<Value, String> {
    Ok(sync_relay_internal(&rt, heartbeat).await)
}

#[tauri::command]
pub async fn friends_send_relay_request(
    rt: State<'_, FriendsRuntimeState>,
    target_friend_code: String,
) -> Result<Value, String> {
    let clean = target_friend_code.trim();
    if !is_valid_friend_code(clean) {
        return Err("Enter a valid Friend Code like Player#4A2F".into());
    }

    let mut raw = read_raw();
    let my_code = raw
        .get("friendCode")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    if clean.eq_ignore_ascii_case(my_code) {
        return Err("You cannot add yourself.".into());
    }
    let relay_url = raw
        .get("relayUrl")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim();
    if relay_url.is_empty() {
        return Err(
            "Cloudflare Relay URL is not configured yet — exchange a Friend Card instead, or add your Relay URL in Friends -> Relay Setup!"
                .into(),
        );
    }

    let display_name = raw
        .get("displayName")
        .and_then(|v| v.as_str())
        .unwrap_or("Player")
        .to_string();

    let mut body = serde_json::Map::new();
    body.insert("targetFriendCode".into(), json!(clean));
    body.insert("displayName".into(), json!(display_name));

    call_signed_relay(&raw, "/api/friends/request", body).await?;

    if let Some(arr) = raw.get_mut("outgoingRequests").and_then(|v| v.as_array_mut()) {
        let exists = arr
            .iter()
            .any(|v| v.as_str().map(|s| s.eq_ignore_ascii_case(clean)).unwrap_or(false));
        if !exists {
            arr.push(json!(clean));
            write_raw(&raw);
        }
    }

    Ok(sync_relay_internal(&rt, None).await)
}

#[tauri::command]
pub async fn friends_accept_relay_request(
    rt: State<'_, FriendsRuntimeState>,
    from_friend_code: String,
) -> Result<Value, String> {
    let mut raw = read_raw();
    let req_item = raw
        .get("incomingRequests")
        .and_then(|v| v.as_array())
        .and_then(|arr| {
            arr.iter().find(|r| {
                r.get("friendCode")
                    .and_then(|v| v.as_str())
                    .map(|s| s.eq_ignore_ascii_case(&from_friend_code))
                    .unwrap_or(false)
            })
        })
        .cloned()
        .ok_or("Friend request no longer exists.")?;

    let req_code = req_item
        .get("friendCode")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let req_name = req_item
        .get("displayName")
        .and_then(|v| v.as_str())
        .unwrap_or("Player")
        .to_string();
    let req_spki = req_item
        .get("publicKeySpki")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();

    let relay_url = raw
        .get("relayUrl")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim()
        .to_string();

    if !relay_url.is_empty() {
        let display_name = raw
            .get("displayName")
            .and_then(|v| v.as_str())
            .unwrap_or("Player")
            .to_string();
        let mut body = serde_json::Map::new();
        body.insert("targetFriendCode".into(), json!(req_code));
        body.insert("displayName".into(), json!(display_name));
        call_signed_relay(&raw, "/api/friends/accept", body).await?;
    }

    let now = iso_utc_now();
    if let Some(friends) = raw.get_mut("friends").and_then(|v| v.as_array_mut()) {
        let already = friends.iter().any(|f| {
            f.get("friendCode")
                .and_then(|v| v.as_str())
                .map(|s| s.eq_ignore_ascii_case(&req_code))
                .unwrap_or(false)
        });
        if !already {
            friends.insert(
                0,
                json!({
                    "friendCode": req_code,
                    "displayName": req_name,
                    "publicKeySpki": req_spki,
                    "status": "online",
                    "lastSeenAt": now,
                    "addedAt": now
                }),
            );
        }
    }
    if let Some(reqs) = raw.get_mut("incomingRequests").and_then(|v| v.as_array_mut()) {
        reqs.retain(|r| {
            r.get("friendCode")
                .and_then(|v| v.as_str())
                .map(|s| !s.eq_ignore_ascii_case(&req_code))
                .unwrap_or(true)
        });
    }
    write_raw(&raw);

    if !relay_url.is_empty() {
        Ok(sync_relay_internal(&rt, None).await)
    } else {
        Ok(to_ui_state(&raw, &rt))
    }
}

#[tauri::command]
pub fn friends_export_my_card(live_bundle: Option<Value>) -> String {
    let raw = read_raw();
    let code = raw.get("friendCode").and_then(|v| v.as_str()).unwrap_or("Player#0000");
    let name = raw.get("displayName").and_then(|v| v.as_str()).unwrap_or("Player");
    let addr = live_bundle
        .as_ref()
        .and_then(|b| b.get("liveAddress"))
        .and_then(|v| v.as_str())
        .unwrap_or("");
    if !addr.is_empty() {
        format!("SculkDock Friend: {} ({}) | Server: {}", name, code, addr)
    } else {
        format!("SculkDock Friend: {} ({})", name, code)
    }
}

#[tauri::command]
pub async fn friends_ping_friend(
    rt: State<'_, FriendsRuntimeState>,
    friend_code: String,
) -> Result<Value, String> {
    let mut raw = read_raw();
    let addr_opt = raw
        .get("friends")
        .and_then(|v| v.as_array())
        .and_then(|arr| {
            arr.iter().find(|f| {
                f.get("friendCode")
                    .and_then(|c| c.as_str())
                    .map(|s| s.eq_ignore_ascii_case(&friend_code))
                    .unwrap_or(false)
            })
        })
        .and_then(|f| f.get("liveAddress"))
        .and_then(|a| a.as_str())
        .map(String::from);

    if let Some(addr) = addr_opt.filter(|a| a.contains(':')) {
        if let Some((host, port_s)) = addr.rsplit_once(':') {
            let port = port_s.parse::<u16>().unwrap_or(25565);
            let ping = crate::coop_tunnel::coop_ping_server(host.to_string(), Some(port)).await;
            if let Some(arr) = raw.get_mut("friends").and_then(|v| v.as_array_mut()) {
                for f in arr.iter_mut() {
                    let matched = f
                        .get("friendCode")
                        .and_then(|c| c.as_str())
                        .map(|s| s.eq_ignore_ascii_case(&friend_code))
                        .unwrap_or(false);
                    if matched {
                        if let Some(obj) = f.as_object_mut() {
                            let online = ping.get("online").and_then(|v| v.as_bool()).unwrap_or(false);
                            obj.insert("status".into(), json!(if online { "hosting" } else { "offline" }));
                            obj.insert(
                                "latencyMs".into(),
                                ping.get("latencyMs").cloned().unwrap_or(Value::Null),
                            );
                            if let Some(po) = ping.get("playersOnline") {
                                obj.insert("playersOnline".into(), po.clone());
                            }
                            if let Some(pm) = ping.get("playersMax") {
                                obj.insert("playersMax".into(), pm.clone());
                            }
                            obj.insert("lastSeenAt".into(), json!(iso_utc_now()));
                        }
                    }
                }
            }
            write_raw(&raw);
        }
    }
    Ok(to_ui_state(&raw, &rt))
}

fn decode_share_code_manifest(share_code: &str) -> Result<Value, String> {
    let clean = share_code.trim();
    let payload = clean
        .strip_prefix("SD1:")
        .or_else(|| clean.strip_prefix("MV1:"))
        .ok_or("Share code must start with SD1: or MV1:.")?;
    let bytes = B64_STD
        .decode(payload.trim())
        .map_err(|e| format!("Invalid share code encoding: {}", e))?;
    serde_json::from_slice::<Value>(&bytes)
        .map_err(|e| format!("Invalid share code manifest JSON: {}", e))
}

fn sha1_file_hex(path: &std::path::Path) -> Option<String> {
    use sha1::Sha1;
    let bytes = fs::read(path).ok()?;
    let mut h = Sha1::new();
    h.update(&bytes);
    Some(hex::encode(h.finalize()))
}

#[tauri::command]
pub fn friends_diff_modpack(root_path: String, share_code: String) -> Result<Value, String> {
    let manifest = decode_share_code_manifest(&share_code)?;
    let mods_dir = PathBuf::from(&root_path).join("mods");
    let mut local_by_sha1: HashMap<String, String> = HashMap::new();

    if let Ok(rd) = fs::read_dir(&mods_dir) {
        for e in rd.flatten() {
            let p = e.path();
            let fname = e.file_name().to_string_lossy().to_string();
            if p.is_file() && fname.to_lowercase().ends_with(".jar") {
                if let Some(h) = sha1_file_hex(&p) {
                    local_by_sha1.insert(h.to_lowercase(), fname);
                }
            }
        }
    }

    let remote_files = manifest
        .get("files")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();

    let mut matched_sha1: std::collections::HashSet<String> = std::collections::HashSet::new();
    let mut missing: Vec<Value> = Vec::new();
    let mut matching_count: usize = 0;

    for rf in &remote_files {
        let sha1 = rf
            .pointer("/hashes/sha1")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_lowercase();
        let sha512 = rf
            .pointer("/hashes/sha512")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        let path_str = rf.get("path").and_then(|v| v.as_str()).unwrap_or("mod.jar");
        let file_name = std::path::Path::new(path_str)
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| "mod.jar".into());
        let dl_url = rf
            .get("downloads")
            .and_then(|v| v.as_array())
            .and_then(|a| a.first())
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        let size = rf.get("fileSize").and_then(|v| v.as_u64()).unwrap_or(0);

        if !sha1.is_empty() && local_by_sha1.contains_key(&sha1) {
            matched_sha1.insert(sha1);
            matching_count += 1;
        } else {
            missing.push(json!({
                "fileName": file_name,
                "sha1": sha1,
                "sha512": sha512,
                "downloadUrl": dl_url,
                "fileSize": size
            }));
        }
    }

    let extra: Vec<String> = local_by_sha1
        .into_iter()
        .filter(|(h, _)| !matched_sha1.contains(h))
        .map(|(_, fname)| fname)
        .collect();

    let in_sync = missing.is_empty() && extra.is_empty();
    let pack_name = manifest
        .get("name")
        .and_then(|v| v.as_str())
        .unwrap_or("Friend's Pack");
    let mc_version = manifest
        .pointer("/dependencies/minecraft")
        .and_then(|v| v.as_str())
        .unwrap_or("");

    Ok(json!({
        "packName": pack_name,
        "mcVersion": mc_version,
        "matchingCount": matching_count,
        "missing": missing,
        "extra": extra,
        "inSync": in_sync
    }))
}

#[tauri::command]
pub async fn friends_sync_mods_from_code(
    root_path: String,
    share_code: String,
    disable_extras: Option<bool>,
) -> Result<Value, String> {
    let diff = friends_diff_modpack(root_path.clone(), share_code)?;
    let mods_dir = PathBuf::from(&root_path).join("mods");
    fs::create_dir_all(&mods_dir).map_err(|e| e.to_string())?;

    // Safety snapshot before modifying mods/
    let _ = crate::vault_profiles::profiles_create_snapshot(
        root_path.clone(),
        "Pre-Friend-Sync".into(),
        Some("pre-sync".into()),
        Some(10),
    );

    let client = reqwest::Client::builder()
        .user_agent("SculkDock-Rust/1.2.3")
        .redirect(reqwest::redirect::Policy::custom(|attempt| {
            if attempt.previous().len() >= 8 {
                attempt.error("Too many redirects")
            } else if crate::mod_installer::is_allowed_download_url(attempt.url().as_str()) {
                attempt.follow()
            } else {
                attempt.error("Blocked redirect to untrusted mod host")
            }
        }))
        .build()
        .map_err(|e| e.to_string())?;

    let mut installed_count: u32 = 0;
    let mut failed: Vec<String> = Vec::new();
    if let Some(missing) = diff.get("missing").and_then(|v| v.as_array()) {
        for item in missing {
            let url = item.get("downloadUrl").and_then(|v| v.as_str()).unwrap_or("");
            let fname = item.get("fileName").and_then(|v| v.as_str()).unwrap_or("mod.jar");
            let safe_name: String = std::path::Path::new(fname)
                .file_name()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_default()
                .chars()
                .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_' || *c == '.' || *c == '+')
                .collect();
            if safe_name.is_empty() || !crate::mod_installer::is_allowed_download_url(url) {
                failed.push(fname.to_string());
                continue;
            }
            let expected_sha512 = item.get("sha512").and_then(|v| v.as_str()).unwrap_or("");
            let expected_sha1 = item.get("sha1").and_then(|v| v.as_str()).unwrap_or("");
            match client.get(url).send().await {
                Ok(r) if r.status().is_success() => match r.bytes().await {
                    Ok(bytes) => {
                        let hash_ok = if !expected_sha512.is_empty() {
                            use sha2::Sha512;
                            let mut h512 = Sha512::new();
                            h512.update(&bytes);
                            hex::encode(h512.finalize()).eq_ignore_ascii_case(expected_sha512)
                        } else if !expected_sha1.is_empty() {
                            use sha1::Sha1;
                            let mut h1 = Sha1::new();
                            h1.update(&bytes);
                            hex::encode(h1.finalize()).eq_ignore_ascii_case(expected_sha1)
                        } else {
                            true
                        };
                        if hash_ok && fs::write(mods_dir.join(&safe_name), &bytes).is_ok() {
                            installed_count += 1;
                        } else {
                            failed.push(safe_name);
                        }
                    }
                    Err(_) => failed.push(safe_name),
                },
                _ => failed.push(safe_name),
            }
        }
    }

    let mut disabled_count: u32 = 0;
    if disable_extras.unwrap_or(false) {
        if let Some(extras) = diff.get("extra").and_then(|v| v.as_array()) {
            for ex in extras.iter().filter_map(|v| v.as_str()) {
                let src = mods_dir.join(ex);
                if src.is_file() && src.starts_with(&mods_dir) && ex.to_lowercase().ends_with(".jar") {
                    let dst = mods_dir.join(format!("{}.disabled", ex));
                    if fs::rename(&src, &dst).is_ok() {
                        disabled_count += 1;
                    }
                }
            }
        }
    }

    Ok(json!({
        "installedCount": installed_count,
        "disabledCount": disabled_count,
        "failed": failed,
        "inSync": failed.is_empty()
    }))
}
