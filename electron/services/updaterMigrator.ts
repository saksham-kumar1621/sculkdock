import fs from 'fs';
import path from 'path';
import { BrowserWindow } from 'electron';
import {
  ModLoader,
  ModVersion,
  InstalledMod,
  ModMigrationItem,
  MigrationPlanPreview,
  MigrationExecuteOptions,
  MigrationExecuteResult,
  VaultProfileEntry,
} from '../../src/types';
import { ModrinthClient } from './modrinthClient';
import { ModInstaller } from './modInstaller';
import { ModManager } from './modManager';
import { VaultProfileService } from './vaultProfiles';
import { RuntimeService } from './runtimeService';
import { LauncherDetector } from './launcherDetector';

export class UpdaterMigratorService {
  private modrinthClient: ModrinthClient;
  private modInstaller: ModInstaller;
  private modManager: ModManager;
  private vaultProfiles: VaultProfileService;
  private runtimeService: RuntimeService;
  private launcherDetector: LauncherDetector;

  constructor(
    modrinthClient: ModrinthClient,
    modInstaller: ModInstaller,
    modManager: ModManager,
    vaultProfiles: VaultProfileService,
    runtimeService: RuntimeService,
    launcherDetector: LauncherDetector
  ) {
    this.modrinthClient = modrinthClient;
    this.modInstaller = modInstaller;
    this.modManager = modManager;
    this.vaultProfiles = vaultProfiles;
    this.runtimeService = runtimeService;
    this.launcherDetector = launcherDetector;
  }

  private cleanVer(raw: string): string {
    return (raw || '').replace(/\s*\(.*?\)/g, '').trim() || '1.20.1';
  }

