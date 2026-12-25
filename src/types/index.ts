export type LauncherType =
  | 'legacy'
  | 'official'
  | 'modrinth'
  | 'prism'
  | 'multimc'
  | 'curseforge'
  | 'atlauncher'
  | 'tlauncher'
  | 'feather'
  | 'lunar'
  | 'badlion'
  | 'custom';

export type ModLoader = 'fabric' | 'forge' | 'neoforge' | 'quilt' | 'all';

export interface MinecraftInstance {
  id: string;
  name: string;
  launcherType: LauncherType;
  rootPath: string;
  modsPath: string;
  detectedVersion?: string;
  detectedLoader?: ModLoader;
  availableVersions: {
    id: string;
    name: string;
    gameVersion: string;
    loader: ModLoader;
  }[];
  isDefault: boolean;
  modsCount?: number;
  isRunning?: boolean;
}

export interface ModSearchResult {
  project_id: string;
  project_type: string;
  slug: string;
  author: string;
  title: string;
  description: string;
  categories: string[];
  display_categories: string[];
  versions: string[];
  downloads: number;
  follows: number;
  icon_url: string | null;
  date_created: string;
  date_modified: string;
  latest_version: string;
  license: string;
  gallery: string[];
  featured_gallery?: string;
  color?: number;
}

export interface ModVersionFile {
  hashes: {
    sha1: string;
    sha512: string;
  };
  url: string;
  filename: string;
  primary: boolean;
  size: number;
}

export interface ModDependency {
  version_id: string | null;
  project_id: string | null;
  file_name: string | null;
  dependency_type: 'required' | 'optional' | 'incompatible' | 'embedded';
}

export interface ModVersion {
  id: string;
  project_id: string;
  author_id: string;
  featured: boolean;
  name: string;
  version_number: string;
  changelog: string | null;
  date_published: string;
  downloads: number;
  version_type: 'release' | 'beta' | 'alpha';
  files: ModVersionFile[];
  dependencies: ModDependency[];
  game_versions: string[];
  loaders: string[];
}

export interface InstalledMod {
  fileName: string;
  filePath: string;
  fileSize: number;
  modId?: string;
  name: string;
  version?: string;
  loader?: string;
  mcVersion?: string;
  enabled: boolean;
  dateModified: string;
  sha1: string;
  updateAvailable?: boolean;
  latestVersion?: string;
  latestVersionId?: string;
}

export type DownloadStatus = 
  | 'pending'
  | 'downloading'
  | 'verifying'
  | 'installing'
  | 'completed'
  | 'error';

export interface DownloadItem {
  id: string;
  modId: string;
  modName: string;
  fileName: string;
  bytesDownloaded: number;
  totalBytes: number;
  progressPercentage: number;
  speedBytesPerSec: number;
  status: DownloadStatus;
  errorMessage?: string;
}

export interface PresetBundle {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  targetLoader: ModLoader;
  modSlugs: string[];
  modNames: string[];
  badge: string;
}

export interface AppSettings {
  selectedInstanceId: string | null;
  customInstances: MinecraftInstance[];
  theme: 'dark';
  maxConcurrentDownloads: number;
  autoResolveDependencies: boolean;
  checkUpdatesOnLaunch: boolean;
  activeGameVersion: string;
  activeLoader: ModLoader;
  firstLaunchDone?: boolean;
  favoriteSlugs?: string[];
  ramAllocationMB?: number;
  keepLauncherOpen?: boolean;
  maxSnapshots?: number;
  customLauncherExePath?: string;
  lowRamMode?: 'auto' | 'on' | 'off';
  startupAnimation?: boolean;
}

export type ContentType = 'mod' | 'shader' | 'resourcepack' | 'modpack';

export interface ModSearchFilter {
  projectType?: ContentType;
  query: string;
  loader: ModLoader;
  version: string;
  category: string;
  sort: 'relevance' | 'downloads' | 'follows' | 'newest' | 'updated';
  offset: number;
  limit: number;
}

// =========================================================================
// PRIORITY 1: ModVault Health & Protection System (Crash Doctor)
// =========================================================================

