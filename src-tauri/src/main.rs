#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod accounts;
mod app_update;
mod content_manager;
mod coop_tunnel;
mod crash_doctor;
mod friends;
mod hardware;
mod instances;
mod local_server;
mod mod_installer;
mod mods;
mod runtime;
mod settings;
mod skins;
mod system;
mod vault_profiles;

use coop_tunnel::CoopManager;
use local_server::ServerManager;
use tauri::{Manager, RunEvent, Window};

#[tauri::command]
fn window_minimize(window: Window) {
    let _ = window.minimize();
}

#[tauri::command]
fn window_toggle_maximize(window: Window) -> bool {
    let is_max = window.is_maximized().unwrap_or(false);
    if is_max {
        let _ = window.unmaximize();
        false
    } else {
        let _ = window.maximize();
        true
    }
}

#[tauri::command]
fn window_close(window: Window) {
    let _ = window.close();
}

#[tauri::command]
fn window_is_maximized(window: Window) -> bool {
    window.is_maximized().unwrap_or(false)
}

fn main() {
    // Configure ultra-low-end WebView2 engine flags dynamically before window creation.
    // Auto-enables software rendering on <= 4.5 GB RAM / --potato / --safe-gpu PCs so
    // even decade-old dual-core PCs with Intel HD 2000/3000 run crash-free at minimal RAM.
    if std::env::var_os("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS").is_none() {
        let mut sys = sysinfo::System::new();
        sys.refresh_memory();
        let total_gb = sys.total_memory() as f64 / (1024.0 * 1024.0 * 1024.0);
        let args: Vec<String> = std::env::args().collect();
        let force_potato = args.iter().any(|a| a == "--potato" || a == "--safe-gpu");
        let use_software_gpu = force_potato || total_gb <= 4.5;

        let mut flags = [
            "--enable-low-end-device-mode",
            "--renderer-process-limit=1",
            "--disable-crash-reporter",
            "--disable-breakpad",
            "--disable-background-networking",
            "--disable-component-update",
            "--disable-domain-reliability",
            "--disable-sync",
            "--disable-features=BackForwardCache,Translate,MediaRouter,OptimizationHints,AutofillServerCommunication,HeavyAdIntervention,HardwareMediaKeyHandling,SpareRendererForSitePerProcess,CalculateNativeWinOcclusion",
            "--disk-cache-size=8388608",
            "--media-cache-size=1048576",
            "--js-flags=\"--max-old-space-size=96 --optimize-for-size\"",
        ]
        .join(" ");
        if use_software_gpu {
            flags.push_str(" --disable-gpu --disable-gpu-compositing");
        }
        std::env::set_var("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", flags);
    }

    let app = tauri::Builder::default()
        .manage(ServerManager::new())
        .manage(CoopManager::new())
        .invoke_handler(tauri::generate_handler![
            // Window Controls
            window_minimize,
            window_toggle_maximize,
            window_close,
            window_is_maximized,
            // Settings
            settings::settings_get,
            settings::settings_save,
            // Instances & External Launchers
            instances::instances_get_all,
            instances::instances_scan,
            instances::instances_analyze_folder,
            instances::external_launcher_detect,
            instances::external_launcher_launch,
            instances::launcher_get_versions,
            // Installed Mods
            mods::mods_get_installed,
            mods::mods_toggle,
            mods::mods_uninstall,
            mods::mods_open_folder,
            // Modrinth Installer & Content Packs
            mod_installer::installer_install_mod,
            mod_installer::content_install_pack,
            content_manager::content_get_shader_status,
            content_manager::content_get_installed_packs,
            content_manager::content_toggle_pack,
            content_manager::content_set_active_shader,
            content_manager::content_reorder_resource_packs,
            content_manager::content_delete_pack,
            // Vault Profiles & SHA-256 Snapshots
            vault_profiles::profiles_get_state,
            vault_profiles::profiles_create_snapshot,
            vault_profiles::profiles_restore_snapshot,
            vault_profiles::profiles_delete_snapshot,
            vault_profiles::profiles_prune_snapshots,
            // Java Runtime Detector & Binder
            runtime::runtime_get_environment_status,
            runtime::runtime_bind_java,
            // Skins Texture Proxy & Pack Status
            skins::skins_get_applied_status,
            skins::skins_remove_applied_pack,
            skins::skins_fetch_texture,
            // Crash Doctor
            crash_doctor::doctor_scan_health,
            crash_doctor::doctor_apply_fix,
            // GitHub App Update Notifier
            app_update::app_update_get_current_version,
            app_update::app_update_check,
            // Friends Squad Persistent Store
            friends::friends_get_state,
            friends::friends_update_profile,
            friends::friends_configure_relay,
            friends::friends_remove_friend,
            // Offline Accounts
            accounts::accounts_get_state,
            accounts::accounts_add_offline,
            accounts::accounts_select,
            accounts::accounts_remove,
            // Hardware (Native Rust sysinfo)
            hardware::hardware_get_profile,
            // System & Live Memory Stats
            system::system_open_external,
            system::system_get_memory_stats,
            system::system_trim_memory,
            // Co-Op TCP Tunnel & SLP Pinger
            coop_tunnel::coop_get_tools_status,
            coop_tunnel::coop_detect_lan_ports,
            coop_tunnel::coop_ping_server,
            coop_tunnel::coop_get_tunnel_state,
            coop_tunnel::coop_start_tunnel,
            coop_tunnel::coop_stop_tunnel,
            // Built-In Local Server Host (Zero-Mod Offline/Online)
            local_server::local_server_get_versions,
            local_server::local_server_list_worlds,
            local_server::local_server_save_world,
            local_server::local_server_delete_world,
            local_server::local_server_open_world_folder,
            local_server::local_server_get_state,
            local_server::local_server_start_world,
            local_server::local_server_stop,
            local_server::local_server_send_command,
        ])
        .build(tauri::generate_context!())
        .expect("Failed starting SculkDock Rust engine");

    app.run(|handle, event| {
        if let RunEvent::Exit = event {
            if let Some(coop) = handle.try_state::<CoopManager>() {
                let cm = CoopManager {
                    state: coop.state.clone(),
                    child: coop.child.clone(),
                };
                tauri::async_runtime::block_on(cm.stop_internal(None));
            }
            if let Some(mgr) = handle.try_state::<ServerManager>() {
                let state_mgr = ServerManager {
                    state: mgr.state.clone(),
                    child: mgr.child.clone(),
                    stdin: mgr.stdin.clone(),
                };
                tauri::async_runtime::block_on(state_mgr.stop_internal(None));
            }
        }
    });
}
