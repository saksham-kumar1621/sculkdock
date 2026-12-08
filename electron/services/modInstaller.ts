import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { BrowserWindow } from 'electron';
import { ModVersion, ModVersionFile, DownloadItem } from '../../src/types';
import { ModrinthClient } from './modrinthClient';

export class ModInstaller {
  private tempDir: string;
  private modrinthClient: ModrinthClient;
  private activeDownloads: Map<string, AbortController> = new Map();
  private inFlightPromises: Map<string, Promise<string>> = new Map();

  constructor(modrinthClient: ModrinthClient) {
    this.modrinthClient = modrinthClient;
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    this.tempDir = path.join(appData, 'SculkDock', 'temp');

    if (!fs.existsSync(this.tempDir)) {
      try {
        fs.mkdirSync(this.tempDir, { recursive: true });
      } catch (err) {
        console.error('Failed to create temp dir:', err);
      }
    }
  }

  private emitProgress(window: BrowserWindow | null, item: DownloadItem) {
    if (window && !window.isDestroyed()) {
      window.webContents.send('download:progress', { ...item });
    }
  }

  private sanitizeFilename(rawName: string): string {
    const base = path.basename(String(rawName || '').trim());
    const lower = base.toLowerCase();
    if (!base || base === '.' || base === '..' || (!lower.endsWith('.jar') && !lower.endsWith('.zip'))) {
      throw new Error(`Invalid mod or pack archive filename: ${rawName}`);
    }
    return base.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_');
  }

