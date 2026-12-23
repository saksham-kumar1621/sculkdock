import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import net from 'net';
import { spawn, ChildProcess, execFile } from 'child_process';
import { promisify } from 'util';
import { BrowserWindow, dialog, shell } from 'electron';
import {
  LocalServerStartResult,
  LocalServerState,
  LocalServerWorldConfig,
} from '../../src/types';
import { RuntimeService } from './runtimeService';

const execFileAsync = promisify(execFile);

interface MojangVersionManifest {
  versions: Array<{ id: string; type: string; url: string; releaseTime?: string }>;
}

interface MojangVersionMeta {
  id: string;
  javaVersion?: { majorVersion?: number };
  downloads?: {
    server?: {
      sha1?: string;
      size?: number;
      url?: string;
    };
  };
}

const DEFAULT_META_FILE = 'sculkdock-server.json';
const VERSION_ID_REGEX = /^[A-Za-z0-9._-]{1,32}$/;
const WORLD_ID_REGEX = /^[a-z0-9_-]{3,48}$/;

function sanitizeWorldId(name: string): string {
  const base = String(name || 'world')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || 'world'}-${suffix}`;
}

function escapePropValue(raw: string): string {
  return String(raw || '').replace(/[\r\n]/g, ' ').trim();
}

function safeUsername(raw: string): string {
  return String(raw || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 16);
}

export class LocalServerService {
  private proc: ChildProcess | null = null;
  private cachedManifest: { at: number; data: MojangVersionManifest } | null = null;
  private activeWorldId: string | null = null;
  private runtimeService: RuntimeService;
  private state: LocalServerState = {
    status: 'idle',
    activeWorldId: null,
    activeWorldName: null,
    mcVersion: null,
    port: null,
    offlineMode: true,
    playersOnline: 0,
    maxPlayers: 8,
    startedAt: null,
    downloadProgress: null,
    logs: [],
    error: null,
  };

  constructor(runtimeService: RuntimeService) {
    this.runtimeService = runtimeService;
  }

  private getBaseDir(): string {
    const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    return path.join(localAppData, 'SculkDock', 'servers');
  }

  private getCacheDir(): string {
    return path.join(this.getBaseDir(), 'cache');
  }

  private getWorldsDir(): string {
    return path.join(this.getBaseDir(), 'worlds');
  }

  private ensureDirs(): void {
    fs.mkdirSync(this.getCacheDir(), { recursive: true });
    fs.mkdirSync(this.getWorldsDir(), { recursive: true });
  }

  private resolveWorldDir(worldId: string): string {
    if (!WORLD_ID_REGEX.test(worldId)) {
      throw new Error('Invalid world identifier.');
    }
    const base = path.resolve(this.getWorldsDir());
    const target = path.resolve(base, worldId);
    if (!target.startsWith(`${base}${path.sep}`)) {
      throw new Error('Access denied: world path outside server root.');
    }
    return target;
  }

  private emitState(mainWindow: BrowserWindow | null): void {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('localServer:state', this.getState());
    }
  }

  private pushLog(line: string, mainWindow: BrowserWindow | null): void {
    const clean = String(line || '').trim();
    if (!clean) return;
    this.state.logs = [...this.state.logs.slice(-119), clean];
    this.emitState(mainWindow);
  }

  public getState(): LocalServerState {
    return {
      ...this.state,
      logs: [...this.state.logs],
    };
  }

  private async fetchManifest(): Promise<MojangVersionManifest> {
    if (this.cachedManifest && Date.now() - this.cachedManifest.at < 15 * 60 * 1000) {
      return this.cachedManifest.data;
    }
    const res = await fetch('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json');
    if (!res.ok) {
      throw new Error(`Failed to fetch Mojang version manifest (HTTP ${res.status}).`);
    }
    const data = (await res.json()) as MojangVersionManifest;
    this.cachedManifest = { at: Date.now(), data };
    return data;
  }

  public async getAvailableVersions(): Promise<string[]> {
    const manifest = await this.fetchManifest();
    return [...manifest.versions]
      .sort((a, b) => (b.releaseTime || '').localeCompare(a.releaseTime || ''))
      .map((v) => v.id);
  }

  private async fetchVersionMeta(mcVersion: string): Promise<MojangVersionMeta> {
    if (!VERSION_ID_REGEX.test(mcVersion)) {
      throw new Error('Invalid Minecraft version format.');
    }
    const manifest = await this.fetchManifest();
    const entry = manifest.versions.find((v) => v.id === mcVersion);
    if (!entry) {
      throw new Error(`Minecraft version "${mcVersion}" was not found in Mojang's manifest.`);
    }
    const res = await fetch(entry.url);
    if (!res.ok) {
      throw new Error(`Failed to fetch metadata for Minecraft ${mcVersion} (HTTP ${res.status}).`);
    }
    return (await res.json()) as MojangVersionMeta;
  }

  private async computeSha1(filePath: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const hash = crypto.createHash('sha1');
      const stream = fs.createReadStream(filePath);
      stream.on('data', (chunk) => hash.update(chunk));
      stream.on('end', () => resolve(hash.digest('hex').toLowerCase()));
      stream.on('error', reject);
    });
  }

  private async ensureServerJar(
    mcVersion: string,
    mainWindow: BrowserWindow | null
  ): Promise<{ jarPath: string; requiredJavaMajor: number }> {
    this.ensureDirs();
    const meta = await this.fetchVersionMeta(mcVersion);
    const requiredJavaMajor = meta.javaVersion?.majorVersion || 21;
    const serverDl = meta.downloads?.server;
    if (!serverDl?.url) {
      throw new Error(`Mojang does not provide a dedicated server.jar for Minecraft ${mcVersion}.`);
    }

    const jarPath = path.join(this.getCacheDir(), `server-${mcVersion}.jar`);
    const expectedSha1 = (serverDl.sha1 || '').toLowerCase();

    if (fs.existsSync(jarPath) && expectedSha1) {
      const actual = await this.computeSha1(jarPath);
      if (actual === expectedSha1) {
        this.pushLog(`Using cached server.jar for Minecraft ${mcVersion} (SHA-1 verified).`, mainWindow);
        return { jarPath, requiredJavaMajor };
      }
      this.pushLog(`Cached server.jar hash mismatch — re-downloading Minecraft ${mcVersion}...`, mainWindow);
    }

    this.state.status = 'downloading';
    this.state.downloadProgress = 0;
    this.pushLog(`Downloading official Minecraft ${mcVersion} server.jar...`, mainWindow);

    const res = await fetch(serverDl.url);
    if (!res.ok || !res.body) {
      throw new Error(`Failed downloading server.jar (HTTP ${res.status}).`);
    }

    const totalBytes = Number(serverDl.size || res.headers.get('content-length') || 0);
    const tmpPath = `${jarPath}.tmp`;
    const fileStream = fs.createWriteStream(tmpPath);
    const hash = crypto.createHash('sha1');
    const reader = res.body.getReader();
    let received = 0;
    let lastPct = -1;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        hash.update(value);
        fileStream.write(value);
        received += value.byteLength;
        if (totalBytes > 0) {
          const pct = Math.min(100, Math.round((received / totalBytes) * 100));
          if (pct !== lastPct && (pct % 5 === 0 || pct === 100)) {
            lastPct = pct;
            this.state.downloadProgress = pct;
            this.emitState(mainWindow);
          }
        }
      }
      await new Promise<void>((resolve, reject) => {
        fileStream.end(() => resolve());
        fileStream.on('error', reject);
      });

      const actualSha1 = hash.digest('hex').toLowerCase();
      if (expectedSha1 && actualSha1 !== expectedSha1) {
        fs.rmSync(tmpPath, { force: true });
        throw new Error(`SHA-1 verification failed for Minecraft ${mcVersion} server.jar.`);
      }
      fs.renameSync(tmpPath, jarPath);
      this.state.downloadProgress = 100;
      this.pushLog(`Downloaded & SHA-1 verified Minecraft ${mcVersion} server.jar.`, mainWindow);
      return { jarPath, requiredJavaMajor };
    } catch (err) {
      fileStream.destroy();
      fs.rmSync(tmpPath, { force: true });
      throw err;
    }
  }

  private async resolveCompatibleJava(requiredMajor: number): Promise<string> {
    // 1. Check global `java` first (e.g., Java 26 for MC 26.x)
    try {
      const { stderr, stdout } = await execFileAsync('java', ['-version'], { timeout: 3000 });
      const combined = `${stdout}\n${stderr}`;
      const m = combined.match(/version "(?:1\.)?(\d+)/i);
      const major = m ? Number(m[1]) : 0;
      if (major >= requiredMajor) {
        return 'java';
      }
    } catch {
      // Ignore missing global java
    }

    // 2. Check RuntimeService detected Java installations (system + portable Temurin)
    try {
      const envStatus = await this.runtimeService.getEnvironmentStatus(this.getBaseDir(), '1.21.4');
      const compatible = envStatus.runtimes
        .filter((r) => r.majorVersion >= requiredMajor)
        .sort((a, b) => a.majorVersion - b.majorVersion);
      if (compatible.length > 0) {
        return compatible[0].path;
      }
    } catch {
      // Ignore fallback scan errors
    }

    throw new Error(
      `Java ${requiredMajor}+ is required for this Minecraft server version. Install Eclipse Temurin ${requiredMajor}+ (or newer Java) and try again.`
    );
  }

  private async isPortAvailable(port: number): Promise<boolean> {
    return new Promise((resolve) => {
      const server = net.createServer();
      server.once('error', () => resolve(false));
      server.once('listening', () => {
        server.close(() => resolve(true));
      });
      server.listen(port, '127.0.0.1');
    });
  }

  public listWorlds(): LocalServerWorldConfig[] {
    this.ensureDirs();
    const worldsDir = this.getWorldsDir();
    const out: LocalServerWorldConfig[] = [];
    for (const entry of fs.readdirSync(worldsDir, { withFileTypes: true })) {
      if (!entry.isDirectory() || !WORLD_ID_REGEX.test(entry.name)) continue;
      const metaPath = path.join(worldsDir, entry.name, DEFAULT_META_FILE);
      if (!fs.existsSync(metaPath)) continue;
      try {
        const parsed = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as LocalServerWorldConfig;
        const levelDat = path.join(worldsDir, entry.name, 'world', 'level.dat');
        parsed.initialized = fs.existsSync(levelDat);
        out.push(parsed);
      } catch {
        // Skip unreadable metadata
      }
    }
    out.sort((a, b) => {
      const ta = new Date(a.lastPlayedAt || a.createdAt).getTime();
      const tb = new Date(b.lastPlayedAt || b.createdAt).getTime();
      return tb - ta;
    });
    return out;
  }

  public saveWorld(raw: LocalServerWorldConfig): LocalServerWorldConfig {
    this.ensureDirs();
    const name = String(raw.name || 'New Server World').trim().slice(0, 40) || 'New Server World';
    const id = raw.id && WORLD_ID_REGEX.test(raw.id) ? raw.id : sanitizeWorldId(name);
    const worldDir = this.resolveWorldDir(id);
    fs.mkdirSync(worldDir, { recursive: true });

    const cleaned: LocalServerWorldConfig = {
      id,
      name,
      mcVersion: VERSION_ID_REGEX.test(raw.mcVersion) ? raw.mcVersion : '1.21.4',
      gameMode: ['survival', 'creative', 'adventure'].includes(raw.gameMode) ? raw.gameMode : 'survival',
      hardcore: Boolean(raw.hardcore),
      difficulty: ['peaceful', 'easy', 'normal', 'hard'].includes(raw.difficulty) ? raw.difficulty : 'normal',
      allowCommands: Boolean(raw.allowCommands),
      hostUsername: safeUsername(raw.hostUsername || ''),
      worldType: [
        'minecraft:normal',
        'minecraft:flat',
        'minecraft:large_biomes',
        'minecraft:amplified',
        'minecraft:single_biome_surface',
      ].includes(raw.worldType)
        ? raw.worldType
        : 'minecraft:normal',
      seed: String(raw.seed || '').slice(0, 64),
      generateStructures: raw.generateStructures !== false,
      bonusChest: Boolean(raw.bonusChest),
      gameRules: {
        keepInventory: Boolean(raw.gameRules?.keepInventory),
        doDaylightCycle: raw.gameRules?.doDaylightCycle !== false,
        doWeatherCycle: raw.gameRules?.doWeatherCycle !== false,
        doMobSpawning: raw.gameRules?.doMobSpawning !== false,
        mobGriefing: raw.gameRules?.mobGriefing !== false,
        doFireTick: raw.gameRules?.doFireTick !== false,
        onePlayerSleep: Boolean(raw.gameRules?.onePlayerSleep),
      },
      experiments: Array.isArray(raw.experiments)
        ? raw.experiments.map((e) => String(e).replace(/[^a-z0-9_]/gi, '')).filter(Boolean).slice(0, 8)
        : [],
      datapackPaths: Array.isArray(raw.datapackPaths)
        ? raw.datapackPaths.filter((p) => typeof p === 'string' && p.toLowerCase().endsWith('.zip')).slice(0, 12)
        : [],
      offlineMode: raw.offlineMode !== false,
      port: Math.max(1024, Math.min(65535, Math.floor(Number(raw.port) || 25565))),
      ramGB: Math.max(1, Math.min(12, Math.floor(Number(raw.ramGB) || 2))),
      maxPlayers: Math.max(2, Math.min(50, Math.floor(Number(raw.maxPlayers) || 8))),
      viewDistance: Math.max(4, Math.min(20, Math.floor(Number(raw.viewDistance) || 10))),
      simulationDistance: Math.max(4, Math.min(16, Math.floor(Number(raw.simulationDistance) || 8))),
      pvp: raw.pvp !== false,
      whitelistEnabled: Boolean(raw.whitelistEnabled),
      whitelistPlayers: Array.isArray(raw.whitelistPlayers)
        ? raw.whitelistPlayers.map(safeUsername).filter(Boolean).slice(0, 50)
        : [],
      motd: escapePropValue(raw.motd || `${name} — SculkDock Co-Op`),
      eulaAccepted: Boolean(raw.eulaAccepted),
      autoStartTunnel: raw.autoStartTunnel !== false,
      tunnelProvider: raw.tunnelProvider === 'bore' ? 'bore' : 'pinggy',
      createdAt: raw.createdAt || new Date().toISOString(),
      lastPlayedAt: raw.lastPlayedAt || null,
      initialized: fs.existsSync(path.join(worldDir, 'world', 'level.dat')),
    };

    fs.writeFileSync(path.join(worldDir, DEFAULT_META_FILE), JSON.stringify(cleaned, null, 2), 'utf8');
    return cleaned;
  }

  public deleteWorld(worldId: string): boolean {
    if (this.activeWorldId === worldId && this.proc) {
      throw new Error('Stop the running server before deleting this world.');
    }
    const worldDir = this.resolveWorldDir(worldId);
    if (fs.existsSync(worldDir)) {
      fs.rmSync(worldDir, { recursive: true, force: true });
      return true;
    }
    return false;
  }

  public async pickDatapacks(mainWindow: BrowserWindow | null): Promise<string[]> {
    const res = mainWindow
      ? await dialog.showOpenDialog(mainWindow, {
          title: 'Select Minecraft Data Packs (.zip)',
          properties: ['openFile', 'multiSelections'],
          filters: [{ name: 'Data Pack ZIP', extensions: ['zip'] }],
        })
      : await dialog.showOpenDialog({
          title: 'Select Minecraft Data Packs (.zip)',
          properties: ['openFile', 'multiSelections'],
          filters: [{ name: 'Data Pack ZIP', extensions: ['zip'] }],
        });
    if (res.canceled) return [];
    return res.filePaths.filter((p) => p.toLowerCase().endsWith('.zip') && fs.existsSync(p));
  }

  public async openWorldFolder(worldId: string): Promise<boolean> {
    const worldDir = this.resolveWorldDir(worldId);
    fs.mkdirSync(worldDir, { recursive: true });
    await shell.openPath(worldDir);
    return true;
  }

  private writeServerFiles(config: LocalServerWorldConfig, worldDir: string): void {
    fs.writeFileSync(path.join(worldDir, 'eula.txt'), 'eula=true\n', 'ascii');

    const initialPacks = ['vanilla', ...config.experiments].filter(Boolean);
    const props = [
      `level-name=world`,
      `gamemode=${config.gameMode}`,
      `hardcore=${config.hardcore}`,
      `difficulty=${config.difficulty}`,
      `enable-command-block=${config.allowCommands}`,
      `level-type=${config.worldType}`,
      `level-seed=${escapePropValue(config.seed)}`,
      `generate-structures=${config.generateStructures}`,
      `initial-enabled-packs=${initialPacks.join(',')}`,
      `online-mode=${!config.offlineMode}`,
      `enforce-secure-profile=${!config.offlineMode}`,
      `server-port=${config.port}`,
      `server-ip=127.0.0.1`,
      `spawn-protection=0`,
      `pvp=${config.pvp}`,
      `max-players=${config.maxPlayers}`,
      `view-distance=${config.viewDistance}`,
      `simulation-distance=${config.simulationDistance}`,
      `white-list=${config.whitelistEnabled}`,
      `motd=${escapePropValue(config.motd || `${config.name} - SculkDock Co-Op`)}`,
    ];
    fs.writeFileSync(path.join(worldDir, 'server.properties'), `${props.join('\n')}\n`, 'ascii');

    // Safely copy selected .zip datapacks into <worldDir>/world/datapacks/
    if (config.datapackPaths.length > 0) {
      const dpDir = path.join(worldDir, 'world', 'datapacks');
      fs.mkdirSync(dpDir, { recursive: true });
      for (const src of config.datapackPaths) {
        if (!src || !fs.existsSync(src) || !src.toLowerCase().endsWith('.zip')) continue;
        const baseName = path.basename(src);
        const dest = path.join(dpDir, baseName);
        if (path.resolve(src) !== path.resolve(dest)) {
          fs.copyFileSync(src, dest);
        }
      }
    }
  }

  public sendCommand(rawCmd: string): boolean {
    if (!this.proc?.stdin || this.proc.stdin.destroyed) {
      return false;
    }
    const clean = String(rawCmd || '').replace(/^\/+/, '').replace(/[\r\n]/g, '').trim();
    if (!clean) return false;
    this.proc.stdin.write(`${clean}\n`);
    return true;
  }

  public async startWorld(
    rawConfig: LocalServerWorldConfig,
    mainWindow: BrowserWindow | null
  ): Promise<LocalServerStartResult> {
    if (!rawConfig.eulaAccepted) {
      throw new Error('Please accept the Mojang EULA before starting a local server.');
    }

    const config = this.saveWorld(rawConfig);
    await this.stopServer(mainWindow);

    const portFree = await this.isPortAvailable(config.port);
    if (!portFree) {
      throw new Error(`Port ${config.port} is already in use. Pick another port (e.g. 25565 or 7980).`);
    }

    const worldDir = this.resolveWorldDir(config.id);
    const isFirstBoot = !fs.existsSync(path.join(worldDir, 'world', 'level.dat'));

    this.activeWorldId = config.id;
    this.state = {
      status: 'downloading',
      activeWorldId: config.id,
      activeWorldName: config.name,
      mcVersion: config.mcVersion,
      port: config.port,
      offlineMode: config.offlineMode,
      playersOnline: 0,
      maxPlayers: config.maxPlayers,
      startedAt: new Date().toISOString(),
      downloadProgress: 0,
      logs: [`Preparing "${config.name}" (Minecraft ${config.mcVersion}, port ${config.port})...`],
      error: null,
    };
    this.emitState(mainWindow);

    let jarPath: string;
    let requiredJavaMajor: number;
    try {
      const resolved = await this.ensureServerJar(config.mcVersion, mainWindow);
      jarPath = resolved.jarPath;
      requiredJavaMajor = resolved.requiredJavaMajor;
    } catch (err: any) {
      const msg = err?.message || 'Failed preparing server.jar.';
      this.state.status = 'error';
      this.state.error = msg;
      this.pushLog(`ERROR: ${msg}`, mainWindow);
      throw err;
    }

    let javaExe: string;
    try {
      javaExe = await this.resolveCompatibleJava(requiredJavaMajor);
    } catch (err: any) {
      const msg = err?.message || `Java ${requiredJavaMajor}+ required.`;
      this.state.status = 'error';
      this.state.error = msg;
      this.pushLog(`ERROR: ${msg}`, mainWindow);
      throw err;
    }

    this.writeServerFiles(config, worldDir);

    const maxMemMB = config.ramGB * 1024;
    const minMemMB = Math.min(256, maxMemMB);
    // Use ultra-low-overhead SerialGC for 1–2 GB servers; compact G1GC for 3 GB+
    const gcFlags =
      config.ramGB <= 2
        ? ['-XX:+UseSerialGC', '-XX:+CompactStrings']
        : [
            '-XX:+UseG1GC',
            '-XX:G1HeapRegionSize=8M',
            '-XX:G1ReservePercent=10',
            '-XX:MaxGCPauseMillis=100',
            '-XX:+CompactStrings',
          ];
    const args = [
      `-Xms${minMemMB}M`,
      `-Xmx${maxMemMB}M`,
      ...gcFlags,
      '-jar',
      jarPath,
      '--nogui',
      '--port',
      String(config.port),
    ];
    if (isFirstBoot && config.bonusChest) {
      args.push('--bonusChest');
    }

    this.state.status = 'starting';
    this.state.downloadProgress = null;
    this.pushLog(`Launching with ${javaExe === 'java' ? 'System Java' : javaExe} (-Xmx${config.ramGB}G)...`, mainWindow);

    // Update lastPlayedAt
    config.lastPlayedAt = new Date().toISOString();
    fs.writeFileSync(path.join(worldDir, DEFAULT_META_FILE), JSON.stringify(config, null, 2), 'utf8');

    return new Promise((resolve, reject) => {
      const proc = spawn(javaExe, args, {
        cwd: worldDir,
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
        shell: false,
      });
      this.proc = proc;

      let settled = false;
      let stdoutBuf = '';
      const timer = setTimeout(() => {
        if (!settled && this.state.status === 'starting') {
          settled = true;
          reject(new Error('Server startup timed out waiting for world generation. Check console logs.'));
        }
      }, 90000);

      const applyPostBootCommands = () => {
        const gr = config.gameRules;
        this.sendCommand(`gamerule keepInventory ${gr.keepInventory}`);
        this.sendCommand(`gamerule doDaylightCycle ${gr.doDaylightCycle}`);
        this.sendCommand(`gamerule doWeatherCycle ${gr.doWeatherCycle}`);
        this.sendCommand(`gamerule doMobSpawning ${gr.doMobSpawning}`);
        this.sendCommand(`gamerule mobGriefing ${gr.mobGriefing}`);
        this.sendCommand(`gamerule doFireTick ${gr.doFireTick}`);
        this.sendCommand(`gamerule playersSleepingPercentage ${gr.onePlayerSleep ? 1 : 100}`);

        if (config.allowCommands && config.hostUsername) {
          this.sendCommand(`op ${config.hostUsername}`);
        }
        if (config.whitelistEnabled) {
          this.sendCommand('whitelist on');
          if (config.hostUsername) this.sendCommand(`whitelist add ${config.hostUsername}`);
          for (const p of config.whitelistPlayers) {
            this.sendCommand(`whitelist add ${p}`);
          }
        }
        if (config.datapackPaths.length > 0) {
          this.sendCommand('reload');
        }
      };

      const processLine = (line: string) => {
        if (!line.trim()) return;
        this.pushLog(line, mainWindow);

        const joinMatch = line.match(/(?:INFO\]:\s*(?:System chat:\s*)?)([A-Za-z0-9_]{1,16})\s+joined the game/i);
        if (joinMatch) {
          this.state.playersOnline += 1;
          const joinedName = joinMatch[1];
          // Offline-mode UUIDs are case-sensitive; auto-op the exact joined casing if it matches hostUsername
          if (
            config.allowCommands &&
            config.hostUsername &&
            joinedName.toLowerCase() === config.hostUsername.toLowerCase()
          ) {
            this.sendCommand(`op ${joinedName}`);
          }
          this.emitState(mainWindow);
        } else if (/left the game/i.test(line)) {
          this.state.playersOnline = Math.max(0, this.state.playersOnline - 1);
          this.emitState(mainWindow);
        }

        if (/Done \([0-9.]+s\)!/i.test(line) && this.state.status !== 'online') {
          this.state.status = 'online';
          this.emitState(mainWindow);
          applyPostBootCommands();
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            resolve({ serverState: this.getState() });
          }
        }
      };

      const onData = (buf: Buffer) => {
        stdoutBuf += buf.toString('utf8');
        const lines = stdoutBuf.split(/\r?\n/);
        stdoutBuf = lines.pop() || '';
        for (const l of lines) processLine(l);
      };

      proc.stdout?.on('data', onData);
      proc.stderr?.on('data', onData);
      proc.on('error', (err) => {
        this.state.status = 'error';
        this.state.error = err.message;
        this.pushLog(`ERROR: ${err.message}`, mainWindow);
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(err);
        }
      });
      proc.on('exit', (code) => {
        if (stdoutBuf.trim()) processLine(stdoutBuf);
        if (this.proc === proc) {
          this.proc = null;
          const wasError = this.state.status === 'error';
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            const msg = `Server exited early (code ${code ?? 1}). Check console output.`;
            this.state.status = 'error';
            this.state.error = msg;
            this.emitState(mainWindow);
            reject(new Error(msg));
            return;
          }
          if (!wasError) {
            this.state.status = 'idle';
            this.state.playersOnline = 0;
            this.state.startedAt = null;
            this.pushLog(`Server stopped cleanly (exit ${code ?? 0}).`, mainWindow);
          }
        }
      });
    });
  }

  public async stopServer(mainWindow: BrowserWindow | null = null): Promise<LocalServerState> {
    if (!this.proc) {
      this.state = {
        ...this.state,
        status: 'idle',
        playersOnline: 0,
        startedAt: null,
        downloadProgress: null,
      };
      this.emitState(mainWindow);
      return this.getState();
    }

    const proc = this.proc;
    this.state.status = 'stopping';
    this.pushLog('Saving world & stopping server cleanly...', mainWindow);

    try {
      if (proc.stdin && !proc.stdin.destroyed) {
        proc.stdin.write('stop\n');
      }
    } catch {
      // ignore stdin errors
    }

    await new Promise<void>((resolve) => {
      const killTimer = setTimeout(() => {
        try {
          proc.kill();
        } catch {
          // ignore
        }
        resolve();
      }, 9000);
      proc.once('exit', () => {
        clearTimeout(killTimer);
        resolve();
      });
    });

    this.proc = null;
    this.activeWorldId = null;
    this.state = {
      ...this.state,
      status: 'idle',
      playersOnline: 0,
      startedAt: null,
      downloadProgress: null,
      error: null,
    };
    this.emitState(mainWindow);
    return this.getState();
  }
}
