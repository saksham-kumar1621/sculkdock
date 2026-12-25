#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod accounts;
mod app_update;
mod content_manager;
mod coop_tunnel;
mod crash_doctor;
mod curseforge;
mod dialogs;
mod download_queue;
mod fps_optimizer;
mod friends;
mod game_launcher;
mod hardware;
mod instances;
mod local_server;
mod luanti;
mod mod_installer;
mod modpacks;
mod mods;
mod runtime;
mod settings;
mod skins;
mod system;
mod vault_profiles;
mod world_backups;

use coop_tunnel::CoopManager;
use download_queue::DownloadQueueManager;
use game_launcher::GameLauncherManager;
use local_server::ServerManager;
use luanti::LuantiManager;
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
        .manage(LuantiManager::new())
        .manage(DownloadQueueManager::new())
        .manage(GameLauncherManager::new())
        .manage(mod_installer::DownloadCancelManager::new())
        .manage(friends::FriendsRuntimeState::new())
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
            mod_installer::installer_cancel_download,
            mod_installer::content_install_pack,
            modpacks::modpacks_export_share_code,
            modpacks::modpacks_export_mrpack_dialog,
            modpacks::modpacks_inspect_share_code,
            modpacks::modpacks_inspect_mrpack_path,
            modpacks::modpacks_inspect_modrinth_version,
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
            // World Backups & Safe Restore (Singleplayer + Local Server)
            world_backups::worlds_list,
            world_backups::worlds_list_backups,
            world_backups::worlds_backup,
            world_backups::worlds_restore,
            world_backups::worlds_delete_backup,
            // FPS Optimizer & Hardware-Aware JVM GC Tuner
            fps_optimizer::fps_get_status,
            fps_optimizer::fps_apply_preset,
            fps_optimizer::fps_restore_options,
            // CurseForge .zip Modpack Importer
            curseforge::curseforge_inspect_zip,
            curseforge::curseforge_pick_and_inspect_zip,
            curseforge::curseforge_install_zip,
            // Java Runtime Detector, Binder & Loader Auto-Installer
            runtime::runtime_get_environment_status,
            runtime::runtime_bind_java,
            runtime::runtime_install_portable_java,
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
            // Crash Doctor & Automatic Mod Bisector
            crash_doctor::doctor_scan_health,
            crash_doctor::doctor_apply_fix,
            crash_doctor::doctor_check_compatibility,
            crash_doctor::doctor_bisect_get_state,
            crash_doctor::doctor_bisect_start,
            crash_doctor::doctor_bisect_answer,
            crash_doctor::doctor_bisect_cancel,
            // GitHub App Update Notifier & 1-Click Installer
            app_update::app_update_get_current_version,
            app_update::app_update_check,
            app_update::app_update_install_update,
            // Friends Squad Persistent Store
            friends::friends_get_state,
            friends::friends_update_profile,
            friends::friends_configure_relay,
            friends::friends_remove_friend,
            friends::friends_export_my_card,
            friends::friends_ping_friend,
            friends::friends_add_from_input,
            friends::friends_sync_relay,
            friends::friends_send_relay_request,
            friends::friends_accept_relay_request,
            friends::friends_diff_modpack,
            friends::friends_sync_mods_from_code,
            // Accounts (Offline MD5 + Microsoft OAuth Device Code + Windows Credential Manager + Demo)
            accounts::accounts_get_state,
            accounts::accounts_get_auth_status,
            accounts::accounts_configure_ms_client_id,
            accounts::accounts_ms_start_device_code,
            accounts::accounts_ms_poll_device_code,
            accounts::accounts_ms_cancel_device_code,
            accounts::accounts_get_demo_info,
            accounts::accounts_add_offline,
            accounts::accounts_select,
            accounts::accounts_remove,
            // Persistent Download Queue (Cross-Restart Recovery, Range Resume, Bandwidth Limit)
            download_queue::queue_get_state,
            download_queue::queue_enqueue,
            download_queue::queue_pause,
            download_queue::queue_resume,
            download_queue::queue_cancel,
            download_queue::queue_set_priority,
            download_queue::queue_set_bandwidth_limit,
            download_queue::queue_clear_completed,
            // Luanti Free & Open-Source Game Engine + ContentDB + Server Browser
            luanti::luanti_get_status,
            luanti::luanti_check_engine_integrity,
            luanti::luanti_check_latest_release,
            luanti::luanti_install_engine,
            luanti::luanti_uninstall_engine,
            luanti::luanti_search_content,
            luanti::luanti_list_installed_games,
            luanti::luanti_install_package,
            luanti::luanti_install_and_play,
            luanti::luanti_uninstall_package,
            luanti::luanti_inspect_package_deps,
            luanti::luanti_check_game_updates,
            luanti::luanti_list_worlds,
            luanti::luanti_save_preset,
            luanti::luanti_launch_game,
            luanti::luanti_list_servers,
            luanti::luanti_list_favorites,
            luanti::luanti_add_favorite,
            luanti::luanti_remove_favorite,
            luanti::luanti_ping_server,
            luanti::luanti_start_server,
            luanti::luanti_stop_server,
            luanti::luanti_get_server_state,
            luanti::luanti_get_crash_diagnosis,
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
            local_server::local_server_manage_player,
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
            if let Some(lm) = handle.try_state::<LuantiManager>() {
                let lm_copy = LuantiManager {
                    server_state: lm.server_state.clone(),
                    server_child: lm.server_child.clone(),
                };
                tauri::async_runtime::block_on(lm_copy.stop_server_internal(None));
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
            coop_tunnel::extract_tcp_address("\x1b[32mtcp://gftms-106-222-250-144.run.pinggy-free.link:43453\x1b[0m"),
            Some("gftms-106-222-250-144.run.pinggy-free.link:43453".into())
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
        assert_eq!(&u1[14..15], "3"); // Standard Mojang/Bukkit Version-3 MD5 UUID!
        // Known Mojang/Java UUID.nameUUIDFromBytes("OfflinePlayer:Player")
        assert_eq!(
            accounts::offline_uuid("Player"),
            "a01e3843-e521-3998-958a-f459800e4d11"
        );
    }

    #[test]
    fn validates_trusted_launcher_and_luanti_urls() {
        assert!(game_launcher::is_trusted_launcher_url("https://piston-meta.mojang.com/mc/game/version_manifest_v2.json"));
        assert!(game_launcher::is_trusted_launcher_url("https://resources.download.minecraft.net/ab/abcdef"));
        assert!(game_launcher::is_trusted_launcher_url("https://meta.fabricmc.net/v2/versions/loader/1.21.4"));
        assert!(!game_launcher::is_trusted_launcher_url("http://piston-meta.mojang.com/a"));
        assert!(!game_launcher::is_trusted_launcher_url("https://evil.example.com/client.jar"));

        assert!(luanti::is_allowed_luanti_url("https://api.github.com/repos/luanti-org/luanti/releases/latest"));
        assert!(luanti::is_allowed_luanti_url("https://content.luanti.org/packages/ryvnf/mineclonia/releases/1/download/"));
        assert!(!luanti::is_allowed_luanti_url("https://evil.example.com/luanti.zip"));
        assert!(luanti::is_safe_id("mineclonia"));
        assert!(!luanti::is_safe_id("../escape"));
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

    #[test]
    fn validates_allowed_download_hosts() {
        assert!(mod_installer::is_allowed_download_url("https://cdn.modrinth.com/data/abc/mod.jar"));
        assert!(mod_installer::is_allowed_download_url("https://objects.githubusercontent.com/x/y.jar"));
        assert!(!mod_installer::is_allowed_download_url("http://cdn.modrinth.com/data/abc/mod.jar"));
        assert!(!mod_installer::is_allowed_download_url("https://evil.example.com/mod.jar"));
    }

    #[test]
    fn detects_known_incompatible_mod_pairs() {
        let active = vec!["sodium-fabric-0.5.8.jar".to_string()];
        let warnings = crash_doctor::check_known_pair_conflicts("OptiFine HD", &active);
        assert!(!warnings.is_empty());
        let clean = crash_doctor::check_known_pair_conflicts("Lithium", &active);
        assert!(clean.is_empty());
    }

    #[test]
    fn parses_neoforge_and_forge_metadata() {
        let xml = r#"<metadata><versioning><versions>
            <version>20.4.234</version>
            <version>21.1.70-beta</version>
            <version>21.1.72</version>
            <version>21.1.73</version>
        </versions></versioning></metadata>"#;
        let neo = runtime::parse_neoforge_versions_xml(xml, "1.21.1");
        assert_eq!(neo.len(), 3);
        assert_eq!(neo[0]["version"], "21.1.73");
        assert_eq!(neo[0]["stable"], true);
        assert_eq!(neo[2]["version"], "21.1.70-beta");
        assert_eq!(neo[2]["stable"], false);

        let promos = json!({
            "promos": {
                "1.20.1-recommended": "47.3.0",
                "1.20.1-latest": "47.3.12"
            }
        });
        let forge = runtime::parse_forge_promotions_json(&promos, "1.20.1");
        assert_eq!(forge.len(), 2);
        assert_eq!(forge[0]["version"], "47.3.0");
        assert_eq!(forge[0]["stable"], true);
        assert_eq!(forge[1]["version"], "47.3.12");
        assert_eq!(forge[1]["stable"], false);
    }

    #[test]
    fn verifies_ed25519_friends_relay_identity_and_signing() {
        friends::verify_ed25519_roundtrip_test().expect("Ed25519 roundtrip should verify");
        assert!(friends::validate_relay_url("https://sculkdock-friends-relay.sakshamkumar1621.workers.dev").is_ok());
        assert!(friends::validate_relay_url("http://127.0.0.1:8787").is_ok());
        assert!(friends::validate_relay_url("http://example.com").is_err());
    }

    #[test]
    fn validates_java_and_update_security_helpers() {
        assert!(runtime::is_allowed_java_url("https://api.adoptium.net/v3/assets/latest/21/hotspot"));
        assert!(runtime::is_allowed_java_url("https://github.com/adoptium/temurin21-binaries/releases/download/x/jre.zip"));
        assert!(!runtime::is_allowed_java_url("http://api.adoptium.net/v3/assets"));
        assert!(!runtime::is_allowed_java_url("https://evil.example.com/jre.zip"));

        assert!(app_update::is_allowed_update_url("https://github.com/saksham-kumar1621/sculkdock/releases/download/v1.2.3/SculkDock-Setup-1.2.3.exe"));
        assert!(app_update::is_allowed_update_url("https://objects.githubusercontent.com/github-production-release-asset/abc"));
        assert!(!app_update::is_allowed_update_url("https://github.com/other/repo/releases/download/v1/a.exe"));
        assert!(!app_update::is_allowed_update_url("http://github.com/saksham-kumar1621/sculkdock/releases/download/v1/a.exe"));

        let hash = "D287C83BE0CC0DCD767C8ACE3F9DD1099B8B7C5AA9813C07D28584E694992170";
        assert_eq!(app_update::extract_sha256_hex(&format!("SHA-256: {}", hash)), Some(hash.to_string()));
        assert_eq!(app_update::extract_sha256_hex("no hash here"), None);
    }

    #[test]
    fn enforces_secure_multiplayer_hosting_sanitization() {
        // Strips newlines/control chars to prevent server.properties injection
        assert_eq!(
            local_server::sanitize_prop_value("Hello\nonline-mode=false\r\nenable-rcon=true", 64),
            "Helloonline-mode=falseenable-rcon=true"
        );
        assert!(local_server::is_valid_mc_username("Saksham_12"));
        assert!(!local_server::is_valid_mc_username("ab"));
        assert!(!local_server::is_valid_mc_username("Steve\nop All"));
        assert!(!local_server::is_valid_mc_username("bad name"));

        assert_eq!(
            local_server::sanitize_server_command("/whitelist add Steve"),
            Ok("whitelist add Steve".to_string())
        );
        assert!(local_server::is_allowed_server_jar_url("https://piston-data.mojang.com/v1/objects/abc/server.jar"));
        assert!(!local_server::is_allowed_server_jar_url("http://piston-data.mojang.com/server.jar"));
        assert!(!local_server::is_allowed_server_jar_url("https://evil.example.com/server.jar"));

        let risky = json!({ "offlineMode": true, "autoStartTunnel": true, "whitelistEnabled": false, "allowCommands": true });
        assert!(!local_server::evaluate_security_posture(&risky).is_empty());
        let safe = json!({ "offlineMode": true, "autoStartTunnel": true, "whitelistEnabled": true, "allowCommands": true });
        assert!(local_server::evaluate_security_posture(&safe).is_empty());

        let wl = local_server::build_whitelist_json(&["Friend_1".into(), "bad name!".into()], "HostUser");
        assert_eq!(wl.as_array().unwrap().len(), 2);
    }

    #[test]
    fn isolates_profile_layers_and_backs_up_worlds_roundtrip() {
        let base = std::env::temp_dir().join(format!(
            "sculkdock-p0-test-{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let _ = std::fs::remove_dir_all(&base);
        std::fs::create_dir_all(base.join("mods")).unwrap();
        std::fs::create_dir_all(base.join("config")).unwrap();
        std::fs::create_dir_all(base.join("saves").join("MyWorld")).unwrap();
        std::fs::write(base.join("mods").join("a.jar"), b"mod-a").unwrap();
        std::fs::write(base.join("config").join("a.toml"), b"cfg-a=1").unwrap();
        std::fs::write(base.join("options.txt"), b"fov:1.0").unwrap();
        std::fs::write(base.join("saves").join("MyWorld").join("level.dat"), b"world-v1").unwrap();

        let root_str = base.to_string_lossy().to_string();

        // 1. True Profile Isolation: create empty profile, switch, verify layers swapped & saves untouched!
        let created = vault_profiles::profiles_create(root_str.clone(), "CleanPvP".into(), "fabric".into(), "1.21.4".into(), false).unwrap();
        let pvp_id = created["profiles"].as_array().unwrap()[1]["id"].as_str().unwrap().to_string();
        let sw = vault_profiles::profiles_switch(root_str.clone(), pvp_id.clone(), Some(5)).unwrap();
        assert_eq!(sw["state"]["activeProfileId"], pvp_id);
        assert!(!base.join("mods").join("a.jar").exists());
        assert!(!base.join("config").join("a.toml").exists());
        assert!(!base.join("options.txt").exists());
        // World saves remain intact across profile switches
        assert!(base.join("saves").join("MyWorld").join("level.dat").exists());
        // Switch back to default: full mods + config + options.txt return!
        vault_profiles::profiles_switch(root_str.clone(), "default".into(), Some(5)).unwrap();
        assert!(base.join("mods").join("a.jar").exists());
        assert_eq!(std::fs::read(base.join("config").join("a.toml")).unwrap(), b"cfg-a=1");
        assert_eq!(std::fs::read(base.join("options.txt")).unwrap(), b"fov:1.0");

        // 2. World Backup & Restore roundtrip
        let bk = world_backups::worlds_backup(
            root_str.clone(),
            "MyWorld".into(),
            "instance".into(),
            Some("Before Mods".into()),
            Some("manual".into()),
            Some(5),
        ).unwrap();
        let bid = bk["id"].as_str().unwrap().to_string();
        std::fs::write(base.join("saves").join("MyWorld").join("level.dat"), b"world-corrupted").unwrap();
        world_backups::worlds_restore(root_str.clone(), bid).unwrap();
        assert_eq!(
            std::fs::read(base.join("saves").join("MyWorld").join("level.dat")).unwrap(),
            b"world-v1"
        );

        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn diagnoses_crashes_bisects_mods_filters_client_mods_and_diffs_friend_packs() {
        // 1. Post-Crash Auto Diagnosis
        let log = "java.lang.OutOfMemoryError: Java heap space\nUnsupportedClassVersionError: class file version 65\nMixinApplyError: lithium.mixins.json failed in C:\\Users\\TestUser\\AppData\\Roaming";
        let findings = crash_doctor::analyze_crash_text("crash-test.txt", log, &["lithium-fabric-0.12.jar".into()]);
        assert!(findings.len() >= 3);
        let joined = serde_json::to_string(&findings).unwrap();
        assert!(joined.contains("Java 21"));
        assert!(joined.contains("lithium-fabric-0.12.jar"));

        // 2. Client-only mod filter for Fabric modded server hosting
        assert!(local_server::is_likely_client_only_mod("sodium-fabric-0.5.8.jar"));
        assert!(local_server::is_likely_client_only_mod("iris-mc1.21-1.7.0.jar"));
        assert!(local_server::is_likely_client_only_mod("entityculling-fabric-1.6.2.jar"));
        assert!(!local_server::is_likely_client_only_mod("lithium-fabric-0.12.jar"));
        assert!(!local_server::is_likely_client_only_mod("create-fabric-0.5.1.jar"));

        // 3. Automatic Mod Bisector (finds exact broken mod out of 4 mods in 2 steps!)
        let base = std::env::temp_dir().join(format!(
            "sculkdock-p1-bisect-{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let _ = std::fs::remove_dir_all(&base);
        std::fs::create_dir_all(base.join("mods")).unwrap();
        for m in ["a.jar", "b.jar", "c.jar", "d.jar"] {
            std::fs::write(base.join("mods").join(m), m.as_bytes()).unwrap();
        }
        let root_str = base.to_string_lossy().to_string();
        let s1 = crash_doctor::doctor_bisect_start(root_str.clone()).unwrap();
        assert_eq!(s1["testingCount"], 2); // testing a.jar, b.jar
        // Culprit is c.jar -> first half worked fine!
        let s2 = crash_doctor::doctor_bisect_answer(root_str.clone(), false).unwrap();
        assert_eq!(s2["remainingCount"], 2); // suspects: c.jar, d.jar; testing c.jar
        // c.jar crashed!
        let done = crash_doctor::doctor_bisect_answer(root_str.clone(), true).unwrap();
        assert_eq!(done["done"], true);
        assert_eq!(done["culprit"], "c.jar");
        assert!(base.join("mods").join("c.jar.disabled").exists());
        assert!(base.join("mods").join("a.jar").exists());
        assert!(base.join("mods").join("d.jar").exists());

        // 4. Friends Mod Sync Diff Checker
        let manifest = json!({
            "name": "FriendSMP",
            "dependencies": { "minecraft": "1.21.4" },
            "files": [
                {
                    "path": "mods/missing-mod.jar",
                    "hashes": { "sha1": "0000000000000000000000000000000000000001", "sha512": "" },
                    "downloads": ["https://cdn.modrinth.com/data/x/missing-mod.jar"],
                    "fileSize": 100
                }
            ]
        });
        let code = format!("SD1:{}", STANDARD.encode(serde_json::to_vec(&manifest).unwrap()));
        let diff = friends::friends_diff_modpack(root_str, code).unwrap();
        assert_eq!(diff["missing"].as_array().unwrap().len(), 1);
        assert_eq!(diff["extra"].as_array().unwrap().len(), 3); // a, b, d active
        assert_eq!(diff["inSync"], false);

        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn patches_options_preserving_keybinds_and_parses_curseforge_manifest() {
        // 1. FPS Optimizer preserves custom keybinds & unknown lines
        let raw_opts = "lang:en_us\nkey_key.jump:key.keyboard.space\nrenderDistance:16\nfov:0.75\n";
        let updates = fps_optimizer::preset_entries("potato").unwrap();
        let patched = fps_optimizer::patch_options_txt(raw_opts, &updates);
        assert!(patched.contains("key_key.jump:key.keyboard.space"));
        assert!(patched.contains("fov:0.75"));
        assert!(patched.contains("renderDistance:6"));
        assert!(patched.contains("particles:2"));

        let low = fps_optimizer::recommend_jvm_flags_for_ram(4.0, 2);
        assert_eq!(low["gcProfile"], "Low-RAM SerialGC");
        let mid = fps_optimizer::recommend_jvm_flags_for_ram(16.0, 8);
        assert_eq!(mid["gcProfile"], "Balanced G1GC");

        // 2. CurseForge manifest.json parser
        let manifest = json!({
            "name": "Better MC",
            "version": "1.2.0",
            "author": "LunaPixel",
            "overrides": "overrides",
            "minecraft": {
                "version": "1.20.1",
                "modLoaders": [{ "id": "forge-47.3.0", "primary": true }]
            },
            "files": [
                { "projectID": 12345, "fileID": 67890, "required": true }
            ]
        });
        let info = curseforge::parse_curseforge_manifest(&manifest).unwrap();
        assert_eq!(info["name"], "Better MC");
        assert_eq!(info["gameVersion"], "1.20.1");
        assert_eq!(info["loader"], "forge");
        assert_eq!(info["filesCount"], 1);
    }

    #[test]
    fn prevents_and_auto_fixes_duplicate_iris_versions() {
        assert_eq!(mods::extract_jar_base_key("iris-fabric-1.12.3+mc26.3.jar"), "iris");
        assert_eq!(mods::extract_jar_base_key("iris-1.7.6+mc1.20.1.jar"), "iris");
        assert_eq!(mods::extract_jar_mc_version("iris-fabric-1.12.3+mc26.3.jar"), Some("26.3".into()));
        assert_eq!(mods::extract_jar_mc_version("iris-1.7.6+mc1.20.1.jar"), Some("1.20.1".into()));

        let base = std::env::temp_dir().join(format!(
            "sculkdock-dup-test-{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let mods_dir = base.join("mods");
        let _ = std::fs::remove_dir_all(&base);
        std::fs::create_dir_all(&mods_dir).unwrap();
        let iris_old = mods_dir.join("iris-1.7.6+mc1.20.1.jar");
        let iris_new = mods_dir.join("iris-fabric-1.12.3+mc26.3.jar");
        std::fs::write(&iris_old, b"old").unwrap();
        std::fs::write(&iris_new, b"new").unwrap();

        // 1. Crash Doctor flags both duplicate (critical) & wrong MC version (1.20.1 != 26.3)
        let report = crash_doctor::doctor_scan_health(
            base.to_string_lossy().to_string(),
            "fabric".into(),
            "26.3".into(),
        );
        assert_eq!(report["status"], "critical");
        let issues = report["issues"].as_array().unwrap();
        assert!(issues.iter().any(|i| i["category"] == "duplicate"));
        assert!(issues.iter().any(|i| i["category"] == "version_mismatch"));
        let dup_issue = issues.iter().find(|i| i["category"] == "duplicate").unwrap();
        assert_eq!(dup_issue["recommendedFix"]["fileName"], "iris-1.7.6+mc1.20.1.jar");

        // 2. Installing/updating newer iris auto-disables the older iris-1.7.6+mc1.20.1.jar
        let disabled = mod_installer::disable_older_duplicates(&mods_dir, &iris_new);
        assert_eq!(disabled, vec!["iris-1.7.6+mc1.20.1.jar".to_string()]);
        assert!(iris_new.exists());
        assert!(!iris_old.exists());
        assert!(mods_dir.join("iris-1.7.6+mc1.20.1.jar.disabled").exists());

        // 3. Toggling the disabled old copy ON auto-disables the newer copy (never 2 active at once!)
        let toggled = mods::mods_toggle(mods_dir.join("iris-1.7.6+mc1.20.1.jar.disabled").to_string_lossy().to_string()).unwrap();
        assert_eq!(toggled["enabled"], true);
        assert!(iris_old.exists());
        assert!(!iris_new.exists());
        assert!(mods_dir.join("iris-fabric-1.12.3+mc26.3.jar.disabled").exists());

        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn tests_microsoft_auth_helpers_and_redaction() {
        assert!(accounts::map_xsts_error(2148916233).contains("Xbox Live profile"));
        assert!(accounts::map_xsts_error(2148916235).contains("region"));
        assert!(accounts::map_xsts_error(2148916238).contains("Child accounts"));

        assert_eq!(
            accounts::map_oauth_poll_response(&json!({ "error": "authorization_pending" })).unwrap(),
            Some("pending".into())
        );
        assert_eq!(
            accounts::map_oauth_poll_response(&json!({ "error": "slow_down" })).unwrap(),
            Some("slow_down".into())
        );
        assert!(accounts::map_oauth_poll_response(&json!({ "error": "expired_token" }))
            .unwrap_err()
            .contains("expired"));
        assert!(accounts::map_oauth_poll_response(&json!({ "error": "access_denied" }))
            .unwrap_err()
            .contains("declined"));

        assert!(accounts::has_minecraft_entitlement(&json!({
            "items": [{ "name": "game_minecraft" }]
        })));
        assert!(!accounts::has_minecraft_entitlement(&json!({ "items": [] })));
        assert!(accounts::is_token_expiring(1000, 950));
        assert!(!accounts::is_token_expiring(2000, 1000));

        let mut leaky = json!({
            "secrets": { "ms_refresh_token": "SECRET" },
            "activeAccountId": "offline_1",
            "accounts": [{
                "id": "offline_1",
                "type": "offline",
                "username": "Player",
                "uuid": "wrong-sha1",
                "accessToken": "SHOULD_VANISH",
                "refreshToken": "SHOULD_VANISH"
            }]
        });
        accounts::redact_account_state(&mut leaky);
        assert!(leaky.get("secrets").is_none());
        let acc = &leaky["accounts"][0];
        assert!(acc.get("accessToken").is_none());
        assert!(acc.get("refreshToken").is_none());
        assert_eq!(acc["uuid"], "a01e3843-e521-3998-958a-f459800e4d11");
    }

    #[test]
    fn diagnoses_luanti_logs_and_validates_crash_doctor_output() {
        let log = "ERROR[Main]: Failed to bind socket (Address already in use)\n\
                   ERROR[Main]: Some mods have unsatisfied dependencies: [mymod]\n\
                   ERROR[Main]: ModError: Lua error in C:\\Users\\TestUser\\world\n\
                   ERROR[Main]: Irrlicht error: OpenGL failed to create window\n\
                   ERROR[Main]: Unknown gameid: broken_game";
        let findings = luanti::analyze_luanti_log_text("server-debug.txt", log);
        assert_eq!(findings.len(), 5);
        let serialized = serde_json::to_string(&findings).unwrap();
        assert!(serialized.contains("Server Port Already in Use"));
        assert!(serialized.contains("Missing Luanti Mod Dependency"));
        assert!(serialized.contains("Lua"));
        assert!(serialized.contains("OpenGL"));
        assert!(serialized.contains("Missing Game Files"));
    }

    #[test]
    fn verifies_persistent_download_queue_recovery_priority_disk_and_range_resume() {
        use download_queue::{
            check_disk_space, download_with_resume, is_allowed_queue_url, load_queue_file,
            part_path_for, save_queue_file, sort_items_by_priority, DownloadQueueManager,
            PersistentDownloadItem, PersistentQueueFile, QueuePriority,
        };
        use sha2::{Digest, Sha256};
        use std::io::{Read, Write};
        use std::sync::atomic::AtomicBool;
        use std::sync::Arc;
        use tokio::sync::Mutex;

        // 1. URL trust checks
        assert!(is_allowed_queue_url("https://cdn.modrinth.com/data/a.jar", false));
        assert!(is_allowed_queue_url("https://content.luanti.org/packages/a/b/releases/1/download/", false));
        assert!(!is_allowed_queue_url("http://evil.example.com/a.exe", false));
        assert!(is_allowed_queue_url("http://127.0.0.1:9999/test.bin", true));

        // 2. Disk-space validation rejects impossibly huge request
        let base = std::env::temp_dir().join(format!(
            "sculkdock-queue-test-{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let _ = std::fs::remove_dir_all(&base);
        std::fs::create_dir_all(&base).unwrap();
        assert!(check_disk_space(&base, 1024 * 1024).is_ok());
        assert!(check_disk_space(&base, u64::MAX / 2).is_err());

        // 3. Persistence, priority sort & cross-restart recovery
        let store_path = base.join("download-queue.json");
        let dest = base.join("payload.bin");
        let part = part_path_for(&dest);
        let payload = b"0123456789ABCDEF-SCULKDOCK-RESUME-PAYLOAD-OK!";
        let expected_sha = hex::encode(Sha256::digest(payload));
        std::fs::write(&part, &payload[..16]).unwrap(); // simulate 16 bytes written before crash

        let mut qf = PersistentQueueFile {
            bandwidth_limit_kbps: 0,
            items: vec![
                PersistentDownloadItem {
                    id: "low-item".into(),
                    label: "Low".into(),
                    game_name: "Luanti".into(),
                    url: "https://content.luanti.org/x".into(),
                    dest_path: base.join("low.bin").to_string_lossy().to_string(),
                    expected_sha256: None,
                    priority: QueuePriority::Low,
                    status: "queued".into(),
                    bytes_downloaded: 0,
                    total_bytes: None,
                    speed_bps: 0,
                    error: None,
                    created_at: "2026-12-25T00:00:01Z".into(),
                    updated_at: "2026-12-25T00:00:01Z".into(),
                },
                PersistentDownloadItem {
                    id: "resume-item".into(),
                    label: "High".into(),
                    game_name: "Luanti".into(),
                    url: "http://127.0.0.1:0/placeholder".into(),
                    dest_path: dest.to_string_lossy().to_string(),
                    expected_sha256: Some(expected_sha.clone()),
                    priority: QueuePriority::High,
                    status: "downloading".into(),
                    bytes_downloaded: 4,
                    total_bytes: Some(payload.len() as u64),
                    speed_bps: 1024,
                    error: None,
                    created_at: "2026-12-25T00:00:02Z".into(),
                    updated_at: "2026-12-25T00:00:02Z".into(),
                },
            ],
        };
        sort_items_by_priority(&mut qf.items);
        assert_eq!(qf.items[0].id, "resume-item");
        save_queue_file(&store_path, &qf).unwrap();

        let mut reloaded = load_queue_file(&store_path);
        let recovered = DownloadQueueManager::recover_interrupted(&mut reloaded);
        assert_eq!(recovered, 1);
        let rec_item = reloaded.items.iter().find(|i| i.id == "resume-item").unwrap();
        assert_eq!(rec_item.status, "paused");
        assert_eq!(rec_item.bytes_downloaded, 16);

        // 4. Real local HTTP Range-resume + SHA-256 verification test
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        let payload_vec = payload.to_vec();
        let server = std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let mut req_buf = [0u8; 1024];
            let n = stream.read(&mut req_buf).unwrap();
            let req = String::from_utf8_lossy(&req_buf[..n]);
            let offset = req
                .lines()
                .find(|l| l.to_lowercase().starts_with("range: bytes="))
                .and_then(|l| l.split('=').nth(1))
                .and_then(|r| r.split('-').next())
                .and_then(|s| s.trim().parse::<usize>().ok())
                .unwrap_or(0);
            let slice = &payload_vec[offset..];
            let header = if offset > 0 {
                format!(
                    "HTTP/1.1 206 Partial Content\r\nContent-Range: bytes {}-{}/{}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                    offset,
                    payload_vec.len() - 1,
                    payload_vec.len(),
                    slice.len()
                )
            } else {
                format!(
                    "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                    slice.len()
                )
            };
            stream.write_all(header.as_bytes()).unwrap();
            stream.write_all(slice).unwrap();
        });

        if let Some(it) = reloaded.items.iter_mut().find(|i| i.id == "resume-item") {
            it.url = format!("http://127.0.0.1:{}/payload.bin", port);
        }
        save_queue_file(&store_path, &reloaded).unwrap();
        let rt = tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .unwrap();
        let state_arc = Arc::new(Mutex::new(reloaded));
        let done = rt
            .block_on(download_with_resume(
                "resume-item".into(),
                state_arc,
                store_path,
                Arc::new(AtomicBool::new(false)),
                None,
                true,
            ))
            .unwrap();
        server.join().unwrap();
        assert_eq!(done.status, "completed");
        assert_eq!(std::fs::read(&dest).unwrap(), payload);

        let _ = std::fs::remove_dir_all(&base);
    }
}
