import { contextBridge, ipcRenderer } from 'electron';
import {
  MinecraftInstance,
  AppSettings,
  ModSearchFilter,
  ModSearchResult,
  ModVersion,
  InstalledMod,
  DownloadItem,
  ModLoader,
  HealthScanReport,
  CompatibilityCheckResult,
  ConflictFixAction,
  VaultProfileState,
  VaultSnapshot,
  InstalledPackItem,
  ShaderConfigStatus,
  MrpackPreview,
  MrpackExportOptions,
  MrpackInstallOptions,
  MrpackInstallResult,
  RuntimeEnvironmentStatus,
  LoaderVersionOption,
  LoaderInstallOptions,
  LoaderInstallResult,
  JavaInstallResult,
  MigrationPlanPreview,
  MigrationExecuteOptions,
  MigrationExecuteResult,
  SystemHardwareProfile,
  ModpackPlaystyle,
  ModpackAdvisorResult,
  SkinEntry,
  SkinModelVariant,
  SkinTexturePayload,
  SkinApplyResult,
  AppUpdateInfo,
  CoopTunnelProvider,
  CoopTunnelState,
  LanPortCandidate,
  MinecraftServerPing,
  CoopSystemToolsStatus,
  LocalServerWorldConfig,
  LocalServerState,
  LocalServerStartResult,
  AccountsState,
  LaunchableVersionEntry,
  LauncherProgressState,
  LaunchGameRequest,
  FriendsState,
  FriendPresenceHeartbeat,
  DetectedExternalLauncher,
  AppMemoryStats,
} from '../src/types';