  private assertSafeDownloadUrl(rawUrl: string): URL {
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      throw new Error('Malformed download URL');
    }
    if (parsed.protocol !== 'https:') {
      throw new Error('Only HTTPS mod downloads are permitted');
    }
    const host = parsed.hostname.toLowerCase();
    const allowedHosts = ['cdn.modrinth.com', 'cdn-raw.modrinth.com', 'github.com', 'objects.githubusercontent.com'];
    if (!allowedHosts.some((h) => host === h || host.endsWith(`.${h}`))) {
      throw new Error(`Untrusted download host blocked: ${host}`);
    }
    return parsed;
  }

  public cancelDownload(downloadId: string) {
    const controller = this.activeDownloads.get(downloadId);
    if (controller) {
      controller.abort(new Error('Download cancelled by user'));
      this.activeDownloads.delete(downloadId);
    }
  }

  public installVersionFile(
    file: ModVersionFile,
    modId: string,
    modName: string,
    targetModsDir: string,
    window: BrowserWindow | null
  ): Promise<string> {
    const safeFilename = this.sanitizeFilename(file.filename);
    const dedupKey = `${path.resolve(targetModsDir)}::${safeFilename}`;
    const existingPromise = this.inFlightPromises.get(dedupKey);
    if (existingPromise) {
      return existingPromise;
    }

    const job = this.executeInstallVersionFile(
      { ...file, filename: safeFilename },
      modId,
      modName,
      targetModsDir,
      window
    ).finally(() => {
      this.inFlightPromises.delete(dedupKey);
    });

    this.inFlightPromises.set(dedupKey, job);
    return job;
  }

  private async executeInstallVersionFile(
    file: ModVersionFile,
    modId: string,
    modName: string,
    targetModsDir: string,
    window: BrowserWindow | null
  ): Promise<string> {
    const safeUrl = this.assertSafeDownloadUrl(file.url);
    const downloadId = `${modId}-${file.filename}`;
    const abortController = new AbortController();
    this.activeDownloads.set(downloadId, abortController);

    const tempFilePath = path.join(this.tempDir, `${file.filename}.${Date.now()}.tmp`);
    const resolvedTargetDir = path.resolve(targetModsDir);
    const finalFilePath = path.join(resolvedTargetDir, file.filename);

    const progressItem: DownloadItem = {
      id: downloadId,
      modId,
      modName,
      fileName: file.filename,
      bytesDownloaded: 0,
      totalBytes: Math.max(0, file.size || 0),
      progressPercentage: 0,
      speedBytesPerSec: 0,
      status: 'downloading',
    };

    this.emitProgress(window, progressItem);

    let fileStream: fs.WriteStream | null = null;
    const timeoutHandle = setTimeout(() => {
      abortController.abort(new Error('Download request timed out after 60s'));
    }, 60000);

    try {
      if (!fs.existsSync(resolvedTargetDir)) {
        fs.mkdirSync(resolvedTargetDir, { recursive: true });
      }

      // Check if already installed cleanly via SHA-512 (preferred) or SHA-1
      if (fs.existsSync(finalFilePath)) {
        const expected512 = file.hashes?.sha512?.toLowerCase();
        const expected1 = file.hashes?.sha1?.toLowerCase();
        const hashMatches = expected512
          ? (await this.computeHash(finalFilePath, 'sha512')).toLowerCase() === expected512
          : expected1
            ? (await this.computeHash(finalFilePath, 'sha1')).toLowerCase() === expected1
            : false;

        if (hashMatches) {
          progressItem.status = 'completed';
          progressItem.progressPercentage = 100;
          progressItem.bytesDownloaded = progressItem.totalBytes;
          this.emitProgress(window, progressItem);
          return finalFilePath;
        }
      }

      const response = await fetch(safeUrl.toString(), {
        signal: abortController.signal,
        headers: {
          'User-Agent': 'SculkDock-Desktop/1.0.0 (https://github.com/saksham-kumar1621/sculkdock)',
        },
      });

      if (!response.ok || !response.body) {
        throw new Error(`Download failed with status: ${response.status}`);
      }

      // Guard final response host after redirects
      if (response.url) {
        this.assertSafeDownloadUrl(response.url);
      }

      const contentLen = Number(response.headers.get('content-length')) || file.size || 0;
      progressItem.totalBytes = Math.max(0, contentLen);

      fileStream = fs.createWriteStream(tempFilePath);
      const streamErrorPromise = new Promise<never>((_, reject) => {
        fileStream!.once('error', (err) => reject(err));
      });

      const reader = response.body.getReader();

      let receivedBytes = 0;
      let lastReportTime = Date.now();
      let bytesSinceLastReport = 0;

      while (true) {
        const { done, value } = await Promise.race([reader.read(), streamErrorPromise]);
        if (done) break;

        if (!fileStream.write(Buffer.from(value))) {
          await Promise.race([
            new Promise<void>((resolve) => fileStream!.once('drain', resolve)),
            streamErrorPromise,
          ]);
        }

        receivedBytes += value.length;
        bytesSinceLastReport += value.length;

        const now = Date.now();
        const elapsed = (now - lastReportTime) / 1000;

        if (elapsed >= 0.25 || (contentLen > 0 && receivedBytes >= contentLen)) {
          const speed = bytesSinceLastReport / (elapsed || 0.001);
          progressItem.bytesDownloaded = receivedBytes;
          progressItem.progressPercentage =
            contentLen > 0 ? Math.min(100, Math.round((receivedBytes / contentLen) * 100)) : 0;
          progressItem.speedBytesPerSec = Math.round(speed);
          this.emitProgress(window, progressItem);

          lastReportTime = now;
          bytesSinceLastReport = 0;
        }
      }

      await new Promise<void>((resolve, reject) => {
        fileStream!.end((err?: Error | null) => {
          if (err) reject(err);
          else resolve();
        });
      });
      fileStream = null;

      // Cryptographic Verification Phase (SHA-512 preferred + SHA-1 check)
      progressItem.status = 'verifying';
      progressItem.progressPercentage = 100;
      this.emitProgress(window, progressItem);

      const expected512 = file.hashes?.sha512?.toLowerCase();
      const expected1 = file.hashes?.sha1?.toLowerCase();

      if (expected512) {
        const computed512 = (await this.computeHash(tempFilePath, 'sha512')).toLowerCase();
        if (computed512 !== expected512) {
          throw new Error(`SHA-512 integrity verification failed for ${file.filename}`);
        }
      } else if (expected1) {
        const computed1 = (await this.computeHash(tempFilePath, 'sha1')).toLowerCase();
        if (computed1 !== expected1) {
          throw new Error(`SHA-1 integrity verification failed for ${file.filename}`);
        }
      } else {
        throw new Error(`Missing Modrinth verification hashes for ${file.filename}`);
      }

      // Atomic Staging into Mods Folder
      progressItem.status = 'installing';
      this.emitProgress(window, progressItem);

      const stagedFinalTmp = path.join(resolvedTargetDir, `.${file.filename}.${Date.now()}.part`);
      fs.copyFileSync(tempFilePath, stagedFinalTmp);
      fs.renameSync(stagedFinalTmp, finalFilePath);

      try {
        fs.unlinkSync(tempFilePath);
      } catch {
        // Ignore temp unlink warnings once target is atomically committed
      }

      // Remove stale older builds ONLY for .jar mods after new file succeeded
      if (file.filename.toLowerCase().endsWith('.jar')) {
        this.removeConflictingModJars(resolvedTargetDir, file.filename);
      }

      progressItem.status = 'completed';
      progressItem.progressPercentage = 100;
      this.emitProgress(window, progressItem);

      return finalFilePath;
    } catch (err: any) {
      if (fileStream) {
        await new Promise<void>((resolve) => {
          try {
            fileStream!.destroy();
            fileStream!.once('close', () => resolve());
            setTimeout(resolve, 150);
          } catch {
            resolve();
          }
        });
      }

      if (fs.existsSync(tempFilePath)) {
        try {
          fs.unlinkSync(tempFilePath);
        } catch {
          // Ignore file lock cleanup failure
        }
      }

      progressItem.status = 'error';
      progressItem.errorMessage = err?.message || 'Download failed';
      this.emitProgress(window, progressItem);
      throw err;
    } finally {
      clearTimeout(timeoutHandle);
      this.activeDownloads.delete(downloadId);
    }
  }

  public async installModWithDependencies(
    version: ModVersion,
    modId: string,
    modName: string,
    targetModsDir: string,
    targetLoader: string,
    targetGameVersion: string,
    autoDependencies: boolean,
    window: BrowserWindow | null
  ): Promise<{ installedFiles: string[]; dependenciesInstalled: number }> {
    const primaryFile = version.files.find((f) => f.primary) || version.files[0];
    if (!primaryFile) {
      throw new Error('No downloadable file found for this mod version.');
    }

    const installedFiles: string[] = [];
    let dependenciesInstalled = 0;

    // 1. Install primary mod
    const mainPath = await this.installVersionFile(primaryFile, modId, modName, targetModsDir, window);
    installedFiles.push(mainPath);

    // 2. Resolve & install required dependencies
    if (autoDependencies && version.dependencies && version.dependencies.length > 0) {
      const dependencies = await this.modrinthClient.resolveDependencies(version, targetLoader, targetGameVersion);

      for (const dep of dependencies) {
        const depPrimaryFile = dep.version.files.find((f) => f.primary) || dep.version.files[0];
        if (!depPrimaryFile) continue;

        try {
          const safeName = this.sanitizeFilename(depPrimaryFile.filename);
          const depFinalPath = path.join(path.resolve(targetModsDir), safeName);
          let alreadyValid = false;

          if (fs.existsSync(depFinalPath) && depPrimaryFile.hashes?.sha512) {
            const existingHash = (await this.computeHash(depFinalPath, 'sha512')).toLowerCase();
            alreadyValid = existingHash === depPrimaryFile.hashes.sha512.toLowerCase();
          }

          if (!alreadyValid) {
            const depPath = await this.installVersionFile(
              depPrimaryFile,
              dep.projectId,
              dep.title || dep.projectId,
              targetModsDir,
              window
            );
            installedFiles.push(depPath);
            dependenciesInstalled++;
          }
        } catch (depErr) {
          console.warn(`Could not install dependency ${dep.projectId}:`, depErr);
        }
      }
    }

    return { installedFiles, dependenciesInstalled };
  }

  private removeConflictingModJars(targetModsDir: string, currentFilename: string) {
    try {
      // Only remove archives sharing the exact versioned base prefix followed by delimiter+digit
      const match = currentFilename.match(/^([a-z0-9._-]+?)[-_]v?\d/i);
      const baseName = match?.[1];
      if (!baseName || baseName.length < 4) return;

      const files = fs.readdirSync(targetModsDir);
      for (const f of files) {
        if (!f.endsWith('.jar') || f === currentFilename) continue;
        const fMatch = f.match(/^([a-z0-9._-]+?)[-_]v?\d/i);
        if (fMatch && fMatch[1].toLowerCase() === baseName.toLowerCase()) {
          try {
            fs.unlinkSync(path.join(targetModsDir, f));
          } catch {
            // ignore locked file
          }
        }
      }
    } catch {
      // ignore
    }
  }

  private computeHash(filePath: string, algorithm: 'sha1' | 'sha512'): Promise<string> {
    return new Promise((resolve, reject) => {
      const hash = crypto.createHash(algorithm);
      const stream = fs.createReadStream(filePath);
      stream.on('data', (data) => hash.update(data));
      stream.on('end', () => resolve(hash.digest('hex')));
      stream.on('error', (err) => reject(err));
    });
  }
}
