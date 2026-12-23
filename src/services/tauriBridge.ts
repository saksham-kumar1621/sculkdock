import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { initializeBrowserFallback } from './browserFallback';
import type {
  AccountsState,
  AppMemoryStats,
  AppSettings,
  CoopTunnelProvider,
  CoopTunnelState,
  DetectedExternalLauncher,
  DownloadItem,
  HealthScanReport,
  LaunchGameRequest,
  LauncherProgressState,
  LocalServerStartResult,
  LocalServerState,
  LocalServerWorldConfig,
  MinecraftInstance,
  ModLoader,
  ModVersion,
  SystemHardwareProfile,
} from '../types';

function isTauriRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean((window as any).__TAURI_INTERNALS__ || (window as any).__TAURI__)
  );
}

/**
 * Connects the existing React UI (`window.api`) directly to the native Rust (Tauri v2) backend
 * when running inside the ultra-low-RAM Rust desktop shell.
 */
export function initializeTauriBridge(): boolean {
  if (!isTauriRuntime()) return false;

  // Seed web/Modrinth HTTP API helpers from browserFallback first
  initializeBrowserFallback();
  const baseApi: any = (window as any).api || {};

  (window as any).api = {
    ...baseApi,
    instances: {
      ...baseApi.instances,
      getAll: (): Promise<MinecraftInstance[]> => invoke('instances_get_all'),
      scan: (): Promise<MinecraftInstance[]> => invoke('instances_scan'),
      selectFolder: (): Promise<string | null> => invoke('instances_select_folder'),
      analyzeFolder: (folderPath: string): Promise<MinecraftInstance | null> =>
        invoke('instances_analyze_folder', { folderPath }),
    },
    settings: {
      ...baseApi.settings,
      get: (): Promise<AppSettings> => invoke('settings_get'),
      save: (patch: Partial<AppSettings>): Promise<AppSettings> =>
        invoke('settings_save', { patch }),
    },
    mods: {
      ...baseApi.mods,
      getInstalled: (modsDir: string) => invoke('mods_get_installed', { modsDir }),
      toggle: (filePath: string) => invoke('mods_toggle', { filePath }),
      uninstall: (filePath: string) => invoke('mods_uninstall', { filePath }),
      openFolder: (modsDir: string) => invoke('mods_open_folder', { modsDir }),
    },
    installer: {
      ...baseApi.installer,
      installMod: (
        version: ModVersion,
        modId: string,
        modName: string,
        targetModsDir: string,
        targetLoader: string,
        targetGameVersion: string,
        autoDependencies: boolean
      ) =>
        invoke('installer_install_mod', {
          version,
          modId,
          modName,
          targetModsDir,
          targetLoader,
          targetGameVersion,
          autoDependencies,
        }),
      onDownloadProgress: (callback: (item: DownloadItem) => void) => {
        let active = true;
        let unlistenFn: (() => void) | null = null;
        listen<DownloadItem>('download:progress', (event) => {
          if (active) callback(event.payload);
        }).then((fn) => {
          if (active) unlistenFn = fn;
          else fn();
        });
        return () => {
          active = false;
          if (unlistenFn) unlistenFn();
        };
      },
    },
    content: {
      ...baseApi.content,
      getShaderStatus: (rootPath: string) => invoke('content_get_shader_status', { rootPath }),
      getInstalledPacks: (rootPath: string, contentType: 'shader' | 'resourcepack') =>
        invoke('content_get_installed_packs', { rootPath, contentType }),
      togglePack: (rootPath: string, filePath: string) =>
        invoke('content_toggle_pack', { rootPath, filePath }),
      setActiveShader: (rootPath: string, shaderFileName: string | null) =>
        invoke('content_set_active_shader', { rootPath, shaderFileName }),
      reorderResourcePacks: (rootPath: string, orderedFilenames: string[]) =>
        invoke('content_reorder_resource_packs', { rootPath, orderedFilenames }),
      deletePack: (rootPath: string, filePath: string) =>
        invoke('content_delete_pack', { rootPath, filePath }),
      installPack: (
        version: ModVersion,
        projectId: string,
        projectTitle: string,
        rootPath: string,
        contentType: 'shader' | 'resourcepack'
      ): Promise<string> =>
        invoke('content_install_pack', {
          version,
          projectId,
          projectTitle,
          rootPath,
          contentType,
        }),
    },
    profiles: {
      ...baseApi.profiles,
      getState: (rootPath: string, loader?: ModLoader, gameVersion?: string) =>
        invoke('profiles_get_state', {
          rootPath,
          loader: loader || null,
          gameVersion: gameVersion || null,
        }),
      create: (
        rootPath: string,
        name: string,
        loader: ModLoader,
        gameVersion: string,
        cloneActiveMods: boolean
      ) =>
        invoke('profiles_create', {
          rootPath,
          name,
          loader,
          gameVersion,
          cloneActiveMods,
        }),
      switchProfile: (rootPath: string, profileId: string, maxSnapshots?: number) =>
        invoke('profiles_switch', {
          rootPath,
          profileId,
          maxSnapshots: maxSnapshots || null,
        }),
      deleteProfile: (rootPath: string, profileId: string) =>
        invoke('profiles_delete', { rootPath, profileId }),
      createSnapshot: (
        rootPath: string,
        label: string,
        reason?: string,
        maxSnapshots?: number
      ) =>
        invoke('profiles_create_snapshot', {
          rootPath,
          label,
          reason: reason || null,
          maxSnapshots: maxSnapshots || null,
        }),
      restoreSnapshot: (rootPath: string, snapshotId: string) =>
        invoke('profiles_restore_snapshot', { rootPath, snapshotId }),
      deleteSnapshot: (rootPath: string, snapshotId: string) =>
        invoke('profiles_delete_snapshot', { rootPath, snapshotId }),
      pruneSnapshots: (rootPath: string, keepCount?: number) =>
        invoke('profiles_prune_snapshots', { rootPath, keepCount: keepCount || null }),
    },
    runtime: {
      ...baseApi.runtime,
      getEnvironmentStatus: (rootPath: string, activeGameVersion: string) =>
        invoke('runtime_get_environment_status', { rootPath, activeGameVersion }),
      bindJava: (rootPath: string, javaExePath: string) =>
        invoke('runtime_bind_java', { rootPath, javaExePath }),
      getLoaderVersions: (loader: string, gameVersion: string) =>
        invoke('runtime_get_loader_versions', { loader, gameVersion }),
      installLoader: (options: any) => invoke('runtime_install_loader', { options }),
    },
    skins: {
      ...baseApi.skins,
      getAppliedStatus: (rootPath: string) => invoke('skins_get_applied_status', { rootPath }),
      removeAppliedPack: (rootPath: string) => invoke('skins_remove_applied_pack', { rootPath }),
      fetchTexture: (textureUrl: string): Promise<string> =>
        invoke('skins_fetch_texture', { textureUrl }),
      lookupUsername: (username: string) => invoke('skins_lookup_username', { username }),
      importLocal: () => invoke('skins_import_local'),
      savePng: (dataUrl: string, suggestedName: string) =>
        invoke('skins_save_png', { dataUrl, suggestedName }),
      applyResourcePack: (
        rootPath: string,
        dataUrl: string,
        skinName: string,
        variant: string
      ) =>
        invoke('skins_apply_resource_pack', {
          rootPath,
          dataUrl,
          skinName,
          variant,
        }),
    },
    doctor: {
      ...baseApi.doctor,
      scanHealth: (
        rootPath: string,
        loader: ModLoader,
        gameVersion: string
      ): Promise<HealthScanReport> =>
        invoke('doctor_scan_health', { rootPath, loader, gameVersion }),
      applyFix: (rootPath: string, action: any, loader: ModLoader, gameVersion: string) =>
        invoke('doctor_apply_fix', { rootPath, action, loader, gameVersion }),
    },
    appUpdate: {
      ...baseApi.appUpdate,
      getCurrentVersion: (): Promise<string> => invoke('app_update_get_current_version'),
      check: () => invoke('app_update_check'),
    },
    friends: {
      ...baseApi.friends,
      getState: () => invoke('friends_get_state'),
      updateProfile: (updates: { displayName?: string; sharePresence?: boolean }) =>
        invoke('friends_update_profile', {
          displayName: updates.displayName || null,
          sharePresence: typeof updates.sharePresence === 'boolean' ? updates.sharePresence : null,
        }),
      configureRelay: (relayUrl: string) => invoke('friends_configure_relay', { relayUrl }),
      removeFriend: (friendCode: string, alsoBlock = false) =>
        invoke('friends_remove_friend', { friendCode, alsoBlock }),
      exportMyCard: (liveBundle?: any) =>
        invoke('friends_export_my_card', { liveBundle: liveBundle || null }),
      pingFriend: (friendCode: string) => invoke('friends_ping_friend', { friendCode }),
      addFromInput: (rawInput: string) => invoke('friends_add_from_input', { rawInput }),
      syncRelay: () => invoke('friends_sync_relay'),
    },
    modpacks: {
      ...baseApi.modpacks,
      exportShareCode: (
        rootPath: string,
        options: any,
        loader: string,
        gameVersion: string
      ) => invoke('modpacks_export_share_code', { rootPath, options, loader, gameVersion }),
      exportMrpackDialog: (
        rootPath: string,
        options: any,
        loader: string,
        gameVersion: string
      ) => invoke('modpacks_export_mrpack_dialog', { rootPath, options, loader, gameVersion }),
      inspectShareCode: (shareCode: string) =>
        invoke('modpacks_inspect_share_code', { shareCode }),
      inspectMrpackPath: (filePath: string) =>
        invoke('modpacks_inspect_mrpack_path', { filePath }),
      pickAndInspectMrpack: () => invoke('modpacks_pick_and_inspect_mrpack'),
      installFromSource: (
        sourceKeyOrPath: string,
        rootPath: string,
        installOptions: any
      ) =>
        invoke('modpacks_install_from_source', {
          sourceKeyOrPath,
          rootPath,
          installOptions,
        }),
    },
    accounts: {
      ...baseApi.accounts,
      getState: (): Promise<AccountsState> => invoke('accounts_get_state'),
      addOffline: (username: string): Promise<AccountsState> =>
        invoke('accounts_add_offline', { username }),
      setQuickOffline: (username: string): Promise<AccountsState> =>
        invoke('accounts_add_offline', { username }),
      select: (accountId: string): Promise<AccountsState> =>
        invoke('accounts_select', { accountId }),
      remove: (accountId: string): Promise<AccountsState> =>
        invoke('accounts_remove', { accountId }),
    },
    hardware: {
      ...baseApi.hardware,
      getProfile: (): Promise<SystemHardwareProfile> => invoke('hardware_get_profile'),
    },
    externalLauncher: {
      ...baseApi.externalLauncher,
      detect: (): Promise<DetectedExternalLauncher[]> => invoke('external_launcher_detect'),
      pickExe: async (): Promise<DetectedExternalLauncher | null> => {
        const picked = await invoke<DetectedExternalLauncher | null>('external_launcher_pick_exe');
        if (picked) {
          await invoke('settings_save', { patch: { customLauncherExePath: picked.exePath } }).catch(() => {});
        }
        return picked;
      },
      launch: (exePath: string) => invoke('external_launcher_launch', { exePath }),
    },
    launcher: {
      ...baseApi.launcher,
      getVersions: (rootPath: string) => invoke('launcher_get_versions', { rootPath }),
      getProgress: (): Promise<LauncherProgressState> => invoke('launcher_get_progress'),
      getLogs: (): Promise<string[]> => invoke('launcher_get_logs'),
      clearLogs: (): Promise<void> => invoke('launcher_clear_logs'),
      launch: (request: LaunchGameRequest): Promise<LauncherProgressState> =>
        invoke('launcher_launch', { request }),
      stop: (): Promise<LauncherProgressState> => invoke('launcher_stop'),
      onProgressChange: (callback: (state: LauncherProgressState) => void) => {
        let active = true;
        let unlistenFn: (() => void) | null = null;
        listen<LauncherProgressState>('launcher:progress', (event) => {
          if (active) callback(event.payload);
        }).then((fn) => {
          if (active) unlistenFn = fn;
          else fn();
        });
        return () => {
          active = false;
          if (unlistenFn) unlistenFn();
        };
      },
      onConsoleLog: (callback: (line: string) => void) => {
        let active = true;
        let unlistenFn: (() => void) | null = null;
        listen<string>('launcher:log', (event) => {
          if (active) callback(event.payload);
        }).then((fn) => {
          if (active) unlistenFn = fn;
          else fn();
        });
        return () => {
          active = false;
          if (unlistenFn) unlistenFn();
        };
      },
    },
    system: {
      ...baseApi.system,
      openExternal: (url: string): Promise<void> => invoke('system_open_external', { url }),
      getMemoryStats: (): Promise<AppMemoryStats> => invoke('system_get_memory_stats'),
      trimMemory: (): Promise<AppMemoryStats> => invoke('system_trim_memory'),
      openLandingPage: (): Promise<string> => invoke('system_open_landing_page'),
    },
    coop: {
      ...baseApi.coop,
      getToolsStatus: () => invoke('coop_get_tools_status'),
      detectLanPorts: (instanceRoot?: string) =>
        invoke('coop_detect_lan_ports', { instanceRoot: instanceRoot || null }),
      pingServer: (host: string, port = 25565) => invoke('coop_ping_server', { host, port }),
      getTunnelState: (): Promise<CoopTunnelState> => invoke('coop_get_tunnel_state'),
      startTunnel: (
        provider: CoopTunnelProvider,
        localPort: number,
        pinggyToken?: string
      ): Promise<CoopTunnelState> =>
        invoke('coop_start_tunnel', {
          provider,
          localPort,
          pinggyToken: pinggyToken || null,
        }),
      stopTunnel: (): Promise<CoopTunnelState> => invoke('coop_stop_tunnel'),
      onTunnelStateChange: (callback: (state: CoopTunnelState) => void) => {
        let active = true;
        let unlistenFn: (() => void) | null = null;
        listen<CoopTunnelState>('coop:state', (event) => {
          if (active) callback(event.payload);
        }).then((fn) => {
          if (active) unlistenFn = fn;
          else fn();
        });
        return () => {
          active = false;
          if (unlistenFn) unlistenFn();
        };
      },
    },
    localServer: {
      getVersions: (): Promise<string[]> => invoke('local_server_get_versions'),
      listWorlds: (): Promise<LocalServerWorldConfig[]> => invoke('local_server_list_worlds'),
      saveWorld: (config: LocalServerWorldConfig): Promise<LocalServerWorldConfig> =>
        invoke('local_server_save_world', { config }),
      deleteWorld: (worldId: string): Promise<boolean> =>
        invoke('local_server_delete_world', { worldId }),
      pickDatapacks: (): Promise<string[]> => invoke('local_server_pick_datapacks'),
      openWorldFolder: (worldId: string): Promise<boolean> =>
        invoke('local_server_open_world_folder', { worldId }),
      getState: (): Promise<LocalServerState> => invoke('local_server_get_state'),
      startWorld: async (config: LocalServerWorldConfig): Promise<LocalServerStartResult> => {
        const res = await invoke<LocalServerStartResult>('local_server_start_world', { config });
        if (config.autoStartTunnel && res?.serverState) {
          try {
            const tunnelState = await invoke<CoopTunnelState>('coop_start_tunnel', {
              provider: config.tunnelProvider || 'pinggy',
              localPort: config.port,
              pinggyToken: null,
            });
            return { ...res, tunnelState };
          } catch {
            // Keep server running even if tunnel fails
          }
        }
        return res;
      },
      stopServer: async (): Promise<LocalServerState> => {
        await invoke('coop_stop_tunnel').catch(() => {});
        return invoke('local_server_stop');
      },
      sendCommand: (cmd: string): Promise<boolean> => invoke('local_server_send_command', { cmd }),
      onStateChange: (callback: (state: LocalServerState) => void) => {
        let active = true;
        let unlistenFn: (() => void) | null = null;
        listen<LocalServerState>('localServer:state', (event) => {
          if (active) callback(event.payload);
        }).then((fn) => {
          if (active) unlistenFn = fn;
          else fn();
        });
        return () => {
          active = false;
          if (unlistenFn) unlistenFn();
        };
      },
    },
    windowControls: {
      isElectron: true,
      minimize: (): Promise<void> => invoke('window_minimize'),
      toggleMaximize: (): Promise<boolean> => invoke('window_toggle_maximize'),
      close: (): Promise<void> => invoke('window_close'),
      isMaximized: (): Promise<boolean> => invoke('window_is_maximized'),
      onMaximizedChange: () => () => {},
    },
  };

  console.info('SculkDock: Native Rust (Tauri v2 Phase 4) engine active.');
  return true;
}
