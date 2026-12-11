import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import AdmZip from 'adm-zip';
import { spawn, ChildProcess } from 'child_process';
import { BrowserWindow } from 'electron';
import {
  LaunchableVersionEntry,
  LauncherProgressState,
  LaunchGameRequest,
  ModLoader,
} from '../../src/types';
import { getGameFlavorPreset } from '../../src/utils/gameFlavors';
import { AccountService } from './accountService';
import { RuntimeService } from './runtimeService';
import { ModrinthClient } from './modrinthClient';
import { ModInstaller } from './modInstaller';
import {
  buildLaunchCliArguments,
  mavenCoordinateToRelativePath,
  mergeVersionJsonChain,
  MergedMinecraftVersionJson,
  RawMinecraftVersionJson,
} from './launcherCore';
import { resolveSafeChildPath } from './pathSafety';

const MOJANG_MANIFEST_URL = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';

const TRUSTED_DOWNLOAD_HOSTS = [
  'piston-meta.mojang.com',
  'piston-data.mojang.com',
  'launchermeta.mojang.com',
  'launcher.mojang.com',
  'libraries.minecraft.net',
  'resources.download.minecraft.net',
  'meta.fabricmc.net',
  'maven.fabricmc.net',
  'meta.quiltmc.org',
  'maven.quiltmc.org',
  'maven.neoforged.net',
  'files.minecraftforge.net',
  'maven.minecraftforge.net',
  'repo1.maven.org',
];

interface MojangManifestVersion {
  id: string;
  type: string;
  url: string;
  releaseTime: string;
}

interface DownloadTask {
  url: string;
  destPath: string;
  sha1?: string;
  expectedSize?: number;
  relPath?: string;
  sharedRoots?: string[];
}

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

const DEFAULT_PROGRESS: LauncherProgressState = {
  phase: 'idle',
  message: 'Ready to launch Minecraft',
  completedFiles: 0,
  totalFiles: 0,
  percentage: 0,
  versionId: null,
  instanceRoot: null,
  pid: null,
  lastExitCode: null,
  error: null,
};

export class GameLauncherService {
  private accountService: AccountService;
  private runtimeService: RuntimeService;
  private modrinthClient: ModrinthClient;
  private modInstaller: ModInstaller;
  private cachedManifest: { fetchedAt: number; versions: MojangManifestVersion[] } | null = null;
  private state: LauncherProgressState = { ...DEFAULT_PROGRESS };
  private logs: string[] = [];
  private activeChild: ChildProcess | null = null;
  private launchAbort: AbortController | null = null;
  private win: BrowserWindow | null = null;

  constructor(
    accountService: AccountService,
    runtimeService: RuntimeService,
    modrinthClient: ModrinthClient,
    modInstaller: ModInstaller
  ) {
    this.accountService = accountService;
    this.runtimeService = runtimeService;
    this.modrinthClient = modrinthClient;
    this.modInstaller = modInstaller;
  }

  public setWindow(win: BrowserWindow | null): void {
    this.win = win;
  }

  public getProgressState(): LauncherProgressState {
    return { ...this.state };
  }

  public getConsoleLogs(): string[] {
    return [...this.logs];
  }

  public clearConsoleLogs(): void {
    this.logs = [];
    this.emitLog('[SculkDock] Console cleared.');
  }

  private emitProgress(patch: Partial<LauncherProgressState>): void {
    this.state = { ...this.state, ...patch };
    if (this.win && !this.win.isDestroyed()) {
      this.win.webContents.send('launcher:progress', { ...this.state });
    }
  }

  private emitLog(line: string): void {
    const clean = line.replace(/\r$/, '');
    if (!clean) return;
    this.logs.push(clean);
    if (this.logs.length > 400) {
      this.logs = this.logs.slice(-400);
    }
    if (this.win && !this.win.isDestroyed()) {
      this.win.webContents.send('launcher:log', clean);
    }
  }

