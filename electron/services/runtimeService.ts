import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import AdmZip from 'adm-zip';
import { execFile } from 'child_process';
import { promisify } from 'util';
import {
  ModLoader,
  DetectedJavaRuntime,
  InstalledLoaderProfileInfo,
  RuntimeEnvironmentStatus,
  LoaderVersionOption,
  LoaderInstallOptions,
  LoaderInstallResult,
  JavaInstallResult,
} from '../../src/types';
import { LauncherDetector } from './launcherDetector';
import { backupConfigFile, resolveSafeChildPath } from './pathSafety';

const execFileAsync = promisify(execFile);

const TRUSTED_RUNTIME_HOSTS = [
  'meta.fabricmc.net',
  'meta.quiltmc.org',
  'api.adoptium.net',
  'github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'maven.neoforged.net',
  'files.minecraftforge.net',
  'maven.minecraftforge.net',
];

export class RuntimeService {
  private launcherDetector: LauncherDetector;

  constructor(launcherDetector: LauncherDetector) {
    this.launcherDetector = launcherDetector;
  }

  private assertTrustedHttpsUrl(rawUrl: string): URL {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') {
      throw new Error(`Blocked insecure non-HTTPS runtime URL: ${rawUrl}`);
    }
    const host = parsed.hostname.toLowerCase();
    const ok = TRUSTED_RUNTIME_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
    if (!ok) {
      throw new Error(`Blocked untrusted runtime host: ${host}`);
    }
    return parsed;
  }

  private async fetchJson<T>(url: string): Promise<T> {
    this.assertTrustedHttpsUrl(url);
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'SculkDock/1.0.0 (RuntimeInstaller; +https://sculkdock.vercel.app)',
        Accept: 'application/json',
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} fetching ${url}`);
    }
    return (await res.json()) as T;
  }

  private async fetchText(url: string): Promise<string> {
    this.assertTrustedHttpsUrl(url);
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'SculkDock/1.0.0 (RuntimeInstaller)',
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} fetching ${url}`);
    }
    return res.text();
  }

  private async downloadFile(
    url: string,
    destPath: string,
    expectedSha256?: string
  ): Promise<void> {
    let currentUrl = url;
    for (let redirects = 0; redirects < 6; redirects++) {
      this.assertTrustedHttpsUrl(currentUrl);
      const res = await fetch(currentUrl, {
        redirect: 'manual',
        headers: {
          'User-Agent': 'SculkDock/1.0.0 (RuntimeDownloader)',
        },
      });
      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) throw new Error('Redirect response missing location header.');
        currentUrl = new URL(location, currentUrl).toString();
        continue;
      }
      if (!res.ok) {
        throw new Error(`Download failed (HTTP ${res.status}): ${currentUrl}`);
      }
      const arrBuf = await res.arrayBuffer();
      const buf = Buffer.from(arrBuf);
      if (expectedSha256) {
        const actual = crypto.createHash('sha256').update(buf).digest('hex').toLowerCase();
        if (actual !== expectedSha256.toLowerCase()) {
          throw new Error(
            `SHA-256 verification failed (expected ${expectedSha256.slice(0, 12)}, got ${actual.slice(0, 12)}).`
          );
        }
      }
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      const tmp = `${destPath}.${Date.now()}.tmp`;
      fs.writeFileSync(tmp, buf);
      fs.renameSync(tmp, destPath);
      return;
    }
    throw new Error('Too many HTTP redirects while downloading runtime asset.');
  }

  /**
   * Maps a Minecraft version string (e.g., 1.21.1, 1.20.4, 1.16.5) to required Java major release.
   */
  public getRecommendedJavaMajor(gameVersion: string): 8 | 17 | 21 {
    const clean = (gameVersion || '').replace(/\s*\(.*?\)/g, '').trim();
    const match = clean.match(/^(\d+)\.(\d+)(?:\.(\d+))?/);
    if (!match) return 21;
    const major = Number(match[1]);
    const minor = Number(match[2]);
    const patch = Number(match[3] || 0);

    // Future-proof Mojang snapshot / CalVer releases (e.g. 26.x+) -> Java 21
    if (major >= 2) return 21;
    if (minor >= 21) return 21;
    if (minor === 20 && patch >= 5) return 21;
    if (minor >= 17) return 17;
    return 8;
  }

  private parseJavaMajorFromVersionOutput(output: string): {
    majorVersion: number;
    versionLabel: string;
    vendor: string;
    arch: string;
  } | null {
    const verMatch = output.match(/version\s+"([^"]+)"/i);
    if (!verMatch) return null;
    const versionLabel = verMatch[1];
    let majorVersion = 17;
    if (versionLabel.startsWith('1.')) {
      const parts = versionLabel.split('.');
      majorVersion = parseInt(parts[1], 10) || 8;
    } else {
      majorVersion = parseInt(versionLabel.split(/[.+\-_]/)[0], 10) || 17;
    }

    const lower = output.toLowerCase();
    let vendor = 'OpenJDK';
    if (lower.includes('temurin') || lower.includes('adoptium')) vendor = 'Eclipse Temurin';
    else if (lower.includes('microsoft')) vendor = 'Microsoft OpenJDK';
    else if (lower.includes('zulu') || lower.includes('azul')) vendor = 'Azul Zulu';
    else if (lower.includes('hotspot') || lower.includes('oracle') || lower.includes('java(tm)')) {
      vendor = 'Oracle / HotSpot';
    }

    const arch = lower.includes('64-bit') ? 'x64' : 'x86';
    return { majorVersion, versionLabel, vendor, arch };
  }

  /**
   * Probes an individual java.exe binary via `execFile` to confirm real runtime metadata.
   */
  public async inspectJavaBinary(
    javaExePath: string,
    isPortableModVault = false
  ): Promise<DetectedJavaRuntime | null> {
    if (!fs.existsSync(javaExePath)) return null;
    try {
      const { stdout, stderr } = await execFileAsync(javaExePath, ['-version'], {
        timeout: 4000,
        windowsHide: true,
      });
      const combined = `${stderr || ''}\n${stdout || ''}`;
      const parsed = this.parseJavaMajorFromVersionOutput(combined);
      if (!parsed) return null;
      return {
        path: path.resolve(javaExePath),
        majorVersion: parsed.majorVersion,
        versionLabel: parsed.versionLabel,
        vendor: parsed.vendor,
        isPortableModVault,
        arch: parsed.arch,
      };
    } catch {
      return null;
    }
  }

  private collectCandidateJavaPaths(rootPath: string): { path: string; portable: boolean }[] {
    const candidates: { path: string; portable: boolean }[] = [];
    const seen = new Set<string>();
    const addCandidate = (p: string, portable = false) => {
      const norm = path.resolve(p).toLowerCase();
      if (!seen.has(norm) && fs.existsSync(p)) {
        seen.add(norm);
        candidates.push({ path: path.resolve(p), portable });
      }
    };

    // 1. ModVault portable Temurin JREs inside instance .modvault/runtimes/
    const portableDir = path.join(path.resolve(rootPath), '.modvault', 'runtimes');
    if (fs.existsSync(portableDir)) {
      try {
        for (const d of fs.readdirSync(portableDir, { withFileTypes: true })) {
          if (d.isDirectory()) {
            addCandidate(path.join(portableDir, d.name, 'bin', 'java.exe'), true);
          }
        }
      } catch {
        // ignore
      }
    }

    // 2. JAVA_HOME
    if (process.env.JAVA_HOME) {
      addCandidate(path.join(process.env.JAVA_HOME, 'bin', 'java.exe'), false);
    }

    // 3. Standard Windows JDK/JRE vendor installation folders
    const progFilesDirs = [
      process.env['ProgramFiles'] || 'C:\\Program Files',
      process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)',
      path.join(os.homedir(), 'AppData', 'Local', 'Programs'),
    ];
    const vendorSubdirs = ['Eclipse Adoptium', 'Java', 'Microsoft', 'Zulu', 'BellSoft', 'Temurin'];
    for (const base of progFilesDirs) {
      for (const vendorDir of vendorSubdirs) {
        const fullVendor = path.join(base, vendorDir);
        if (!fs.existsSync(fullVendor)) continue;
        try {
          for (const entry of fs.readdirSync(fullVendor, { withFileTypes: true })) {
            if (entry.isDirectory()) {
              addCandidate(path.join(fullVendor, entry.name, 'bin', 'java.exe'), false);
            }
          }
        } catch {
          // ignore unreadable directories
        }
      }
    }

    // 4. Built-in Minecraft Launcher / TL Legacy / CurseForge runtimes
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    const launcherRuntimeRoots = [
      path.join(rootPath, 'runtime'),
      path.join(appData, '.minecraft', 'runtime'),
      path.join(appData, '.tlauncher', 'legacy', 'Minecraft', 'runtime'),
      path.join(localAppData, 'Packages', 'Microsoft.4297127D64EC6_8wekyb3d8bbwe', 'LocalCache', 'Local', 'runtime'),
    ];

    for (const rRoot of launcherRuntimeRoots) {
      if (!fs.existsSync(rRoot)) continue;
      const walkDepth2 = (dir: string, depth: number) => {
        if (depth > 3) return;
        const binJava = path.join(dir, 'bin', 'java.exe');
        if (fs.existsSync(binJava)) {
          addCandidate(binJava, false);
          return;
        }
        try {
          for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
            if (e.isDirectory()) walkDepth2(path.join(dir, e.name), depth + 1);
          }
        } catch {
          // ignore
        }
      };
      walkDepth2(rRoot, 0);
    }

    return candidates;
  }

  /**
   * Discovers all installed JVMs, current launcher Java binding, and installed mod loader profiles.
   */
  public async getEnvironmentStatus(
    rootPath: string,
    activeGameVersion: string
  ): Promise<RuntimeEnvironmentStatus> {
    const resolvedRoot = path.resolve(rootPath);
    const rawCandidates = this.collectCandidateJavaPaths(resolvedRoot);
    const inspected = await Promise.all(
      rawCandidates.map((c) => this.inspectJavaBinary(c.path, c.portable))
    );
    const runtimes = inspected
      .filter((r): r is DetectedJavaRuntime => r !== null)
      .sort((a, b) => b.majorVersion - a.majorVersion);

    const installedLoaderProfiles = this.scanInstalledLoaderProfiles(resolvedRoot);
    const { boundJavaPath, launcherConfigKind } = this.readBoundJavaConfig(resolvedRoot);
    const isGameRunning = await this.launcherDetector.isGameRunningForRoot(resolvedRoot);

    return {
      instanceRoot: resolvedRoot,
      runtimes,
      boundJavaPath,
      recommendedJavaMajor: this.getRecommendedJavaMajor(activeGameVersion),
      installedLoaderProfiles,
      isGameRunning,
      launcherConfigKind,
    };
  }

  private scanInstalledLoaderProfiles(rootPath: string): InstalledLoaderProfileInfo[] {
    const results: InstalledLoaderProfileInfo[] = [];
    const versionsDir = fs.existsSync(path.join(rootPath, 'versions'))
      ? path.join(rootPath, 'versions')
      : path.join(rootPath, '.minecraft', 'versions');
    if (!fs.existsSync(versionsDir)) return results;

    try {
      for (const entry of fs.readdirSync(versionsDir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const jsonPath = path.join(versionsDir, entry.name, `${entry.name}.json`);
        if (!fs.existsSync(jsonPath)) continue;
        try {
          const parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
          const id = String(parsed.id || entry.name);
          const lowerId = id.toLowerCase();
          const mainClass = String(parsed.mainClass || '').toLowerCase();

          let loader: ModLoader = 'all';
          if (lowerId.includes('neoforge') || mainClass.includes('neoforge')) {
            loader = 'neoforge';
          } else if (lowerId.includes('fabric') || mainClass.includes('fabricmc')) {
            loader = 'fabric';
          } else if (lowerId.includes('quilt') || mainClass.includes('quiltmc')) {
            loader = 'quilt';
          } else if (
            lowerId.includes('forge') ||
            mainClass.includes('minecraftforge') ||
            mainClass.includes('cpw.mods')
          ) {
            loader = 'forge';
          }

          if (loader !== 'all') {
            const inherits = typeof parsed.inheritsFrom === 'string' ? parsed.inheritsFrom : '';
            const verMatch =
              inherits.match(/\d+\.\d+(?:\.\d+)?/) || id.match(/\d+\.\d+(?:\.\d+)?/);
            results.push({
              id,
              loader,
              gameVersion: verMatch ? verMatch[0] : '1.20.1',
            });
          }
        } catch {
          // ignore malformed version JSON
        }
      }
    } catch {
      // ignore
    }

    return results;
  }

  private findTlPropertiesPath(rootPath: string): string | null {
    const direct = path.join(rootPath, 'tl.properties');
    if (fs.existsSync(direct)) return direct;
    const parent = path.join(path.dirname(rootPath), 'tl.properties');
    if (fs.existsSync(parent)) return parent;
    return null;
  }

  private readBoundJavaConfig(rootPath: string): {
    boundJavaPath: string | null;
    launcherConfigKind: RuntimeEnvironmentStatus['launcherConfigKind'];
  } {
    const tlPropsPath = this.findTlPropertiesPath(rootPath);
    if (tlPropsPath) {
      const text = fs.readFileSync(tlPropsPath, 'utf8');
      const match = text.match(/^minecraft\.java\.path\s*=\s*(.+)$/m);
      return {
        boundJavaPath: match ? match[1].trim().replace(/\\\\/g, '\\') : null,
        launcherConfigKind: 'legacy',
      };
    }

    const instanceCfg = path.join(rootPath, 'instance.cfg');
    if (fs.existsSync(instanceCfg)) {
      const text = fs.readFileSync(instanceCfg, 'utf8');
      const match = text.match(/^JavaPath\s*=\s*(.+)$/m);
      return {
        boundJavaPath: match ? match[1].trim() : null,
        launcherConfigKind: 'prism',
      };
    }

    const launcherProfiles = path.join(rootPath, 'launcher_profiles.json');
    if (fs.existsSync(launcherProfiles)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(launcherProfiles, 'utf8'));
        const profiles = parsed.profiles || {};
        for (const prof of Object.values<any>(profiles)) {
          if (prof?.javaDir) {
            return {
              boundJavaPath: String(prof.javaDir),
              launcherConfigKind: 'official',
            };
          }
        }
      } catch {
        // ignore
      }
      return { boundJavaPath: null, launcherConfigKind: 'official' };
    }

    return { boundJavaPath: null, launcherConfigKind: 'none' };
  }

  /**
   * Atomically updates launcher configuration files (`tl.properties`, `instance.cfg`, and/or `launcher_profiles.json`)
   * with a verified `java.exe` path after backing up existing configs.
   */
  public async bindJavaToInstance(rootPath: string, javaExePath: string): Promise<string[]> {
    const resolvedRoot = path.resolve(rootPath);
    const resolvedJava = path.resolve(javaExePath);

    if (await this.launcherDetector.isGameRunningForRoot(resolvedRoot)) {
      throw new Error('Minecraft is currently running. Close the game before changing its Java runtime.');
    }
    if (!fs.existsSync(resolvedJava) || !/java(w)?\.exe$/i.test(resolvedJava)) {
      throw new Error('Selected Java runtime binary is missing or invalid.');
    }

    const updatedFiles: string[] = [];

    // 1. Legacy Launcher (tl.properties)
    const tlPropsPath = this.findTlPropertiesPath(resolvedRoot);
    if (tlPropsPath) {
      backupConfigFile(resolvedRoot, tlPropsPath);
      const raw = fs.readFileSync(tlPropsPath, 'utf8');
      const escapedForProps = resolvedJava.replace(/\\/g, '\\\\');
      let next = raw;
      if (/^minecraft\.java\.path\s*=/m.test(raw)) {
        next = raw.replace(/^minecraft\.java\.path\s*=.*$/m, `minecraft.java.path=${escapedForProps}`);
      } else {
        next = `${raw.trimEnd()}\nminecraft.java.path=${escapedForProps}\n`;
      }
      const tmp = `${tlPropsPath}.${Date.now()}.tmp`;
      fs.writeFileSync(tmp, next, 'utf8');
      fs.renameSync(tmp, tlPropsPath);
      updatedFiles.push(path.basename(tlPropsPath));
    }

    // 2. Prism / MultiMC (instance.cfg)
    const instanceCfg = path.join(resolvedRoot, 'instance.cfg');
    if (fs.existsSync(instanceCfg)) {
      backupConfigFile(resolvedRoot, instanceCfg);
      const raw = fs.readFileSync(instanceCfg, 'utf8');
      let next = raw;
      if (/^OverrideJavaLocation\s*=/m.test(next)) {
        next = next.replace(/^OverrideJavaLocation\s*=.*$/m, 'OverrideJavaLocation=true');
      } else {
        next = `${next.trimEnd()}\nOverrideJavaLocation=true\n`;
      }
      if (/^JavaPath\s*=/m.test(next)) {
        next = next.replace(/^JavaPath\s*=.*$/m, `JavaPath=${resolvedJava}`);
      } else {
        next = `${next.trimEnd()}\nJavaPath=${resolvedJava}\n`;
      }
      const tmp = `${instanceCfg}.${Date.now()}.tmp`;
      fs.writeFileSync(tmp, next, 'utf8');
      fs.renameSync(tmp, instanceCfg);
      updatedFiles.push('instance.cfg');
    }

    // 3. Official Minecraft Launcher / Vanilla (.minecraft/launcher_profiles.json)
    const profilesPath = path.join(resolvedRoot, 'launcher_profiles.json');
    if (fs.existsSync(profilesPath) || (!tlPropsPath && !fs.existsSync(instanceCfg))) {
      if (fs.existsSync(profilesPath)) {
        backupConfigFile(resolvedRoot, profilesPath);
      }
      let data: any = { profiles: {}, settings: {}, version: 3 };
      if (fs.existsSync(profilesPath)) {
        try {
          data = JSON.parse(fs.readFileSync(profilesPath, 'utf8'));
        } catch {
          data = { profiles: {}, settings: {}, version: 3 };
        }
      }
      if (!data.profiles || typeof data.profiles !== 'object') data.profiles = {};
      if (Object.keys(data.profiles).length === 0) {
        data.profiles['sculkdock-default'] = {
          name: 'SculkDock Profile',
          type: 'custom',
          created: new Date().toISOString(),
          lastUsed: new Date().toISOString(),
        };
      }
      for (const key of Object.keys(data.profiles)) {
        if (data.profiles[key] && typeof data.profiles[key] === 'object') {
          data.profiles[key].javaDir = resolvedJava;
        }
      }
      const tmp = `${profilesPath}.${Date.now()}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
      fs.renameSync(tmp, profilesPath);
      updatedFiles.push('launcher_profiles.json');
    }

    return updatedFiles;
  }

  /**
   * Downloads and installs a portable Eclipse Temurin JRE (Java 8, 17, or 21) into `.modvault/runtimes/java-<major>`
   * with SHA-256 verification and automatic launcher binding.
   */
  public async installPortableJava(
    rootPath: string,
    majorVersion: 8 | 17 | 21,
    bindToInstance = true
  ): Promise<JavaInstallResult> {
    const resolvedRoot = path.resolve(rootPath);
    if (await this.launcherDetector.isGameRunningForRoot(resolvedRoot)) {
      throw new Error('Minecraft is currently running. Close the game before installing Java runtime.');
    }

    const runtimeDir = path.join(resolvedRoot, '.modvault', 'runtimes', `java-${majorVersion}`);
    const existingBin = path.join(runtimeDir, 'bin', 'java.exe');
    if (fs.existsSync(existingBin)) {
      const boundConfigs = bindToInstance
        ? await this.bindJavaToInstance(resolvedRoot, existingBin)
        : [];
      return {
        success: true,
        javaMajor: majorVersion,
        javaExePath: existingBin,
        boundConfigs,
        message: `Portable Java ${majorVersion} already installed and bound cleanly.`,
      };
    }

    const apiUrl = `https://api.adoptium.net/v3/assets/latest/${majorVersion}/hotspot?os=windows&architecture=x64&image_type=jre`;
    const assets = await this.fetchJson<any[]>(apiUrl);
    if (!Array.isArray(assets) || assets.length === 0 || !assets[0]?.binary?.package?.link) {
      throw new Error(`No Eclipse Temurin JRE ${majorVersion} release found on Adoptium API.`);
    }

    const pkg = assets[0].binary.package;
    const downloadUrl = String(pkg.link);
    const sha256 = pkg.checksum ? String(pkg.checksum) : undefined;

    const tmpDir = path.join(resolvedRoot, '.modvault', 'tmp');
    fs.mkdirSync(tmpDir, { recursive: true });
    const zipPath = path.join(tmpDir, `temurin-jre-${majorVersion}-${Date.now()}.zip`);

    await this.downloadFile(downloadUrl, zipPath, sha256);

    const extractStaging = `${runtimeDir}.staging-${Date.now()}`;
    try {
      fs.mkdirSync(extractStaging, { recursive: true });
      const zip = new AdmZip(zipPath);
      const entries = zip.getEntries();

      for (const entry of entries) {
        if (entry.isDirectory) continue;
        // Strip top-level folder (e.g., jdk-21.0.4+7-jre/bin/java.exe -> bin/java.exe)
        const parts = entry.entryName.replace(/\\/g, '/').split('/').filter(Boolean);
        const relInside = parts.length > 1 ? parts.slice(1).join('/') : parts[0];
        if (!relInside) continue;
        const safeDest = resolveSafeChildPath(extractStaging, relInside);
        fs.mkdirSync(path.dirname(safeDest), { recursive: true });
        fs.writeFileSync(safeDest, entry.getData());
      }

      const stagingJava = path.join(extractStaging, 'bin', 'java.exe');
      if (!fs.existsSync(stagingJava)) {
        throw new Error(`Extracted archive did not contain bin/java.exe.`);
      }

      if (fs.existsSync(runtimeDir)) {
        fs.rmSync(runtimeDir, { recursive: true, force: true });
      }
      fs.mkdirSync(path.dirname(runtimeDir), { recursive: true });
      fs.renameSync(extractStaging, runtimeDir);

      const boundConfigs = bindToInstance
        ? await this.bindJavaToInstance(resolvedRoot, existingBin)
        : [];

      return {
        success: true,
        javaMajor: majorVersion,
        javaExePath: existingBin,
        boundConfigs,
        message: `Installed Eclipse Temurin Java ${majorVersion} and bound launcher config${
          boundConfigs.length > 0 ? ` (${boundConfigs.join(', ')})` : ''
        }.`,
      };
    } catch (err) {
      if (fs.existsSync(extractStaging)) {
        fs.rmSync(extractStaging, { recursive: true, force: true });
      }
      throw err;
    } finally {
      if (fs.existsSync(zipPath)) {
        try {
          fs.unlinkSync(zipPath);
        } catch {
          // ignore cleanup warning
        }
      }
    }
  }

  /**
   * Lists top available loader versions from official Fabric, Quilt, NeoForge, and Forge APIs.
   */
  public async fetchAvailableLoaderVersions(
    loader: Exclude<ModLoader, 'all'>,
    gameVersion: string
  ): Promise<LoaderVersionOption[]> {
    const cleanVer = gameVersion.replace(/\s*\(.*?\)/g, '').trim();

    if (loader === 'fabric') {
      const data = await this.fetchJson<any[]>(
        `https://meta.fabricmc.net/v2/versions/loader/${encodeURIComponent(cleanVer)}`
      );
      return (data || []).slice(0, 6).map((row) => ({
        loader: 'fabric',
        version: String(row.loader?.version || ''),
        stable: Boolean(row.loader?.stable),
      }));
    }

    if (loader === 'quilt') {
      const data = await this.fetchJson<any[]>(
        `https://meta.quiltmc.org/v3/versions/loader/${encodeURIComponent(cleanVer)}`
      );
      return (data || []).slice(0, 6).map((row) => ({
        loader: 'quilt',
        version: String(row.loader?.version || ''),
        stable: !String(row.loader?.version || '').includes('beta'),
      }));
    }

    if (loader === 'neoforge') {
      const xml = await this.fetchText(
        'https://maven.neoforged.net/releases/net/neoforged/neoforge/maven-metadata.xml'
      );
      const versions: string[] = [];
      const regex = /<version>([^<]+)<\/version>/g;
      let m: RegExpExecArray | null;
      while ((m = regex.exec(xml)) !== null) {
        versions.push(m[1]);
      }
      const mcParts = cleanVer.split('.');
      // NeoForge version prefix matches minor+patch after "1." (e.g. MC 1.21.1 -> 21.1.*)
      const neoPrefix = mcParts.length >= 2 ? `${mcParts[1]}.${mcParts[2] || '0'}.` : '';
      const matched = neoPrefix
        ? versions.filter((v) => v.startsWith(neoPrefix)).reverse()
        : versions.slice(-6).reverse();
      return matched.slice(0, 6).map((v) => ({
        loader: 'neoforge',
        version: v,
        stable: !v.includes('beta') && !v.includes('alpha'),
      }));
    }

    if (loader === 'forge') {
      const promo = await this.fetchJson<{ promos?: Record<string, string> }>(
        'https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json'
      );
      const out: LoaderVersionOption[] = [];
      const rec = promo.promos?.[`${cleanVer}-recommended`];
      const lat = promo.promos?.[`${cleanVer}-latest`];
      if (rec) out.push({ loader: 'forge', version: rec, stable: true });
      if (lat && lat !== rec) out.push({ loader: 'forge', version: lat, stable: false });
      return out;
    }

    return [];
  }

  private upsertLauncherProfile(
    rootPath: string,
    profileKey: string,
    profileName: string,
    versionId: string
  ) {
    const profilesPath = path.join(rootPath, 'launcher_profiles.json');
    if (fs.existsSync(profilesPath)) {
      backupConfigFile(rootPath, profilesPath);
    }
    let data: any = { profiles: {}, settings: {}, version: 3 };
    if (fs.existsSync(profilesPath)) {
      try {
        data = JSON.parse(fs.readFileSync(profilesPath, 'utf8'));
      } catch {
        data = { profiles: {}, settings: {}, version: 3 };
      }
    }
    if (!data.profiles || typeof data.profiles !== 'object') data.profiles = {};
    data.profiles[profileKey] = {
      ...(data.profiles[profileKey] || {}),
      name: profileName,
      type: 'custom',
      lastVersionId: versionId,
      lastUsed: new Date().toISOString(),
    };
    const tmp = `${profilesPath}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, profilesPath);
  }

  /**
   * Installs Fabric, Quilt, NeoForge, or Forge for a target Minecraft version inside `<rootPath>`.
   */
  public async installModLoader(options: LoaderInstallOptions): Promise<LoaderInstallResult> {
    const resolvedRoot = path.resolve(options.rootPath);
    const cleanVersion = options.gameVersion.replace(/\s*\(.*?\)/g, '').trim();

    if (await this.launcherDetector.isGameRunningForRoot(resolvedRoot)) {
      throw new Error('Minecraft is currently running. Close the game before installing a mod loader.');
    }

    const versionsBase = fs.existsSync(path.join(resolvedRoot, '.minecraft', 'versions'))
      ? path.join(resolvedRoot, '.minecraft', 'versions')
      : path.join(resolvedRoot, 'versions');
    const launcherRoot = path.dirname(versionsBase);
    fs.mkdirSync(versionsBase, { recursive: true });

    // Fabric & Quilt use official profile JSON endpoints cleanly without external GUI installers
    if (options.loader === 'fabric' || options.loader === 'quilt') {
      let chosenVer = options.loaderVersion;
      if (!chosenVer) {
        const list = await this.fetchAvailableLoaderVersions(options.loader, cleanVersion);
        const preferred = list.find((item) => item.stable) || list[0];
        if (!preferred) {
          throw new Error(`No ${options.loader.toUpperCase()} loader release found for MC ${cleanVersion}.`);
        }
        chosenVer = preferred.version;
      }

      const profileUrl =
        options.loader === 'fabric'
          ? `https://meta.fabricmc.net/v2/versions/loader/${encodeURIComponent(
              cleanVersion
            )}/${encodeURIComponent(chosenVer)}/profile/json`
          : `https://meta.quiltmc.org/v3/versions/loader/${encodeURIComponent(
              cleanVersion
            )}/${encodeURIComponent(chosenVer)}/profile/json`;

      const profileJson = await this.fetchJson<any>(profileUrl);
      if (!profileJson || !profileJson.id || !profileJson.mainClass) {
        throw new Error(`Invalid profile JSON returned from ${options.loader} metadata API.`);
      }

      const profileId = String(profileJson.id);
      const versionDir = resolveSafeChildPath(versionsBase, profileId);
      fs.mkdirSync(versionDir, { recursive: true });
      const jsonDest = path.join(versionDir, `${profileId}.json`);
      const tmp = `${jsonDest}.${Date.now()}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(profileJson, null, 2), 'utf8');
      fs.renameSync(tmp, jsonDest);

      this.upsertLauncherProfile(
        launcherRoot,
        `sculkdock-${options.loader}-${cleanVersion}`,
        `${options.loader === 'fabric' ? 'Fabric' : 'Quilt'} ${cleanVersion} (SculkDock)`,
        profileId
      );

      return {
        success: true,
        profileId,
        loader: options.loader,
        gameVersion: cleanVersion,
        message: `Installed ${options.loader.toUpperCase()} ${chosenVer} for MC ${cleanVersion} (${profileId}).`,
      };
    }

    // NeoForge & Forge require running their official CLI installer (`--installClient`) via verified Java
    let chosenVer = options.loaderVersion;
    if (!chosenVer) {
      const list = await this.fetchAvailableLoaderVersions(options.loader, cleanVersion);
      if (list.length === 0) {
        throw new Error(`No ${options.loader.toUpperCase()} release found for MC ${cleanVersion}.`);
      }
      chosenVer = list[0].version;
    }

    const neededJavaMajor = this.getRecommendedJavaMajor(cleanVersion);
    const runtimes = (
      await Promise.all(
        this.collectCandidateJavaPaths(resolvedRoot).map((c) => this.inspectJavaBinary(c.path, c.portable))
      )
    ).filter((r): r is DetectedJavaRuntime => r !== null);

    let javaExe = runtimes.find((r) => r.majorVersion >= Math.min(neededJavaMajor, 17))?.path;
    if (!javaExe) {
      const javaInstall = await this.installPortableJava(resolvedRoot, neededJavaMajor, true);
      javaExe = javaInstall.javaExePath;
    }

    // Ensure launcher_profiles.json exists before invoking Forge/NeoForge --installClient
    const launcherProfilesPath = path.join(launcherRoot, 'launcher_profiles.json');
    if (!fs.existsSync(launcherProfilesPath)) {
      fs.writeFileSync(launcherProfilesPath, JSON.stringify({ profiles: {}, version: 3 }, null, 2), 'utf8');
    } else {
      backupConfigFile(resolvedRoot, launcherProfilesPath);
    }

    const installerUrl =
      options.loader === 'neoforge'
        ? `https://maven.neoforged.net/releases/net/neoforged/neoforge/${encodeURIComponent(
            chosenVer
          )}/neoforge-${encodeURIComponent(chosenVer)}-installer.jar`
        : `https://maven.minecraftforge.net/net/minecraftforge/forge/${encodeURIComponent(
            `${cleanVersion}-${chosenVer}`
          )}/forge-${encodeURIComponent(`${cleanVersion}-${chosenVer}`)}-installer.jar`;

    const tmpDir = path.join(resolvedRoot, '.modvault', 'tmp');
    fs.mkdirSync(tmpDir, { recursive: true });
    const installerJarPath = path.join(tmpDir, `${options.loader}-installer-${Date.now()}.jar`);

    try {
      await this.downloadFile(installerUrl, installerJarPath);
      await execFileAsync(javaExe, ['-jar', installerJarPath, '--installClient', launcherRoot], {
        timeout: 180000,
        windowsHide: true,
      });

      const installed = this.scanInstalledLoaderProfiles(launcherRoot).find(
        (p) => p.loader === options.loader && p.gameVersion === cleanVersion
      );
      if (!installed) {
        throw new Error(
          `${options.loader.toUpperCase()} installer ran, but no profile JSON was registered under versions/.`
        );
      }

      return {
        success: true,
        profileId: installed.id,
        loader: options.loader,
        gameVersion: cleanVersion,
        message: `Installed ${options.loader.toUpperCase()} ${chosenVer} (${installed.id}) cleanly.`,
      };
    } finally {
      if (fs.existsSync(installerJarPath)) {
        try {
          fs.unlinkSync(installerJarPath);
        } catch {
          // ignore
        }
      }
    }
  }
}