export type IssueSeverity = 'critical' | 'warning' | 'info';

export type ConflictIssueType =
  | 'loader_mismatch'
  | 'mc_version_mismatch'
  | 'duplicate_mod'
  | 'incompatible_pair'
  | 'missing_dependency'
  | 'corrupted_archive'
  | 'missing_shader_loader';

export interface ConflictFixAction {
  id: string;
  label: string;
  kind:
    | 'disable_file'
    | 'delete_file'
    | 'install_mod'
    | 'switch_version'
    | 'install_java'
    | 'install_loader';
  targetFilePath?: string;
  projectId?: string;
  projectName?: string;
  suggestedVersion?: ModVersion;
  javaMajor?: 8 | 17 | 21;
  loaderTarget?: Exclude<ModLoader, 'all'>;
  gameVersion?: string;
}

export interface ConflictIssue {
  id: string;
  type: ConflictIssueType;
  severity: IssueSeverity;
  title: string;
  description: string;
  affectedFiles: string[];
  recommendedFix?: ConflictFixAction;
}

export interface CrashLogFinding {
  id: string;
  sourceFile: string;
  patternType:
    | 'missing_dependency'
    | 'loader_conflict'
    | 'java_version'
    | 'mixin_failure'
    | 'out_of_memory'
    | 'shader_conflict';
  severity: IssueSeverity;
  title: string;
  summary: string;
  rawExcerpt: string;
  suggestedAction: string;
  fixAction?: ConflictFixAction;
}

export interface HealthScanReport {
  scannedAt: string;
  instanceRoot: string;
  detectedLoader: ModLoader;
  detectedVersion: string;
  scannedModsCount: number;
  status: 'healthy' | 'warning' | 'critical';
  issues: ConflictIssue[];
  crashFindings: CrashLogFinding[];
}

export interface CompatibilityCheckResult {
  allowed: boolean;
  requiresConfirmation: boolean;
  severity: 'ok' | 'warning' | 'blocked';
  reasons: string[];
  alternativeVersion?: ModVersion;
}

// =========================================================================
// PRIORITY 2: Isolated Vault Profiles & Snapshots
// =========================================================================

export interface VaultProfileEntry {
  fileName: string;
  sha256: string;
  fileSize: number;
  enabled: boolean;
  contentType: 'mod' | 'shader' | 'resourcepack';
  modId?: string;
  name?: string;
  version?: string;
  loader?: string;
}

export interface VaultProfile {
  id: string;
  name: string;
  description?: string;
  loader: ModLoader;
  gameVersion: string;
  createdAt: string;
  updatedAt: string;
  entries: VaultProfileEntry[];
  activeShader?: string | null;
  resourcePackOrder?: string[];
}

export interface VaultSnapshot {
  id: string;
  label: string;
  reason: 'manual' | 'pre-switch' | 'pre-fix' | 'pre-update' | 'pre-import';
  createdAt: string;
  profileId?: string;
  modsCount: number;
  totalBytes: number;
  entries: VaultProfileEntry[];
  backedUpConfigs: string[];
}

export interface VaultProfileState {
  activeProfileId: string;
  profiles: VaultProfile[];
  snapshots: VaultSnapshot[];
  storeBytes: number;
}

// =========================================================================
// PRIORITY 3: Shaderpacks & Resource Packs Engine
// =========================================================================

export interface InstalledPackItem {
  fileName: string;
  filePath: string;
  fileSize: number;
  contentType: 'shader' | 'resourcepack';
  name: string;
  enabled: boolean;
  isActive: boolean;
  isDirectory: boolean;
  priorityIndex?: number;
  dateModified: string;
  sha1: string;
}

export interface ShaderConfigStatus {
  hasIris: boolean;
  hasOculus: boolean;
  hasOptifine: boolean;
  activeShaderName: string | null;
  configFilePath: string | null;
  isGameRunning: boolean;
}

// =========================================================================
// PRIORITY 4: Shareable Modpacks (.mrpack & MV1 Share Codes)
// =========================================================================

