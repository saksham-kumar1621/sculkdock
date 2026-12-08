import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  ModLoader,
  InstalledMod,
  VaultProfile,
  VaultProfileEntry,
  VaultSnapshot,
  VaultProfileState,
} from '../../src/types';
import { LauncherDetector } from './launcherDetector';
import { CrashDoctorService } from './crashDoctor';
import { ModManager } from './modManager';

const VAULT_DIR_NAME = '.modvault';

export class VaultProfileService {
  private launcherDetector: LauncherDetector;
  private crashDoctor: CrashDoctorService;
  private modManager: ModManager;

  constructor(
    launcherDetector: LauncherDetector,
    crashDoctor: CrashDoctorService,
    modManager: ModManager
  ) {
    this.launcherDetector = launcherDetector;
    this.crashDoctor = crashDoctor;
    this.modManager = modManager;
  }

  private getVaultDir(rootPath: string): string {
    return path.join(path.resolve(rootPath), VAULT_DIR_NAME);
  }

  private getStoreDir(rootPath: string): string {
    return path.join(this.getVaultDir(rootPath), 'store', 'sha256');
  }

  private getStateFilePath(rootPath: string): string {
    return path.join(this.getVaultDir(rootPath), 'profiles-state.json');
  }

  private getSnapshotsDir(rootPath: string): string {
    return path.join(this.getVaultDir(rootPath), 'snapshots');
  }

  private getBlobPath(rootPath: string, sha256: string): string {
    const clean = sha256.toLowerCase().replace(/[^a-f0-9]/g, '');
    return path.join(this.getStoreDir(rootPath), clean.slice(0, 2), `${clean}.bin`);
  }

  private computeSha256Sync(filePath: string): string {
    const hash = crypto.createHash('sha256');
    hash.update(fs.readFileSync(filePath));
    return hash.digest('hex');
  }

  private storeFileIntoVault(rootPath: string, sourceFilePath: string): string {
    const sha256 = this.computeSha256Sync(sourceFilePath);
    const blobPath = this.getBlobPath(rootPath, sha256);
    if (!fs.existsSync(blobPath)) {
      fs.mkdirSync(path.dirname(blobPath), { recursive: true });
      const tmp = `${blobPath}.${Date.now()}.tmp`;
      fs.copyFileSync(sourceFilePath, tmp);
      fs.renameSync(tmp, blobPath);
    }
    return sha256;
  }

