import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import crypto from 'crypto';
import AdmZip from 'adm-zip';
import { BrowserWindow } from 'electron';
import {
  ModLoader,
  MrpackManifest,
  MrpackFileEntry,
  MrpackPreview,
  MrpackExportOptions,
  MrpackInstallOptions,
  MrpackInstallResult,
  ConflictIssue,
  ModVersionFile,
} from '../../src/types';
import { ModrinthClient } from './modrinthClient';
import { ModInstaller } from './modInstaller';
import { ModManager } from './modManager';
import { VaultProfileService } from './vaultProfiles';
import { LauncherDetector } from './launcherDetector';
import { resolveSafeChildPath, isSensitiveConfigRelativePath } from './pathSafety';

const LOADER_DEPENDENCY_KEY: Record<string, string> = {
  fabric: 'fabric-loader',
  quilt: 'quilt-loader',
  forge: 'forge',
  neoforge: 'neoforge',
};

export class ModpackService {
  private modrinthClient: ModrinthClient;
  private modInstaller: ModInstaller;
  private modManager: ModManager;
  private vaultProfiles: VaultProfileService;
  private launcherDetector: LauncherDetector;
  private cachedPreviews: Map<string, { manifest: MrpackManifest; mrpackFilePath?: string }> =
    new Map();

  constructor(
    modrinthClient: ModrinthClient,
    modInstaller: ModInstaller,
    modManager: ModManager,
    vaultProfiles: VaultProfileService,
    launcherDetector: LauncherDetector
  ) {
    this.modrinthClient = modrinthClient;
    this.modInstaller = modInstaller;
    this.modManager = modManager;
    this.vaultProfiles = vaultProfiles;
    this.launcherDetector = launcherDetector;
  }

  private detectLoaderFromDependencies(deps: Record<string, string>): ModLoader {
    if (deps['neoforge']) return 'neoforge';
    if (deps['forge']) return 'forge';
    if (deps['quilt-loader']) return 'quilt';
    if (deps['fabric-loader']) return 'fabric';
    return 'fabric';
  }

  private computeSha512Sync(filePath: string): string {
    const hash = crypto.createHash('sha512');
    hash.update(fs.readFileSync(filePath));
    return hash.digest('hex');
  }

  private computeSha1Sync(filePath: string): string {
    const hash = crypto.createHash('sha1');
    hash.update(fs.readFileSync(filePath));
    return hash.digest('hex');
  }

  private collectSafeConfigFiles(rootPath: string): { fullPath: string; relPath: string }[] {
    const results: { fullPath: string; relPath: string }[] = [];
    const safeDirs = ['config', 'defaultconfigs'];

    for (const relTop of ['optionsiris.txt']) {
      const candidate = path.join(rootPath, relTop);
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        results.push({ fullPath: candidate, relPath: relTop });
      }
    }