export interface MrpackFileEntry {
  path: string;
  hashes: {
    sha1: string;
    sha512: string;
  };
  env?: {
    client?: 'required' | 'optional' | 'unsupported';
    server?: 'required' | 'optional' | 'unsupported';
  };
  downloads: string[];
  fileSize: number;
}

export interface MrpackManifest {
  formatVersion: 1;
  game: 'minecraft';
  versionId: string;
  name: string;
  summary?: string;
  dependencies: Record<string, string>;
  files: MrpackFileEntry[];
}

export interface MrpackPreview {
  sourceType: 'mrpack' | 'share-code';
  sourceLabel: string;
  manifest: MrpackManifest;
  loader: ModLoader;
  gameVersion: string;
  totalFilesCount: number;
  totalDownloadBytes: number;
  overrideFilesCount: number;
  overridePaths: string[];
  unsafeEntriesBlocked: number;
  compatibilityReport: {
    status: 'healthy' | 'warning' | 'critical';
    issues: ConflictIssue[];
  };
}

export interface MrpackExportOptions {
  profileId?: string;
  name: string;
  versionId: string;
  summary: string;
  includeShadersAndResourcePacks: boolean;
  includeSafeConfigs: boolean;
}

export interface MrpackInstallOptions {
  targetMode: 'new_profile' | 'current_profile';
  newProfileName?: string;
  createSnapshotFirst: boolean;
}

export interface MrpackInstallResult {
  success: boolean;
  profileId?: string;
  installedFilesCount: number;
  overridesApplied: number;
  snapshotId?: string;
  warnings: string[];
}

// =========================================================================
// PRIORITY 5: Mod Loader & Java Runtime Auto-Installer
// =========================================================================

export interface DetectedJavaRuntime {
  path: string;
  majorVersion: number;
  versionLabel: string;
  vendor: string;
  isPortableModVault: boolean;
  arch: string;
}

export interface InstalledLoaderProfileInfo {
  id: string;
  loader: ModLoader;
  gameVersion: string;
}

export interface RuntimeEnvironmentStatus {
  instanceRoot: string;
  runtimes: DetectedJavaRuntime[];
  boundJavaPath: string | null;
  recommendedJavaMajor: 8 | 17 | 21;
  installedLoaderProfiles: InstalledLoaderProfileInfo[];
  isGameRunning: boolean;
  launcherConfigKind: 'official' | 'legacy' | 'prism' | 'none';
}

export interface LoaderVersionOption {
  loader: Exclude<ModLoader, 'all'>;
  version: string;
  stable: boolean;
}

export interface LoaderInstallOptions {
  rootPath: string;
  loader: Exclude<ModLoader, 'all'>;
  gameVersion: string;
  loaderVersion?: string;
}

export interface LoaderInstallResult {
  success: boolean;
  profileId: string;
  loader: Exclude<ModLoader, 'all'>;
  gameVersion: string;
  message: string;
}

export interface JavaInstallResult {
  success: boolean;
  javaMajor: 8 | 17 | 21;
  javaExePath: string;
  boundConfigs: string[];
  message: string;
}

// =========================================================================
// PRIORITY 6: Safe Bulk Mod Updater & MC Version Upgrade Migrator
// =========================================================================

export type MigrationModStatus =
  | 'update_available'
  | 'up_to_date'
  | 'no_compatible_release'
  | 'unindexed_local';

export interface ModMigrationItem {
  installedMod: InstalledMod;
  status: MigrationModStatus;
  currentVersionLabel: string;
  targetVersion?: ModVersion;
  changelogPreview?: string;
  reason?: string;
}

export interface MigrationPlanPreview {
  instanceRoot: string;
  sourceLoader: ModLoader;
  sourceVersion: string;
  targetLoader: Exclude<ModLoader, 'all'>;
  targetVersion: string;
  isCrossVersionOrLoader: boolean;
  readyToUpdateCount: number;
  upToDateCount: number;
  blockedCount: number;
  unindexedCount: number;
  targetLoaderInstalled: boolean;
  recommendedJavaMajor: 8 | 17 | 21;
  items: ModMigrationItem[];
}

