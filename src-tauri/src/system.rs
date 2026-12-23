use serde_json::{json, Value};
use sysinfo::{Pid, ProcessRefreshKind, ProcessesToUpdate, System};

#[tauri::command]
pub fn system_open_external(url: String) -> Result<(), String> {
    let lower = url.trim().to_lowercase();
    if !lower.starts_with("https://") && !lower.starts_with("http://") {
        return Err("Blocked unsafe external URL scheme.".into());
    }
    open::that(&url).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn system_get_memory_stats() -> Value {
    let mut sys = System::new();
    let self_pid = Pid::from_u32(std::process::id());
    sys.refresh_processes_specifics(
        ProcessesToUpdate::All,
        true,
        ProcessRefreshKind::nothing().with_memory(),
    );

    let main_bytes = sys.process(self_pid).map(|p| p.memory()).unwrap_or(0);
    let mut webview_bytes: u64 = 0;
    let mut proc_count: u32 = 1;

    for (pid, proc_) in sys.processes() {
        if *pid == self_pid {
            continue;
        }
        let name = proc_.name().to_string_lossy().to_lowercase();
        if name.contains("msedgewebview2") && proc_.parent() == Some(self_pid) {
            webview_bytes += proc_.memory();
            proc_count += 1;
        }
    }

    let main_mb = (main_bytes as f64 / (1024.0 * 1024.0)).round() as u64;
    let wv_mb = (webview_bytes as f64 / (1024.0 * 1024.0)).round() as u64;

    json!({
        "totalWorkingMB": main_mb + wv_mb,
        "totalPrivateMB": main_mb + wv_mb,
        "mainMB": main_mb,
        "gpuMB": 0,
        "rendererMB": wv_mb,
        "otherMB": 0,
        "processCount": proc_count
    })
}

#[tauri::command]
pub fn system_trim_memory() -> Value {
    // Rust backend holds zero bloated Node/V8 heap — return fresh live stats immediately
    system_get_memory_stats()
}

#[tauri::command]
pub fn system_open_landing_page() -> Result<String, String> {
    let url = "https://sculkdock.vercel.app/";
    open::that(url).map_err(|e| e.to_string())?;
    Ok(url.into())
}
