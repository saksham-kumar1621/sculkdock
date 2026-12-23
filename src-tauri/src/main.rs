#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod accounts;
mod app_update;
mod content_manager;
mod coop_tunnel;
mod crash_doctor;
mod dialogs;
mod friends;
mod game_launcher;
mod hardware;
mod instances;
mod local_server;
mod mod_installer;
mod modpacks;
mod mods;
mod runtime;
mod settings;
mod skins;
mod system;
mod vault_profiles;

use coop_tunnel::CoopManager;
use game_launcher::GameLauncherManager;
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
        .manage(GameLauncherManager::new())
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
            // Native Rust Minecraft Game Launcher
            game_launcher::launcher_get_progress,
            game_launcher::launcher_get_logs,
            game_launcher::launcher_clear_logs,
            game_launcher::launcher_launch,
            game_launcher::launcher_stop,
            // Installed Mods
            mods::mods_get_installed,
            mods::mods_toggle,
            mods::mods_uninstall,
            mods::mods_open_folder,
            // Modrinth Installer, Modpacks (.mrpack / SD1:) & Content Packs
            mod_installer::installer_install_mod,
            mod_installer::content_install_pack,
            modpacks::modpacks_export_share_code,
            modpacks::modpacks_export_mrpack_dialog,
            modpacks::modpacks_inspect_share_code,
            modpacks::modpacks_inspect_mrpack_path,
            modpacks::modpacks_pick_and_inspect_mrpack,
            modpacks::modpacks_install_from_source,
            content_manager::content_get_shader_status,
            content_manager::content_get_installed_packs,
            content_manager::content_toggle_pack,
            content_manager::content_set_active_shader,
            content_manager::content_reorder_resource_packs,
            content_manager::content_delete_pack,
            // Vault Profiles & SHA-256 Snapshots
            vault_profiles::profiles_get_state,
            vault_profiles::profiles_create,
            vault_profiles::profiles_switch,
            vault_profiles::profiles_delete,
            vault_profiles::profiles_create_snapshot,
            vault_profiles::profiles_restore_snapshot,
            vault_profiles::profiles_delete_snapshot,
            vault_profiles::profiles_prune_snapshots,
            // Java Runtime Detector, Binder & Loader Auto-Installer
            runtime::runtime_get_environment_status,
            runtime::runtime_bind_java,
            runtime::runtime_get_loader_versions,
            runtime::runtime_install_loader,
            // Native Windows File/Folder Pickers
            dialogs::instances_select_folder,
            dialogs::external_launcher_pick_exe,
            dialogs::local_server_pick_datapacks,
            dialogs::skins_import_local,
            dialogs::skins_save_png,
            // Skins Texture Proxy, Mojang Lookup & Resource Pack Applier
            skins::skins_get_applied_status,
            skins::skins_remove_applied_pack,
            skins::skins_fetch_texture,
            skins::skins_lookup_username,
            skins::skins_apply_resource_pack,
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
            friends::friends_export_my_card,
            friends::friends_ping_friend,
            friends::friends_add_from_input,
            friends::friends_sync_relay,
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
            system::system_open_landing_page,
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

#[cfg(test)]
mod tests {
    use super::*;
    use base64::{engine::general_purpose::STANDARD, Engine as _};
    use serde_json::json;

    #[test]
    fn extracts_modern_and_classic_mc_versions() {
        assert_eq!(instances::extract_mc_version("fabric-loader-0.20.1-26.3"), Some("26.3".into()));
        assert_eq!(instances::extract_mc_version("26.4.1"), Some("26.4.1".into()));
        assert_eq!(instances::extract_mc_version("fabric-loader-0.16.9-1.21.4"), Some("1.21.4".into()));
        assert_eq!(instances::extract_mc_version("1.12.2-forge-14.23.5"), Some("1.12.2".into()));
        assert_eq!(instances::extract_mc_version("lz4-java-99.10.1"), None);
    }

    #[test]
    fn converts_maven_coords_to_paths() {
        assert_eq!(
            game_launcher::maven_to_rel_path("net.fabricmc:fabric-loader:0.20.1"),
            Some("net/fabricmc/fabric-loader/0.20.1/fabric-loader-0.20.1.jar".into())
        );
        assert_eq!(
            game_launcher::maven_to_rel_path("org.lwjgl:lwjgl:3.3.3:natives-windows"),
            Some("org/lwjgl/lwjgl/3.3.3/lwjgl-3.3.3-natives-windows.jar".into())
        );
    }

    #[test]
    fn evaluates_mojang_windows_rules() {
        let mac_only = vec![json!({ "action": "allow", "os": { "name": "osx" } })];
        let win_allow = vec![json!({ "action": "allow", "os": { "name": "windows" } })];
        let allow_except_linux = vec![
            json!({ "action": "allow" }),
            json!({ "action": "disallow", "os": { "name": "linux" } }),
        ];
        assert!(!game_launcher::is_mojang_rule_allowed(Some(&mac_only)));
        assert!(game_launcher::is_mojang_rule_allowed(Some(&win_allow)));
        assert!(game_launcher::is_mojang_rule_allowed(Some(&allow_except_linux)));
    }

    #[test]
    fn parses_pinggy_and_bore_addresses() {
        assert_eq!(
            coop_tunnel::extract_tcp_address("tcp://rnabc-123.a.free.pinggy.link:41892"),
            Some("rnabc-123.a.free.pinggy.link:41892".into())
        );
        assert_eq!(
            coop_tunnel::extract_tcp_address("listening at bore.pub:35120"),
            Some("bore.pub:35120".into())
        );
        assert_eq!(coop_tunnel::extract_tcp_address("random ssh log line"), None);
    }

    #[test]
    fn generates_deterministic_offline_uuids() {
        let u1 = accounts::offline_uuid("Saksham");
        let u2 = accounts::offline_uuid("Saksham");
        let u3 = accounts::offline_uuid("saksham");
        assert_eq!(u1, u2);
        assert_ne!(u1, u3); // Minecraft offline UUIDs are case-sensitive
        assert_eq!(u1.len(), 36);
    }

    #[test]
    fn roundtrips_sd1_share_code() {
        let manifest = json!({
            "formatVersion": 1,
            "game": "minecraft",
            "versionId": "1.0.0",
            "name": "TestPack",
            "dependencies": { "minecraft": "26.3", "fabric-loader": "0.20.1" },
            "files": []
        });
        let code = format!("SD1:{}", STANDARD.encode(serde_json::to_vec(&manifest).unwrap()));
        let preview = modpacks::modpacks_inspect_share_code(code).unwrap();
        assert_eq!(preview["gameVersion"], "26.3");
        assert_eq!(preview["loader"], "fabric");
        assert_eq!(preview["sourceType"], "share-code");
    }

    #[test]
    fn detects_real_local_instances_and_hardware() {
        let hw = hardware::hardware_get_profile();
        assert!(hw["totalRamGB"].as_f64().unwrap() >= 1.0);
        assert!(hw["warnings"].is_array());
        assert!(hw["highlights"].is_array());
        let insts = instances::instances_scan();
        for inst in insts {
            assert!(inst["availableVersions"].is_array());
            assert!(inst["detectedLoader"].is_string());
        }
    }
}