  private writeStateAtomic(rootPath: string, state: Omit<VaultProfileState, 'storeBytes'>) {
    const statePath = this.getStateFilePath(rootPath);
    fs.mkdirSync(path.dirname(statePath), { recursive: true });
    const tmp = `${statePath}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmp, statePath);
  }

  private computeStoreBytes(rootPath: string): number {
    const storeDir = this.getStoreDir(rootPath);
    if (!fs.existsSync(storeDir)) return 0;
    let total = 0;
    try {
      for (const bucket of fs.readdirSync(storeDir, { withFileTypes: true })) {
        if (!bucket.isDirectory()) continue;
        const bucketPath = path.join(storeDir, bucket.name);
        for (const f of fs.readdirSync(bucketPath)) {
          const stat = fs.statSync(path.join(bucketPath, f));
          if (stat.isFile()) total += stat.size;
        }
      }
    } catch {
      // ignore
    }
    return total;
  }

  /**
   * Captures all current JARs in `<rootPath>/mods` (preserving unmanaged & user-added files)
   * into the SHA-256 content-addressed store and returns VaultProfileEntry[].
   */
  public async captureLiveModsEntries(
    rootPath: string,
    knownMetadata?: InstalledMod[]
  ): Promise<VaultProfileEntry[]> {
    const modsDir = path.join(path.resolve(rootPath), 'mods');
    if (!fs.existsSync(modsDir)) return [];

    const metaByPath = new Map<string, InstalledMod>();
    if (knownMetadata) {
      for (const m of knownMetadata) {
        metaByPath.set(path.resolve(m.filePath).toLowerCase(), m);
      }
    }

    const entries: VaultProfileEntry[] = [];
    const files = fs.readdirSync(modsDir);
    for (const fileName of files) {
      const lower = fileName.toLowerCase();
      if (!lower.endsWith('.jar') && !lower.endsWith('.jar.disabled')) continue;
      const fullPath = path.join(modsDir, fileName);
      const stat = fs.statSync(fullPath);
      if (!stat.isFile()) continue;

      const sha256 = this.storeFileIntoVault(rootPath, fullPath);
      const existingMeta = metaByPath.get(path.resolve(fullPath).toLowerCase());
      const jarInfo = !existingMeta ? this.crashDoctor.inspectJarFile(fullPath) : null;

      entries.push({
        fileName,
        sha256,
        fileSize: stat.size,
        enabled: !lower.endsWith('.disabled'),
        contentType: 'mod',
        modId: existingMeta?.modId || jarInfo?.modIds[0],
        name: existingMeta?.name || jarInfo?.displayName || fileName.replace(/(\.jar)(\.disabled)?$/i, ''),
        version: existingMeta?.version || jarInfo?.version,
        loader: existingMeta?.loader || jarInfo?.detectedLoaders[0],
      });
    }

    return entries;
  }

  private async recoverPendingTransactionIfNeeded(rootPath: string) {
    const pendingPath = path.join(this.getVaultDir(rootPath), 'pending-switch.json');
    if (!fs.existsSync(pendingPath)) return;

    try {
      const pending = JSON.parse(fs.readFileSync(pendingPath, 'utf8'));
      const modsDir = path.join(path.resolve(rootPath), 'mods');
      if (pending.backupModsDir && fs.existsSync(pending.backupModsDir) && !fs.existsSync(modsDir)) {
        fs.renameSync(pending.backupModsDir, modsDir);
      }
    } catch {
      // ignore
    } finally {
      try {
        fs.unlinkSync(pendingPath);
      } catch {
        // ignore
      }
    }
  }

  /**
   * Loads (or initializes on first run) the Vault Profile & Snapshot state for an instance root.
   */
  public async getState(
    rootPath: string,
    defaultLoader: ModLoader = 'fabric',
    defaultVersion = '1.20.1'
  ): Promise<VaultProfileState> {
    await this.recoverPendingTransactionIfNeeded(rootPath);

    const statePath = this.getStateFilePath(rootPath);
    if (fs.existsSync(statePath)) {
      try {
        const raw = JSON.parse(fs.readFileSync(statePath, 'utf8')) as Omit<
          VaultProfileState,
          'storeBytes'
        >;
        // Refresh active profile entries from live mods directory so externally added JARs are never lost
        const liveMods = await this.captureLiveModsEntries(rootPath);
        const activeIdx = raw.profiles.findIndex((p) => p.id === raw.activeProfileId);
        if (activeIdx >= 0) {
          raw.profiles[activeIdx].entries = liveMods;
          raw.profiles[activeIdx].updatedAt = new Date().toISOString();
          this.writeStateAtomic(rootPath, raw);
        }
        return {
          ...raw,
          storeBytes: this.computeStoreBytes(rootPath),
        };
      } catch {
        // Fall through to clean re-initialization if corrupted JSON
      }
    }

    const now = new Date().toISOString();
    const initialEntries = await this.captureLiveModsEntries(rootPath);
    const defaultProfile: VaultProfile = {
      id: 'default',
      name: 'Default Instance',
      description: 'Auto-created baseline profile matching your current launcher directory.',
      loader: defaultLoader === 'all' ? 'fabric' : defaultLoader,
      gameVersion: defaultVersion,
      createdAt: now,
      updatedAt: now,
      entries: initialEntries,
    };

    const initialState: Omit<VaultProfileState, 'storeBytes'> = {
      activeProfileId: 'default',
      profiles: [defaultProfile],
      snapshots: [],
    };
    this.writeStateAtomic(rootPath, initialState);

    return {
      ...initialState,
      storeBytes: this.computeStoreBytes(rootPath),
    };
  }

  /**
   * Creates a content-addressed snapshot + config backups (`options.txt`, `iris.properties`, `optionsshaders.txt`)
   * and enforces configurable snapshot retention cleanup.
   */
  public async createSnapshot(
    rootPath: string,
    label: string,
    reason: VaultSnapshot['reason'] = 'manual',
    maxSnapshots = 12
  ): Promise<VaultSnapshot> {
    const resolvedRoot = path.resolve(rootPath);
    const state = await this.getState(resolvedRoot);
    const modsDir = path.join(resolvedRoot, 'mods');
    const installedMeta = fs.existsSync(modsDir)
      ? await this.modManager.getInstalledMods(modsDir)
      : [];
    const entries = await this.captureLiveModsEntries(resolvedRoot, installedMeta);

    const snapshotId = `snap-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const snapConfigDir = path.join(this.getSnapshotsDir(resolvedRoot), snapshotId, 'configs');
    fs.mkdirSync(snapConfigDir, { recursive: true });

    const backedUpConfigs: string[] = [];
    const configRelPaths = [
      'options.txt',
      path.join('config', 'iris.properties'),
      'optionsiris.txt',
      'optionsshaders.txt',
    ];
    for (const rel of configRelPaths) {
      const src = path.join(resolvedRoot, rel);
      if (fs.existsSync(src)) {
        const flatDest = path.join(snapConfigDir, rel.replace(/[\\/]/g, '__'));
        fs.copyFileSync(src, flatDest);
        backedUpConfigs.push(rel);
      }
    }

    const totalBytes = entries.reduce((sum, e) => sum + e.fileSize, 0);
    const snapshot: VaultSnapshot = {
      id: snapshotId,
      label: label || `Snapshot (${new Date().toLocaleTimeString()})`,
      reason,
      createdAt: new Date().toISOString(),
      profileId: state.activeProfileId,
      modsCount: entries.length,
      totalBytes,
      entries,
      backedUpConfigs,
    };

    const nextSnapshots = [snapshot, ...state.snapshots];
    const limit = Math.max(2, Math.min(50, maxSnapshots));
    const pruned = nextSnapshots.slice(limit);
    const kept = nextSnapshots.slice(0, limit);

    for (const old of pruned) {
      const oldDir = path.join(this.getSnapshotsDir(resolvedRoot), old.id);
      if (fs.existsSync(oldDir)) {
        fs.rmSync(oldDir, { recursive: true, force: true });
      }
    }

    this.writeStateAtomic(resolvedRoot, {
      activeProfileId: state.activeProfileId,
      profiles: state.profiles,
      snapshots: kept,
    });

    this.garbageCollectOrphanBlobs(resolvedRoot);
    return snapshot;
  }

