import fs from 'fs';
import path from 'path';
import os from 'os';
import { execFile, spawn } from 'child_process';
import { promisify } from 'util';
import { BrowserWindow, dialog } from 'electron';
import { DetectedExternalLauncher } from '../../src/types';

const execFileAsync = promisify(execFile);

export class ExternalLauncherService {
  private authorizedExes = new Set<string>();

  private registerAllowed(exePath: string): string {
    const resolved = path.resolve(exePath);
    this.authorizedExes.add(resolved.toLowerCase());
    return resolved;
  }

  private async resolveStartMenuShortcuts(): Promise<Array<{ name: string; target: string }>> {
    if (process.platform !== 'win32') return [];
    const results: Array<{ name: string; target: string }> = [];
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    const desktopDir = path.join(os.homedir(), 'Desktop');
    const startMenuDir = path.join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs');

    const dirsToScan = [startMenuDir, desktopDir].filter((d) => fs.existsSync(d));
    const lnkFiles: string[] = [];

    const collectLnks = (dir: string, depth: number) => {
      if (depth > 2) return;
      try {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            collectLnks(full, depth + 1);
          } else if (
            entry.name.toLowerCase().endsWith('.lnk') &&
            /legacy|tlauncher|minecraft|modrinth|prism|sklauncher/i.test(entry.name)
          ) {
            lnkFiles.push(full);
          }
        }
      } catch {
        // ignore unreadable directories
      }
    };

    for (const d of dirsToScan) collectLnks(d, 0);
    if (lnkFiles.length === 0) return results;

    try {
      const psScript = lnkFiles
        .slice(0, 12)
        .map(
          (f) =>
            `$s=(New-Object -ComObject WScript.Shell).CreateShortcut('${f.replace(/'/g, "''")}'); if($s.TargetPath){ "$($s.TargetPath)|$($s.FullName)" }`
        )
        .join('; ');
      const { stdout } = await execFileAsync(
        'powershell.exe',
        ['-NoProfile', '-Command', psScript],
        { timeout: 3000, windowsHide: true }
      );
      for (const line of String(stdout || '').split(/\r?\n/)) {
        const [target, lnkPath] = line.split('|').map((s) => s.trim());
        if (target && target.toLowerCase().endsWith('.exe')) {
          results.push({
            name: path.basename(lnkPath || target, '.lnk'),
            target,
          });
        }
      }
    } catch {
      // Optional shortcut resolution
    }

    return results;
  }

  public async detectLaunchers(customExePath?: string): Promise<DetectedExternalLauncher[]> {
    const found = new Map<string, DetectedExternalLauncher>();
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    const progFiles = process.env['ProgramFiles'] || 'C:\\Program Files';
    const progFilesX86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';

    const addIfValid = (
      id: string,
      name: string,
      candidatePath: string,
      source: DetectedExternalLauncher['source']
    ) => {
      if (!candidatePath) return;
      const resolved = path.resolve(candidatePath);
      const exists = fs.existsSync(resolved) && resolved.toLowerCase().endsWith('.exe');
      if (!exists) return;
      this.registerAllowed(resolved);
      const key = resolved.toLowerCase();
      if (!found.has(key)) {
        found.set(key, { id, name, exePath: resolved, source, exists: true });
      }
    };

    const candidates: Array<{
      id: string;
      name: string;
      path: string;
      source: DetectedExternalLauncher['source'];
    }> = [
      {
        id: 'legacy-ll',
        name: 'Legacy Launcher (LL.exe)',
        path: path.join(appData, '.tlauncher', 'legacy', 'Minecraft', 'LL.exe'),
        source: 'legacy',
      },
      {
        id: 'modrinth-app',
        name: 'Modrinth App',
        path: path.join(localAppData, 'Programs', 'Modrinth App', 'Modrinth App.exe'),
        source: 'modrinth',
      },
      {
        id: 'prism-launcher',
        name: 'Prism Launcher',
        path: path.join(localAppData, 'Programs', 'PrismLauncher', 'prismlauncher.exe'),
        source: 'prism',
      },
      {
        id: 'official-mc-xbox',
        name: 'Minecraft Launcher (Xbox)',
        path: 'C:\\XboxGames\\Minecraft Launcher\\Content\\Minecraft.exe',
        source: 'official',
      },
      {
        id: 'official-mc-x86',
        name: 'Minecraft Launcher',
        path: path.join(progFilesX86, 'Minecraft Launcher', 'MinecraftLauncher.exe'),
        source: 'official',
      },
      {
        id: 'official-mc-x64',
        name: 'Minecraft Launcher',
        path: path.join(progFiles, 'Minecraft Launcher', 'MinecraftLauncher.exe'),
        source: 'official',
      },
    ];

    for (const c of candidates) {
      addIfValid(c.id, c.name, c.path, c.source);
    }

    const shortcuts = await this.resolveStartMenuShortcuts();
    for (const sc of shortcuts) {
      const low = sc.name.toLowerCase();
      const source: DetectedExternalLauncher['source'] = low.includes('legacy')
        ? 'legacy'
        : low.includes('modrinth')
          ? 'modrinth'
          : low.includes('prism')
            ? 'prism'
            : 'official';
      addIfValid(`shortcut-${low.replace(/[^a-z0-9]/g, '')}`, sc.name, sc.target, source);
    }

    if (customExePath) {
      addIfValid('custom-exe', path.basename(customExePath), customExePath, 'custom');
    }

    return Array.from(found.values());
  }

  public async pickExecutable(win: BrowserWindow | null): Promise<DetectedExternalLauncher | null> {
    const dialogOpts: Electron.OpenDialogOptions = {
      title: 'Select Installed Minecraft Launcher (.exe)',
      properties: ['openFile'],
      filters: [{ name: 'Minecraft Launcher Executable', extensions: ['exe'] }],
    };

    const res =
      win && !win.isDestroyed()
        ? await dialog.showOpenDialog(win, dialogOpts)
        : await dialog.showOpenDialog(dialogOpts);

    if (res.canceled || !res.filePaths[0]) return null;
    const chosen = this.registerAllowed(res.filePaths[0]);
    if (!fs.existsSync(chosen) || !chosen.toLowerCase().endsWith('.exe')) {
      throw new Error('Selected file is not a valid Windows executable (.exe).');
    }

    return {
      id: 'custom-exe',
      name: path.basename(chosen),
      exePath: chosen,
      source: 'custom',
      exists: true,
    };
  }

  public launchExternal(exePath: string): { launched: boolean; name: string } {
    const resolved = path.resolve(exePath);
    if (!this.authorizedExes.has(resolved.toLowerCase())) {
      throw new Error('Unauthorized launcher executable path.');
    }
    if (!fs.existsSync(resolved)) {
      throw new Error(`Launcher executable not found: ${resolved}`);
    }

    const child = spawn(resolved, [], {
      cwd: path.dirname(resolved),
      detached: true,
      stdio: 'ignore',
      shell: false,
    });
    child.unref();

    return { launched: true, name: path.basename(resolved) };
  }
}