export interface MigrationExecuteOptions {
  rootPath: string;
  targetLoader: Exclude<ModLoader, 'all'>;
  targetVersion: string;
  selectedUpdateFilePaths: string[];
  mode: 'new_profile' | 'current_profile';
  newProfileName?: string;
  disableUnsupported: boolean;
  installTargetLoaderIfMissing: boolean;
  installRequiredJavaIfMissing: boolean;
  createSnapshotFirst: boolean;
  autoResolveDependencies: boolean;
}

export interface MigrationExecuteResult {
  success: boolean;
  snapshotId?: string;
  newProfileId?: string;
  updatedCount: number;
  preservedUpToDateCount: number;
  disabledUnsupportedCount: number;
  failedItems: { name: string; error: string }[];
  loaderInstalledProfileId?: string;
  javaBoundPath?: string;
}

// =========================================================================
// PRIORITY 7: System-Aware Modpack & Hardware Advisor Engine
// =========================================================================

export type SystemTier = 'potato' | 'low' | 'mid' | 'high' | 'ultra';

export type ModpackPlaystyle = 'fps' | 'vanilla_plus' | 'shaders' | 'heavy_modded';

export interface SystemHardwareProfile {
  totalRamGB: number;
  freeRamGB: number;
  cpuModel: string;
  cpuCores: number;
  cpuThreads: number;
  gpuName: string;
  gpuVendor: string;
  isDedicatedGpu: boolean;
  estimatedVramGB?: number;
  osPlatform: string;
  arch: string;
  tier: SystemTier;
  tierLabel: string;
  recommendedJvmRamMB: number;
  maxSafeJvmRamMB: number;
  supportsShaders: boolean;
  recommendedShaderTier: 'none' | 'light' | 'medium' | 'heavy';
  highlights: string[];
  warnings: string[];
  detectedAt: string;
}

export type ModpackFitBadge = 'perfect' | 'playable' | 'heavy' | 'not_recommended';

export interface SystemModpackFit {
  fitScore: number;
  fitBadge: ModpackFitBadge;
  fitLabel: string;
  estimatedRamMB: number;
  estimatedModCount?: number;
  reasons: string[];
}

export interface SystemBundleRecommendation {
  bundle: PresetBundle;
  playstyle: ModpackPlaystyle;
  targetTiers: SystemTier[];
  recommendedRamMB: number;
  shaderHint?: string;
  fit: SystemModpackFit;
  isTopPickForPc: boolean;
}

export interface ScoredModpackHit {
  mod: ModSearchResult;
  fit: SystemModpackFit;
  playstyleTag: ModpackPlaystyle;
}

export interface ModpackAdvisorResult {
  hardware: SystemHardwareProfile;
  curatedBundles: SystemBundleRecommendation[];
  liveModpacks: ScoredModpackHit[];
}

// =========================================================================
// PRIORITY 8: Free 3D Skin Library & Local Resource Pack Applier
// =========================================================================

export type SkinModelVariant = 'classic' | 'slim';

export type SkinCategory =
  | 'all'
  | 'featured'
  | 'pvp'
  | 'anime'
  | 'fantasy'
  | 'cyber'
  | 'classic'
  | 'community'
  | 'custom';

export interface SkinEntry {
  id: string;
  name: string;
  author: string;
  category: Exclude<SkinCategory, 'all'>;
  variant: SkinModelVariant;
  /** Safe HTTP(S) or local data:image/png URL used for card & 3D canvas loading */
  textureUrl: string;
  /** Optional Mojang/MC-Heads username backing this entry */
  lookupUsername?: string;
  /** Tags for search filtering */
  tags: string[];
  source: 'curated' | 'mineskin' | 'mojang' | 'local';
}

export interface SkinTexturePayload {
  id: string;
  name: string;
  variant: SkinModelVariant;
  /** Always returned as data:image/png;base64,... inside Electron to guarantee offline & WebGL CSP safety */
  dataUrl: string;
  sourceUrl: string;
}

export interface SkinApplyResult {
  success: boolean;
  packFileName: string;
  packPath: string;
  optionsUpdated: boolean;
  message: string;
}

