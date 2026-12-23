import { app, BrowserWindow, ipcMain, dialog, shell, session, IpcMainInvokeEvent } from 'electron';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { fileURLToPath } from 'url';
import { LauncherDetector } from './services/launcherDetector';

const currentDir = typeof __dirname !== 'undefined' ? __dirname : path.dirname(fileURLToPath(import.meta.url));

function getMainLogPath(): string {
  try {
    return path.join(app.getPath('userData'), 'logs', 'main.log');
  } catch {
    return path.join(os.tmpdir(), 'SculkDock', 'logs', 'main.log');
  }
}

function getGpuFallbackFlagPath(): string {
  try {
    return path.join(app.getPath('userData'), 'gpu-fallback.flag');
  } catch {
    return path.join(os.tmpdir(), 'SculkDock', 'gpu-fallback.flag');
  }
}

function appendMainLog(level: 'INFO' | 'WARN' | 'ERROR', message: string): void {
  try {
    const logPath = getMainLogPath();
    fs.mkdirSync(path.dirname(logPath), { recursive: true });
    if (fs.existsSync(logPath) && fs.statSync(logPath).size > 512 * 1024) {
      fs.writeFileSync(logPath, '', 'utf-8');
    }
    const line = `[${new Date().toISOString()}] [${level}] ${message}\n`;
    fs.appendFileSync(logPath, line, 'utf-8');
  } catch {
    // Ignore diagnostic logging errors
  }
}

function isSafeGpuBootRequested(): boolean {
  if (process.argv.includes('--safe-gpu') || process.argv.includes('--disable-gpu')) {
    return true;
  }
  try {
    return fs.existsSync(getGpuFallbackFlagPath());
  } catch {
    return false;
  }
}

const isSafeGpuMode = isSafeGpuBootRequested();
const hasRetriedSafeGpu = process.argv.includes('--retried-safe-gpu');

try {
  // Ultra-low-RAM Chromium tuning: cap V8 heap, HTTP/media caches, and disable unused services
  app.commandLine.appendSwitch(
    'disable-features',
    'BackForwardCache,Translate,CalculateNativeWinOcclusion,MediaRouter,OptimizationHints,AutofillServerCommunication,HeavyAdIntervention,HardwareMediaKeyHandling'
  );
  app.commandLine.appendSwitch('disable-background-networking');
  app.commandLine.appendSwitch('disable-component-update');
  app.commandLine.appendSwitch('disable-domain-reliability');
  app.commandLine.appendSwitch('disable-sync');
  app.commandLine.appendSwitch('disable-breakpad');
  app.commandLine.appendSwitch('disable-spell-checking');
  app.commandLine.appendSwitch('process-per-site');
  app.commandLine.appendSwitch('disk-cache-size', String(20 * 1024 * 1024));
  app.commandLine.appendSwitch('media-cache-size', String(5 * 1024 * 1024));
  app.commandLine.appendSwitch('js-flags', '--max-old-space-size=192 --optimize-for-size');

  // Compatibility switches for legacy Intel HD 2500/4000 and older WDDM GPU drivers
  app.commandLine.appendSwitch('ignore-gpu-blocklist');
  app.commandLine.appendSwitch('disable-gpu-sandbox');
  if (isSafeGpuMode) {
    app.disableHardwareAcceleration();
    app.commandLine.appendSwitch('disable-gpu');
    app.commandLine.appendSwitch('disable-gpu-compositing');
  }
} catch (err) {
  appendMainLog('WARN', `Failed configuring low-RAM / GPU flags: ${err instanceof Error ? err.message : String(err)}`);
}

let isHandlingFatalError = false;
process.on('uncaughtException', (error) => {
  const details = error instanceof Error ? `${error.message}\n${error.stack || ''}` : String(error);
  appendMainLog('ERROR', `uncaughtException: ${details}`);
  if (isHandlingFatalError) return;
  isHandlingFatalError = true;
  try {
    if (app.isReady()) {
      dialog.showErrorBox(
        'SculkDock Startup Error',
        `SculkDock encountered an unexpected error.\n\n${error instanceof Error ? error.message : String(error)}\n\nDiagnostic log:\n${getMainLogPath()}`
      );
    }
  } catch {
    // Ignore dialog errors during fatal shutdown
  }
});

process.on('unhandledRejection', (reason) => {
  const details = reason instanceof Error ? `${reason.message}\n${reason.stack || ''}` : String(reason);
  appendMainLog('ERROR', `unhandledRejection: ${details}`);
});

