import fs from 'fs';
import path from 'path';
import os from 'os';
import { MinecraftInstance, ModLoader } from '../../src/types';

interface VersionJson {
  id?: string;
  inheritsFrom?: string;
  mainClass?: string;
  assets?: string;
  complianceLevel?: number;
}

export class LauncherDetector {
  private appDataPath: string;
  private userHome: string;

  constructor() {
    this.appDataPath = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    this.userHome = os.homedir();
  }

  public detectAllInstances(): MinecraftInstance[] {
    const instances: MinecraftInstance[] = [];

    // 1. Check default .minecraft (Standard Minecraft & TLauncher)
    const defaultDotMinecraft = path.join(this.appDataPath, '.minecraft');
    if (fs.existsSync(defaultDotMinecraft)) {
      const isTLauncher = this.checkIsTLauncher(defaultDotMinecraft);
      const instance = this.analyzeMinecraftDir(
        defaultDotMinecraft,
        isTLauncher ? 'TLauncher (.minecraft)' : 'Official Minecraft (.minecraft)',
        isTLauncher ? 'tlauncher' : 'official'
      );
      if (instance) {
        instance.isDefault = true;
        instances.push(instance);
      }
    }

    // 2. Check Prism Launcher instances
    const prismInstancesDir = path.join(this.appDataPath, 'PrismLauncher', 'instances');
    if (fs.existsSync(prismInstancesDir)) {
      try {
        const folders = fs.readdirSync(prismInstancesDir, { withFileTypes: true });
        for (const dirent of folders) {
          if (dirent.isDirectory()) {
            const instDir = path.join(prismInstancesDir, dirent.name);
            const dotMinecraft = path.join(instDir, '.minecraft');
            const targetDir = fs.existsSync(dotMinecraft) ? dotMinecraft : instDir;
            const inst = this.analyzeMinecraftDir(targetDir, `Prism - ${dirent.name}`, 'prism');
            if (inst) instances.push(inst);
          }
        }
      } catch (err) {
        console.error('Error scanning Prism instances:', err);
      }
    }

    // 3. Check CurseForge instances
    const curseforgeDir = path.join(this.userHome, 'curseforge', 'minecraft', 'Instances');
    if (fs.existsSync(curseforgeDir)) {
      try {
        const folders = fs.readdirSync(curseforgeDir, { withFileTypes: true });
        for (const dirent of folders) {
          if (dirent.isDirectory()) {
            const instDir = path.join(curseforgeDir, dirent.name);
            const inst = this.analyzeMinecraftDir(instDir, `CurseForge - ${dirent.name}`, 'custom');
            if (inst) instances.push(inst);
          }
        }
      } catch (err) {
        console.error('Error scanning CurseForge instances:', err);
      }
    }

    // 4. Fallback if none found
    if (instances.length === 0) {
      instances.push({
        id: 'fallback-default',
        name: 'Default .minecraft (Not yet created)',
        launcherType: 'tlauncher',
        rootPath: defaultDotMinecraft,
        modsPath: path.join(defaultDotMinecraft, 'mods'),
        detectedVersion: '1.20.1',
        detectedLoader: 'fabric',
        availableVersions: [
          {
            id: 'fabric-1.20.1',
            name: 'Fabric 1.20.1',
            gameVersion: '1.20.1',
            loader: 'fabric',
          },
        ],
        isDefault: true,
      });
    }

    return instances;
  }

  private checkIsTLauncher(dotMinecraftPath: string): boolean {
    const tlauncherProps = path.join(dotMinecraftPath, 'tlauncher.json');
    const tlauncherSkin = path.join(dotMinecraftPath, 'skin.json');
    const tlVersions = path.join(dotMinecraftPath, 'versions');

    if (fs.existsSync(tlauncherProps) || fs.existsSync(tlauncherSkin)) {
      return true;
    }

    // Check if any version folder has TL prefix
    if (fs.existsSync(tlVersions)) {
      try {
        const versions = fs.readdirSync(tlVersions);
        if (versions.some((v) => v.toLowerCase().includes('tl') || v.toLowerCase().includes('tlauncher'))) {
          return true;
        }
      } catch {
        // ignore
      }
    }

    return true; // Default to TLauncher support on Windows if standard .minecraft exists
  }