// =========================================================================
// PRIORITY 9: GitHub Release Self-Update Notifier
// =========================================================================

export interface AppUpdateInfo {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseName: string;
  releaseTag: string;
  releaseUrl: string;
  downloadUrl: string;
  assetName?: string;
  assetSizeBytes?: number;
  publishedAt?: string;
  releaseNotes: string;
  sha256?: string;
  checkedAt: string;
}

// =========================================================================
// PRIORITY 10: Co-Op Multiplayer Tunnel Hub, SLP Pinger & Friend Sync
// =========================================================================

export type CoopTunnelProvider = 'pinggy' | 'bore';

export type CoopTunnelStatus = 'idle' | 'connecting' | 'online' | 'error';

export interface CoopTunnelState {
  status: CoopTunnelStatus;
  provider: CoopTunnelProvider;
  localPort: number;
  publicAddress: string | null;
  startedAt: string | null;
  expiresInMinutes: number | null;
  activeConnections: number;
  totalConnections: number;
  error: string | null;
  logs: string[];
}

export interface LanPortCandidate {
  port: number;
  source: 'latest_log' | 'local_server' | 'running_process';
  label: string;
  online: boolean;
  motd?: string;
  versionName?: string;
}

export interface MinecraftServerPing {
  host: string;
  port: number;
  online: boolean;
  latencyMs: number | null;
  versionName?: string;
  protocol?: number;
  playersOnline?: number;
  playersMax?: number;
  motd?: string;
  error?: string;
}

export interface CoopSystemToolsStatus {
  pinggyBuiltinReady: boolean;
  boreInstalled: boolean;
  borePath: string | null;
  playitInstalled: boolean;
  playitPath: string | null;
}

export interface CoopInviteParsed {
  address: string;
  host: string;
  port: number;
  syncCode?: string;
  mcVersion?: string;
  loader?: string;
}

// =========================================================================
// PRIORITY 11: SculkDock Play Engine (Legacy-Style Launcher & Accounts)
// =========================================================================

export type MinecraftAccountType = 'offline' | 'microsoft';

export interface MinecraftAccount {
  id: string;
  type: MinecraftAccountType;
  username: string;
  uuid: string;
  avatarUrl?: string;
  addedAt: string;
  lastUsedAt?: string;
  expiresAt?: string;
}

export interface AccountsState {
  activeAccountId: string | null;
  accounts: MinecraftAccount[];
}

export interface LaunchableVersionEntry {
  id: string;
  label: string;
  gameVersion: string;
  loader: ModLoader | 'vanilla';
  isInstalledLocally: boolean;
  releaseType: 'release' | 'snapshot' | 'modded' | 'old_beta' | 'old_alpha';
}

export type LauncherPhase =
  | 'idle'
  | 'resolving'
  | 'downloading_libs'
  | 'downloading_assets'
  | 'preparing_java'
  | 'launching'
  | 'running'
  | 'error';

export interface LauncherProgressState {
  phase: LauncherPhase;
  message: string;
  completedFiles: number;
  totalFiles: number;
  percentage: number;
  versionId: string | null;
  instanceRoot: string | null;
  pid: number | null;
  lastExitCode: number | null;
  error: string | null;
}

export interface LaunchGameRequest {
  instanceRoot: string;
  versionId: string;
  flavor?: GameFlavorId;
  ramAllocationMB?: number;
  customJavaPath?: string;
  quickPlayServer?: {
    host: string;
    port: number;
  };
}

export type GameFlavorId =
  | 'installed_profile'
  | 'vanilla'
  | 'fabric-sodium'
  | 'fabric-iris'
  | 'neoforge-sodium'
  | 'neoforge-iris'
  | 'forge-embeddium'
  | 'forge-oculus'
  | 'vivecraft';

// =========================================================================
// PRIORITY 12: SculkDock Friends & Squad Co-Op Presence System
// =========================================================================

export type FriendPresenceStatus = 'offline' | 'online' | 'playing' | 'hosting';

export interface FriendIdentity {
  friendCode: string;
  displayName: string;
  publicKeySpki: string;
  sharePresence: boolean;
  relayUrl: string;
}