    for (const dirName of safeDirs) {
      const dirPath = path.join(rootPath, dirName);
      if (!fs.existsSync(dirPath)) continue;

      const walk = (curr: string) => {
        for (const entry of fs.readdirSync(curr, { withFileTypes: true })) {
          const full = path.join(curr, entry.name);
          const rel = path.relative(rootPath, full).replace(/\\/g, '/');
          if (isSensitiveConfigRelativePath(rel)) continue;
          if (entry.isDirectory()) walk(full);
          else if (entry.isFile() && fs.statSync(full).size < 2 * 1024 * 1024) {
            results.push({ fullPath: full, relPath: rel });
          }
        }
      };
      walk(dirPath);
    }
    return results;
  }

  /**
   * Builds an official Modrinth v1 `MrpackManifest` from the active/selected profile.
   * Respects redistribution licenses by linking official Modrinth CDN URLs via hash lookup.
   */
  public async buildManifestFromInstance(
    rootPath: string,
    options: MrpackExportOptions,
    fallbackLoader: ModLoader,
    fallbackVersion: string
  ): Promise<{ manifest: MrpackManifest; skippedUnindexed: string[]; manifestId: string }> {
    const resolvedRoot = path.resolve(rootPath);
    const state = await this.vaultProfiles.getState(resolvedRoot, fallbackLoader, fallbackVersion);
    const profile =
      state.profiles.find((p) => p.id === (options.profileId || state.activeProfileId)) ||
      state.profiles[0];

    const loader = profile?.loader || (fallbackLoader === 'all' ? 'fabric' : fallbackLoader);
    const gameVersion = (profile?.gameVersion || fallbackVersion)
      .replace(/\s*\(.*?\)/g, '')
      .trim();

    const modsDir = path.join(resolvedRoot, 'mods');
    const liveMods = fs.existsSync(modsDir) ? await this.modManager.getInstalledMods(modsDir) : [];

    // Compute SHA-1 across active mods so Modrinth API resolves exact CDN URLs & SHA-512 hashes
    const sha1List = liveMods.filter((m) => m.enabled && m.sha1).map((m) => m.sha1);
    const versionByHash = await this.modrinthClient.lookupVersionFilesBySha1(sha1List);

    const files: MrpackFileEntry[] = [];
    const skippedUnindexed: string[] = [];

    for (const mod of liveMods) {
      if (!mod.enabled) continue;
      const matchedVersion = mod.sha1 ? versionByHash[mod.sha1] : null;
      if (matchedVersion && Array.isArray(matchedVersion.files)) {
        const matchedFile =
          matchedVersion.files.find((f: any) => f.hashes?.sha1 === mod.sha1) ||
          matchedVersion.files.find((f: any) => f.primary) ||
          matchedVersion.files[0];

        if (matchedFile && matchedFile.url && matchedFile.hashes?.sha512) {
          files.push({
            path: `mods/${mod.fileName}`,
            hashes: {
              sha1: matchedFile.hashes.sha1 || mod.sha1,
              sha512: matchedFile.hashes.sha512,
            },
            env: { client: 'required', server: 'optional' },
            downloads: [matchedFile.url],
            fileSize: matchedFile.size || mod.fileSize,
          });
          continue;
        }
      }
      skippedUnindexed.push(mod.fileName);
    }

    // Optionally include indexed shaderpacks / resourcepacks
    if (options.includeShadersAndResourcePacks) {
      for (const folder of ['shaderpacks', 'resourcepacks'] as const) {
        const folderPath = path.join(resolvedRoot, folder);
        if (!fs.existsSync(folderPath)) continue;
        const zipNames = fs
          .readdirSync(folderPath)
          .filter((f) => f.toLowerCase().endsWith('.zip'));
        const sha1s = zipNames.map((z) => this.computeSha1Sync(path.join(folderPath, z)));
        const packVersions = await this.modrinthClient.lookupVersionFilesBySha1(sha1s);

        zipNames.forEach((zName, idx) => {
          const sha1 = sha1s[idx];
          const ver = sha1 ? packVersions[sha1] : null;
          const verFile = ver?.files?.[0];
          if (verFile?.url && verFile?.hashes?.sha512) {
            files.push({
              path: `${folder}/${zName}`,
              hashes: {
                sha1: verFile.hashes.sha1 || sha1,
                sha512: verFile.hashes.sha512,
              },
              env: { client: 'required', server: 'unsupported' },
              downloads: [verFile.url],
              fileSize: verFile.size || fs.statSync(path.join(folderPath, zName)).size,
            });
          } else {
            skippedUnindexed.push(`${folder}/${zName}`);
          }
        });
      }
    }

    const loaderKey = LOADER_DEPENDENCY_KEY[loader] || 'fabric-loader';
    const manifest: MrpackManifest = {
      formatVersion: 1,
      game: 'minecraft',
      versionId: options.versionId || '1.0.0',
      name: options.name || profile?.name || 'SculkDock Custom Pack',
      summary:
        options.summary ||
        `Exported with SculkDock for ${loader.toUpperCase()} ${gameVersion}.`,
      dependencies: {
        minecraft: gameVersion,
        [loaderKey]: '*',
      },
      files,
    };

    const manifestId = crypto
      .createHash('sha256')
      .update(JSON.stringify(manifest))
      .digest('hex')
      .slice(0, 16);

    return { manifest, skippedUnindexed, manifestId };
  }

  /**
   * Writes an official `.mrpack` archive (`modrinth.index.json` + optional safe `overrides/` configs).
   */
  public async exportMrpackFile(
    rootPath: string,
    outputFilePath: string,
    options: MrpackExportOptions,
    fallbackLoader: ModLoader,
    fallbackVersion: string
  ): Promise<{ outputPath: string; fileCount: number; overridesCount: number; skippedUnindexed: string[] }> {
    const { manifest, skippedUnindexed } = await this.buildManifestFromInstance(
      rootPath,
      options,
      fallbackLoader,
      fallbackVersion
    );

    const zip = new AdmZip();
    zip.addFile('modrinth.index.json', Buffer.from(JSON.stringify(manifest, null, 2), 'utf8'));

    let overridesCount = 0;
    if (options.includeSafeConfigs) {
      const safeConfigs = this.collectSafeConfigFiles(path.resolve(rootPath));
      for (const cfg of safeConfigs) {
        zip.addLocalFile(cfg.fullPath, path.posix.dirname(`overrides/${cfg.relPath}`));
        overridesCount++;
      }
    }

    fs.mkdirSync(path.dirname(outputFilePath), { recursive: true });
    zip.writeZip(outputFilePath);

    return {
      outputPath: outputFilePath,
      fileCount: manifest.files.length,
      overridesCount,
      skippedUnindexed,
    };
  }

  /**
   * Generates a compact shareable `SD1:...` code using gzip + base64url (no backend/account required).
   */
  public async exportShareCode(
    rootPath: string,
    options: MrpackExportOptions,
    fallbackLoader: ModLoader,
    fallbackVersion: string
  ): Promise<{ shareCode: string; fileCount: number; skippedUnindexed: string[] }> {
    const { manifest, skippedUnindexed } = await this.buildManifestFromInstance(
      rootPath,
      options,
      fallbackLoader,
      fallbackVersion
    );

    const compressed = zlib.gzipSync(Buffer.from(JSON.stringify(manifest), 'utf8'));
    const encoded = compressed.toString('base64url');
    return {
      shareCode: `SD1:${encoded}`,
      fileCount: manifest.files.length,
      skippedUnindexed,
    };
  }

  private evaluatePreviewCompatibility(
    manifest: MrpackManifest,
    instanceLoader: ModLoader,
    instanceVersion: string
  ): MrpackPreview['compatibilityReport'] {
    const packLoader = this.detectLoaderFromDependencies(manifest.dependencies);
    const packGameVersion = manifest.dependencies.minecraft || '1.20.1';
    const cleanInstanceVer = instanceVersion.replace(/\s*\(.*?\)/g, '').trim();
    const effectiveInstanceLoader = instanceLoader === 'all' ? 'fabric' : instanceLoader;

    const issues: ConflictIssue[] = [];
    if (packLoader !== effectiveInstanceLoader) {
      issues.push({
        id: 'mrpack-loader-diff',
        type: 'loader_mismatch',
        severity: 'warning',
        title: `Loader Difference (${packLoader.toUpperCase()} pack vs ${effectiveInstanceLoader.toUpperCase()} instance)`,
        description: `This modpack targets ${packLoader.toUpperCase()}, whereas the active instance runs ${effectiveInstanceLoader.toUpperCase()}. Installing into a new Vault Profile is recommended.`,
        affectedFiles: [],
      });
    }

    if (cleanInstanceVer && packGameVersion !== cleanInstanceVer) {
      issues.push({
        id: 'mrpack-mc-diff',
        type: 'mc_version_mismatch',
        severity: 'warning',
        title: `Minecraft Version Difference (${packGameVersion} vs MC ${cleanInstanceVer})`,
        description: `Modpack was built for MC ${packGameVersion}. Ensure your launcher runs MC ${packGameVersion} before booting.`,
        affectedFiles: [],
      });
    }

    return {
      status: issues.length > 0 ? 'warning' : 'healthy',
      issues,
    };
  }

  /**
   * Parses and safety-validates an `.mrpack` archive before any files touch disk.
   */
  public async inspectMrpackFile(
    mrpackPath: string,
    instanceRoot: string,
    instanceLoader: ModLoader,
    instanceVersion: string
  ): Promise<MrpackPreview> {
    if (!fs.existsSync(mrpackPath)) {
      throw new Error('Selected .mrpack file does not exist.');
    }

    const zip = new AdmZip(mrpackPath);
    const indexEntry = zip.getEntry('modrinth.index.json');
    if (!indexEntry) {
      throw new Error('Invalid .mrpack archive: missing modrinth.index.json manifest.');
    }

    const manifest = JSON.parse(indexEntry.getData().toString('utf8')) as MrpackManifest;
    if (manifest.formatVersion !== 1 || manifest.game !== 'minecraft' || !Array.isArray(manifest.files)) {
      throw new Error('Unsupported .mrpack manifest format (expected formatVersion: 1 for minecraft).');
    }

    let unsafeEntriesBlocked = 0;
    const validFiles: MrpackFileEntry[] = [];
    const totalFilesCountRaw = manifest.files.length;

    for (const f of manifest.files) {
      try {
        // Validate path stays strictly inside instanceRoot (mods/, shaderpacks/, resourcepacks/, config/)
        resolveSafeChildPath(instanceRoot, f.path);
        const relLower = f.path.replace(/\\/g, '/').toLowerCase();
        if (
          !relLower.startsWith('mods/') &&
          !relLower.startsWith('shaderpacks/') &&
          !relLower.startsWith('resourcepacks/') &&
          !relLower.startsWith('config/')
        ) {
          unsafeEntriesBlocked++;
          continue;
        }
        // Validate HTTPS trusted download hosts
        const hasValidHost = (f.downloads || []).some((u) => {
          try {
            const p = new URL(u);
            return (
              p.protocol === 'https:' &&
              ['cdn.modrinth.com', 'cdn-raw.modrinth.com', 'github.com', 'objects.githubusercontent.com'].some(
                (h) => p.hostname.toLowerCase() === h || p.hostname.toLowerCase().endsWith(`.${h}`)
              )
            );
          } catch {
            return false;
          }
        });
        if (!hasValidHost) {
          unsafeEntriesBlocked++;
          continue;
        }
        validFiles.push(f);
      } catch {
        unsafeEntriesBlocked++;
      }
    }

    const overridePaths: string[] = [];
    for (const entry of zip.getEntries()) {
      if (entry.isDirectory) continue;
      if (!entry.entryName.startsWith('overrides/') && !entry.entryName.startsWith('client-overrides/')) {
        continue;
      }
      const stripped = entry.entryName.replace(/^(client-)?overrides\//, '');
      try {
        resolveSafeChildPath(instanceRoot, stripped);
        if (isSensitiveConfigRelativePath(stripped)) {
          unsafeEntriesBlocked++;
          continue;
        }
        overridePaths.push(stripped);
      } catch {
        unsafeEntriesBlocked++;
      }
    }

    const cleanManifest: MrpackManifest = {
      ...manifest,
      files: validFiles,
    };

    const previewKey = `mrpack:${path.resolve(mrpackPath)}`;
    this.cachedPreviews.set(previewKey, { manifest: cleanManifest, mrpackFilePath: mrpackPath });

    const totalDownloadBytes = validFiles.reduce((sum, f) => sum + (f.fileSize || 0), 0);

    return {
      sourceType: 'mrpack',
      sourceLabel: path.basename(mrpackPath),
      manifest: cleanManifest,
      loader: this.detectLoaderFromDependencies(manifest.dependencies),
      gameVersion: manifest.dependencies.minecraft || '1.20.1',
      totalFilesCount: totalFilesCountRaw > validFiles.length ? validFiles.length : totalFilesCountRaw,
      totalDownloadBytes,
      overrideFilesCount: overridePaths.length,
      overridePaths,
      unsafeEntriesBlocked,
      compatibilityReport: this.evaluatePreviewCompatibility(
        cleanManifest,
        instanceLoader,
        instanceVersion
      ),
    };
  }

  /**
   * Decodes and validates an `SD1:...` (or legacy `MV1:...`) share code into a full preview.
   */
  public async inspectShareCode(
    rawCode: string,
    instanceRoot: string,
    instanceLoader: ModLoader,
    instanceVersion: string
  ): Promise<MrpackPreview> {
    const trimmed = rawCode.trim();
    if (!trimmed.startsWith('SD1:') && !trimmed.startsWith('MV1:')) {
      throw new Error('Invalid SculkDock Share Code (must start with SD1:).');
    }
    const prefix = trimmed.startsWith('SD1:') ? 'SD1' : 'MV1';
    const payload = trimmed.slice(4);
    let manifest: MrpackManifest;
    try {
      const jsonStr = zlib.gunzipSync(Buffer.from(payload, 'base64url')).toString('utf8');
      manifest = JSON.parse(jsonStr) as MrpackManifest;
    } catch {
      throw new Error('Corrupted or unreadable SculkDock Share Code.');
    }

    if (manifest.formatVersion !== 1 || manifest.game !== 'minecraft' || !Array.isArray(manifest.files)) {
      throw new Error('Share code manifest schema is invalid.');
    }

    let unsafeEntriesBlocked = 0;
    const validFiles = manifest.files.filter((f) => {
      try {
        resolveSafeChildPath(instanceRoot, f.path);
        return true;
      } catch {
        unsafeEntriesBlocked++;
        return false;
      }
    });

    const cleanManifest: MrpackManifest = { ...manifest, files: validFiles };
    const codeHash = crypto.createHash('sha256').update(trimmed).digest('hex').slice(0, 16);
    this.cachedPreviews.set(`share:${codeHash}`, { manifest: cleanManifest });

    return {
      sourceType: 'share-code',
      sourceLabel: `${prefix}:${codeHash}`,
      manifest: cleanManifest,
      loader: this.detectLoaderFromDependencies(manifest.dependencies),
      gameVersion: manifest.dependencies.minecraft || '1.20.1',
      totalFilesCount: validFiles.length,
      totalDownloadBytes: validFiles.reduce((s, f) => s + (f.fileSize || 0), 0),
      overrideFilesCount: 0,
      overridePaths: [],
      unsafeEntriesBlocked,
      compatibilityReport: this.evaluatePreviewCompatibility(
        cleanManifest,
        instanceLoader,
        instanceVersion
      ),
    };
  }

  /**
   * Downloads and inspects an official Modrinth modpack ModVersion (.mrpack) into temp storage for preview.
   */
  public async inspectModrinthModpackVersion(
    version: import('../../src/types').ModVersion,
    instanceRoot: string,
    instanceLoader: ModLoader,
    instanceVersion: string,
    window: BrowserWindow | null
  ): Promise<MrpackPreview & { resolvedFilePath: string }> {
    const primaryFile =
      version.files.find((f) => f.filename.toLowerCase().endsWith('.mrpack')) ||
      version.files.find((f) => f.primary) ||
      version.files[0];

    if (!primaryFile || !primaryFile.url) {
      throw new Error('No .mrpack download file found for this modpack version.');
    }

    const tempPackDir = path.join(path.resolve(instanceRoot), '.modvault', 'temp-packs');
    fs.mkdirSync(tempPackDir, { recursive: true });
    const destPath = path.join(tempPackDir, path.basename(primaryFile.filename));

    // Fetch & verify SHA-512 before inspecting
    const parsedUrl = new URL(primaryFile.url);
    if (
      parsedUrl.protocol !== 'https:' ||
      !['cdn.modrinth.com', 'cdn-raw.modrinth.com', 'github.com', 'objects.githubusercontent.com'].some(
        (h) => parsedUrl.hostname.toLowerCase() === h || parsedUrl.hostname.toLowerCase().endsWith(`.${h}`)
      )
    ) {
      throw new Error(`Blocked untrusted modpack host: ${parsedUrl.hostname}`);
    }

    const res = await fetch(parsedUrl.toString(), { signal: AbortSignal.timeout(45000) });
    if (!res.ok) throw new Error(`Failed downloading modpack (${res.status})`);
    const buffer = Buffer.from(await res.arrayBuffer());

    if (primaryFile.hashes?.sha512) {
      const actual = crypto.createHash('sha512').update(buffer).digest('hex').toLowerCase();
      if (actual !== primaryFile.hashes.sha512.toLowerCase()) {
        throw new Error('Modpack archive failed SHA-512 hash verification.');
      }
    }

    fs.writeFileSync(destPath, buffer);
    if (window && !window.isDestroyed()) {
      window.webContents.send('download:progress', {
        id: `modpack-${version.project_id}`,
        modId: version.project_id,
        modName: version.name || 'Modpack',
        fileName: path.basename(destPath),
        bytesDownloaded: buffer.length,
        totalBytes: buffer.length,
        progressPercentage: 100,
        speedBytesPerSec: 0,
        status: 'completed',
      });
    }

    const preview = await this.inspectMrpackFile(
      destPath,
      instanceRoot,
      instanceLoader,
      instanceVersion
    );
    return { ...preview, resolvedFilePath: destPath };
  }

  /**
   * Installs an inspected `.mrpack` or Share Code transactionally with pre-import snapshot & rollback on failure.
   */
  public async installPackFromSource(
    sourceKeyOrPath: string,
    instanceRoot: string,
    installOptions: MrpackInstallOptions,
    instanceLoader: ModLoader,
    instanceVersion: string,
    window: BrowserWindow | null
  ): Promise<MrpackInstallResult> {
    const resolvedRoot = path.resolve(instanceRoot);
    if (await this.launcherDetector.isGameRunningForRoot(resolvedRoot)) {
      throw new Error('Minecraft is currently running. Close the game before importing a modpack.');
    }

    let preview: MrpackPreview;
    let mrpackPath: string | undefined;

    if (sourceKeyOrPath.trim().startsWith('SD1:') || sourceKeyOrPath.trim().startsWith('MV1:')) {
      preview = await this.inspectShareCode(
        sourceKeyOrPath,
        resolvedRoot,
        instanceLoader,
        instanceVersion
      );
    } else {
      mrpackPath = sourceKeyOrPath;
      preview = await this.inspectMrpackFile(
        sourceKeyOrPath,
        resolvedRoot,
        instanceLoader,
        instanceVersion
      );
    }

    let snapshotId: string | undefined;
    if (installOptions.createSnapshotFirst) {
      const snap = await this.vaultProfiles.createSnapshot(
        resolvedRoot,
        `Pre-import: ${preview.manifest.name}`,
        'pre-import'
      );
      snapshotId = snap.id;
    }

    let profileId: string | undefined;
    if (installOptions.targetMode === 'new_profile') {
      const targetName =
        installOptions.newProfileName?.trim() || `${preview.manifest.name} (${preview.gameVersion})`;
      const createdState = await this.vaultProfiles.createProfile(
        resolvedRoot,
        targetName,
        preview.loader,
        preview.gameVersion,
        false
      );
      const newest = createdState.profiles[createdState.profiles.length - 1];
      profileId = newest.id;
      await this.vaultProfiles.switchProfile(resolvedRoot, newest.id);
    }

    let installedFilesCount = 0;
    let overridesApplied = 0;
    const warnings: string[] = [];

    try {
      for (const fileEntry of preview.manifest.files) {
        if (fileEntry.env?.client === 'unsupported') continue;

        const targetPath = resolveSafeChildPath(resolvedRoot, fileEntry.path);
        const targetDir = path.dirname(targetPath);
        const filename = path.basename(targetPath);

        const modFile: ModVersionFile = {
          url: fileEntry.downloads[0],
          filename,
          primary: true,
          size: fileEntry.fileSize,
          hashes: {
            sha1: fileEntry.hashes.sha1,
            sha512: fileEntry.hashes.sha512,
          },
        };

        await this.modInstaller.installVersionFile(
          modFile,
          `mrpack-${preview.manifest.name}`,
          filename,
          targetDir,
          window
        );
        installedFilesCount++;
      }

      // Safely extract client overrides & base overrides from .mrpack archive if present
      if (mrpackPath && fs.existsSync(mrpackPath)) {
        const zip = new AdmZip(mrpackPath);
        const entries = zip.getEntries();
        for (const prefix of ['overrides/', 'client-overrides/']) {
          for (const entry of entries) {
            if (entry.isDirectory || !entry.entryName.startsWith(prefix)) continue;
            const stripped = entry.entryName.slice(prefix.length);
            if (!stripped || isSensitiveConfigRelativePath(stripped)) continue;
            try {
              const destPath = resolveSafeChildPath(resolvedRoot, stripped);
              fs.mkdirSync(path.dirname(destPath), { recursive: true });
              fs.writeFileSync(destPath, entry.getData());
              overridesApplied++;
            } catch (ovErr: any) {
              warnings.push(`Skipped unsafe override ${stripped}: ${ovErr.message}`);
            }
          }
        }
      }

      return {
        success: true,
        profileId,
        installedFilesCount,
        overridesApplied,
        snapshotId,
        warnings,
      };
    } catch (err) {
      // Automatic transactional rollback via snapshot if available
      if (snapshotId) {
        try {
          await this.vaultProfiles.restoreSnapshot(resolvedRoot, snapshotId);
        } catch {
          // Best-effort rollback
        }
      }
      throw err;
    }
  }
}
