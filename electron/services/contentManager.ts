import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { InstalledPackItem, ShaderConfigStatus } from '../../src/types';
import { LauncherDetector } from './launcherDetector';
import { backupConfigFile } from './pathSafety';

export class ContentManagerService {
  private launcherDetector: LauncherDetector;

  constructor(launcherDetector: LauncherDetector) {
    this.launcherDetector = launcherDetector;
  }

  private getPackDir(rootPath: string, contentType: 'shader' | 'resourcepack'): string {
    return path.join(path.resolve(rootPath), contentType === 'shader' ? 'shaderpacks' : 'resourcepacks');
  }

  private computeSha1Sync(filePath: string): string {
    try {
      const stat = fs.statSync(filePath);
      if (stat.isDirectory()) return 'directory';
      const hash = crypto.createHash('sha1');
      hash.update(fs.readFileSync(filePath));
      return hash.digest('hex');
    } catch {
      return '';
    }
  }

  private getDirectorySize(dirPath: string): number {
    let total = 0;
    try {
      for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
        const full = path.join(dirPath, entry.name);
        if (entry.isDirectory()) total += this.getDirectorySize(full);
        else total += fs.statSync(full).size;
      }
    } catch {
      // ignore
    }
    return total;
  }

  /**
   * Detects active shader loader (`Iris`, `Oculus`, `OptiFine`) and selected shader from `optionsiris.txt` / `optionsshaders.txt`.
   */
  public async getShaderStatus(rootPath: string): Promise<ShaderConfigStatus> {
    const resolvedRoot = path.resolve(rootPath);
    const modsDir = path.join(resolvedRoot, 'mods');
    let hasIris = false;
    let hasOculus = false;
    let hasOptifine = false;

    if (fs.existsSync(modsDir)) {
      const modFiles = fs.readdirSync(modsDir).filter((f) => f.toLowerCase().endsWith('.jar'));
      hasIris = modFiles.some((f) => /iris/i.test(f));
      hasOculus = modFiles.some((f) => /oculus/i.test(f));
      hasOptifine = modFiles.some((f) => /optifine|optifabric/i.test(f));
    }

    const irisConfig = path.join(resolvedRoot, 'config', 'iris.properties');
    const irisLegacyTxt = path.join(resolvedRoot, 'optionsiris.txt');
    const optifineTxt = path.join(resolvedRoot, 'optionsshaders.txt');

    let activeShaderName: string | null = null;
    let configFilePath: string | null = null;

    for (const candidate of [irisConfig, irisLegacyTxt, optifineTxt]) {
      if (fs.existsSync(candidate)) {
        configFilePath = candidate;
        try {
          const text = fs.readFileSync(candidate, 'utf8');
          const match = text.match(/^(?:shaderPack|shaderPackName)\s*=\s*(.*)$/m);
          if (match) {
            const val = match[1].trim();
            if (val && val !== '(internal)' && val !== 'OFF') {
              activeShaderName = val;
            }
          }
          break;
        } catch {
          // ignore
        }
      }
    }

    const isGameRunning = await this.launcherDetector.isGameRunningForRoot(resolvedRoot);

    return {
      hasIris,
      hasOculus,
      hasOptifine,
      activeShaderName,
      configFilePath,
      isGameRunning,
    };
  }

  private readResourcePackOrderFromOptions(rootPath: string): string[] {
    const optionsPath = path.join(path.resolve(rootPath), 'options.txt');
    if (!fs.existsSync(optionsPath)) return [];
    try {
      const content = fs.readFileSync(optionsPath, 'utf8');
      const match = content.match(/^resourcePacks:(\[[^\r\n]*\])/m);
      if (match && match[1]) {
        const parsed = JSON.parse(match[1]);
        if (Array.isArray(parsed)) {
          return parsed
            .map((entry: string) => String(entry).replace(/^file\//, '').trim())
            .filter((entry: string) => entry && entry !== 'vanilla' && !entry.startsWith('fabric'));
        }
      }
    } catch {
      // Fallback gracefully if malformed options.txt
    }
    return [];
  }

  /**
   * Lists installed shaderpacks or resourcepacks (supports `.zip`, `.zip.disabled`, and extracted folders).
   */
  public async getInstalledPacks(
    rootPath: string,
    contentType: 'shader' | 'resourcepack'
  ): Promise<InstalledPackItem[]> {
    const targetDir = this.getPackDir(rootPath, contentType);
    if (!fs.existsSync(targetDir)) return [];

    const activeShader =
      contentType === 'shader' ? (await this.getShaderStatus(rootPath)).activeShaderName : null;
    const rpOrder =
      contentType === 'resourcepack' ? this.readResourcePackOrderFromOptions(rootPath) : [];

    const items: InstalledPackItem[] = [];
    const entries = fs.readdirSync(targetDir, { withFileTypes: true });

    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const lower = entry.name.toLowerCase();
      if (!entry.isDirectory() && !lower.endsWith('.zip') && !lower.endsWith('.zip.disabled')) {
        continue;
      }

      const fullPath = path.join(targetDir, entry.name);
      const stat = fs.statSync(fullPath);
      const enabled = !lower.endsWith('.disabled');
      const rawName = entry.name.replace(/(\.zip)?(\.disabled)?$/i, '');
      const cleanName = rawName.replace(/[-_]/g, ' ');
      const unDisabledFile = entry.name.replace(/\.disabled$/i, '');

      const priorityIndex =
        contentType === 'resourcepack' ? rpOrder.indexOf(unDisabledFile) : -1;
      const isActive =
        contentType === 'shader'
          ? Boolean(activeShader && (activeShader === unDisabledFile || activeShader === rawName))
          : priorityIndex !== -1;

      items.push({
        fileName: entry.name,
        filePath: fullPath,
        fileSize: entry.isDirectory() ? this.getDirectorySize(fullPath) : stat.size,
        contentType,
        name: cleanName,
        enabled,
        isActive,
        isDirectory: entry.isDirectory(),
        priorityIndex: priorityIndex >= 0 ? priorityIndex : undefined,
        dateModified: stat.mtime.toISOString(),
        sha1: this.computeSha1Sync(fullPath),
      });
    }

    if (contentType === 'resourcepack') {
      items.sort((a, b) => {
        const ai = a.priorityIndex ?? Number.MAX_SAFE_INTEGER;
        const bi = b.priorityIndex ?? Number.MAX_SAFE_INTEGER;
        if (ai !== bi) return ai - bi;
        return a.name.localeCompare(b.name);
      });
    } else {
      items.sort((a, b) => {
        if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
    }

    return items;
  }

  /**
   * Toggles `.zip` <-> `.zip.disabled` safely inside `shaderpacks/` or `resourcepacks/`.
   */
  public async togglePack(rootPath: string, filePath: string): Promise<boolean> {
    if (await this.launcherDetector.isGameRunningForRoot(rootPath)) {
      throw new Error('Minecraft is currently running. Close the game before toggling packs.');
    }
    if (!fs.existsSync(filePath)) throw new Error('Pack archive does not exist.');
    const isDisabled = filePath.toLowerCase().endsWith('.disabled');
    const nextPath = isDisabled
      ? filePath.slice(0, -'.disabled'.length)
      : `${filePath}.disabled`;
    fs.renameSync(filePath, nextPath);
    return !isDisabled;
  }

  /**
   * Activates or clears active shader in `config/iris.properties` (and `optionsshaders.txt` if OptiFine present)
   * after creating a backup copy and checking Minecraft is closed.
   */
  public async setActiveShader(rootPath: string, shaderFileName: string | null): Promise<ShaderConfigStatus> {
    const resolvedRoot = path.resolve(rootPath);
    if (await this.launcherDetector.isGameRunningForRoot(resolvedRoot)) {
      throw new Error('Minecraft is currently running. Close the game before editing shader settings.');
    }

    const status = await this.getShaderStatus(resolvedRoot);
    const targetConfig =
      status.configFilePath ||
      (status.hasOptifine
        ? path.join(resolvedRoot, 'optionsshaders.txt')
        : path.join(resolvedRoot, 'config', 'iris.properties'));

    fs.mkdirSync(path.dirname(targetConfig), { recursive: true });
    if (fs.existsSync(targetConfig)) {
      backupConfigFile(resolvedRoot, targetConfig);
    }

    const shaderValue = shaderFileName ? shaderFileName.replace(/\.disabled$/i, '') : '';
    const existing = fs.existsSync(targetConfig) ? fs.readFileSync(targetConfig, 'utf8') : '';
    const lines = existing ? existing.split(/\r?\n/) : ['#SculkDock Shader Configuration'];
    let updated = false;

    const nextLines = lines.map((line) => {
      if (/^shaderPack\s*=/.test(line)) {
        updated = true;
        return `shaderPack=${shaderValue}`;
      }
      return line;
    });
    if (!updated) {
      nextLines.push(`shaderPack=${shaderValue}`);
      if (!nextLines.some((l) => /^enableShaders\s*=/.test(l))) {
        nextLines.push(`enableShaders=${Boolean(shaderValue)}`);
      }
    } else {
      for (let i = 0; i < nextLines.length; i++) {
        if (/^enableShaders\s*=/.test(nextLines[i])) {
          nextLines[i] = `enableShaders=${Boolean(shaderValue)}`;
        }
      }
    }

    const tmp = `${targetConfig}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, nextLines.join('\n'), 'utf8');
    fs.renameSync(tmp, targetConfig);

    return this.getShaderStatus(resolvedRoot);
  }

  /**
   * Reorders active resource packs inside `options.txt` (`resourcePacks:[...]`) preserving `vanilla`/`fabric` entries
   * after backing up `options.txt` and confirming Minecraft is not running.
   */
  public async reorderResourcePacks(
    rootPath: string,
    orderedFilenames: string[]
  ): Promise<string[]> {
    const resolvedRoot = path.resolve(rootPath);
    if (await this.launcherDetector.isGameRunningForRoot(resolvedRoot)) {
      throw new Error('Minecraft is currently running. Close the game before editing options.txt.');
    }

    const optionsPath = path.join(resolvedRoot, 'options.txt');
    let lines: string[] = [];
    if (fs.existsSync(optionsPath)) {
      backupConfigFile(resolvedRoot, optionsPath);
      lines = fs.readFileSync(optionsPath, 'utf8').split(/\r?\n/);
    }

    const encodedPacks = orderedFilenames.map(
      (name) => `file/${name.replace(/\.disabled$/i, '')}`
    );
    const fullList = ['vanilla', ...encodedPacks];
    const serialized = `resourcePacks:${JSON.stringify(fullList)}`;

    let found = false;
    const nextLines = lines.map((line) => {
      if (line.startsWith('resourcePacks:')) {
        found = true;
        return serialized;
      }
      return line;
    });
    if (!found) nextLines.push(serialized);

    const tmp = `${optionsPath}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, nextLines.join('\n'), 'utf8');
    fs.renameSync(tmp, optionsPath);

    return orderedFilenames;
  }

  public async deletePack(rootPath: string, filePath: string): Promise<boolean> {
    if (await this.launcherDetector.isGameRunningForRoot(rootPath)) {
      throw new Error('Minecraft is currently running. Close the game before deleting packs.');
    }
    if (!fs.existsSync(filePath)) return false;
    const stat = fs.statSync(filePath);
    if (stat.isDirectory()) {
      fs.rmSync(filePath, { recursive: true, force: true });
    } else {
      fs.unlinkSync(filePath);
    }
    return true;
  }
}