  /**
   * Atomically replaces `<rootPath>/mods` with the provided VaultProfileEntry[] sourced from SHA-256 store.
   * Uses same-volume rename swap with crash recovery & rollback on error.
   */
  private async applyEntriesTransactionally(
    rootPath: string,
    targetEntries: VaultProfileEntry[]
  ): Promise<void> {
    const resolvedRoot = path.resolve(rootPath);
    if (await this.launcherDetector.isGameRunningForRoot(resolvedRoot)) {
      throw new Error(
        'Minecraft is currently running for this directory. Close the game before switching profiles or restoring snapshots.'
      );
    }

    const modsDir = path.join(resolvedRoot, 'mods');
    const vaultDir = this.getVaultDir(resolvedRoot);
    fs.mkdirSync(vaultDir, { recursive: true });

    const ts = Date.now();
    const stagingModsDir = path.join(vaultDir, `staging-mods-${ts}`);
    const backupModsDir = path.join(vaultDir, `swap-backup-mods-${ts}`);
    const pendingJournal = path.join(vaultDir, 'pending-switch.json');

    try {
      // 1. Materialize target mods into same-volume staging folder from content-addressed blobs
      fs.mkdirSync(stagingModsDir, { recursive: true });
      for (const entry of targetEntries) {
        const blob = this.getBlobPath(resolvedRoot, entry.sha256);
        if (!fs.existsSync(blob)) {
          throw new Error(`Missing vault object ${entry.sha256.slice(0, 10)} for ${entry.fileName}`);
        }
        const safeName = path.basename(entry.fileName);
        fs.copyFileSync(blob, path.join(stagingModsDir, safeName));
      }

      // Preserve non-.jar files if user placed config/subfolders inside mods/
      if (fs.existsSync(modsDir)) {
        for (const existing of fs.readdirSync(modsDir, { withFileTypes: true })) {
          const lower = existing.name.toLowerCase();
          if (lower.endsWith('.jar') || lower.endsWith('.jar.disabled')) continue;
          const srcExtra = path.join(modsDir, existing.name);
          const dstExtra = path.join(stagingModsDir, existing.name);
          if (existing.isDirectory()) {
            fs.cpSync(srcExtra, dstExtra, { recursive: true });
          } else {
            fs.copyFileSync(srcExtra, dstExtra);
          }
        }
      }

      // 2. Write crash-recovery journal & swap directories via atomic same-volume renames
      fs.writeFileSync(
        pendingJournal,
        JSON.stringify({ backupModsDir, stagingModsDir, ts }),
        'utf8'
      );

      if (fs.existsSync(modsDir)) {
        fs.renameSync(modsDir, backupModsDir);
      }

      try {
        fs.renameSync(stagingModsDir, modsDir);
      } catch (swapErr) {
        // Immediate rollback
        if (fs.existsSync(backupModsDir) && !fs.existsSync(modsDir)) {
          fs.renameSync(backupModsDir, modsDir);
        }
        throw swapErr;
      }

      // 3. Remove backup staging & journal after commit
      if (fs.existsSync(backupModsDir)) {
        fs.rmSync(backupModsDir, { recursive: true, force: true });
      }
      if (fs.existsSync(pendingJournal)) {
        fs.unlinkSync(pendingJournal);
      }
    } catch (err) {
      if (fs.existsSync(stagingModsDir)) {
        try {
          fs.rmSync(stagingModsDir, { recursive: true, force: true });
        } catch {
          // ignore
        }
      }
      throw err;
    }
  }