const api = {
  instances: {
    getAll: (): Promise<MinecraftInstance[]> => ipcRenderer.invoke('instances:getAll'),
    scan: (): Promise<MinecraftInstance[]> => ipcRenderer.invoke('instances:scan'),
    selectFolder: (): Promise<string | null> => ipcRenderer.invoke('instances:selectFolder'),
    analyzeFolder: (folderPath: string): Promise<MinecraftInstance | null> =>
      ipcRenderer.invoke('instances:analyzeFolder', folderPath),
  },
  settings: {
    get: (): Promise<AppSettings> => ipcRenderer.invoke('settings:get'),
    save: (settings: Partial<AppSettings>): Promise<AppSettings> =>
      ipcRenderer.invoke('settings:save', settings),
  },
  modrinth: {
    search: (filter: ModSearchFilter): Promise<{ hits: ModSearchResult[]; total_hits: number }> =>
      ipcRenderer.invoke('modrinth:search', filter),
    getProject: (slugOrId: string): Promise<any> =>
      ipcRenderer.invoke('modrinth:getProject', slugOrId),
    getVersions: (
      projectId: string,
      loaders?: string[],
      gameVersions?: string[]
    ): Promise<ModVersion[]> =>
      ipcRenderer.invoke('modrinth:getVersions', projectId, loaders, gameVersions),
    getVersion: (versionId: string): Promise<ModVersion> =>
      ipcRenderer.invoke('modrinth:getVersion', versionId),
    resolveDependencies: (
      version: ModVersion,
      loader: string,
      gameVersion: string
    ): Promise<any[]> =>
      ipcRenderer.invoke('modrinth:resolveDependencies', version, loader, gameVersion),
  },
  mods: {
    getInstalled: (modsDir: string): Promise<InstalledMod[]> =>
      ipcRenderer.invoke('mods:getInstalled', modsDir),
    toggle: (filePath: string): Promise<InstalledMod> =>
      ipcRenderer.invoke('mods:toggle', filePath),
    uninstall: (filePath: string): Promise<boolean> =>
      ipcRenderer.invoke('mods:uninstall', filePath),
    openFolder: (modsDir: string): Promise<void> =>
      ipcRenderer.invoke('mods:openFolder', modsDir),
  },
  installer: {
    installMod: (
      version: ModVersion,
      modId: string,
      modName: string,
      targetModsDir: string,
      targetLoader: string,
      targetGameVersion: string,
      autoDependencies: boolean
    ): Promise<{ installedFiles: string[]; dependenciesInstalled: number }> =>
      ipcRenderer.invoke(
        'installer:installMod',
        version,
        modId,
        modName,
        targetModsDir,
        targetLoader,
        targetGameVersion,
        autoDependencies
      ),
    cancelDownload: (downloadId: string): Promise<void> =>
      ipcRenderer.invoke('installer:cancelDownload', downloadId),
    onDownloadProgress: (callback: (item: DownloadItem) => void) => {
      const handler = (_event: any, item: DownloadItem) => callback(item);
      ipcRenderer.on('download:progress', handler);
      return () => {
        ipcRenderer.removeListener('download:progress', handler);
      };
    },
  },
  doctor: {
    scanHealth: (
      rootPath: string,
      loader: ModLoader,
      gameVersion: string,
      installedMods?: InstalledMod[]
    ): Promise<HealthScanReport> =>
      ipcRenderer.invoke('doctor:scanHealth', rootPath, loader, gameVersion, installedMods),
    checkCompatibility: (
      version: ModVersion,
      modId: string,
      modTitle: string,
      targetModsDir: string,
      loader: ModLoader,
      gameVersion: string
    ): Promise<CompatibilityCheckResult> =>
      ipcRenderer.invoke(
        'doctor:checkCompatibility',
        version,
        modId,
        modTitle,
        targetModsDir,
        loader,
        gameVersion
      ),
    applyFix: (
      rootPath: string,
      action: ConflictFixAction,
      loader: ModLoader,
      gameVersion: string
    ): Promise<{ applied: boolean; snapshotId: string }> =>
      ipcRenderer.invoke('doctor:applyFix', rootPath, action, loader, gameVersion),
    bisectGetState: (_rootPath: string): Promise<any | null> => Promise.resolve(null),
    bisectStart: (_rootPath: string): Promise<any> =>
      Promise.reject(new Error('Mod Bisector requires the Rust desktop engine.')),
    bisectAnswer: (_rootPath: string, _crashed: boolean): Promise<any> =>
      Promise.reject(new Error('Mod Bisector requires the Rust desktop engine.')),
    bisectCancel: (_rootPath: string): Promise<boolean> => Promise.resolve(false),
  },
  profiles: {
    getState: (
      rootPath: string,
      loader?: ModLoader,
      gameVersion?: string
    ): Promise<VaultProfileState> =>
      ipcRenderer.invoke('profiles:getState', rootPath, loader, gameVersion),
    create: (
      rootPath: string,
      name: string,
      loader: ModLoader,
      gameVersion: string,
      cloneActiveMods: boolean
    ): Promise<VaultProfileState> =>
      ipcRenderer.invoke('profiles:create', rootPath, name, loader, gameVersion, cloneActiveMods),
    switchProfile: (
      rootPath: string,
      profileId: string,
      maxSnapshots?: number
    ): Promise<{ state: VaultProfileState; warnings: string[] }> =>
      ipcRenderer.invoke('profiles:switch', rootPath, profileId, maxSnapshots),
    deleteProfile: (rootPath: string, profileId: string): Promise<VaultProfileState> =>
      ipcRenderer.invoke('profiles:delete', rootPath, profileId),
    createSnapshot: (
      rootPath: string,
      label: string,
      reason?: VaultSnapshot['reason'],
      maxSnapshots?: number
    ): Promise<VaultSnapshot> =>
      ipcRenderer.invoke('profiles:createSnapshot', rootPath, label, reason, maxSnapshots),
    restoreSnapshot: (rootPath: string, snapshotId: string): Promise<VaultProfileState> =>
      ipcRenderer.invoke('profiles:restoreSnapshot', rootPath, snapshotId),
    deleteSnapshot: (rootPath: string, snapshotId: string): Promise<VaultProfileState> =>
      ipcRenderer.invoke('profiles:deleteSnapshot', rootPath, snapshotId),
    pruneSnapshots: (rootPath: string, keepCount?: number): Promise<VaultProfileState> =>
      ipcRenderer.invoke('profiles:pruneSnapshots', rootPath, keepCount),
  },
  worlds: {
    list: (
      _rootPath: string
    ): Promise<
      Array<{ id: string; name: string; source: 'instance' | 'local-server'; path: string; sizeBytes: number; backupCount: number }>
    > => Promise.resolve([]),
    listBackups: (
      _rootPath: string
    ): Promise<
      Array<{ id: string; worldName: string; source: string; label: string; reason: string; createdAt: string; sizeBytes: number; archivePath: string; worldPath: string }>
    > => Promise.resolve([]),
    backup: (
      _rootPath: string,
      _worldId: string,
      _source: 'instance' | 'local-server',
      _label?: string,
      _reason?: string,
      _maxBackups?: number
    ): Promise<any> => Promise.reject(new Error('World backups require the SculkDock desktop app.')),
    restore: (_rootPath: string, _backupId: string): Promise<any> =>
      Promise.reject(new Error('World restore requires the SculkDock desktop app.')),
    deleteBackup: (_rootPath: string, _backupId: string): Promise<boolean> => Promise.resolve(false),
  },
  fpsOptimizer: {
    getStatus: (_rootPath: string): Promise<any> =>
      Promise.resolve({ hasOptionsTxt: false, hasBackup: false, currentSettings: {}, jvmRecommendation: null }),
    applyPreset: (
      _rootPath: string,
      _preset: 'potato' | 'balanced' | 'pvp' | 'quality'
    ): Promise<any> => Promise.reject(new Error('FPS Optimizer requires the Rust desktop engine.')),
    restoreOptions: (_rootPath: string): Promise<any> =>
      Promise.reject(new Error('FPS Optimizer restore requires the Rust desktop engine.')),
  },
  curseforge: {
    inspectZip: (_filePath: string): Promise<any> =>
      Promise.reject(new Error('CurseForge .zip import requires the Rust desktop engine.')),
    pickAndInspectZip: (): Promise<any | null> =>
      Promise.reject(new Error('CurseForge .zip import requires the Rust desktop engine.')),
    installZip: (_filePath: string, _rootPath: string, _apiKey?: string): Promise<any> =>
      Promise.reject(new Error('CurseForge .zip install requires the Rust desktop engine.')),
  },
  content: {
    getShaderStatus: (rootPath: string): Promise<ShaderConfigStatus> =>
      ipcRenderer.invoke('content:getShaderStatus', rootPath),
    getInstalledPacks: (
      rootPath: string,
      contentType: 'shader' | 'resourcepack'
    ): Promise<InstalledPackItem[]> =>
      ipcRenderer.invoke('content:getInstalledPacks', rootPath, contentType),
    installPack: (
      version: ModVersion,
      projectId: string,
      projectTitle: string,
      rootPath: string,
      contentType: 'shader' | 'resourcepack'
    ): Promise<string> =>
      ipcRenderer.invoke('content:installPack', version, projectId, projectTitle, rootPath, contentType),
    togglePack: (rootPath: string, filePath: string): Promise<boolean> =>
      ipcRenderer.invoke('content:togglePack', rootPath, filePath),
    setActiveShader: (rootPath: string, shaderFileName: string | null): Promise<ShaderConfigStatus> =>
      ipcRenderer.invoke('content:setActiveShader', rootPath, shaderFileName),
    reorderResourcePacks: (rootPath: string, orderedFilenames: string[]): Promise<string[]> =>
      ipcRenderer.invoke('content:reorderResourcePacks', rootPath, orderedFilenames),
    deletePack: (rootPath: string, filePath: string): Promise<boolean> =>
      ipcRenderer.invoke('content:deletePack', rootPath, filePath),
  },
  modpacks: {
    exportMrpackDialog: (
      rootPath: string,
      options: MrpackExportOptions,
      loader: ModLoader,
      gameVersion: string
    ): Promise<{ outputPath: string; fileCount: number; overridesCount: number; skippedUnindexed: string[] } | null> =>
      ipcRenderer.invoke('modpacks:exportMrpackDialog', rootPath, options, loader, gameVersion),
    exportShareCode: (
      rootPath: string,
      options: MrpackExportOptions,
      loader: ModLoader,
      gameVersion: string
    ): Promise<{ shareCode: string; fileCount: number; skippedUnindexed: string[] }> =>
      ipcRenderer.invoke('modpacks:exportShareCode', rootPath, options, loader, gameVersion),
    pickAndInspectMrpack: (
      rootPath: string,
      loader: ModLoader,
      gameVersion: string
    ): Promise<(MrpackPreview & { resolvedFilePath: string }) | null> =>
      ipcRenderer.invoke('modpacks:pickAndInspectMrpack', rootPath, loader, gameVersion),
    inspectMrpackPath: (
      filePath: string,
      rootPath: string,
      loader: ModLoader,
      gameVersion: string
    ): Promise<MrpackPreview> =>
      ipcRenderer.invoke('modpacks:inspectMrpackPath', filePath, rootPath, loader, gameVersion),
    inspectShareCode: (
      shareCode: string,
      rootPath: string,
      loader: ModLoader,
      gameVersion: string
    ): Promise<MrpackPreview> =>
      ipcRenderer.invoke('modpacks:inspectShareCode', shareCode, rootPath, loader, gameVersion),
    inspectModrinthVersion: (
      version: ModVersion,
      rootPath: string,
      loader: ModLoader,
      gameVersion: string
    ): Promise<MrpackPreview & { resolvedFilePath: string }> =>
      ipcRenderer.invoke('modpacks:inspectModrinthVersion', version, rootPath, loader, gameVersion),
    installFromSource: (
      sourceKeyOrPath: string,
      rootPath: string,
      installOptions: MrpackInstallOptions,
      loader: ModLoader,
      gameVersion: string
    ): Promise<MrpackInstallResult> =>
      ipcRenderer.invoke(
        'modpacks:installFromSource',
        sourceKeyOrPath,
        rootPath,
        installOptions,
        loader,
        gameVersion
      ),
  },
  runtime: {
    getEnvironmentStatus: (
      rootPath: string,
      activeGameVersion: string
    ): Promise<RuntimeEnvironmentStatus> =>
      ipcRenderer.invoke('runtime:getEnvironmentStatus', rootPath, activeGameVersion),
    bindJava: (rootPath: string, javaExePath: string): Promise<string[]> =>
      ipcRenderer.invoke('runtime:bindJava', rootPath, javaExePath),
    installPortableJava: (
      rootPath: string,
      majorVersion: 8 | 17 | 21,
      bindToInstance = true
    ): Promise<JavaInstallResult> =>
      ipcRenderer.invoke('runtime:installPortableJava', rootPath, majorVersion, bindToInstance),
    getLoaderVersions: (
      loader: Exclude<ModLoader, 'all'>,
      gameVersion: string
    ): Promise<LoaderVersionOption[]> =>
      ipcRenderer.invoke('runtime:getLoaderVersions', loader, gameVersion),
    installLoader: (options: LoaderInstallOptions): Promise<LoaderInstallResult> =>
      ipcRenderer.invoke('runtime:installLoader', options),
  },
  updater: {
    plan: (
      rootPath: string,
      sourceLoader: ModLoader,
      sourceVersion: string,
      targetLoader: Exclude<ModLoader, 'all'>,
      targetVersion: string,
      installedMods?: InstalledMod[]
    ): Promise<MigrationPlanPreview> =>
      ipcRenderer.invoke(
        'updater:plan',
        rootPath,
        sourceLoader,
        sourceVersion,
        targetLoader,
        targetVersion,
        installedMods
      ),
    execute: (
      options: MigrationExecuteOptions,
      sourceLoader: ModLoader,
      sourceVersion: string
    ): Promise<MigrationExecuteResult> =>
      ipcRenderer.invoke('updater:execute', options, sourceLoader, sourceVersion),
  },
  hardware: {
    getProfile: (forceRefresh = false): Promise<SystemHardwareProfile> =>
      ipcRenderer.invoke('hardware:getProfile', forceRefresh),
    getModpackRecommendations: (
      loader: ModLoader,
      gameVersion: string,
      playstyle?: ModpackPlaystyle,
      forceRefreshHardware = false
    ): Promise<ModpackAdvisorResult> =>
      ipcRenderer.invoke(
        'hardware:getModpackRecommendations',
        loader,
        gameVersion,
        playstyle,
        forceRefreshHardware
      ),
  },
  system: {
    openExternal: (url: string): Promise<void> => ipcRenderer.invoke('system:openExternal', url),
    openLandingPage: (): Promise<string> => ipcRenderer.invoke('system:openLandingPage'),
    getMemoryStats: (): Promise<AppMemoryStats> => ipcRenderer.invoke('system:getMemoryStats'),
    trimMemory: (): Promise<AppMemoryStats> => ipcRenderer.invoke('system:trimMemory'),
  },
  skins: {
    fetchTexture: (textureUrl: string): Promise<string> =>
      ipcRenderer.invoke('skins:fetchTexture', textureUrl),
    lookupUsername: (username: string): Promise<SkinTexturePayload> =>
      ipcRenderer.invoke('skins:lookupUsername', username),
    getCommunity: (page = 1): Promise<SkinEntry[]> =>
      ipcRenderer.invoke('skins:getCommunity', page),
    importLocal: (): Promise<SkinTexturePayload | null> =>
      ipcRenderer.invoke('skins:importLocal'),
    savePng: (dataUrl: string, suggestedName: string): Promise<string | null> =>
      ipcRenderer.invoke('skins:savePng', dataUrl, suggestedName),
    applyResourcePack: (
      rootPath: string,
      dataUrl: string,
      skinName: string,
      variant: SkinModelVariant
    ): Promise<SkinApplyResult> =>
      ipcRenderer.invoke('skins:applyResourcePack', rootPath, dataUrl, skinName, variant),
    getAppliedStatus: (rootPath: string): Promise<{ installed: boolean; active: boolean }> =>
      ipcRenderer.invoke('skins:getAppliedStatus', rootPath),
    removeAppliedPack: (rootPath: string): Promise<boolean> =>
      ipcRenderer.invoke('skins:removeAppliedPack', rootPath),
  },
  appUpdate: {
    getCurrentVersion: (): Promise<string> =>
      ipcRenderer.invoke('appUpdate:getCurrentVersion'),
    check: (forceRefresh = false): Promise<AppUpdateInfo> =>
      ipcRenderer.invoke('appUpdate:check', forceRefresh),
    installUpdate: (
      downloadUrl: string,
      expectedSha256?: string,
      _assetName?: string
    ): Promise<{ launched: boolean; installerPath: string; sha256: string; sha256Verified: boolean }> =>
      ipcRenderer.invoke('system:openExternal', downloadUrl).then(() => ({
        launched: false,
        installerPath: '',
        sha256: expectedSha256 || '',
        sha256Verified: Boolean(expectedSha256),
      })),
    onInstallProgress: (
      _callback: (progress: {
        status: 'downloading' | 'verifying' | 'launching' | 'error';
        downloadedBytes: number;
        totalBytes: number;
        progressPercentage: number;
        error?: string;
      }) => void
    ) => () => {},
  },
  coop: {
    getToolsStatus: (): Promise<CoopSystemToolsStatus> =>
      ipcRenderer.invoke('coop:getToolsStatus'),
    detectLanPorts: (rootPath?: string): Promise<LanPortCandidate[]> =>
      ipcRenderer.invoke('coop:detectLanPorts', rootPath),
    pingServer: (host: string, port = 25565): Promise<MinecraftServerPing> =>
      ipcRenderer.invoke('coop:pingServer', host, port),
    startTunnel: (
      provider: CoopTunnelProvider,
      localPort: number,
      pinggyToken?: string
    ): Promise<CoopTunnelState> =>
      ipcRenderer.invoke('coop:startTunnel', provider, localPort, pinggyToken),
    stopTunnel: (): Promise<CoopTunnelState> => ipcRenderer.invoke('coop:stopTunnel'),
    getTunnelState: (): Promise<CoopTunnelState> => ipcRenderer.invoke('coop:getTunnelState'),
    onTunnelStateChange: (callback: (state: CoopTunnelState) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, state: CoopTunnelState) =>
        callback(state);
      ipcRenderer.on('coop:tunnel-state', listener);
      return () => {
        ipcRenderer.removeListener('coop:tunnel-state', listener);
      };
    },
  },
  accounts: {
    getState: (): Promise<AccountsState> => ipcRenderer.invoke('accounts:getState'),
    addOffline: (username: string): Promise<AccountsState> =>
      ipcRenderer.invoke('accounts:addOffline', username),
    setQuickOffline: (username: string): Promise<AccountsState> =>
      ipcRenderer.invoke('accounts:setQuickOffline', username),
    signInMicrosoft: (): Promise<AccountsState> =>
      ipcRenderer.invoke('accounts:signInMicrosoft'),
    select: (accountId: string): Promise<AccountsState> =>
      ipcRenderer.invoke('accounts:select', accountId),
    remove: (accountId: string): Promise<AccountsState> =>
      ipcRenderer.invoke('accounts:remove', accountId),
  },
  launcher: {
    getVersions: (rootPath: string): Promise<LaunchableVersionEntry[]> =>
      ipcRenderer.invoke('launcher:getVersions', rootPath),
    getProgress: (): Promise<LauncherProgressState> =>
      ipcRenderer.invoke('launcher:getProgress'),
    getLogs: (): Promise<string[]> => ipcRenderer.invoke('launcher:getLogs'),
    clearLogs: (): Promise<void> => ipcRenderer.invoke('launcher:clearLogs'),
    launch: (request: LaunchGameRequest): Promise<LauncherProgressState> =>
      ipcRenderer.invoke('launcher:launch', request),
    stop: (): Promise<LauncherProgressState> => ipcRenderer.invoke('launcher:stop'),
    onProgressChange: (callback: (state: LauncherProgressState) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, state: LauncherProgressState) =>
        callback(state);
      ipcRenderer.on('launcher:progress', listener);
      return () => {
        ipcRenderer.removeListener('launcher:progress', listener);
      };
    },
    onConsoleLog: (callback: (line: string) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, line: string) => callback(line);
      ipcRenderer.on('launcher:log', listener);
      return () => {
        ipcRenderer.removeListener('launcher:log', listener);
      };
    },
  },
  friends: {
    getState: (): Promise<FriendsState> => ipcRenderer.invoke('friends:getState'),
    updateProfile: (updates: {
      displayName?: string;
      sharePresence?: boolean;
    }): Promise<FriendsState> => ipcRenderer.invoke('friends:updateProfile', updates),
    configureRelay: (relayUrl: string): Promise<FriendsState> =>
      ipcRenderer.invoke('friends:configureRelay', relayUrl),
    exportMyCard: (liveBundle?: {
      liveAddress?: string;
      syncCode?: string;
      mcVersion?: string;
      loader?: string;
    }): Promise<string> => ipcRenderer.invoke('friends:exportMyCard', liveBundle),
    addFromInput: (
      rawInput: string
    ): Promise<{ state: FriendsState; mode: 'card' | 'relay_request' | 'invite_contact' }> =>
      ipcRenderer.invoke('friends:addFromInput', rawInput),
    sendRelayRequest: (targetFriendCode: string): Promise<FriendsState> =>
      ipcRenderer.invoke('friends:sendRelayRequest', targetFriendCode),
    acceptRelayRequest: (fromFriendCode: string): Promise<FriendsState> =>
      ipcRenderer.invoke('friends:acceptRelayRequest', fromFriendCode),
    removeFriend: (friendCode: string, alsoBlock = false): Promise<FriendsState> =>
      ipcRenderer.invoke('friends:removeFriend', friendCode, alsoBlock),
    pingFriend: (friendCode: string): Promise<FriendsState> =>
      ipcRenderer.invoke('friends:pingFriend', friendCode),
    syncRelay: (overrideHeartbeat?: FriendPresenceHeartbeat): Promise<FriendsState> =>
      ipcRenderer.invoke('friends:syncRelay', overrideHeartbeat),
    diffModpack: (_rootPath: string, _shareCode: string): Promise<any> =>
      Promise.reject(new Error('Friends Mod Sync diff requires the Rust desktop engine.')),
    syncModsFromCode: (
      _rootPath: string,
      _shareCode: string,
      _disableExtras?: boolean
    ): Promise<any> =>
      Promise.reject(new Error('Friends Mod Sync requires the Rust desktop engine.')),
  },
  externalLauncher: {
    detect: (): Promise<DetectedExternalLauncher[]> =>
      ipcRenderer.invoke('externalLauncher:detect'),
    pickExe: (): Promise<DetectedExternalLauncher | null> =>
      ipcRenderer.invoke('externalLauncher:pickExe'),
    launch: (exePath: string): Promise<{ launched: boolean; name: string }> =>
      ipcRenderer.invoke('externalLauncher:launch', exePath),
  },
  localServer: {
    getVersions: (): Promise<string[]> => ipcRenderer.invoke('localServer:getVersions'),
    listWorlds: (): Promise<LocalServerWorldConfig[]> =>
      ipcRenderer.invoke('localServer:listWorlds'),
    saveWorld: (config: LocalServerWorldConfig): Promise<LocalServerWorldConfig> =>
      ipcRenderer.invoke('localServer:saveWorld', config),
    deleteWorld: (worldId: string): Promise<boolean> =>
      ipcRenderer.invoke('localServer:deleteWorld', worldId),
    pickDatapacks: (): Promise<string[]> => ipcRenderer.invoke('localServer:pickDatapacks'),
    openWorldFolder: (worldId: string): Promise<boolean> =>
      ipcRenderer.invoke('localServer:openWorldFolder', worldId),
    getState: (): Promise<LocalServerState> => ipcRenderer.invoke('localServer:getState'),
    startWorld: (config: LocalServerWorldConfig): Promise<LocalServerStartResult> =>
      ipcRenderer.invoke('localServer:startWorld', config),
    stopServer: (): Promise<LocalServerState> => ipcRenderer.invoke('localServer:stopServer'),
    sendCommand: (cmd: string): Promise<boolean> =>
      ipcRenderer.invoke('localServer:sendCommand', cmd),
    managePlayer: (
      _action: 'whitelist-add' | 'whitelist-remove' | 'kick' | 'ban' | 'pardon' | 'op' | 'deop',
      _username: string
    ): Promise<boolean> => Promise.reject(new Error('Player moderation requires the Rust desktop engine.')),
    onStateChange: (callback: (state: LocalServerState) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, state: LocalServerState) =>
        callback(state);
      ipcRenderer.on('localServer:state', listener);
      return () => {
        ipcRenderer.removeListener('localServer:state', listener);
      };
    },
  },
  windowControls: {
    isElectron: true,
    minimize: (): Promise<void> => ipcRenderer.invoke('window:minimize'),
    toggleMaximize: (): Promise<boolean> => ipcRenderer.invoke('window:toggleMaximize'),
    close: (): Promise<void> => ipcRenderer.invoke('window:close'),
    isMaximized: (): Promise<boolean> => ipcRenderer.invoke('window:isMaximized'),
    onMaximizedChange: (callback: (isMaximized: boolean) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, isMaximized: boolean) =>
        callback(isMaximized);
      ipcRenderer.on('window:maximized-changed', listener);
      return () => {
        ipcRenderer.removeListener('window:maximized-changed', listener);
      };
    },
  },
};

export type ModVaultAPI = typeof api;

contextBridge.exposeInMainWorld('api', api);