  private trimChangelog(raw?: string): string | undefined {
    if (!raw) return undefined;
    const stripped = raw
      .replace(/[#*_`>]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!stripped) return undefined;
    return stripped.length > 180 ? `${stripped.slice(0, 177)}...` : stripped;
  }

  /**
   * Computes a full Mod Update / Cross-Version Migration Plan for every JAR inside `<rootPath>/mods/`.
   */
  public async buildMigrationPlan(
    rootPath: string,
    sourceLoader: ModLoader,
    sourceVersion: string,
    targetLoader: Exclude<ModLoader, 'all'>,
    targetVersion: string,
    installedModsOverride?: InstalledMod[]
  ): Promise<MigrationPlanPreview> {
    const resolvedRoot = path.resolve(rootPath);
    const cleanSourceVer = this.cleanVer(sourceVersion);
    const cleanTargetVer = this.cleanVer(targetVersion);
    const isCrossVersionOrLoader =
      cleanSourceVer !== cleanTargetVer ||
      (sourceLoader !== 'all' && sourceLoader !== targetLoader);

    const modsDir = path.join(resolvedRoot, 'mods');
    const mods =
      installedModsOverride && installedModsOverride.length > 0
        ? installedModsOverride
        : await this.modManager.getInstalledMods(modsDir);

    const envStatus = await this.runtimeService
      .getEnvironmentStatus(resolvedRoot, cleanTargetVer)
      .catch(() => null);
    const targetLoaderInstalled = Boolean(
      envStatus?.installedLoaderProfiles.some(
        (p) => p.loader === targetLoader && p.gameVersion === cleanTargetVer
      )
    );

    const items: ModMigrationItem[] = [];

    // Process lookups in bounded batches of 5 to avoid Modrinth rate spikes on large modlists
    const batchSize = 5;
    for (let i = 0; i < mods.length; i += batchSize) {
      const slice = mods.slice(i, i + batchSize);
      const evaluated = await Promise.all(
        slice.map(async (mod): Promise<ModMigrationItem> => {
          if (!mod.modId) {
            return {
              installedMod: mod,
              status: 'unindexed_local',
              currentVersionLabel: mod.version || 'local JAR',
              reason: 'Unindexed local JAR (no Modrinth project hash match).',
            };
          }

          try {
            const candidates: ModVersion[] = await this.modrinthClient.getProjectVersions(
              mod.modId,
              [targetLoader],
              [cleanTargetVer]
            );

            if (!candidates || candidates.length === 0) {
              return {
                installedMod: mod,
                status: 'no_compatible_release',
                currentVersionLabel: mod.version || 'installed',
                reason: `No ${targetLoader.toUpperCase()} release published for MC ${cleanTargetVer}.`,
              };
            }

            const best = candidates[0];
            const exactSameFile = (best.files || []).some(
              (f) => f.hashes?.sha1?.toLowerCase() === mod.sha1?.toLowerCase()
            );

            if (exactSameFile || (!isCrossVersionOrLoader && mod.version && best.version_number === mod.version)) {
              return {
                installedMod: mod,
                status: 'up_to_date',
                currentVersionLabel: mod.version || best.version_number,
                targetVersion: best,
              };
            }

            return {
              installedMod: mod,
              status: 'update_available',
              currentVersionLabel: mod.version || 'installed',
              targetVersion: best,
              changelogPreview: this.trimChangelog((best as any).changelog),
            };
          } catch {
            return {
              installedMod: mod,
              status: 'no_compatible_release',
              currentVersionLabel: mod.version || 'installed',
              reason: 'Modrinth version lookup failed for this project.',
            };
          }
        })
      );
      items.push(...evaluated);
    }

    return {
      instanceRoot: resolvedRoot,
      sourceLoader,
      sourceVersion: cleanSourceVer,
      targetLoader,
      targetVersion: cleanTargetVer,
      isCrossVersionOrLoader,
      readyToUpdateCount: items.filter((it) => it.status === 'update_available').length,
      upToDateCount: items.filter((it) => it.status === 'up_to_date').length,
      blockedCount: items.filter((it) => it.status === 'no_compatible_release').length,
      unindexedCount: items.filter((it) => it.status === 'unindexed_local').length,
      targetLoaderInstalled,
      recommendedJavaMajor: this.runtimeService.getRecommendedJavaMajor(cleanTargetVer),
      items,
    };
  }

  /**
   * Executes a planned bulk update or cross-version migration transactionally:
   * creates a pre-update Restore Snapshot, optionally clones into an isolated Vault Profile,
   * updates selected JARs cleanly, disables unsupported JARs safely, and binds loader/Java if needed.
   */
  public async executeMigrationPlan(
    options: MigrationExecuteOptions,
    sourceLoader: ModLoader,
    sourceVersion: string,
    window: BrowserWindow | null
  ): Promise<MigrationExecuteResult> {
    const resolvedRoot = path.resolve(options.rootPath);
    if (await this.launcherDetector.isGameRunningForRoot(resolvedRoot)) {
      throw new Error(
        'Minecraft is currently running for this instance. Close the game before running bulk updates or version migration.'
      );
    }

    const cleanTargetVer = this.cleanVer(options.targetVersion);
    const plan = await this.buildMigrationPlan(
      resolvedRoot,
      sourceLoader,
      sourceVersion,
      options.targetLoader,
      cleanTargetVer
    );

    let snapshotId: string | undefined;
    if (options.createSnapshotFirst) {
      const snap = await this.vaultProfiles.createSnapshot(
        resolvedRoot,
        plan.isCrossVersionOrLoader
          ? `Pre-migrate to ${options.targetLoader.toUpperCase()} ${cleanTargetVer}`
          : `Pre-update (${plan.readyToUpdateCount} mods)`,
        'pre-update'
      );
      snapshotId = snap.id;
    }

    const selectedSet = new Set(options.selectedUpdateFilePaths.map((p) => path.resolve(p).toLowerCase()));
    const isSelectedForUpdate = (filePath: string) => selectedSet.has(path.resolve(filePath).toLowerCase());

    let newProfileId: string | undefined;
    let loaderInstalledProfileId: string | undefined;
    let javaBoundPath: string | undefined;
    let updatedCount = 0;
    let preservedUpToDateCount = 0;
    let disabledUnsupportedCount = 0;
    const failedItems: { name: string; error: string }[] = [];

    try {
      // 1. Optional Loader + Java auto-provisioning for target MC version
      if (options.installRequiredJavaIfMissing) {
        const env = await this.runtimeService.getEnvironmentStatus(resolvedRoot, cleanTargetVer);
        const recMajor = env.recommendedJavaMajor;
        const hasCompatible = env.runtimes.some((r) => r.majorVersion === recMajor);
        if (!hasCompatible) {
          const jRes = await this.runtimeService.installPortableJava(resolvedRoot, recMajor, true);
          javaBoundPath = jRes.javaExePath;
        }
      }

      if (options.installTargetLoaderIfMissing && !plan.targetLoaderInstalled) {
        const lRes = await this.runtimeService.installModLoader({
          rootPath: resolvedRoot,
          loader: options.targetLoader,
          gameVersion: cleanTargetVer,
        });
        loaderInstalledProfileId = lRes.profileId;
      }

      const modsDir = path.join(resolvedRoot, 'mods');

      // 2. If isolating into a New Vault Profile: materialize preserved + disabled entries cleanly
      if (options.mode === 'new_profile') {
        const liveEntries = await this.vaultProfiles.captureLiveModsEntries(resolvedRoot);
        const entryByPath = new Map<string, VaultProfileEntry>();
        for (const e of liveEntries) {
          entryByPath.set(path.resolve(modsDir, e.fileName).toLowerCase(), e);
        }

        const profileName =
          options.newProfileName?.trim() ||
          `${options.targetLoader.toUpperCase()} ${cleanTargetVer}`;
        const stateAfterCreate = await this.vaultProfiles.createProfile(
          resolvedRoot,
          profileName,
          options.targetLoader,
          cleanTargetVer,
          false
        );
        const created = stateAfterCreate.profiles[stateAfterCreate.profiles.length - 1];
        if (!created) throw new Error('Failed initializing new Vault profile.');
        newProfileId = created.id;

        await this.vaultProfiles.switchProfile(resolvedRoot, created.id);

        const stagedEntries: VaultProfileEntry[] = [];
        for (const item of plan.items) {
          const liveEntry = entryByPath.get(path.resolve(item.installedMod.filePath).toLowerCase());
          if (!liveEntry) continue;

          if (item.status === 'up_to_date') {
            stagedEntries.push(liveEntry);
            preservedUpToDateCount++;
          } else if (item.status === 'update_available' && !isSelectedForUpdate(item.installedMod.filePath)) {
            if (!plan.isCrossVersionOrLoader) {
              stagedEntries.push(liveEntry);
              preservedUpToDateCount++;
            } else if (options.disableUnsupported) {
              const disabledName = liveEntry.fileName.endsWith('.disabled')
                ? liveEntry.fileName
                : `${liveEntry.fileName}.disabled`;
              stagedEntries.push({ ...liveEntry, fileName: disabledName, enabled: false });
              disabledUnsupportedCount++;
            }
          } else if (
            (item.status === 'no_compatible_release' || item.status === 'unindexed_local') &&
            options.disableUnsupported
          ) {
            const disabledName = liveEntry.fileName.endsWith('.disabled')
              ? liveEntry.fileName
              : `${liveEntry.fileName}.disabled`;
            stagedEntries.push({ ...liveEntry, fileName: disabledName, enabled: false });
            disabledUnsupportedCount++;
          }
        }

        await this.vaultProfiles.materializeEntriesIntoActiveMods(resolvedRoot, stagedEntries);
      } else {
        // In-place: disable unsupported items on cross-version migration if requested
        if (plan.isCrossVersionOrLoader && options.disableUnsupported) {
          for (const item of plan.items) {
            if (
              (item.status === 'no_compatible_release' || item.status === 'unindexed_local') &&
              item.installedMod.enabled
            ) {
              try {
                await this.modManager.toggleMod(item.installedMod.filePath);
                disabledUnsupportedCount++;
              } catch {
                // continue
              }
            } else if (item.status === 'up_to_date') {
              preservedUpToDateCount++;
            }
          }
        } else {
          preservedUpToDateCount = plan.upToDateCount;
        }
      }

      // 3. Download & verify all selected updates into active `mods/`
      for (const item of plan.items) {
        if (item.status !== 'update_available' || !item.targetVersion) continue;
        if (!isSelectedForUpdate(item.installedMod.filePath)) continue;

        try {
          const installRes = await this.modInstaller.installModWithDependencies(
            item.targetVersion,
            item.installedMod.modId || item.installedMod.name,
            item.installedMod.name,
            modsDir,
            options.targetLoader,
            cleanTargetVer,
            options.autoResolveDependencies,
            window
          );
          const oldResolved = path.resolve(item.installedMod.filePath);
          const replacedInPlace = installRes.installedFiles.some(
            (p) => path.resolve(p).toLowerCase() === oldResolved.toLowerCase()
          );
          if (!replacedInPlace && fs.existsSync(oldResolved)) {
            fs.unlinkSync(oldResolved);
          }
          updatedCount++;
        } catch (err: any) {
          failedItems.push({
            name: item.installedMod.name,
            error: err?.message || 'Download verification failed',
          });
        }
      }

      await this.vaultProfiles.syncActiveProfileMetadata(
        resolvedRoot,
        options.targetLoader,
        cleanTargetVer
      );

      return {
        success: true,
        snapshotId,
        newProfileId,
        updatedCount,
        preservedUpToDateCount,
        disabledUnsupportedCount,
        failedItems,
        loaderInstalledProfileId,
        javaBoundPath,
      };
    } catch (fatalErr) {
      if (snapshotId) {
        try {
          await this.vaultProfiles.restoreSnapshot(resolvedRoot, snapshotId);
        } catch {
          // ignore secondary rollback failure
        }
      }
      throw fatalErr;
    }
  }
}