  public async createProfile(
    rootPath: string,
    name: string,
    loader: ModLoader,
    gameVersion: string,
    cloneActiveMods: boolean
  ): Promise<VaultProfileState> {
    const resolvedRoot = path.resolve(rootPath);
    const state = await this.getState(resolvedRoot, loader, gameVersion);
    const trimmed = name.trim();
    if (!trimmed) throw new Error('Profile name cannot be empty.');

    const entries = cloneActiveMods ? await this.captureLiveModsEntries(resolvedRoot) : [];
    const now = new Date().toISOString();
    const id = `prof-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;

    const newProfile: VaultProfile = {
      id,
      name: trimmed,
      loader: loader === 'all' ? 'fabric' : loader,
      gameVersion,
      createdAt: now,
      updatedAt: now,
      entries,
    };

    const nextProfiles = [...state.profiles, newProfile];
    this.writeStateAtomic(resolvedRoot, {
      activeProfileId: state.activeProfileId,
      profiles: nextProfiles,
      snapshots: state.snapshots,
    });

    return {
      activeProfileId: state.activeProfileId,
      profiles: nextProfiles,
      snapshots: state.snapshots,
      storeBytes: this.computeStoreBytes(resolvedRoot),
    };
  }

  public async switchProfile(
    rootPath: string,
    targetProfileId: string,
    maxSnapshots = 12
  ): Promise<{ state: VaultProfileState; warnings: string[] }> {
    const resolvedRoot = path.resolve(rootPath);
    if (await this.launcherDetector.isGameRunningForRoot(resolvedRoot)) {
      throw new Error('Cannot switch Vault Profiles while Minecraft is running. Close the game first.');
    }

    const state = await this.getState(resolvedRoot);
    if (state.activeProfileId === targetProfileId) {
      return { state, warnings: [] };
    }

    const targetProfile = state.profiles.find((p) => p.id === targetProfileId);
    if (!targetProfile) {
      throw new Error('Selected profile does not exist.');
    }

    // 1. Auto-snapshot current setup & flush unmanaged JARs into outgoing profile
    await this.createSnapshot(
      resolvedRoot,
      `Before switching to ${targetProfile.name}`,
      'pre-switch',
      maxSnapshots
    );

    const refreshedState = await this.getState(resolvedRoot);

    // 2. Apply target entries transactionally
    await this.applyEntriesTransactionally(resolvedRoot, targetProfile.entries);

    // 3. Persist updated activeProfileId
    this.writeStateAtomic(resolvedRoot, {
      activeProfileId: targetProfile.id,
      profiles: refreshedState.profiles,
      snapshots: refreshedState.snapshots,
    });

    // 4. Validate activated profile via Crash Doctor
    const scan = await this.crashDoctor.runHealthScan(
      resolvedRoot,
      targetProfile.loader,
      targetProfile.gameVersion
    );
    const warnings = scan.issues.map((i) => i.title);

    const finalState = await this.getState(resolvedRoot);
    return { state: finalState, warnings };
  }

  public async restoreSnapshot(
    rootPath: string,
    snapshotId: string
  ): Promise<VaultProfileState> {
    const resolvedRoot = path.resolve(rootPath);
    const state = await this.getState(resolvedRoot);
    const snapshot = state.snapshots.find((s) => s.id === snapshotId);
    if (!snapshot) throw new Error('Snapshot not found.');

    await this.applyEntriesTransactionally(resolvedRoot, snapshot.entries);

    // Restore backed-up configs
    const snapConfigDir = path.join(this.getSnapshotsDir(resolvedRoot), snapshot.id, 'configs');
    for (const rel of snapshot.backedUpConfigs || []) {
      const flatSrc = path.join(snapConfigDir, rel.replace(/[\\/]/g, '__'));
      const dst = path.join(resolvedRoot, rel);
      if (fs.existsSync(flatSrc)) {
        fs.mkdirSync(path.dirname(dst), { recursive: true });
        fs.copyFileSync(flatSrc, dst);
      }
    }

    return this.getState(resolvedRoot);
  }

  /**
   * Re-materializes a curated set of Vault entries into active `mods/` transactionally.
   */
  public async materializeEntriesIntoActiveMods(
    rootPath: string,
    entries: VaultProfileEntry[]
  ): Promise<void> {
    const resolvedRoot = path.resolve(rootPath);
    await this.applyEntriesTransactionally(resolvedRoot, entries);
  }

  /**
   * Syncs the active Vault profile's recorded entries and optional loader/MC version from disk.
   */
  public async syncActiveProfileMetadata(
    rootPath: string,
    loader?: ModLoader,
    gameVersion?: string
  ): Promise<VaultProfileState> {
    const resolvedRoot = path.resolve(rootPath);
    const state = await this.getState(resolvedRoot);
    const liveEntries = await this.captureLiveModsEntries(resolvedRoot);
    const nextProfiles = state.profiles.map((p) => {
      if (p.id !== state.activeProfileId) return p;
      return {
        ...p,
        loader: loader || p.loader,
        gameVersion: gameVersion || p.gameVersion,
        entries: liveEntries,
        updatedAt: new Date().toISOString(),
      };
    });
    this.writeStateAtomic(resolvedRoot, {
      activeProfileId: state.activeProfileId,
      profiles: nextProfiles,
      snapshots: state.snapshots,
    });
    return this.getState(resolvedRoot);
  }

  public async deleteSnapshot(rootPath: string, snapshotId: string): Promise<VaultProfileState> {
    const resolvedRoot = path.resolve(rootPath);
    const state = await this.getState(resolvedRoot);
    const filtered = state.snapshots.filter((s) => s.id !== snapshotId);
    const snapDir = path.join(this.getSnapshotsDir(resolvedRoot), snapshotId);
    if (fs.existsSync(snapDir)) {
      fs.rmSync(snapDir, { recursive: true, force: true });
    }
    this.writeStateAtomic(resolvedRoot, {
      activeProfileId: state.activeProfileId,
      profiles: state.profiles,
      snapshots: filtered,
    });
    this.garbageCollectOrphanBlobs(resolvedRoot);
    return this.getState(resolvedRoot);
  }

  public async deleteProfile(rootPath: string, profileId: string): Promise<VaultProfileState> {
    const resolvedRoot = path.resolve(rootPath);
    const state = await this.getState(resolvedRoot);
    if (profileId === state.activeProfileId) {
      throw new Error('Cannot delete the currently active profile. Switch to another profile first.');
    }
    if (profileId === 'default') {
      throw new Error('The Default Instance profile cannot be deleted.');
    }
    const nextProfiles = state.profiles.filter((p) => p.id !== profileId);
    this.writeStateAtomic(resolvedRoot, {
      activeProfileId: state.activeProfileId,
      profiles: nextProfiles,
      snapshots: state.snapshots,
    });
    this.garbageCollectOrphanBlobs(resolvedRoot);
    return this.getState(resolvedRoot);
  }

  public async pruneSnapshots(rootPath: string, keepCount = 5): Promise<VaultProfileState> {
    const resolvedRoot = path.resolve(rootPath);
    const state = await this.getState(resolvedRoot);
    const kept = state.snapshots.slice(0, Math.max(1, keepCount));
    const removed = state.snapshots.slice(Math.max(1, keepCount));
    for (const snap of removed) {
      const dir = path.join(this.getSnapshotsDir(resolvedRoot), snap.id);
      if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
    }
    this.writeStateAtomic(resolvedRoot, {
      activeProfileId: state.activeProfileId,
      profiles: state.profiles,
      snapshots: kept,
    });
    this.garbageCollectOrphanBlobs(resolvedRoot);
    return this.getState(resolvedRoot);
  }

  private garbageCollectOrphanBlobs(rootPath: string) {
    const statePath = this.getStateFilePath(rootPath);
    if (!fs.existsSync(statePath)) return;
    try {
      const state = JSON.parse(fs.readFileSync(statePath, 'utf8')) as VaultProfileState;
      const liveHashes = new Set<string>();
      for (const prof of state.profiles || []) {
        for (const entry of prof.entries || []) {
          if (entry.sha256) liveHashes.add(entry.sha256.toLowerCase());
        }
      }
      for (const snap of state.snapshots || []) {
        for (const entry of snap.entries || []) {
          if (entry.sha256) liveHashes.add(entry.sha256.toLowerCase());
        }
      }

      const storeDir = this.getStoreDir(rootPath);
      if (!fs.existsSync(storeDir)) return;
      for (const bucket of fs.readdirSync(storeDir, { withFileTypes: true })) {
        if (!bucket.isDirectory()) continue;
        const bucketPath = path.join(storeDir, bucket.name);
        for (const f of fs.readdirSync(bucketPath)) {
          const sha = f.replace(/\.bin$/i, '').toLowerCase();
          if (!liveHashes.has(sha)) {
            try {
              fs.unlinkSync(path.join(bucketPath, f));
            } catch {
              // ignore
            }
          }
        }
      }
    } catch {
      // ignore GC error
    }
  }
}