export interface FriendContact {
  friendCode: string;
  displayName: string;
  publicKeySpki?: string;
  status: FriendPresenceStatus;
  liveAddress?: string;
  syncCode?: string;
  mcVersion?: string;
  loader?: string;
  playersOnline?: number;
  playersMax?: number;
  latencyMs?: number | null;
  lastSeenAt: string;
  addedAt: string;
}

export interface FriendRequestItem {
  friendCode: string;
  displayName: string;
  publicKeySpki: string;
  receivedAt: string;
}

export interface FriendsState {
  identity: FriendIdentity;
  friends: FriendContact[];
  incomingRequests: FriendRequestItem[];
  outgoingRequests: string[];
  blockedCodes: string[];
  relayConnected: boolean;
  lastSyncAt: string | null;
  lastSyncError: string | null;
}

export interface FriendPresenceHeartbeat {
  status: FriendPresenceStatus;
  liveAddress?: string | null;
  syncCode?: string | null;
  mcVersion?: string | null;
  loader?: string | null;
  playersOnline?: number | null;
  playersMax?: number | null;
}

export interface DetectedExternalLauncher {
  id: string;
  name: string;
  exePath: string;
  source: 'legacy' | 'modrinth' | 'prism' | 'official' | 'custom';
  exists: boolean;
}

export interface AppMemoryStats {
  totalWorkingMB: number;
  totalPrivateMB: number;
  mainMB: number;
  gpuMB: number;
  rendererMB: number;
  otherMB: number;
  processCount: number;
}

// =========================================================================
// PRIORITY 13: Built-In Local Server Host (Zero-Mod Offline/Online Worlds)
// =========================================================================

export type LocalServerStatus =
  | 'idle'
  | 'downloading'
  | 'starting'
  | 'online'
  | 'stopping'
  | 'error';

export type ServerGameMode = 'survival' | 'creative' | 'adventure';
export type ServerDifficulty = 'peaceful' | 'easy' | 'normal' | 'hard';
export type ServerWorldType =
  | 'minecraft:normal'
  | 'minecraft:flat'
  | 'minecraft:large_biomes'
  | 'minecraft:amplified'
  | 'minecraft:single_biome_surface';

export interface LocalServerGameRules {
  keepInventory: boolean;
  doDaylightCycle: boolean;
  doWeatherCycle: boolean;
  doMobSpawning: boolean;
  mobGriefing: boolean;
  doFireTick: boolean;
  onePlayerSleep: boolean;
}

export interface LocalServerWorldConfig {
  id: string;
  name: string;
  mcVersion: string;
  serverType?: 'vanilla' | 'fabric' | 'paper';
  sourceModsDir?: string;
  // Game tab
  gameMode: ServerGameMode;
  hardcore: boolean;
  difficulty: ServerDifficulty;
  allowCommands: boolean;
  hostUsername: string;
  // World tab
  worldType: ServerWorldType;
  seed: string;
  generateStructures: boolean;
  bonusChest: boolean;
  // More tab
  gameRules: LocalServerGameRules;
  experiments: string[];
  datapackPaths: string[];
  // Server & Co-Op tab
  offlineMode: boolean;
  port: number;
  ramGB: number;
  maxPlayers: number;
  viewDistance: number;
  simulationDistance: number;
  pvp: boolean;
  whitelistEnabled: boolean;
  whitelistPlayers: string[];
  motd: string;
  eulaAccepted: boolean;
  autoStartTunnel: boolean;
  tunnelProvider: CoopTunnelProvider;
  // Metadata
  createdAt: string;
  lastPlayedAt: string | null;
  initialized: boolean;
}

export interface LocalServerState {
  status: LocalServerStatus;
  activeWorldId: string | null;
  activeWorldName: string | null;
  mcVersion: string | null;
  port: number | null;
  offlineMode: boolean;
  playersOnline: number;
  maxPlayers: number;
  startedAt: string | null;
  downloadProgress: number | null;
  logs: string[];
  error: string | null;
}

export interface LocalServerStartResult {
  serverState: LocalServerState;
  tunnelState?: CoopTunnelState | null;
}