  public analyzeMinecraftDir(
    rootDir: string,
    displayName: string,
    launcherType: 'tlauncher' | 'official' | 'prism' | 'multimc' | 'custom'
  ): MinecraftInstance | null {
    const modsPath = path.join(rootDir, 'mods');
    const versionsDir = path.join(rootDir, 'versions');

    const availableVersions: {
      id: string;
      name: string;
      gameVersion: string;
      loader: ModLoader;
    }[] = [];

    let detectedVersion = '1.20.1';
    let detectedLoader: ModLoader = 'fabric';

    if (fs.existsSync(versionsDir)) {
      try {
        const versionFolders = fs.readdirSync(versionsDir, { withFileTypes: true });

        for (const dirent of versionFolders) {
          if (!dirent.isDirectory()) continue;
          const versionId = dirent.name;
          const jsonPath = path.join(versionsDir, versionId, `${versionId}.json`);

          let rawJson: VersionJson = {};
          if (fs.existsSync(jsonPath)) {
            try {
              rawJson = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
            } catch {
              // ignore invalid json
            }
          }

          const parsed = this.classifyVersion(versionId, rawJson);
          availableVersions.push({
            id: versionId,
            name: versionId,
            gameVersion: parsed.gameVersion,
            loader: parsed.loader,
          });
        }
      } catch (err) {
        console.error('Failed reading versions in:', versionsDir, err);
      }
    }

    // Select the best active version (prefer modern modded version if available)
    if (availableVersions.length > 0) {
      // Look for modern fabric or forge versions first
      const modded = availableVersions.find(
        (v) => v.loader === 'fabric' || v.loader === 'neoforge' || v.loader === 'forge'
      );
      if (modded) {
        detectedVersion = modded.gameVersion;
        detectedLoader = modded.loader;
      } else {
        detectedVersion = availableVersions[0].gameVersion;
        detectedLoader = availableVersions[0].loader;
      }
    } else {
      availableVersions.push({
        id: '1.20.1-Fabric',
        name: 'Fabric 1.20.1 (Default)',
        gameVersion: '1.20.1',
        loader: 'fabric',
      });
    }

    // Ensure mods directory exists or can be created
    if (!fs.existsSync(modsPath)) {
      try {
        fs.mkdirSync(modsPath, { recursive: true });
      } catch {
        // Ignore if permission denied
      }
    }

    return {
      id: Buffer.from(rootDir).toString('base64').substring(0, 16),
      name: displayName,
      launcherType,
      rootPath: rootDir,
      modsPath,
      detectedVersion,
      detectedLoader,
      availableVersions,
      isDefault: false,
    };
  }

  private classifyVersion(folderName: string, json: VersionJson): { gameVersion: string; loader: ModLoader } {
    const text = `${folderName} ${json.id || ''} ${json.inheritsFrom || ''} ${json.mainClass || ''}`.toLowerCase();

    let loader: ModLoader = 'fabric';
    if (text.includes('neoforge')) {
      loader = 'neoforge';
    } else if (text.includes('forge') || text.includes('fml')) {
      loader = 'forge';
    } else if (text.includes('fabric')) {
      loader = 'fabric';
    } else if (text.includes('quilt')) {
      loader = 'quilt';
    }

    // Extract version format like 1.20.1, 1.20.4, 1.21.1, 1.16.5, etc.
    const match = text.match(/1\.\d+(\.\d+)?/);
    const gameVersion = match ? match[0] : '1.20.1';

    return { gameVersion, loader };
  }
}