app.on('child-process-gone', (_event, details) => {
  appendMainLog(
    'WARN',
    `child-process-gone type=${details.type} reason=${details.reason} exitCode=${details.exitCode} name=${details.name || 'unknown'}`
  );
  const gpuCrashReasons = new Set(['crashed', 'abnormal-exit', 'launch-failed', 'oom']);
  if (details.type === 'GPU' && gpuCrashReasons.has(details.reason) && !isSafeGpuMode && !hasRetriedSafeGpu) {
    try {
      const flagPath = getGpuFallbackFlagPath();
      fs.mkdirSync(path.dirname(flagPath), { recursive: true });
      fs.writeFileSync(flagPath, `GPU fallback enabled after ${details.reason} (${details.exitCode})\n`, 'utf-8');
      appendMainLog('INFO', 'Saved gpu-fallback.flag and relaunching in --safe-gpu mode.');
      const nextArgs = [
        ...process.argv.slice(1).filter((arg) => arg !== '--retried-safe-gpu'),
        '--safe-gpu',
        '--retried-safe-gpu',
      ];
      app.relaunch({ args: nextArgs });
      app.exit(0);
    } catch (err) {
      appendMainLog('ERROR', `Failed to trigger safe-gpu relaunch: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
});
import { SettingsManager } from './services/settingsManager';
import { ModrinthClient } from './services/modrinthClient';
import { ModInstaller } from './services/modInstaller';
import { ModManager } from './services/modManager';
import { CrashDoctorService } from './services/crashDoctor';
import { ContentManagerService } from './services/contentManager';
import { VaultProfileService } from './services/vaultProfiles';
import { ModpackService } from './services/modpackService';
import { RuntimeService } from './services/runtimeService';
import { UpdaterMigratorService } from './services/updaterMigrator';
import { HardwareProfilerService } from './services/hardwareProfiler';
import { SkinService } from './services/skinService';
import { AppUpdateService } from './services/appUpdateService';
import { CoopService } from './services/coopService';
import { AccountService } from './services/accountService';
import { GameLauncherService } from './services/gameLauncherService';
import { FriendsService } from './services/friendsService';
import { ExternalLauncherService } from './services/externalLauncherService';
import { LocalServerService } from './services/localServerService';
import {
  AppSettings,
  ModSearchFilter,
  ModVersion,
  ModLoader,
  InstalledMod,
  ConflictFixAction,
  VaultSnapshot,
  MrpackExportOptions,
  MrpackInstallOptions,
  LoaderInstallOptions,
  MigrationExecuteOptions,
  ModpackPlaystyle,
  SkinModelVariant,
  CoopTunnelProvider,
  LaunchGameRequest,
  FriendPresenceHeartbeat,
  LocalServerWorldConfig,
  AppMemoryStats,
} from '../src/types';

let mainWindow: BrowserWindow | null = null;

const launcherDetector = new LauncherDetector();
const settingsManager = new SettingsManager();
const modrinthClient = new ModrinthClient();
const modInstaller = new ModInstaller(modrinthClient);
const modManager = new ModManager();
const crashDoctor = new CrashDoctorService(modrinthClient);
const contentManager = new ContentManagerService(launcherDetector);
const vaultProfiles = new VaultProfileService(launcherDetector, crashDoctor, modManager);
const modpackService = new ModpackService(
  modrinthClient,
  modInstaller,
  modManager,
  vaultProfiles,
  launcherDetector
);
const runtimeService = new RuntimeService(launcherDetector);
const localServerService = new LocalServerService(runtimeService);
const updaterMigrator = new UpdaterMigratorService(
  modrinthClient,
  modInstaller,
  modManager,
  vaultProfiles,
  runtimeService,
  launcherDetector
);
const hardwareProfiler = new HardwareProfilerService(modrinthClient);
const skinService = new SkinService(launcherDetector);
const appUpdateService = new AppUpdateService();
const coopService = new CoopService();
const accountService = new AccountService();
const gameLauncherService = new GameLauncherService(
  accountService,
  runtimeService,
  modrinthClient,
  modInstaller
);
const friendsService = new FriendsService(coopService);
const externalLauncherService = new ExternalLauncherService();

// Authorized directory roots (detected instances, saved custom instances, and explicit file dialog selections)
const authorizedRoots = new Set<string>();

function registerAuthorizedInstancePaths(rootPath?: string, modsPath?: string) {
  if (rootPath) authorizedRoots.add(path.resolve(rootPath).toLowerCase());
  if (modsPath) authorizedRoots.add(path.resolve(modsPath).toLowerCase());
}

function isPathWithinAuthorizedRoots(targetPath: string): boolean {
  if (!targetPath || typeof targetPath !== 'string') return false;
  const resolved = path.resolve(targetPath).toLowerCase();
  for (const root of authorizedRoots) {
    if (resolved === root || resolved.startsWith(root + path.sep)) {
      return true;
    }
  }
  return false;
}

function assertValidSender(event: IpcMainInvokeEvent) {
  if (!mainWindow || mainWindow.isDestroyed()) {
    throw new Error('Application window is unavailable');
  }
  const senderUrl = event.senderFrame?.url || '';
  if (process.env.VITE_DEV_SERVER_URL) {
    const devOrigin = new URL(process.env.VITE_DEV_SERVER_URL).origin;
    if (!senderUrl.startsWith(devOrigin)) {
      throw new Error('Unauthorized IPC sender origin');
    }
  } else if (!senderUrl.startsWith('file://')) {
    throw new Error('Unauthorized IPC sender frame');
  }
}

function isSafeExternalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function getMemoryStats(): AppMemoryStats {
  const metrics = app.getAppMetrics();
  let totalWorkingKB = 0;
  let totalPrivateKB = 0;
  let mainKB = 0;
  let gpuKB = 0;
  let rendererKB = 0;
  let otherKB = 0;

  for (const m of metrics) {
    const ws = m.memory?.workingSetSize || 0;
    const priv = m.memory?.privateBytes || 0;
    totalWorkingKB += ws;
    totalPrivateKB += priv;
    if (m.type === 'Browser') mainKB += ws;
    else if (m.type === 'GPU') gpuKB += ws;
    else if (m.type === 'Tab') rendererKB += ws;
    else otherKB += ws;
  }

  return {
    totalWorkingMB: Math.round(totalWorkingKB / 1024),
    totalPrivateMB: Math.round(totalPrivateKB / 1024),
    mainMB: Math.round(mainKB / 1024),
    gpuMB: Math.round(gpuKB / 1024),
    rendererMB: Math.round(rendererKB / 1024),
    otherMB: Math.round(otherKB / 1024),
    processCount: metrics.length,
  };
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 420,
    minHeight: 540,
    frame: false,
    backgroundColor: '#070a0e',
    title: 'SculkDock - Minecraft Mod Installer & Manager',
    icon: path.join(currentDir, '../public/icon.png'),
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(currentDir, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      backgroundThrottling: true,
      spellcheck: false,
    },
  });

  // Strict CSP for packaged builds (allows Modrinth API/CDN + fonts cleanly)
  if (!process.env.VITE_DEV_SERVER_URL) {
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      callback({
        responseHeaders: {
          ...details.responseHeaders,
          'Content-Security-Policy': [
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: https://cdn.modrinth.com https://*.modrinth.com https://raw.githubusercontent.com https://i.imgur.com https://mc-heads.net https://minotar.net https://textures.minecraft.net; connect-src 'self' https://api.modrinth.com https://cdn.modrinth.com; object-src 'none'; base-uri 'self';",
          ],
        },
      });
    });
  }

  // Block unexpected popup windows and safely delegate HTTP(S) external URLs
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // Guard top-level navigation to prevent navigation away from app bundle
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const allowedPrefix = process.env.VITE_DEV_SERVER_URL
      ? new URL(process.env.VITE_DEV_SERVER_URL).origin
      : 'file://';
    if (!url.startsWith(allowedPrefix)) {
      event.preventDefault();
      if (isSafeExternalUrl(url)) {
        shell.openExternal(url);
      }
    }
  });

  let windowShown = false;
  const revealWindow = () => {
    if (windowShown || !mainWindow || mainWindow.isDestroyed()) return;
    windowShown = true;
    gameLauncherService.setWindow(mainWindow);
    mainWindow.show();
  };

  const fallbackShowTimer = setTimeout(() => {
    if (!windowShown && mainWindow && !mainWindow.isDestroyed()) {
      appendMainLog('WARN', 'ready-to-show timed out after 2500ms; forcing window reveal.');
      revealWindow();
    }
  }, 2500);

  mainWindow.once('ready-to-show', () => {
    clearTimeout(fallbackShowTimer);
    revealWindow();
  });

  mainWindow.webContents.on('dom-ready', () => {
    if (isSafeGpuMode && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents
        .executeJavaScript("document.documentElement.setAttribute('data-safe-gpu', 'true');")
        .catch(() => {});
    }
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    appendMainLog('ERROR', `did-fail-load code=${errorCode} desc=${errorDescription} url=${validatedURL}`);
    clearTimeout(fallbackShowTimer);
    revealWindow();
  });

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    appendMainLog('ERROR', `render-process-gone reason=${details.reason} exitCode=${details.exitCode}`);
    if (details.reason !== 'clean-exit') {
      dialog.showErrorBox(
        'SculkDock Interface Stopped',
        `The display process stopped unexpectedly (${details.reason}).\n\nTry launching SculkDock with --safe-gpu or check the log:\n${getMainLogPath()}`
      );
    }
  });

  let lastTrimAt = 0;
  mainWindow.on('minimize', () => {
    const now = Date.now();
    if (now - lastTrimAt > 30000) {
      lastTrimAt = now;
      session.defaultSession.clearCache().catch(() => {});
    }
  });

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window:maximized-changed', true);
  });

  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window:maximized-changed', false);
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(currentDir, '../dist/index.html'), {
      query: isSafeGpuMode ? { safeGpu: '1' } : undefined,
    });
  }

  mainWindow.on('closed', () => {
    clearTimeout(fallbackShowTimer);
    gameLauncherService.setWindow(null);
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  appendMainLog(
    'INFO',
    `Starting SculkDock v${app.getVersion()} | OS=${process.platform} ${os.release()} (${process.arch}) | CPU=${os.cpus()[0]?.model || 'unknown'} (${os.cpus().length} cores) | RAM=${Math.round(os.totalmem() / (1024 * 1024 * 1024))}GB | Electron=${process.versions.electron} | Chrome=${process.versions.chrome} | safeGpu=${isSafeGpuMode}`
  );
  // Pre-seed authorized roots with saved custom instances & detected instances
  const initialSettings = settingsManager.getSettings();
  for (const inst of initialSettings.customInstances || []) {
    registerAuthorizedInstancePaths(inst.rootPath, inst.modsPath);
  }

  setupIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

let isQuittingCleanly = false;
app.on('before-quit', (event) => {
  coopService.stopTunnel(null);
  friendsService.syncWithRelay({ status: 'offline', liveAddress: null, syncCode: null }).catch(() => {});
  if (localServerService.getState().status !== 'idle' && !isQuittingCleanly) {
    event.preventDefault();
    isQuittingCleanly = true;
    localServerService
      .stopServer(null)
      .catch(() => {})
      .finally(() => app.quit());
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

function setupIpcHandlers() {
  // Instances
  ipcMain.handle('instances:getAll', async (event) => {
    assertValidSender(event);
    const settings = settingsManager.getSettings();
    const detected = await launcherDetector.detectAllInstances();
    const all = [...detected, ...(settings.customInstances || [])];

    for (const inst of all) {
      registerAuthorizedInstancePaths(inst.rootPath, inst.modsPath);
    }

    // Ensure a valid active instance is selected (replace old fallback IDs)
    const exists = all.find((i) => i.id === settings.selectedInstanceId && i.id !== 'fallback-default');
    if (!exists && all.length > 0) {
      const defaultInst = all.find((i) => i.isDefault) || all[0];
      settingsManager.saveSettings({ selectedInstanceId: defaultInst.id });
    }

    return all;
  });

  ipcMain.handle('instances:scan', async (event) => {
    assertValidSender(event);
    const detected = await launcherDetector.detectAllInstances();
    for (const inst of detected) {
      registerAuthorizedInstancePaths(inst.rootPath, inst.modsPath);
    }
    return detected;
  });

  ipcMain.handle('instances:selectFolder', async (event) => {
    assertValidSender(event);
    if (!mainWindow) return null;
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Minecraft Directory or Instance Folder',
      properties: ['openDirectory'],
    });

    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }

    const chosen = result.filePaths[0];
    registerAuthorizedInstancePaths(chosen, path.join(chosen, 'mods'));
    return chosen;
  });

  ipcMain.handle('instances:analyzeFolder', async (event, folderPath: string) => {
    assertValidSender(event);
    if (!isPathWithinAuthorizedRoots(folderPath)) {
      throw new Error('Access denied: folder was not authorized via instance scan or file dialog.');
    }
    const inst = launcherDetector.analyzeMinecraftDir(folderPath, path.basename(folderPath), 'custom');
    if (inst) {
      registerAuthorizedInstancePaths(inst.rootPath, inst.modsPath);
    }
    return inst;
  });

  // Settings
  ipcMain.handle('settings:get', async (event) => {
    assertValidSender(event);
    return settingsManager.getSettings();
  });

  ipcMain.handle('settings:save', async (event, newSettings: Partial<AppSettings>) => {
    assertValidSender(event);
    if (!newSettings || typeof newSettings !== 'object') {
      throw new Error('Invalid settings payload');
    }
    const sanitized: Partial<AppSettings> = {};
    if (typeof newSettings.selectedInstanceId === 'string' || newSettings.selectedInstanceId === null) {
      sanitized.selectedInstanceId = newSettings.selectedInstanceId;
    }
    if (Array.isArray(newSettings.customInstances)) {
      sanitized.customInstances = newSettings.customInstances;
      for (const inst of newSettings.customInstances) {
        registerAuthorizedInstancePaths(inst.rootPath, inst.modsPath);
      }
    }
    if (typeof newSettings.maxConcurrentDownloads === 'number') {
      sanitized.maxConcurrentDownloads = Math.min(8, Math.max(1, Math.round(newSettings.maxConcurrentDownloads)));
    }
    if (typeof newSettings.autoResolveDependencies === 'boolean') {
      sanitized.autoResolveDependencies = newSettings.autoResolveDependencies;
    }
    if (typeof newSettings.checkUpdatesOnLaunch === 'boolean') {
      sanitized.checkUpdatesOnLaunch = newSettings.checkUpdatesOnLaunch;
    }
    if (typeof newSettings.activeGameVersion === 'string') {
      sanitized.activeGameVersion = newSettings.activeGameVersion;
    }
    if (typeof newSettings.activeLoader === 'string') {
      sanitized.activeLoader = newSettings.activeLoader;
    }
    if (typeof newSettings.firstLaunchDone === 'boolean') {
      sanitized.firstLaunchDone = newSettings.firstLaunchDone;
    }
    if (typeof newSettings.ramAllocationMB === 'number') {
      sanitized.ramAllocationMB = Math.min(32768, Math.max(1024, Math.round(newSettings.ramAllocationMB)));
    }
    if (typeof newSettings.keepLauncherOpen === 'boolean') {
      sanitized.keepLauncherOpen = newSettings.keepLauncherOpen;
    }
    if (typeof newSettings.maxSnapshots === 'number') {
      sanitized.maxSnapshots = Math.min(50, Math.max(2, Math.round(newSettings.maxSnapshots)));
    }
    return settingsManager.saveSettings(sanitized);
  });

  // Modrinth API
  ipcMain.handle('modrinth:search', async (event, filter: ModSearchFilter) => {
    assertValidSender(event);
    return modrinthClient.searchMods(filter);
  });

  ipcMain.handle('modrinth:getProject', async (event, slugOrId: string) => {
    assertValidSender(event);
    return modrinthClient.getProject(slugOrId);
  });

  ipcMain.handle(
    'modrinth:getVersions',
    async (event, projectId: string, loaders?: string[], gameVersions?: string[]) => {
      assertValidSender(event);
      return modrinthClient.getProjectVersions(projectId, loaders, gameVersions);
    }
  );

  ipcMain.handle('modrinth:getVersion', async (event, versionId: string) => {
    assertValidSender(event);
    return modrinthClient.getVersion(versionId);
  });

  ipcMain.handle(
    'modrinth:resolveDependencies',
    async (event, version: ModVersion, loader: string, gameVersion: string) => {
      assertValidSender(event);
      return modrinthClient.resolveDependencies(version, loader, gameVersion);
    }
  );

  // Installed Mods Management (Strict Instance Root Containment)
  ipcMain.handle('mods:getInstalled', async (event, modsDir: string) => {
    assertValidSender(event);
    if (!isPathWithinAuthorizedRoots(modsDir)) {
      throw new Error('Access denied: target mods directory is outside detected instance roots.');
    }
    return modManager.getInstalledMods(modsDir);
  });

  ipcMain.handle('mods:toggle', async (event, filePath: string) => {
    assertValidSender(event);
    if (
      !isPathWithinAuthorizedRoots(filePath) ||
      (!filePath.endsWith('.jar') && !filePath.endsWith('.jar.disabled'))
    ) {
      throw new Error('Access denied: invalid or unauthorized mod archive path.');
    }
    return modManager.toggleMod(filePath);
  });

  ipcMain.handle('mods:uninstall', async (event, filePath: string) => {
    assertValidSender(event);
    if (
      !isPathWithinAuthorizedRoots(filePath) ||
      (!filePath.endsWith('.jar') && !filePath.endsWith('.jar.disabled'))
    ) {
      throw new Error('Access denied: invalid or unauthorized mod archive path.');
    }
    return modManager.uninstallMod(filePath);
  });

  ipcMain.handle('mods:openFolder', async (event, modsDir: string) => {
    assertValidSender(event);
    if (!isPathWithinAuthorizedRoots(modsDir)) {
      throw new Error('Access denied: target directory is outside authorized instance roots.');
    }
    return modManager.openModsFolder(modsDir);
  });

  // Installation Engine
  ipcMain.handle(
    'installer:installMod',
    async (
      event,
      version: ModVersion,
      modId: string,
      modName: string,
      targetModsDir: string,
      targetLoader: string,
      targetGameVersion: string,
      autoDependencies: boolean
    ) => {
      assertValidSender(event);
      if (!isPathWithinAuthorizedRoots(targetModsDir)) {
        throw new Error('Access denied: target installation path is outside authorized instance roots.');
      }
      return modInstaller.installModWithDependencies(
        version,
        modId,
        modName,
        targetModsDir,
        targetLoader,
        targetGameVersion,
        autoDependencies,
        mainWindow
      );
    }
  );

  ipcMain.handle('installer:cancelDownload', async (event, downloadId: string) => {
    assertValidSender(event);
    modInstaller.cancelDownload(downloadId);
  });

  // System & External Links (Protocol-Restricted)
  ipcMain.handle('system:openExternal', async (event, url: string) => {
    assertValidSender(event);
    if (!isSafeExternalUrl(url)) {
      throw new Error('Blocked unsafe external URI scheme.');
    }
    return shell.openExternal(url);
  });

  ipcMain.handle('system:openLandingPage', async (event) => {
    assertValidSender(event);
    const localLanding = path.resolve(currentDir, '../landing/index.html');
    if (fs.existsSync(localLanding)) {
      return shell.openPath(localLanding);
    }
    return shell.openExternal('https://sculkdock.vercel.app/');
  });

  ipcMain.handle('system:getMemoryStats', async (event) => {
    assertValidSender(event);
    return getMemoryStats();
  });

  ipcMain.handle('system:trimMemory', async (event) => {
    assertValidSender(event);
    try {
      await session.defaultSession.clearCache();
    } catch {
      // Ignore
    }
    try {
      const gcFn = (global as any).gc;
      if (typeof gcFn === 'function') gcFn();
    } catch {
      // Ignore
    }
    return getMemoryStats();
  });

  // =========================================================================
  // PRIORITY 1: Crash Doctor & Pre-Install Compatibility IPC
  // =========================================================================
  ipcMain.handle(
    'doctor:scanHealth',
    async (
      event,
      rootPath: string,
      loader: ModLoader,
      gameVersion: string,
      installedMods?: InstalledMod[]
    ) => {
      assertValidSender(event);
      if (!isPathWithinAuthorizedRoots(rootPath)) {
        throw new Error('Access denied: instance root outside authorized boundaries.');
      }
      return crashDoctor.runHealthScan(rootPath, loader, gameVersion, installedMods);
    }
  );

  ipcMain.handle(
    'doctor:checkCompatibility',
    async (
      event,
      version: ModVersion,
      modId: string,
      modTitle: string,
      targetModsDir: string,
      loader: ModLoader,
      gameVersion: string
    ) => {
      assertValidSender(event);
      if (!isPathWithinAuthorizedRoots(targetModsDir)) {
        throw new Error('Access denied: target mods dir outside authorized boundaries.');
      }
      return crashDoctor.checkModCompatibility(
        version,
        modId,
        modTitle,
        targetModsDir,
        loader,
        gameVersion
      );
    }
  );

  ipcMain.handle(
    'doctor:applyFix',
    async (
      event,
      rootPath: string,
      action: ConflictFixAction,
      loader: ModLoader,
      gameVersion: string
    ) => {
      assertValidSender(event);
      if (!isPathWithinAuthorizedRoots(rootPath)) {
        throw new Error('Access denied: instance root outside authorized boundaries.');
      }
      if (await launcherDetector.isGameRunningForRoot(rootPath)) {
        throw new Error('Close Minecraft before applying automated Crash Doctor repairs.');
      }

      const maxSnapshots = settingsManager.getSettings().maxSnapshots || 12;
      const snap = await vaultProfiles.createSnapshot(
        rootPath,
        `Before fix: ${action.label}`,
        'pre-fix',
        maxSnapshots
      );

      if (action.kind === 'disable_file' && action.targetFilePath) {
        if (!isPathWithinAuthorizedRoots(action.targetFilePath)) {
          throw new Error('Access denied: target file outside authorized boundaries.');
        }
        if (fs.existsSync(action.targetFilePath)) {
          await modManager.toggleMod(action.targetFilePath);
        }
      } else if (action.kind === 'delete_file' && action.targetFilePath) {
        if (!isPathWithinAuthorizedRoots(action.targetFilePath)) {
          throw new Error('Access denied: target file outside authorized boundaries.');
        }
        if (fs.existsSync(action.targetFilePath)) {
          await modManager.uninstallMod(action.targetFilePath);
        }
      } else if (action.kind === 'install_mod' && action.suggestedVersion) {
        const modsDir = path.join(rootPath, 'mods');
        await modInstaller.installModWithDependencies(
          action.suggestedVersion,
          action.projectId || action.suggestedVersion.project_id,
          action.projectName || action.suggestedVersion.name,
          modsDir,
          loader,
          gameVersion,
          true,
          mainWindow
        );
      } else if (action.kind === 'install_java') {
        const targetJava = action.javaMajor || runtimeService.getRecommendedJavaMajor(gameVersion);
        await runtimeService.installPortableJava(rootPath, targetJava, true);
      } else if (action.kind === 'install_loader' && action.loaderTarget) {
        await runtimeService.installModLoader({
          rootPath,
          loader: action.loaderTarget,
          gameVersion: action.gameVersion || gameVersion,
        });
      }

      return { applied: true, snapshotId: snap.id };
    }
  );

  // =========================================================================
  // PRIORITY 2: Vault Profiles & Snapshots IPC
  // =========================================================================
  ipcMain.handle(
    'profiles:getState',
    async (event, rootPath: string, loader?: ModLoader, gameVersion?: string) => {
      assertValidSender(event);
      if (!isPathWithinAuthorizedRoots(rootPath)) {
        throw new Error('Access denied: instance root outside authorized boundaries.');
      }
      return vaultProfiles.getState(rootPath, loader, gameVersion);
    }
  );

  ipcMain.handle(
    'profiles:create',
    async (
      event,
      rootPath: string,
      name: string,
      loader: ModLoader,
      gameVersion: string,
      cloneActiveMods: boolean
    ) => {
      assertValidSender(event);
      if (!isPathWithinAuthorizedRoots(rootPath)) {
        throw new Error('Access denied: instance root outside authorized boundaries.');
      }
      return vaultProfiles.createProfile(rootPath, name, loader, gameVersion, cloneActiveMods);
    }
  );

  ipcMain.handle(
    'profiles:switch',
    async (event, rootPath: string, profileId: string, maxSnapshots?: number) => {
      assertValidSender(event);
      if (!isPathWithinAuthorizedRoots(rootPath)) {
        throw new Error('Access denied: instance root outside authorized boundaries.');
      }
      return vaultProfiles.switchProfile(rootPath, profileId, maxSnapshots || 12);
    }
  );

  ipcMain.handle('profiles:delete', async (event, rootPath: string, profileId: string) => {
    assertValidSender(event);
    if (!isPathWithinAuthorizedRoots(rootPath)) {
      throw new Error('Access denied: instance root outside authorized boundaries.');
    }
    return vaultProfiles.deleteProfile(rootPath, profileId);
  });

  ipcMain.handle(
    'profiles:createSnapshot',
    async (
      event,
      rootPath: string,
      label: string,
      reason?: VaultSnapshot['reason'],
      maxSnapshots?: number
    ) => {
      assertValidSender(event);
      if (!isPathWithinAuthorizedRoots(rootPath)) {
        throw new Error('Access denied: instance root outside authorized boundaries.');
      }
      return vaultProfiles.createSnapshot(rootPath, label, reason || 'manual', maxSnapshots || 12);
    }
  );

  ipcMain.handle('profiles:restoreSnapshot', async (event, rootPath: string, snapshotId: string) => {
    assertValidSender(event);
    if (!isPathWithinAuthorizedRoots(rootPath)) {
      throw new Error('Access denied: instance root outside authorized boundaries.');
    }
    return vaultProfiles.restoreSnapshot(rootPath, snapshotId);
  });

  ipcMain.handle('profiles:deleteSnapshot', async (event, rootPath: string, snapshotId: string) => {
    assertValidSender(event);
    if (!isPathWithinAuthorizedRoots(rootPath)) {
      throw new Error('Access denied: instance root outside authorized boundaries.');
    }
    return vaultProfiles.deleteSnapshot(rootPath, snapshotId);
  });

  ipcMain.handle('profiles:pruneSnapshots', async (event, rootPath: string, keepCount?: number) => {
    assertValidSender(event);
    if (!isPathWithinAuthorizedRoots(rootPath)) {
      throw new Error('Access denied: instance root outside authorized boundaries.');
    }
    return vaultProfiles.pruneSnapshots(rootPath, keepCount || 5);
  });

  // =========================================================================
  // PRIORITY 3: Shaders & Resource Packs IPC
  // =========================================================================
  ipcMain.handle('content:getShaderStatus', async (event, rootPath: string) => {
    assertValidSender(event);
    if (!isPathWithinAuthorizedRoots(rootPath)) {
      throw new Error('Access denied: instance root outside authorized boundaries.');
    }
    return contentManager.getShaderStatus(rootPath);
  });

  ipcMain.handle(
    'content:getInstalledPacks',
    async (event, rootPath: string, contentType: 'shader' | 'resourcepack') => {
      assertValidSender(event);
      if (!isPathWithinAuthorizedRoots(rootPath)) {
        throw new Error('Access denied: instance root outside authorized boundaries.');
      }
      return contentManager.getInstalledPacks(rootPath, contentType);
    }
  );

  ipcMain.handle(
    'content:installPack',
    async (
      event,
      version: ModVersion,
      projectId: string,
      projectTitle: string,
      rootPath: string,
      contentType: 'shader' | 'resourcepack'
    ) => {
      assertValidSender(event);
      if (!isPathWithinAuthorizedRoots(rootPath)) {
        throw new Error('Access denied: instance root outside authorized boundaries.');
      }
      const primary = version.files.find((f) => f.primary) || version.files[0];
      if (!primary) throw new Error('No downloadable archive found for this pack version.');
      const targetDir = path.join(
        rootPath,
        contentType === 'shader' ? 'shaderpacks' : 'resourcepacks'
      );
      return modInstaller.installVersionFile(primary, projectId, projectTitle, targetDir, mainWindow);
    }
  );

  ipcMain.handle('content:togglePack', async (event, rootPath: string, filePath: string) => {
    assertValidSender(event);
    if (!isPathWithinAuthorizedRoots(rootPath) || !isPathWithinAuthorizedRoots(filePath)) {
      throw new Error('Access denied: pack path outside authorized boundaries.');
    }
    return contentManager.togglePack(rootPath, filePath);
  });

  ipcMain.handle(
    'content:setActiveShader',
    async (event, rootPath: string, shaderFileName: string | null) => {
      assertValidSender(event);
      if (!isPathWithinAuthorizedRoots(rootPath)) {
        throw new Error('Access denied: instance root outside authorized boundaries.');
      }
      return contentManager.setActiveShader(rootPath, shaderFileName);
    }
  );

  ipcMain.handle(
    'content:reorderResourcePacks',
    async (event, rootPath: string, orderedFilenames: string[]) => {
      assertValidSender(event);
      if (!isPathWithinAuthorizedRoots(rootPath)) {
        throw new Error('Access denied: instance root outside authorized boundaries.');
      }
      return contentManager.reorderResourcePacks(rootPath, orderedFilenames);
    }
  );

  ipcMain.handle('content:deletePack', async (event, rootPath: string, filePath: string) => {
    assertValidSender(event);
    if (!isPathWithinAuthorizedRoots(rootPath) || !isPathWithinAuthorizedRoots(filePath)) {
      throw new Error('Access denied: pack path outside authorized boundaries.');
    }
    return contentManager.deletePack(rootPath, filePath);
  });

  // =========================================================================
  // PRIORITY 4: Shareable Modpacks (.mrpack & MV1 Share Codes) IPC
  // =========================================================================
  ipcMain.handle(
    'modpacks:exportMrpackDialog',
    async (
      event,
      rootPath: string,
      options: MrpackExportOptions,
      loader: ModLoader,
      gameVersion: string
    ) => {
      assertValidSender(event);
      if (!isPathWithinAuthorizedRoots(rootPath) || !mainWindow) {
        throw new Error('Access denied: instance root outside authorized boundaries.');
      }
      const slug = (options.name || 'sculkdock-pack').toLowerCase().replace(/[^a-z0-9-_]+/g, '-');
      const saveResult = await dialog.showSaveDialog(mainWindow, {
        title: 'Export SculkDock Modpack (.mrpack)',
        defaultPath: `${slug}-${options.versionId || '1.0.0'}.mrpack`,
        filters: [{ name: 'Modrinth Modpack', extensions: ['mrpack'] }],
      });
      if (saveResult.canceled || !saveResult.filePath) return null;
      return modpackService.exportMrpackFile(
        rootPath,
        saveResult.filePath,
        options,
        loader,
        gameVersion
      );
    }
  );

  ipcMain.handle(
    'modpacks:exportShareCode',
    async (
      event,
      rootPath: string,
      options: MrpackExportOptions,
      loader: ModLoader,
      gameVersion: string
    ) => {
      assertValidSender(event);
      if (!isPathWithinAuthorizedRoots(rootPath)) {
        throw new Error('Access denied: instance root outside authorized boundaries.');
      }
      return modpackService.exportShareCode(rootPath, options, loader, gameVersion);
    }
  );

  ipcMain.handle(
    'modpacks:pickAndInspectMrpack',
    async (event, rootPath: string, loader: ModLoader, gameVersion: string) => {
      assertValidSender(event);
      if (!isPathWithinAuthorizedRoots(rootPath) || !mainWindow) {
        throw new Error('Access denied: instance root outside authorized boundaries.');
      }
      const openResult = await dialog.showOpenDialog(mainWindow, {
        title: 'Import Modrinth Modpack (.mrpack)',
        filters: [{ name: 'Modrinth Modpack', extensions: ['mrpack'] }],
        properties: ['openFile'],
      });
      if (openResult.canceled || openResult.filePaths.length === 0) return null;
      const chosenPath = openResult.filePaths[0];
      authorizedRoots.add(path.resolve(chosenPath).toLowerCase());
      const preview = await modpackService.inspectMrpackFile(chosenPath, rootPath, loader, gameVersion);
      return { ...preview, resolvedFilePath: chosenPath };
    }
  );

  ipcMain.handle(
    'modpacks:inspectMrpackPath',
    async (event, filePath: string, rootPath: string, loader: ModLoader, gameVersion: string) => {
      assertValidSender(event);
      if (!isPathWithinAuthorizedRoots(rootPath)) {
        throw new Error('Access denied: instance root outside authorized boundaries.');
      }
      return modpackService.inspectMrpackFile(filePath, rootPath, loader, gameVersion);
    }
  );

  ipcMain.handle(
    'modpacks:inspectShareCode',
    async (event, shareCode: string, rootPath: string, loader: ModLoader, gameVersion: string) => {
      assertValidSender(event);
      if (!isPathWithinAuthorizedRoots(rootPath)) {
        throw new Error('Access denied: instance root outside authorized boundaries.');
      }
      return modpackService.inspectShareCode(shareCode, rootPath, loader, gameVersion);
    }
  );

  ipcMain.handle(
    'modpacks:inspectModrinthVersion',
    async (event, version: ModVersion, rootPath: string, loader: ModLoader, gameVersion: string) => {
      assertValidSender(event);
      if (!isPathWithinAuthorizedRoots(rootPath)) {
        throw new Error('Access denied: instance root outside authorized boundaries.');
      }
      return modpackService.inspectModrinthModpackVersion(
        version,
        rootPath,
        loader,
        gameVersion,
        mainWindow
      );
    }
  );

  // =========================================================================
  // PRIORITY 5: Mod Loader & Java Runtime Auto-Installer IPC
  // =========================================================================
  ipcMain.handle(
    'runtime:getEnvironmentStatus',
    async (event, rootPath: string, activeGameVersion: string) => {
      assertValidSender(event);
      if (!isPathWithinAuthorizedRoots(rootPath)) {
        throw new Error('Access denied: instance root outside authorized boundaries.');
      }
      return runtimeService.getEnvironmentStatus(rootPath, activeGameVersion);
    }
  );

  ipcMain.handle('runtime:bindJava', async (event, rootPath: string, javaExePath: string) => {
    assertValidSender(event);
    if (!isPathWithinAuthorizedRoots(rootPath)) {
      throw new Error('Access denied: instance root outside authorized boundaries.');
    }
    return runtimeService.bindJavaToInstance(rootPath, javaExePath);
  });

  ipcMain.handle(
    'runtime:installPortableJava',
    async (event, rootPath: string, majorVersion: 8 | 17 | 21, bindToInstance = true) => {
      assertValidSender(event);
      if (!isPathWithinAuthorizedRoots(rootPath)) {
        throw new Error('Access denied: instance root outside authorized boundaries.');
      }
      return runtimeService.installPortableJava(rootPath, majorVersion, bindToInstance);
    }
  );

  ipcMain.handle(
    'runtime:getLoaderVersions',
    async (event, loader: Exclude<ModLoader, 'all'>, gameVersion: string) => {
      assertValidSender(event);
      return runtimeService.fetchAvailableLoaderVersions(loader, gameVersion);
    }
  );

  ipcMain.handle('runtime:installLoader', async (event, options: LoaderInstallOptions) => {
    assertValidSender(event);
    if (!isPathWithinAuthorizedRoots(options.rootPath)) {
      throw new Error('Access denied: instance root outside authorized boundaries.');
    }
    return runtimeService.installModLoader(options);
  });

  // =========================================================================
  // PRIORITY 6: Safe Bulk Mod Updater & MC Version Upgrade Migrator IPC
  // =========================================================================
  ipcMain.handle(
    'updater:plan',
    async (
      event,
      rootPath: string,
      sourceLoader: ModLoader,
      sourceVersion: string,
      targetLoader: Exclude<ModLoader, 'all'>,
      targetVersion: string,
      installedMods?: InstalledMod[]
    ) => {
      assertValidSender(event);
      if (!isPathWithinAuthorizedRoots(rootPath)) {
        throw new Error('Access denied: instance root outside authorized boundaries.');
      }
      return updaterMigrator.buildMigrationPlan(
        rootPath,
        sourceLoader,
        sourceVersion,
        targetLoader,
        targetVersion,
        installedMods
      );
    }
  );

  ipcMain.handle(
    'updater:execute',
    async (
      event,
      options: MigrationExecuteOptions,
      sourceLoader: ModLoader,
      sourceVersion: string
    ) => {
      assertValidSender(event);
      if (!isPathWithinAuthorizedRoots(options.rootPath)) {
        throw new Error('Access denied: instance root outside authorized boundaries.');
      }
      return updaterMigrator.executeMigrationPlan(options, sourceLoader, sourceVersion, mainWindow);
    }
  );

  // =========================================================================
  // PRIORITY 7: System-Aware Modpack & Hardware Advisor IPC
  // =========================================================================
  ipcMain.handle('hardware:getProfile', async (event, forceRefresh = false) => {
    assertValidSender(event);
    return hardwareProfiler.getHardwareProfile(Boolean(forceRefresh));
  });

  ipcMain.handle(
    'hardware:getModpackRecommendations',
    async (
      event,
      loader: ModLoader,
      gameVersion: string,
      playstyle?: ModpackPlaystyle,
      forceRefreshHardware = false
    ) => {
      assertValidSender(event);
      return hardwareProfiler.getModpackRecommendations(
        loader,
        gameVersion,
        playstyle,
        Boolean(forceRefreshHardware)
      );
    }
  );

  ipcMain.handle('window:minimize', (event) => {
    assertValidSender(event);
    mainWindow?.minimize();
  });

  ipcMain.handle('window:toggleMaximize', (event) => {
    assertValidSender(event);
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
    return mainWindow.isMaximized();
  });

  ipcMain.handle('window:close', (event) => {
    assertValidSender(event);
    mainWindow?.close();
  });

  ipcMain.handle('window:isMaximized', (event) => {
    assertValidSender(event);
    return mainWindow ? mainWindow.isMaximized() : false;
  });

  ipcMain.handle(
    'modpacks:installFromSource',
    async (
      event,
      sourceKeyOrPath: string,
      rootPath: string,
      installOptions: MrpackInstallOptions,
      loader: ModLoader,
      gameVersion: string
    ) => {
      assertValidSender(event);
      if (!isPathWithinAuthorizedRoots(rootPath)) {
        throw new Error('Access denied: instance root outside authorized boundaries.');
      }
      return modpackService.installPackFromSource(
        sourceKeyOrPath,
        rootPath,
        installOptions,
        loader,
        gameVersion,
        mainWindow
      );
    }
  );

  // =========================================================================
  // PRIORITY 8: Free 3D Skin Library & Resource Pack Applier IPC
  // =========================================================================
  ipcMain.handle('skins:fetchTexture', async (event, textureUrl: string) => {
    assertValidSender(event);
    return skinService.fetchSkinDataUrl(textureUrl);
  });

  ipcMain.handle('skins:lookupUsername', async (event, username: string) => {
    assertValidSender(event);
    return skinService.lookupByUsername(username);
  });

  ipcMain.handle('skins:getCommunity', async (event, page = 1) => {
    assertValidSender(event);
    return skinService.getCommunitySkins(page);
  });

  ipcMain.handle('skins:importLocal', async (event) => {
    assertValidSender(event);
    return skinService.importLocalSkin(mainWindow);
  });

  ipcMain.handle('skins:savePng', async (event, dataUrl: string, suggestedName: string) => {
    assertValidSender(event);
    return skinService.saveSkinPng(mainWindow, dataUrl, suggestedName);
  });

  ipcMain.handle(
    'skins:applyResourcePack',
    async (
      event,
      rootPath: string,
      dataUrl: string,
      skinName: string,
      variant: SkinModelVariant
    ) => {
      assertValidSender(event);
      if (!isPathWithinAuthorizedRoots(rootPath)) {
        throw new Error('Access denied: instance root outside authorized boundaries.');
      }
      return skinService.applySkinResourcePack(rootPath, dataUrl, skinName, variant);
    }
  );

  ipcMain.handle('skins:getAppliedStatus', async (event, rootPath: string) => {
    assertValidSender(event);
    if (!isPathWithinAuthorizedRoots(rootPath)) {
      return { installed: false, active: false };
    }
    return skinService.getAppliedSkinPackStatus(rootPath);
  });

  ipcMain.handle('skins:removeAppliedPack', async (event, rootPath: string) => {
    assertValidSender(event);
    if (!isPathWithinAuthorizedRoots(rootPath)) {
      throw new Error('Access denied: instance root outside authorized boundaries.');
    }
    return skinService.removeAppliedSkinPack(rootPath);
  });

  // =========================================================================
  // PRIORITY 9: App Self-Update Notifier (GitHub Releases Only)
  // =========================================================================
  ipcMain.handle('appUpdate:getCurrentVersion', async (event) => {
    assertValidSender(event);
    return appUpdateService.getCurrentVersion();
  });

  ipcMain.handle('appUpdate:check', async (event, forceRefresh = false) => {
    assertValidSender(event);
    return appUpdateService.checkForUpdates(Boolean(forceRefresh));
  });

  // =========================================================================
  // PRIORITY 10: Co-Op Multiplayer Tunnel Hub, SLP Pinger & Friend Sync
  // =========================================================================
  ipcMain.handle('coop:getToolsStatus', async (event) => {
    assertValidSender(event);
    return coopService.probeSystemTools();
  });

  ipcMain.handle('coop:detectLanPorts', async (event, rootPath?: string) => {
    assertValidSender(event);
    if (rootPath && !isPathWithinAuthorizedRoots(rootPath)) {
      throw new Error('Access denied: instance root outside authorized boundaries.');
    }
    return coopService.detectLocalGamePorts(rootPath);
  });

  ipcMain.handle('coop:pingServer', async (event, host: string, port = 25565) => {
    assertValidSender(event);
    return coopService.pingMinecraftServer(host, port);
  });

  ipcMain.handle(
    'coop:startTunnel',
    async (
      event,
      provider: CoopTunnelProvider,
      localPort: number,
      pinggyToken?: string
    ) => {
      assertValidSender(event);
      const state = await coopService.startTunnel(provider, localPort, pinggyToken, mainWindow);
      if (state.status === 'online' && state.publicAddress) {
        friendsService.setLocalPresence({ status: 'hosting', liveAddress: state.publicAddress });
        friendsService.syncWithRelay().catch(() => {});
      }
      return state;
    }
  );

  ipcMain.handle('coop:stopTunnel', async (event) => {
    assertValidSender(event);
    const state = await coopService.stopTunnel(mainWindow);
    friendsService.setLocalPresence({ status: 'online', liveAddress: null });
    friendsService.syncWithRelay().catch(() => {});
    return state;
  });

  ipcMain.handle('coop:getTunnelState', async (event) => {
    assertValidSender(event);
    return coopService.getTunnelState();
  });

  // =========================================================================
  // PRIORITY 13: Built-In Local Server Host (Zero-Mod Offline/Online Worlds)
  // =========================================================================
  ipcMain.handle('localServer:getVersions', async (event) => {
    assertValidSender(event);
    return localServerService.getAvailableVersions();
  });

  ipcMain.handle('localServer:listWorlds', async (event) => {
    assertValidSender(event);
    return localServerService.listWorlds();
  });

  ipcMain.handle('localServer:saveWorld', async (event, config: LocalServerWorldConfig) => {
    assertValidSender(event);
    return localServerService.saveWorld(config);
  });

  ipcMain.handle('localServer:deleteWorld', async (event, worldId: string) => {
    assertValidSender(event);
    return localServerService.deleteWorld(worldId);
  });

  ipcMain.handle('localServer:pickDatapacks', async (event) => {
    assertValidSender(event);
    return localServerService.pickDatapacks(mainWindow);
  });

  ipcMain.handle('localServer:openWorldFolder', async (event, worldId: string) => {
    assertValidSender(event);
    return localServerService.openWorldFolder(worldId);
  });

  ipcMain.handle('localServer:getState', async (event) => {
    assertValidSender(event);
    return localServerService.getState();
  });

  ipcMain.handle('localServer:startWorld', async (event, config: LocalServerWorldConfig) => {
    assertValidSender(event);
    const result = await localServerService.startWorld(config, mainWindow);
    if (config.autoStartTunnel && result.serverState.status === 'online') {
      try {
        const tunnelState = await coopService.startTunnel(
          config.tunnelProvider || 'pinggy',
          config.port,
          undefined,
          mainWindow
        );
        result.tunnelState = tunnelState;
        if (tunnelState.status === 'online' && tunnelState.publicAddress) {
          friendsService.setLocalPresence({
            status: 'hosting',
            liveAddress: tunnelState.publicAddress,
          });
          friendsService.syncWithRelay().catch(() => {});
        }
      } catch (err) {
        appendMainLog(
          'WARN',
          `Auto-tunnel failed after server boot: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    }
    return result;
  });

  ipcMain.handle('localServer:stopServer', async (event) => {
    assertValidSender(event);
    await coopService.stopTunnel(mainWindow).catch(() => {});
    const state = await localServerService.stopServer(mainWindow);
    friendsService.setLocalPresence({ status: 'online', liveAddress: null });
    friendsService.syncWithRelay().catch(() => {});
    return state;
  });

  ipcMain.handle('localServer:sendCommand', async (event, cmd: string) => {
    assertValidSender(event);
    return localServerService.sendCommand(cmd);
  });

  // =========================================================================
  // PRIORITY 11: SculkDock Play Engine (Accounts + Game Launcher)
  // =========================================================================
  ipcMain.handle('accounts:getState', async (event) => {
    assertValidSender(event);
    return accountService.getAccountsState();
  });

  ipcMain.handle('accounts:addOffline', async (event, username: string) => {
    assertValidSender(event);
    return accountService.addOfflineAccount(username);
  });

  ipcMain.handle('accounts:setQuickOffline', async (event, username: string) => {
    assertValidSender(event);
    return accountService.setQuickOfflineUsername(username);
  });

  ipcMain.handle('accounts:signInMicrosoft', async (event) => {
    assertValidSender(event);
    return accountService.signInWithMicrosoft(mainWindow);
  });

  ipcMain.handle('accounts:select', async (event, accountId: string) => {
    assertValidSender(event);
    return accountService.selectAccount(accountId);
  });

  ipcMain.handle('accounts:remove', async (event, accountId: string) => {
    assertValidSender(event);
    return accountService.removeAccount(accountId);
  });

  ipcMain.handle('launcher:getVersions', async (event, rootPath: string) => {
    assertValidSender(event);
    if (!isPathWithinAuthorizedRoots(rootPath)) {
      throw new Error('Access denied: instance root outside authorized boundaries.');
    }
    return gameLauncherService.getLaunchableVersions(rootPath);
  });

  ipcMain.handle('launcher:getProgress', async (event) => {
    assertValidSender(event);
    return gameLauncherService.getProgressState();
  });

  ipcMain.handle('launcher:getLogs', async (event) => {
    assertValidSender(event);
    return gameLauncherService.getConsoleLogs();
  });

  ipcMain.handle('launcher:clearLogs', async (event) => {
    assertValidSender(event);
    gameLauncherService.clearConsoleLogs();
  });

  ipcMain.handle('launcher:launch', async (event, request: LaunchGameRequest) => {
    assertValidSender(event);
    if (!request?.instanceRoot || !isPathWithinAuthorizedRoots(request.instanceRoot)) {
      throw new Error('Access denied: launch root outside authorized boundaries.');
    }
    gameLauncherService.setWindow(mainWindow);
    return gameLauncherService.launchGame(request);
  });

  ipcMain.handle('launcher:stop', async (event) => {
    assertValidSender(event);
    return gameLauncherService.stopGameOrCancel();
  });

  // =========================================================================
  // PRIORITY 12: SculkDock Friends & Squad Co-Op Presence System
  // =========================================================================
  ipcMain.handle('friends:getState', async (event) => {
    assertValidSender(event);
    return friendsService.getState();
  });

  ipcMain.handle(
    'friends:updateProfile',
    async (event, updates: { displayName?: string; sharePresence?: boolean }) => {
      assertValidSender(event);
      return friendsService.updateProfile(updates || {});
    }
  );

  ipcMain.handle('friends:configureRelay', async (event, relayUrl: string) => {
    assertValidSender(event);
    return friendsService.configureRelay(relayUrl);
  });

  ipcMain.handle(
    'friends:exportMyCard',
    async (
      event,
      liveBundle?: { liveAddress?: string; syncCode?: string; mcVersion?: string; loader?: string }
    ) => {
      assertValidSender(event);
      return friendsService.exportMyFriendCard(liveBundle);
    }
  );

  ipcMain.handle('friends:addFromInput', async (event, rawInput: string) => {
    assertValidSender(event);
    return friendsService.addFriendFromInput(rawInput);
  });

  ipcMain.handle('friends:sendRelayRequest', async (event, targetFriendCode: string) => {
    assertValidSender(event);
    return friendsService.sendRelayFriendRequest(targetFriendCode);
  });

  ipcMain.handle('friends:acceptRelayRequest', async (event, fromFriendCode: string) => {
    assertValidSender(event);
    return friendsService.acceptRelayRequest(fromFriendCode);
  });

  ipcMain.handle('friends:removeFriend', async (event, friendCode: string, alsoBlock = false) => {
    assertValidSender(event);
    return friendsService.removeFriend(friendCode, Boolean(alsoBlock));
  });

  ipcMain.handle('friends:pingFriend', async (event, friendCode: string) => {
    assertValidSender(event);
    return friendsService.pingFriendServer(friendCode);
  });

  ipcMain.handle(
    'friends:syncRelay',
    async (event, overrideHeartbeat?: FriendPresenceHeartbeat) => {
      assertValidSender(event);
      if (overrideHeartbeat) {
        friendsService.setLocalPresence(overrideHeartbeat);
      }
      return friendsService.syncWithRelay(overrideHeartbeat);
    }
  );

  // =========================================================================
  // PRIORITY 13: External Launcher Integration (Legacy LL.exe / Modrinth / MC)
  // =========================================================================
  ipcMain.handle('externalLauncher:detect', async (event) => {
    assertValidSender(event);
    const settings = settingsManager.getSettings();
    return externalLauncherService.detectLaunchers(settings.customLauncherExePath);
  });

  ipcMain.handle('externalLauncher:pickExe', async (event) => {
    assertValidSender(event);
    const picked = await externalLauncherService.pickExecutable(mainWindow);
    if (picked) {
      settingsManager.saveSettings({ customLauncherExePath: picked.exePath });
    }
    return picked;
  });

  ipcMain.handle('externalLauncher:launch', async (event, exePath: string) => {
    assertValidSender(event);
    return externalLauncherService.launchExternal(exePath);
  });
}
