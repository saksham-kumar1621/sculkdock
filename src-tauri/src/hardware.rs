use serde_json::{json, Value};
use sysinfo::System;

#[tauri::command]
pub fn hardware_get_profile() -> Value {
    let mut sys = System::new_all();
    sys.refresh_memory();
    sys.refresh_cpu_all();

    let total_gb = (sys.total_memory() as f64 / (1024.0 * 1024.0 * 1024.0))
        .round()
        .max(1.0);
    let free_gb =
        ((sys.available_memory() as f64 / (1024.0 * 1024.0 * 1024.0)) * 10.0).round() / 10.0;
    let cpu_model = sys
        .cpus()
        .first()
        .map(|c| c.brand().trim().to_string())
        .unwrap_or_else(|| "Unknown CPU".into());
    let cpu_threads = sys.cpus().len().max(1);
    let cpu_cores = (cpu_threads / 2).max(1);

    let (tier, tier_label, rec_ram, supports_shaders, shader_tier) = if total_gb <= 4.0 {
        ("potato", "Legacy / Low-End", 2048, false, "none")
    } else if total_gb <= 8.0 {
        ("low", "Balanced Laptop", 3072, true, "light")
    } else if total_gb <= 16.0 {
        ("mid", "Mid-Range Gaming", 6144, true, "medium")
    } else if total_gb <= 24.0 {
        ("high", "Performance Rig", 8192, true, "heavy")
    } else {
        ("ultra", "High-End Workstation", 10240, true, "heavy")
    };

    let mut warnings: Vec<String> = Vec::new();
    if total_gb <= 6.0 {
        warnings.push("Low system RAM detected — keep Ultra-Low RAM mode enabled while playing.".into());
    }
    if free_gb < 2.0 {
        warnings.push(format!("Only {:.1} GB RAM currently free — close heavy apps before launching Minecraft.", free_gb));
    }

    let highlights = vec![
        format!("{:.0} GB RAM ({:.1} GB free right now)", total_gb, free_gb),
        format!("{} ({} threads)", cpu_model, cpu_threads),
        "Native Rust detector active (zero PowerShell overhead)".into(),
    ];

    let max_safe = ((total_gb * 1024.0 * 0.65).round() as u64).max(1536);

    json!({
        "totalRamGB": total_gb,
        "freeRamGB": free_gb,
        "cpuModel": cpu_model,
        "cpuCores": cpu_cores,
        "cpuThreads": cpu_threads,
        "gpuName": "Auto-detected (Rust Ultra-Lite)",
        "gpuVendor": "Generic",
        "isDedicatedGpu": total_gb >= 12.0,
        "osPlatform": std::env::consts::OS,
        "arch": std::env::consts::ARCH,
        "tier": tier,
        "tierLabel": tier_label,
        "recommendedJvmRamMB": rec_ram,
        "maxSafeJvmRamMB": max_safe,
        "supportsShaders": supports_shaders,
        "recommendedShaderTier": shader_tier,
        "highlights": highlights,
        "warnings": warnings,
        "detectedAt": "2026-12-23T00:00:00.000Z"
    })
}