  private assertTrustedUrl(rawUrl: string): URL {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:') {
      throw new Error(`Blocked non-HTTPS URL: ${rawUrl}`);
    }
    const host = u.hostname.toLowerCase();
    const ok = TRUSTED_DOWNLOAD_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
    if (!ok) {
      throw new Error(`Blocked untrusted launcher asset host: ${host}`);
    }
    return u;
  }

  private async fileMatchesSha1Async(
    filePath: string,
    expectedSha1?: string,
    expectedSize?: number
  ): Promise<boolean> {
    try {
      const stat = await fs.promises.stat(filePath);
      if (!stat.isFile()) return false;
      if (typeof expectedSize === 'number' && expectedSize >= 0 && stat.size !== expectedSize) {
        return false;
      }
      if (!expectedSha1) return stat.size > 0;
      const actual = await new Promise<string>((resolve, reject) => {
        const hash = crypto.createHash('sha1');
        const stream = fs.createReadStream(filePath, { highWaterMark: 65536 });
        stream.on('data', (chunk) => hash.update(chunk));
        stream.on('end', () => resolve(hash.digest('hex')));
        stream.on('error', reject);
      });
      return actual.toLowerCase() === expectedSha1.toLowerCase();
    } catch {
      return false;
    }
  }

  private async fetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
    this.assertTrustedUrl(url);
    const res = await fetch(url, {
      signal,
      headers: {
        'User-Agent': 'SculkDock/1.0.4 (GameLauncher; +https://sculkdock.vercel.app)',
        Accept: 'application/json',
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} fetching ${url}`);
    }
    return (await res.json()) as T;
  }

  private getSharedResourceRoots(instanceRoot: string): string[] {
    const resolved = path.resolve(instanceRoot);
    const parent = path.dirname(resolved);
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    const candidates = [
      resolved,
      parent,
      path.join(appData, '.tlauncher', 'legacy', 'Minecraft'),
      path.join(appData, '.tlauncher', 'legacy', 'Minecraft', 'game'),
      path.join(appData, '.minecraft'),
      path.join(appData, 'ModrinthApp', 'meta'),
    ];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const c of candidates) {
      const r = path.resolve(c);
      const k = r.toLowerCase();
      if (!seen.has(k) && fs.existsSync(r)) {
        seen.add(k);
        out.push(r);
      }
    }
    return out;
  }

  private async tryReuseFromSharedRootsAsync(
    task: DownloadTask,
    signal?: AbortSignal
  ): Promise<boolean> {
    if (!task.relPath || !task.sharedRoots || task.sharedRoots.length === 0) return false;
    for (const root of task.sharedRoots) {
      if (signal?.aborted) return false;
      const src = path.join(root, task.relPath);
      if (path.resolve(src).toLowerCase() === path.resolve(task.destPath).toLowerCase()) continue;
      if (await this.fileMatchesSha1Async(src, task.sha1, task.expectedSize)) {
        await fs.promises.mkdir(path.dirname(task.destPath), { recursive: true });
        await fs.promises.copyFile(src, task.destPath);
        return true;
      }
    }
    return false;
  }

  private async downloadWithSha1(task: DownloadTask, signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) throw new Error('Launch cancelled by user.');
    if (await this.fileMatchesSha1Async(task.destPath, task.sha1, task.expectedSize)) {
      return;
    }
    if (await this.tryReuseFromSharedRootsAsync(task, signal)) {
      return;
    }

    let currentUrl = task.url;
    let res: Response | null = null;
    for (let redirects = 0; redirects < 6; redirects++) {
      this.assertTrustedUrl(currentUrl);
      const r = await fetch(currentUrl, {
        signal,
        redirect: 'manual',
        headers: { 'User-Agent': 'SculkDock/1.1.3' },
      });
      if (r.status >= 300 && r.status < 400) {
        const loc = r.headers.get('location');
        if (!loc) throw new Error(`Redirect missing Location header from ${currentUrl}`);
        currentUrl = new URL(loc, currentUrl).toString();
        continue;
      }
      res = r;
      break;
    }

    if (!res || !res.ok) {
      throw new Error(`HTTP ${res?.status ?? 'ERR'} downloading ${task.url}`);
    }

    const buf = Buffer.from(await res.arrayBuffer());
    if (task.sha1) {
      const actual = crypto.createHash('sha1').update(buf).digest('hex').toLowerCase();
      if (actual !== task.sha1.toLowerCase()) {
        throw new Error(`SHA-1 mismatch on ${path.basename(task.destPath)}`);
      }
    }

    await fs.promises.mkdir(path.dirname(task.destPath), { recursive: true });
    const tmpPath = `${task.destPath}.tmp-${Date.now()}-${Math.random().toString(16).slice(2, 7)}`;
    await fs.promises.writeFile(tmpPath, buf);
    await fs.promises.rename(tmpPath, task.destPath);
  }

  private async runPool(
    tasks: DownloadTask[],
    concurrency: number,
    phase: LauncherProgressState['phase'],
    labelPrefix: string,
    signal?: AbortSignal
  ): Promise<void> {
    if (tasks.length === 0) return;
    let cursor = 0;
    let done = 0;
    let lastEmitAt = 0;
    const total = tasks.length;

    const workers = Array.from({ length: Math.min(concurrency, total) }, async () => {
      while (cursor < total) {
        if (signal?.aborted) throw new Error('Launch cancelled by user.');
        const idx = cursor++;
        const item = tasks[idx];
        await this.downloadWithSha1(item, signal);
        done++;
        if (done % 8 === 0) {
          await yieldToEventLoop();
        }
        const now = Date.now();
        if (done === total || now - lastEmitAt >= 90) {
          lastEmitAt = now;
          this.emitProgress({
            phase,
            message: `${labelPrefix} (${done}/${total})`,
            completedFiles: done,
            totalFiles: total,
            percentage: Math.round((done / total) * 100),
          });
        }
      }
    });

    await Promise.all(workers);
  }

  private async getMojangManifest(signal?: AbortSignal): Promise<MojangManifestVersion[]> {
    if (this.cachedManifest && Date.now() - this.cachedManifest.fetchedAt < 10 * 60 * 1000) {
      return this.cachedManifest.versions;
    }
    const payload = await this.fetchJson<{ versions: MojangManifestVersion[] }>(MOJANG_MANIFEST_URL, signal);
    const list = Array.isArray(payload?.versions) ? payload.versions : [];
    this.cachedManifest = { fetchedAt: Date.now(), versions: list };
    return list;
  }

  private detectLoaderFromVersionId(id: string): ModLoader | 'vanilla' {
    const low = id.toLowerCase();
    if (low.includes('neoforge')) return 'neoforge';
    if (low.includes('forge')) return 'forge';
    if (low.includes('fabric')) return 'fabric';
    if (low.includes('quilt')) return 'quilt';
    return 'vanilla';
  }

  private extractGameVersionFromId(id: string): string {
    const m = id.match(/((?:1\.\d+|2[5-9]\.\d+|3\d\.\d+)(?:\.\d+)?)/);
    return m ? m[1] : id;
  }

  /**
   * Lists locally installed profiles first, followed by recent official Mojang vanilla releases.
   */
  public async getLaunchableVersions(instanceRoot: string): Promise<LaunchableVersionEntry[]> {
    const results: LaunchableVersionEntry[] = [];
    const seenIds = new Set<string>();
    const sharedRoots = this.getSharedResourceRoots(instanceRoot);

    for (const root of sharedRoots) {
      const versionsDir = path.join(root, 'versions');
      if (!fs.existsSync(versionsDir)) continue;
      try {
        for (const dirent of fs.readdirSync(versionsDir, { withFileTypes: true })) {
          if (!dirent.isDirectory()) continue;
          const jsonPath = path.join(versionsDir, dirent.name, `${dirent.name}.json`);
          if (!fs.existsSync(jsonPath)) continue;
          try {
            const parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf8')) as RawMinecraftVersionJson;
            const id = parsed.id || dirent.name;
            if (seenIds.has(id)) continue;
            seenIds.add(id);
            const loader = this.detectLoaderFromVersionId(id);
            const mcVer = parsed.inheritsFrom || this.extractGameVersionFromId(id);
            results.push({
              id,
              label: loader === 'vanilla' ? `Installed ${id}` : id,
              gameVersion: mcVer,
              loader,
              isInstalledLocally: true,
              releaseType: loader === 'vanilla' ? 'release' : 'modded',
            });
          } catch {
            // Skip malformed JSON
          }
        }
      } catch {
        // Ignore scan error
      }
    }

    // Put modded profiles first, then installed vanilla
    results.sort((a, b) => {
      if (a.releaseType !== b.releaseType) return a.releaseType === 'modded' ? -1 : 1;
      return b.id.localeCompare(a.id, undefined, { numeric: true });
    });

    try {
      const manifest = await this.getMojangManifest();
      // Keep ALL modern & classic releases down through 1.7.2 (for Forge/Iris/PvP/modpacks)
      const releases = manifest.filter((v) => {
        if (v.type !== 'release') return false;
        const m = v.id.match(/^(\d+)\.(\d+)/);
        if (!m) return true;
        const maj = Number(m[1]);
        const min = Number(m[2]);
        return maj > 1 || min >= 7;
      });
      for (const v of releases) {
        if (seenIds.has(v.id)) continue;
        seenIds.add(v.id);
        results.push({
          id: v.id,
          label: v.id,
          gameVersion: v.id,
          loader: 'vanilla',
          isInstalledLocally: false,
          releaseType: 'release',
        });
      }
    } catch {
      // Offline fallback cleanly keeps installed profiles
    }

    return results;
  }

  private async ensureLocalVersionJson(
    versionsDir: string,
    versionId: string,
    sharedRoots: string[],
    signal?: AbortSignal
  ): Promise<RawMinecraftVersionJson> {
    const localDir = resolveSafeChildPath(versionsDir, versionId);
    const localJsonPath = path.join(localDir, `${versionId}.json`);
    if (fs.existsSync(localJsonPath)) {
      return JSON.parse(fs.readFileSync(localJsonPath, 'utf8')) as RawMinecraftVersionJson;
    }

    // Reuse locally installed version JSON & JAR from Legacy Launcher / .minecraft / Modrinth meta
    for (const root of sharedRoots) {
      const candidateJson = path.join(root, 'versions', versionId, `${versionId}.json`);
      if (fs.existsSync(candidateJson)) {
        fs.mkdirSync(localDir, { recursive: true });
        fs.copyFileSync(candidateJson, localJsonPath);
        const candidateJar = path.join(root, 'versions', versionId, `${versionId}.jar`);
        const localJar = path.join(localDir, `${versionId}.jar`);
        if (fs.existsSync(candidateJar) && !fs.existsSync(localJar)) {
          fs.copyFileSync(candidateJar, localJar);
        }
        return JSON.parse(fs.readFileSync(localJsonPath, 'utf8')) as RawMinecraftVersionJson;
      }
    }

    const manifest = await this.getMojangManifest(signal);
    const hit = manifest.find((v) => v.id === versionId);
    if (!hit) {
      throw new Error(`Version "${versionId}" is neither installed locally nor in Mojang manifest.`);
    }

    const fetched = await this.fetchJson<RawMinecraftVersionJson>(hit.url, signal);
    fs.mkdirSync(localDir, { recursive: true });
    fs.writeFileSync(localJsonPath, JSON.stringify(fetched, null, 2), 'utf8');
    return fetched;
  }

  private async loadMergedVersionChain(
    versionsDir: string,
    versionId: string,
    sharedRoots: string[],
    signal?: AbortSignal
  ): Promise<MergedMinecraftVersionJson> {
    const chainLeafFirst: RawMinecraftVersionJson[] = [];
    const visited = new Set<string>();
    let currentId: string | undefined = versionId;

    while (currentId) {
      if (visited.has(currentId)) {
        throw new Error(`Circular inheritsFrom detected at ${currentId}`);
      }
      visited.add(currentId);
      const json = await this.ensureLocalVersionJson(versionsDir, currentId, sharedRoots, signal);
      chainLeafFirst.push(json);
      currentId = json.inheritsFrom;
    }

    return mergeVersionJsonChain(chainLeafFirst.reverse());
  }

  private async ensureFlavorPrepared(
    instanceRoot: string,
    requestedVersionId: string,
    flavor?: LaunchGameRequest['flavor']
  ): Promise<string> {
    if (!flavor || flavor === 'installed_profile' || flavor === 'vanilla') {
      return requestedVersionId;
    }

    const preset = getGameFlavorPreset(flavor);
    if (preset.loader === 'vanilla' || preset.loader === 'auto') {
      return requestedVersionId;
    }

    // Resolve base MC version (in case user selected an installed profile ID alongside a flavor)
    const baseMcVersion = this.extractGameVersionFromId(requestedVersionId);
    let targetLoader = preset.loader;

    this.emitProgress({
      phase: 'resolving',
      message: `Checking ${preset.shortLabel} for MC ${baseMcVersion}...`,
      percentage: 10,
    });

    // Ensure loader profile is installed
    const env = await this.runtimeService.getEnvironmentStatus(instanceRoot, baseMcVersion);
    let loaderProfile = env.installedLoaderProfiles.find(
      (p) =>
        p.loader === targetLoader &&
        (p.gameVersion === baseMcVersion || p.id.includes(baseMcVersion))
    );

    if (!loaderProfile) {
      this.emitProgress({
        phase: 'preparing_java',
        message: `Installing ${targetLoader.toUpperCase()} loader for ${baseMcVersion}...`,
        percentage: 18,
      });
      this.emitLog(`[SculkDock] Installing ${targetLoader.toUpperCase()} loader for Minecraft ${baseMcVersion}...`);
      const res = await this.runtimeService.installModLoader({
        rootPath: instanceRoot,
        loader: targetLoader,
        gameVersion: baseMcVersion,
      });
      loaderProfile = {
        id: res.profileId,
        loader: targetLoader,
        gameVersion: baseMcVersion,
      };
      this.emitLog(`[SculkDock] Loader ready: ${loaderProfile.id}`);
    }

    // Install preset performance/shader/VR mods into mods/ if not present
    const modsDir = path.join(instanceRoot, 'mods');
    fs.mkdirSync(modsDir, { recursive: true });
    let existingJarNames: string[] = [];
    try {
      existingJarNames = fs
        .readdirSync(modsDir)
        .filter((f) => f.toLowerCase().endsWith('.jar'))
        .map((f) => f.toLowerCase().replace(/[^a-z0-9]/g, ''));
    } catch {
      existingJarNames = [];
    }

    const totalSlugs = preset.modSlugs.length;
    for (let i = 0; i < totalSlugs; i++) {
      const slug = preset.modSlugs[i];
      const normSlug = slug.replace(/[^a-z0-9]/gi, '').toLowerCase();
      const alreadyPresent = existingJarNames.some((n) => n.includes(normSlug));
      if (alreadyPresent) continue;

      this.emitProgress({
        phase: 'downloading_libs',
        message: `Installing ${slug} for ${preset.shortLabel}...`,
        completedFiles: i + 1,
        totalFiles: totalSlugs,
        percentage: 20 + Math.round(((i + 1) / Math.max(1, totalSlugs)) * 20),
      });

      try {
        const versions = await this.modrinthClient.getProjectVersions(
          slug,
          [targetLoader],
          [baseMcVersion]
        );
        if (!versions || versions.length === 0) {
          this.emitLog(`[SculkDock] Skipped ${slug}: no ${targetLoader} release for MC ${baseMcVersion}.`);
          continue;
        }
        await this.modInstaller.installModWithDependencies(
          versions[0],
          versions[0].project_id || slug,
          slug,
          modsDir,
          targetLoader,
          baseMcVersion,
          true,
          this.win
        );
        this.emitLog(`[SculkDock] Installed ${slug} (${versions[0].version_number})`);
      } catch (err: any) {
        this.emitLog(`[SculkDock] Note installing ${slug}: ${err?.message || 'skipped'}`);
      }
    }

    return loaderProfile.id;
  }

  public async launchGame(request: LaunchGameRequest): Promise<LauncherProgressState> {
    if (this.activeChild && !this.activeChild.killed && this.activeChild.exitCode === null) {
      throw new Error('Minecraft is already running in SculkDock.');
    }
    if (this.launchAbort) {
      throw new Error('Minecraft launch is already preparing.');
    }

    const instanceRoot = path.resolve(request.instanceRoot);
    const versionsDir = path.join(instanceRoot, 'versions');
    const librariesDir = path.join(instanceRoot, 'libraries');
    const assetsDir = path.join(instanceRoot, 'assets');

    this.launchAbort = new AbortController();
    const signal = this.launchAbort.signal;
    this.logs = [];

    try {
      this.emitProgress({
        phase: 'resolving',
        message: `Preparing ${request.versionId}...`,
        completedFiles: 0,
        totalFiles: 0,
        percentage: 5,
        versionId: request.versionId,
        instanceRoot,
        pid: null,
        lastExitCode: null,
        error: null,
      });

      const creds = await this.accountService.getLaunchCredentials();
      this.emitLog(`[SculkDock] Player: ${creds.username} (${creds.account.type.toUpperCase()})`);

      const effectiveVersionId = await this.ensureFlavorPrepared(
        instanceRoot,
        request.versionId,
        request.flavor
      );
      this.emitProgress({ versionId: effectiveVersionId });

      const sharedRoots = this.getSharedResourceRoots(instanceRoot);
      const merged = await this.loadMergedVersionChain(versionsDir, effectiveVersionId, sharedRoots, signal);
      this.emitLog(`[SculkDock] MainClass: ${merged.mainClass || 'net.minecraft.client.main.Main'}`);

      // 1. Collect Client JAR + Libraries + Windows Natives download tasks (reusing shared Legacy/.minecraft cache)
      const downloadTasks: DownloadTask[] = [];
      const nativeJars: string[] = [];

      const jarId = merged.resolvedJarId;
      const clientJarPath = path.join(versionsDir, jarId, `${jarId}.jar`);
      if (merged.downloads?.client?.url) {
        downloadTasks.push({
          url: merged.downloads.client.url,
          destPath: clientJarPath,
          sha1: merged.downloads.client.sha1,
          relPath: path.join('versions', jarId, `${jarId}.jar`),
          sharedRoots,
        });
      }

      for (const lib of merged.libraries) {
        if (lib.downloads?.artifact?.url) {
          const relArtifact = (lib.downloads.artifact.path || mavenCoordinateToRelativePath(lib.name)).replace(/\//g, path.sep);
          const destPath = path.join(librariesDir, relArtifact);
          downloadTasks.push({
            url: lib.downloads.artifact.url,
            destPath,
            sha1: lib.downloads.artifact.sha1,
            relPath: path.join('libraries', relArtifact),
            sharedRoots,
          });
          if (lib.name.includes(':natives-windows')) {
            nativeJars.push(destPath);
          }
        } else if (lib.url && lib.name) {
          const relPosix = mavenCoordinateToRelativePath(lib.name);
          const relSep = relPosix.replace(/\//g, path.sep);
          const base = lib.url.endsWith('/') ? lib.url : `${lib.url}/`;
          downloadTasks.push({
            url: `${base}${relPosix}`,
            destPath: path.join(librariesDir, relSep),
            relPath: path.join('libraries', relSep),
            sharedRoots,
          });
        }

        // Legacy natives classifier format
        const winKey = lib.natives?.windows?.replace('${arch}', '64');
        const classifier = winKey ? lib.downloads?.classifiers?.[winKey] : undefined;
        if (classifier?.url) {
          const relNative = (classifier.path || mavenCoordinateToRelativePath(`${lib.name}:${winKey}`)).replace(/\//g, path.sep);
          const nativeDest = path.join(librariesDir, relNative);
          downloadTasks.push({
            url: classifier.url,
            destPath: nativeDest,
            sha1: classifier.sha1,
            relPath: path.join('libraries', relNative),
            sharedRoots,
          });
          nativeJars.push(nativeDest);
        }
      }

      await this.runPool(
        downloadTasks,
        8,
        'downloading_libs',
        'Downloading game libraries',
        signal
      );

      // Extract Windows native DLLs asynchronously without blocking the UI thread
      const nativesDir = path.join(versionsDir, merged.id, 'natives');
      await fs.promises.mkdir(nativesDir, { recursive: true });
      for (const nj of nativeJars) {
        if (signal?.aborted) throw new Error('Launch cancelled by user.');
        if (!fs.existsSync(nj)) continue;
        try {
          const zip = new AdmZip(nj);
          for (const entry of zip.getEntries()) {
            if (entry.isDirectory) continue;
            const norm = entry.entryName.replace(/\\/g, '/');
            if (norm.startsWith('META-INF/')) continue;
            if (!norm.endsWith('.dll') && !norm.endsWith('.so') && !norm.endsWith('.dylib')) continue;
            const targetOut = resolveSafeChildPath(nativesDir, path.basename(norm));
            if (!fs.existsSync(targetOut)) {
              await fs.promises.writeFile(targetOut, entry.getData());
            }
          }
        } catch {
          // Ignore malformed optional classifier archive
        }
        await yieldToEventLoop();
      }

      // 2. Download Assets Index + Missing Asset Objects (reusing shared cache first)
      if (merged.assetIndex?.url) {
        const indexId = merged.assetIndex.id || merged.assets || merged.baseGameVersion;
        const indexPath = path.join(assetsDir, 'indexes', `${indexId}.json`);
        await this.downloadWithSha1(
          {
            url: merged.assetIndex.url,
            destPath: indexPath,
            sha1: merged.assetIndex.sha1,
            relPath: path.join('assets', 'indexes', `${indexId}.json`),
            sharedRoots,
          },
          signal
        );

        const idxJson = JSON.parse(await fs.promises.readFile(indexPath, 'utf8')) as {
          objects?: Record<string, { hash: string; size: number }>;
        };
        const assetTasks: DownloadTask[] = [];
        const objectsDir = path.join(assetsDir, 'objects');
        for (const obj of Object.values(idxJson.objects || {})) {
          if (!obj?.hash) continue;
          const prefix = obj.hash.slice(0, 2);
          assetTasks.push({
            url: `https://resources.download.minecraft.net/${prefix}/${obj.hash}`,
            destPath: path.join(objectsDir, prefix, obj.hash),
            sha1: obj.hash,
            expectedSize: typeof obj.size === 'number' ? obj.size : undefined,
            relPath: path.join('assets', 'objects', prefix, obj.hash),
            sharedRoots,
          });
        }

        await this.runPool(
          assetTasks,
          8,
          'downloading_assets',
          'Verifying Minecraft assets',
          signal
        );
      }

      // 3. Resolve compatible Java runtime (auto-install portable Temurin if needed)
      const neededMajor =
        (merged.javaVersion?.majorVersion as 8 | 17 | 21 | undefined) ||
        (merged.baseGameVersion.startsWith('1.16')
          ? 8
          : merged.baseGameVersion.startsWith('1.17') ||
              merged.baseGameVersion.startsWith('1.18') ||
              merged.baseGameVersion.startsWith('1.19') ||
              merged.baseGameVersion.startsWith('1.20.1')
            ? 17
            : 21);

      this.emitProgress({
        phase: 'preparing_java',
        message: `Preparing Java ${neededMajor} runtime...`,
        percentage: 92,
      });

      let javaExe = request.customJavaPath;
      if (!javaExe || !fs.existsSync(javaExe)) {
        const envStatus = await this.runtimeService.getEnvironmentStatus(
          instanceRoot,
          merged.baseGameVersion
        );
        const exact = envStatus.runtimes.find((r) => r.majorVersion === neededMajor);
        const bound = envStatus.boundJavaPath && fs.existsSync(envStatus.boundJavaPath)
          ? envStatus.runtimes.find((r) => r.path.toLowerCase() === envStatus.boundJavaPath?.toLowerCase())
          : undefined;
        if (bound && bound.majorVersion >= neededMajor) {
          javaExe = bound.path;
        } else if (exact) {
          javaExe = exact.path;
        } else {
          this.emitLog(`[SculkDock] Installing portable Eclipse Temurin Java ${neededMajor}...`);
          const installedJava = await this.runtimeService.installPortableJava(
            instanceRoot,
            neededMajor
          );
          javaExe = installedJava.javaExePath;
        }
      }

      // 4. Build CLI args and spawn java.exe directly (shell: false)
      const cliArgs = buildLaunchCliArguments({
        merged,
        librariesDir,
        nativesDir,
        clientJarPath,
        assetsDir,
        gameDir: instanceRoot,
        ramAllocationMB: request.ramAllocationMB || 4096,
        username: creds.username,
        uuid: creds.uuid,
        accessToken: creds.accessToken,
        userType: creds.userType,
        quickPlayServer: request.quickPlayServer,
      });

      this.emitProgress({
        phase: 'launching',
        message: `Starting Minecraft ${merged.id}...`,
        percentage: 98,
      });
      this.emitLog(`[SculkDock] Java: ${javaExe}`);
      this.emitLog(`[SculkDock] Launching ${merged.id} (${request.ramAllocationMB || 4096} MB RAM)...`);

      const child = spawn(javaExe, cliArgs, {
        cwd: instanceRoot,
        shell: false,
        windowsHide: false,
      });

      this.activeChild = child;

      child.stdout?.on('data', (chunk: Buffer) => {
        for (const line of chunk.toString('utf8').split(/\r?\n/)) {
          if (line.trim()) this.emitLog(line);
        }
      });

      child.stderr?.on('data', (chunk: Buffer) => {
        for (const line of chunk.toString('utf8').split(/\r?\n/)) {
          if (line.trim()) this.emitLog(`[STDERR] ${line}`);
        }
      });

      child.on('error', (err) => {
        this.activeChild = null;
        this.emitLog(`[SculkDock] Process failed to spawn: ${err.message}`);
        this.emitProgress({
          phase: 'error',
          message: err.message,
          pid: null,
          error: err.message,
        });
      });

      child.on('close', (code) => {
        this.activeChild = null;
        this.emitLog(`[SculkDock] Game exited with code ${code ?? 0}.`);
        this.emitProgress({
          phase: code === 0 || code === null ? 'idle' : 'error',
          message:
            code === 0 || code === null
              ? 'Minecraft session ended cleanly.'
              : `Minecraft crashed with exit code ${code}.`,
          percentage: 0,
          pid: null,
          lastExitCode: code ?? 0,
          error:
            code && code !== 0
              ? `Minecraft exited abnormally (Exit Code ${code}). Open Console or Crash Doctor for details.`
              : null,
        });
      });

      this.emitProgress({
        phase: 'running',
        message: `Minecraft ${merged.id} is running`,
        percentage: 100,
        pid: child.pid ?? null,
        lastExitCode: null,
        error: null,
      });

      return this.getProgressState();
    } catch (err: any) {
      if (signal.aborted) {
        this.emitLog('[SculkDock] Launch cancelled.');
        this.emitProgress({
          phase: 'idle',
          message: 'Launch cancelled.',
          percentage: 0,
          pid: null,
          error: null,
        });
        return this.getProgressState();
      }
      const msg = err?.message || 'Failed launching Minecraft.';
      this.emitLog(`[SculkDock] Launch error: ${msg}`);
      this.emitProgress({
        phase: 'error',
        message: msg,
        pid: null,
        error: msg,
      });
      throw err;
    } finally {
      this.launchAbort = null;
    }
  }

  public stopGameOrCancel(): LauncherProgressState {
    if (this.launchAbort) {
      this.launchAbort.abort();
      this.launchAbort = null;
    }
    if (this.activeChild && !this.activeChild.killed) {
      try {
        this.activeChild.kill();
      } catch {
        // ignore
      }
      this.activeChild = null;
    }
    this.emitProgress({
      phase: 'idle',
      message: 'Game session stopped.',
      percentage: 0,
      pid: null,
      error: null,
    });
    return this.getProgressState();
  }
}
