import {
  MinecraftInstance,
  AppSettings,
  ModSearchFilter,
  ModVersion,
  InstalledMod,
  DownloadItem,
  ModLoader,
  ModpackPlaystyle,
  SkinModelVariant,
  SkinEntry,
  CoopTunnelProvider,
  CoopTunnelState,
  AccountsState,
  LauncherProgressState,
  LaunchGameRequest,
  FriendsState,
  FriendPresenceHeartbeat,
  DetectedExternalLauncher,
  LocalServerWorldConfig,
  LocalServerState,
  LocalServerStartResult,
  AppMemoryStats,
} from '../types';
import {
  buildCuratedRecommendations,
  buildHardwareProfile,
  scoreLiveModpacks,
} from '../utils/hardwareAdvisor';
import { parseGitHubReleasePayload } from '../utils/semver';

export function initializeBrowserFallback() {
  if (typeof window === 'undefined' || window.api) {
    return;
  }

  console.info('SculkDock: Operating in Web Browser Mode. Initializing client fallback bridge.');

  const progressListeners = new Set<(item: DownloadItem) => void>();

  const defaultSettings: AppSettings = {
    selectedInstanceId: 'legacy-default',
    customInstances: [],
    theme: 'dark',
    maxConcurrentDownloads: 3,
    autoResolveDependencies: true,
    checkUpdatesOnLaunch: true,
    activeGameVersion: '1.20.1',
    activeLoader: 'fabric',
    firstLaunchDone: false,
    ramAllocationMB: 8192,
    keepLauncherOpen: true,
  };

  const defaultInstances: MinecraftInstance[] = [
    {
      id: 'legacy-default',
      name: 'Legacy Launcher (TL Legacy)',
      launcherType: 'legacy',
      rootPath: 'C:\\Users\\User\\AppData\\Roaming\\.tlauncher\\legacy\\Minecraft\\game',
      modsPath: 'C:\\Users\\User\\AppData\\Roaming\\.tlauncher\\legacy\\Minecraft\\game\\mods',
      detectedVersion: '26.3',
      detectedLoader: 'fabric',
      availableVersions: [
        { id: 'fabric-26.3', name: 'Fabric 26.3', gameVersion: '26.3', loader: 'fabric' },
        { id: 'fabric-1.21.5', name: 'Fabric 1.21.5', gameVersion: '1.21.5', loader: 'fabric' },
        { id: 'neoforge-1.21.5', name: 'NeoForge 1.21.5', gameVersion: '1.21.5', loader: 'neoforge' },
        { id: 'fabric-1.20.1', name: 'Fabric 1.20.1', gameVersion: '1.20.1', loader: 'fabric' },
      ],
      isDefault: true,
      modsCount: 9,
    },
    {
      id: 'modrinth-default',
      name: 'Modrinth App - Main Profile',
      launcherType: 'modrinth',
      rootPath: 'C:\\Users\\User\\AppData\\Roaming\\ModrinthApp\\profiles\\Main',
      modsPath: 'C:\\Users\\User\\AppData\\Roaming\\ModrinthApp\\profiles\\Main\\mods',
      detectedVersion: '1.21.1',
      detectedLoader: 'fabric',
      availableVersions: [
        { id: 'fabric-1.21.1', name: 'Fabric 1.21.1', gameVersion: '1.21.1', loader: 'fabric' },
      ],
      isDefault: false,
      modsCount: 0,
    },
    {
      id: 'official-default',
      name: 'Official Minecraft Launcher',
      launcherType: 'official',
      rootPath: 'C:\\Users\\User\\AppData\\Roaming\\.minecraft',
      modsPath: 'C:\\Users\\User\\AppData\\Roaming\\.minecraft\\mods',
      detectedVersion: '1.20.4',
      detectedLoader: 'fabric',
      availableVersions: [
        { id: 'fabric-1.20.4', name: 'Fabric 1.20.4', gameVersion: '1.20.4', loader: 'fabric' },
      ],
      isDefault: false,
      modsCount: 0,
    },
  ];

  window.api = {
    instances: {
      getAll: async () => {
        const stored = localStorage.getItem('modvault_instances');
        return stored ? JSON.parse(stored) : defaultInstances;
      },
      scan: async () => {
        return defaultInstances;
      },
      selectFolder: async () => {
        const input = prompt('Enter Minecraft folder path (browser fallback mode):', 'C:\\Minecraft');
        return input || null;
      },
      analyzeFolder: async (folderPath: string) => {
        return {
          id: `custom-${Date.now()}`,
          name: `Custom Instance (${folderPath.split('\\').pop() || 'Minecraft'})`,
          launcherType: 'custom',
          rootPath: folderPath,
          modsPath: `${folderPath}\\mods`,
          detectedVersion: '1.20.1',
          detectedLoader: 'fabric',
          availableVersions: [
            { id: '1.20.1-fabric', name: 'Fabric 1.20.1', gameVersion: '1.20.1', loader: 'fabric' },
          ],
          isDefault: false,
        };
      },
    },
    settings: {
      get: async () => {
        const stored = localStorage.getItem('modvault_settings');
        return stored ? JSON.parse(stored) : defaultSettings;
      },
      save: async (updates: Partial<AppSettings>) => {
        const current = await window.api.settings.get();
        const next = { ...current, ...updates };
        localStorage.setItem('modvault_settings', JSON.stringify(next));
        return next;
      },
    },
    modrinth: {
      search: async (filter: ModSearchFilter) => {
        const projectType = filter.projectType || 'mod';
        const facets: string[][] = [[`project_type:${projectType}`]];
        const loaderRelevant = projectType === 'mod' || projectType === 'modpack';
        if (loaderRelevant && filter.loader && filter.loader !== 'all') {
          facets.push([`categories:${filter.loader}`]);
        }
        if (filter.version && filter.version !== 'all') {
          const sanitizedVersion = filter.version.replace(/\s*\(.*?\)/g, '').trim();
          if (sanitizedVersion && sanitizedVersion !== 'all') {
            facets.push([`versions:${sanitizedVersion}`]);
          }
        }
        if (filter.category && filter.category !== 'all') {
          facets.push([`categories:${filter.category.toLowerCase()}`]);
        }

        const params = new URLSearchParams({
          query: filter.query || '',
          index: filter.sort || 'downloads',
          offset: String(filter.offset || 0),
          limit: String(filter.limit || 21),
          facets: JSON.stringify(facets),
        });

        const res = await fetch(`https://api.modrinth.com/v2/search?${params.toString()}`);
        if (!res.ok) throw new Error(`Search failed: ${res.status}`);
        return res.json();
      },
      getProject: async (slugOrId: string) => {
        const res = await fetch(`https://api.modrinth.com/v2/project/${encodeURIComponent(slugOrId)}`);
        if (!res.ok) throw new Error(`Get project failed: ${res.status}`);
        return res.json();
      },
      getVersions: async (projectId: string, loaders?: string[], gameVersions?: string[]) => {
        const params = new URLSearchParams();
        if (loaders && loaders.length > 0) {
          params.append('loaders', JSON.stringify(loaders));
        }
        if (gameVersions && gameVersions.length > 0) {
          const sanitized = gameVersions.map((v) => v.replace(/\s*\(.*?\)/g, '').trim()).filter(Boolean);
          params.append('game_versions', JSON.stringify(sanitized));
        }
        const query = params.toString();
        const res = await fetch(
          `https://api.modrinth.com/v2/project/${encodeURIComponent(projectId)}/version${query ? `?${query}` : ''}`
        );
        if (!res.ok) throw new Error(`Get versions failed: ${res.status}`);
        return res.json();
      },
      getVersion: async (versionId: string) => {
        const res = await fetch(`https://api.modrinth.com/v2/version/${encodeURIComponent(versionId)}`);
        if (!res.ok) throw new Error(`Get version failed: ${res.status}`);
        return res.json();
      },
      resolveDependencies: async (version: ModVersion, loader: string, gameVersion: string) => {
        const resolved: any[] = [];
        const visitedVersions = new Set<string>([version.id]);
        const visitedProjects = new Set<string>([version.project_id]);
        const cleanVer = gameVersion.replace(/\s*\(.*?\)/g, '').trim();

        const traverse = async (currentVer: ModVersion) => {
          if (!currentVer.dependencies) return;
          for (const dep of currentVer.dependencies) {
            if (dep.dependency_type !== 'required') continue;
            if (dep.project_id && visitedProjects.has(dep.project_id)) continue;

            try {
              let depVer: ModVersion | null = null;
              let depProjectId = dep.project_id;

              if (dep.version_id && !visitedVersions.has(dep.version_id)) {
                visitedVersions.add(dep.version_id);
                const res = await fetch(`https://api.modrinth.com/v2/version/${encodeURIComponent(dep.version_id)}`);
                if (res.ok) {
                  depVer = await res.json();
                  depProjectId = depVer?.project_id || depProjectId;
                }
              } else if (depProjectId) {
                visitedProjects.add(depProjectId);
                const params = new URLSearchParams();
                if (loader && loader !== 'all') params.append('loaders', JSON.stringify([loader]));
                if (cleanVer && cleanVer !== 'all') params.append('game_versions', JSON.stringify([cleanVer]));
                const res = await fetch(
                  `https://api.modrinth.com/v2/project/${encodeURIComponent(depProjectId)}/version?${params.toString()}`
                );
                if (res.ok) {
                  const vers = await res.json();
                  if (vers.length > 0) {
                    depVer = vers[0];
                    visitedVersions.add(depVer!.id);
                  }
                }
              }

              if (depVer && depProjectId) {
                visitedProjects.add(depProjectId);
                resolved.push({ projectId: depProjectId, version: depVer });
                await traverse(depVer);
              }
            } catch {
              // ignore individual dependency fetch issue in browser fallback
            }
          }
        };

        await traverse(version);
        return resolved;
      },
    },
    mods: {
      getInstalled: async () => {
        const stored = localStorage.getItem('modvault_installed_mods');
        return stored ? JSON.parse(stored) : [];
      },
      toggle: async (filePath: string) => {
        const list: InstalledMod[] = JSON.parse(localStorage.getItem('modvault_installed_mods') || '[]');
        const item = list.find((m) => m.filePath === filePath);
        if (item) {
          item.enabled = !item.enabled;
          item.fileName = item.enabled ? item.fileName.replace(/\.disabled$/, '') : `${item.fileName}.disabled`;
          const lastSep = Math.max(item.filePath.lastIndexOf('\\'), item.filePath.lastIndexOf('/'));
          const dirPrefix = lastSep >= 0 ? item.filePath.slice(0, lastSep + 1) : '';
          item.filePath = `${dirPrefix}${item.fileName}`;
          localStorage.setItem('modvault_installed_mods', JSON.stringify(list));
          return item;
        }
        throw new Error('Mod not found');
      },
      uninstall: async (filePath: string) => {
        const list: InstalledMod[] = JSON.parse(localStorage.getItem('modvault_installed_mods') || '[]');
        const updated = list.filter((m) => m.filePath !== filePath);
        localStorage.setItem('modvault_installed_mods', JSON.stringify(updated));
        return true;
      },
      openFolder: async (modsDir: string) => {
        alert(`Target Folder: ${modsDir}\n\n(Opening in Windows Explorer is supported when running SculkDock desktop executable)`);
      },
    },
    installer: {
      installMod: async (
        version: ModVersion,
        modId: string,
        modName: string,
        targetModsDir: string
      ) => {
        const file = version.files.find((f) => f.primary) || version.files[0];
        const fileSize = file?.size || 1024 * 512;
        const fileName = file?.filename || `${modId}.jar`;

        // Simulate streaming download progress
        const emit = (status: any, pct: number) => {
          const item: DownloadItem = {
            id: `${modId}-${fileName}`,
            modId,
            modName,
            fileName,
            bytesDownloaded: Math.round((fileSize * pct) / 100),
            totalBytes: fileSize,
            progressPercentage: pct,
            speedBytesPerSec: 1024 * 1024 * 2.5,
            status,
          };
          for (const cb of progressListeners) cb(item);
        };

        emit('downloading', 25);
        await new Promise((r) => setTimeout(r, 200));
        emit('downloading', 65);
        await new Promise((r) => setTimeout(r, 200));
        emit('downloading', 100);
        await new Promise((r) => setTimeout(r, 150));
        emit('verifying', 100);
        await new Promise((r) => setTimeout(r, 150));
        emit('installing', 100);
        await new Promise((r) => setTimeout(r, 150));
        emit('completed', 100);

        // Save to installed mods in localStorage
        const list: InstalledMod[] = JSON.parse(localStorage.getItem('modvault_installed_mods') || '[]');
        const existingIdx = list.findIndex((m) => m.name.toLowerCase() === modName.toLowerCase());
        const newMod: InstalledMod = {
          fileName,
          filePath: `${targetModsDir}\\${fileName}`,
          fileSize,
          modId,
          name: modName,
          version: version.version_number,
          loader: version.loaders[0] || 'fabric',
          enabled: true,
          dateModified: new Date().toISOString(),
          sha1: file?.hashes?.sha1 || '',
        };

        if (existingIdx >= 0) {
          list[existingIdx] = newMod;
        } else {
          list.push(newMod);
        }
        localStorage.setItem('modvault_installed_mods', JSON.stringify(list));

        return { installedFiles: [fileName], dependenciesInstalled: 0 };
      },
      cancelDownload: async () => { },
      onDownloadProgress: (callback: (item: DownloadItem) => void) => {
        progressListeners.add(callback);
        return () => {
          progressListeners.delete(callback);
        };
      },
    },
    doctor: {
      scanHealth: async (_rootPath, loader, gameVersion, installedMods) => ({
        scannedAt: new Date().toISOString(),
        instanceRoot: _rootPath,
        detectedLoader: loader,
        detectedVersion: gameVersion,
        scannedModsCount: installedMods?.length || 0,
        status: 'healthy',
        issues: [],
        crashFindings: [],
      }),
      checkCompatibility: async () => ({
        allowed: true,
        requiresConfirmation: false,
        severity: 'ok',
        reasons: [],
      }),
      applyFix: async () => {
        throw new Error('Crash Doctor filesystem repairs require the SculkDock desktop app.');
      },
      bisectGetState: async () => null,
      bisectStart: async () => {
        throw new Error('Mod Bisector requires the SculkDock desktop app.');
      },
      bisectAnswer: async () => {
        throw new Error('Mod Bisector requires the SculkDock desktop app.');
      },
      bisectCancel: async () => false,
    },
    profiles: {
      getState: async (_rootPath, loader = 'fabric', gameVersion = '1.20.1') => {
        const stored = localStorage.getItem('modvault_browser_profiles');
        if (stored) return JSON.parse(stored);
        return {
          activeProfileId: 'default',
          profiles: [
            {
              id: 'default',
              name: 'Default Instance',
              loader,
              gameVersion,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              entries: [],
            },
          ],
          snapshots: [],
          storeBytes: 0,
        };
      },
      create: async (rootPath, name, loader, gameVersion) => {
        const state = await window.api.profiles.getState(rootPath, loader, gameVersion);
        const next = {
          ...state,
          profiles: [
            ...state.profiles,
            {
              id: `prof-${Date.now()}`,
              name,
              loader,
              gameVersion,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              entries: [],
            },
          ],
        };
        localStorage.setItem('modvault_browser_profiles', JSON.stringify(next));
        return next;
      },
      switchProfile: async (rootPath, profileId) => {
        const state = await window.api.profiles.getState(rootPath);
        const next = { ...state, activeProfileId: profileId };
        localStorage.setItem('modvault_browser_profiles', JSON.stringify(next));
        return { state: next, warnings: [] };
      },
      deleteProfile: async (rootPath, profileId) => {
        const state = await window.api.profiles.getState(rootPath);
        const next = {
          ...state,
          profiles: state.profiles.filter((p: any) => p.id !== profileId),
        };
        localStorage.setItem('modvault_browser_profiles', JSON.stringify(next));
        return next;
      },
      createSnapshot: async (rootPath, label, reason = 'manual') => {
        const state = await window.api.profiles.getState(rootPath);
        const snap = {
          id: `snap-${Date.now()}`,
          label,
          reason,
          createdAt: new Date().toISOString(),
          profileId: state.activeProfileId,
          modsCount: 0,
          totalBytes: 0,
          entries: [],
          backedUpConfigs: [],
        };
        const next = { ...state, snapshots: [snap, ...state.snapshots] };
        localStorage.setItem('modvault_browser_profiles', JSON.stringify(next));
        return snap;
      },
      restoreSnapshot: async (rootPath) => window.api.profiles.getState(rootPath),
      deleteSnapshot: async (rootPath, snapshotId) => {
        const state = await window.api.profiles.getState(rootPath);
        const next = {
          ...state,
          snapshots: state.snapshots.filter((s: any) => s.id !== snapshotId),
        };
        localStorage.setItem('modvault_browser_profiles', JSON.stringify(next));
        return next;
      },
      pruneSnapshots: async (rootPath, keepCount = 5) => {
        const state = await window.api.profiles.getState(rootPath);
        const next = { ...state, snapshots: state.snapshots.slice(0, keepCount) };
        localStorage.setItem('modvault_browser_profiles', JSON.stringify(next));
        return next;
      },
    },
    worlds: {
      list: async () => [],
      listBackups: async () => [],
      backup: async () => {
        throw new Error('World backups require the SculkDock desktop app.');
      },
      restore: async () => {
        throw new Error('World restore requires the SculkDock desktop app.');
      },
      deleteBackup: async () => false,
    },
    fpsOptimizer: {
      getStatus: async () => ({ hasOptionsTxt: false, hasBackup: false, currentSettings: {}, jvmRecommendation: null }),
      applyPreset: async () => {
        throw new Error('FPS Optimizer requires the SculkDock desktop app.');
      },
      restoreOptions: async () => {
        throw new Error('FPS Optimizer restore requires the SculkDock desktop app.');
      },
    },
    curseforge: {
      inspectZip: async () => {
        throw new Error('CurseForge .zip import requires the SculkDock desktop app.');
      },
      pickAndInspectZip: async () => {
        throw new Error('CurseForge .zip import requires the SculkDock desktop app.');
      },
      installZip: async () => {
        throw new Error('CurseForge .zip install requires the SculkDock desktop app.');
      },
    },
    content: {
      getShaderStatus: async () => ({
        hasIris: false,
        hasOculus: false,
        hasOptifine: false,
        activeShaderName: null,
        configFilePath: null,
        isGameRunning: false,
      }),
      getInstalledPacks: async (_rootPath, contentType) => {
        const stored = localStorage.getItem(`modvault_packs_${contentType}`);
        return stored ? JSON.parse(stored) : [];
      },
      installPack: async (version, projectId, projectTitle, rootPath, contentType) => {
        const file = version.files.find((f) => f.primary) || version.files[0];
        const fileName = file?.filename || `${projectId}.zip`;
        const key = `modvault_packs_${contentType}`;
        const list = JSON.parse(localStorage.getItem(key) || '[]');
        list.push({
          fileName,
          filePath: `${rootPath}\\${contentType === 'shader' ? 'shaderpacks' : 'resourcepacks'}\\${fileName}`,
          fileSize: file?.size || 204800,
          contentType,
          name: projectTitle,
          enabled: true,
          isActive: false,
          isDirectory: false,
          dateModified: new Date().toISOString(),
          sha1: file?.hashes?.sha1 || '',
        });
        localStorage.setItem(key, JSON.stringify(list));
        return fileName;
      },
      togglePack: async () => true,
      setActiveShader: async () => ({
        hasIris: true,
        hasOculus: false,
        hasOptifine: false,
        activeShaderName: null,
        configFilePath: null,
        isGameRunning: false,
      }),
      reorderResourcePacks: async (_root, ordered) => ordered,
      deletePack: async (_rootPath, filePath) => {
        for (const contentType of ['shader', 'resourcepack']) {
          const key = `modvault_packs_${contentType}`;
          const list = JSON.parse(localStorage.getItem(key) || '[]');
          localStorage.setItem(key, JSON.stringify(list.filter((p: any) => p.filePath !== filePath)));
        }
        return true;
      },
    },
    modpacks: {
      exportMrpackDialog: async () => {
        throw new Error('Exporting .mrpack ZIP files to disk requires the SculkDock desktop app.');
      },
      exportShareCode: async (_rootPath, options, loader, gameVersion) => {
        const manifest = {
          formatVersion: 1,
          game: 'minecraft',
          versionId: options.versionId || '1.0.0',
          name: options.name || 'SculkDock Pack',
          summary: options.summary || '',
          dependencies: { minecraft: gameVersion, [`${loader}-loader`]: '*' },
          files: [],
        };
        const bytes = new TextEncoder().encode(JSON.stringify(manifest));
        let bin = '';
        bytes.forEach((b) => (bin += String.fromCharCode(b)));
        const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        return { shareCode: `SD1-JSON:${b64}`, fileCount: 0, skippedUnindexed: [] };
      },
      pickAndInspectMrpack: async () => {
        throw new Error('Picking .mrpack files from disk requires the SculkDock desktop app.');
      },
      inspectMrpackPath: async () => {
        throw new Error('Inspecting local .mrpack archives requires the SculkDock desktop app.');
      },
      inspectShareCode: async () => {
        throw new Error('Share code gzip decompression requires the SculkDock desktop app.');
      },
      inspectModrinthVersion: async () => {
        throw new Error('Modpack archive inspection requires the SculkDock desktop app.');
      },
      installFromSource: async () => {
        throw new Error('Modpack installation requires the SculkDock desktop app.');
      },
    },
    runtime: {
      getEnvironmentStatus: async (rootPath, activeGameVersion) => ({
        instanceRoot: rootPath,
        runtimes: [
          {
            path: 'C:\\Program Files\\Eclipse Adoptium\\jre-21\\bin\\java.exe',
            majorVersion: 21,
            versionLabel: '21.0.5',
            vendor: 'Eclipse Temurin',
            isPortableModVault: false,
            arch: 'x64',
          },
        ],
        boundJavaPath: 'C:\\Program Files\\Eclipse Adoptium\\jre-21\\bin\\java.exe',
        recommendedJavaMajor: activeGameVersion.includes('1.16')
          ? 8
          : activeGameVersion.includes('1.19') || activeGameVersion.includes('1.20.1')
            ? 17
            : 21,
        installedLoaderProfiles: [
          { id: `fabric-loader-0.16.9-${activeGameVersion || '1.20.1'}`, loader: 'fabric', gameVersion: activeGameVersion || '1.20.1' },
        ],
        isGameRunning: false,
        launcherConfigKind: 'legacy',
      }),
      bindJava: async () => {
        throw new Error('Binding local Java runtimes requires the SculkDock desktop app.');
      },
      installPortableJava: async () => {
        throw new Error('Downloading Eclipse Temurin JRE requires the SculkDock desktop app.');
      },
      getLoaderVersions: async (loader) => [
        { loader, version: loader === 'fabric' ? '0.16.9' : '1.0.0', stable: true },
      ],
      installLoader: async () => {
        throw new Error('Installing mod loaders requires the SculkDock desktop app.');
      },
    },
    updater: {
      plan: async (rootPath, sourceLoader, sourceVersion, targetLoader, targetVersion, installedMods) => {
        const list = installedMods || [];
        const items = await Promise.all(
          list.map(async (mod) => {
            if (!mod.modId) {
              return {
                installedMod: mod,
                status: 'unindexed_local' as const,
                currentVersionLabel: mod.version || 'local JAR',
                reason: 'Local JAR file without Modrinth project ID.',
              };
            }
            try {
              const params = new URLSearchParams({
                loaders: JSON.stringify([targetLoader]),
                game_versions: JSON.stringify([targetVersion]),
              });
              const res = await fetch(
                `https://api.modrinth.com/v2/project/${encodeURIComponent(mod.modId)}/version?${params.toString()}`
              );
              const versions = res.ok ? await res.json() : [];
              if (!versions || versions.length === 0) {
                return {
                  installedMod: mod,
                  status: 'no_compatible_release' as const,
                  currentVersionLabel: mod.version || 'installed',
                  reason: `No ${targetLoader.toUpperCase()} release found for MC ${targetVersion}.`,
                };
              }
              const best = versions[0];
              const same = best.version_number === mod.version && sourceVersion === targetVersion;
              return {
                installedMod: mod,
                status: same ? ('up_to_date' as const) : ('update_available' as const),
                currentVersionLabel: mod.version || 'installed',
                targetVersion: best,
                changelogPreview: best.changelog ? String(best.changelog).slice(0, 140) : undefined,
              };
            } catch {
              return {
                installedMod: mod,
                status: 'no_compatible_release' as const,
                currentVersionLabel: mod.version || 'installed',
                reason: 'Could not reach Modrinth API.',
              };
            }
          })
        );

        return {
          instanceRoot: rootPath,
          sourceLoader,
          sourceVersion,
          targetLoader,
          targetVersion,
          isCrossVersionOrLoader: sourceVersion !== targetVersion || (sourceLoader !== 'all' && sourceLoader !== targetLoader),
          readyToUpdateCount: items.filter((i) => i.status === 'update_available').length,
          upToDateCount: items.filter((i) => i.status === 'up_to_date').length,
          blockedCount: items.filter((i) => i.status === 'no_compatible_release').length,
          unindexedCount: items.filter((i) => i.status === 'unindexed_local').length,
          targetLoaderInstalled: true,
          recommendedJavaMajor: targetVersion.includes('1.16')
            ? 8
            : targetVersion.includes('1.19') || targetVersion.includes('1.20.1')
              ? 17
              : 21,
          items,
        };
      },
      execute: async () => {
        throw new Error('Executing bulk mod updates requires the SculkDock desktop app.');
      },
    },
    hardware: {
      getProfile: async () => {
        const devMemGB = Number((navigator as any).deviceMemory || 8);
        const threads = Number(navigator.hardwareConcurrency || 8);
        let gpuName = 'Browser GPU Renderer';
        try {
          const canvas = document.createElement('canvas');
          const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
          if (gl) {
            const dbg = (gl as WebGLRenderingContext).getExtension('WEBGL_debug_renderer_info');
            if (dbg) {
              const rawRenderer = (gl as WebGLRenderingContext).getParameter(dbg.UNMASKED_RENDERER_WEBGL);
              if (rawRenderer) gpuName = String(rawRenderer).replace(/^ANGLE \(([^,]+,\s*)?/, '').replace(/Direct3D.*$/, '').replace(/\)$/, '').trim();
            }
          }
        } catch {
          // Ignore WebGL probe restriction
        }
        return buildHardwareProfile({
          totalRamBytes: devMemGB * 1024 * 1024 * 1024,
          freeRamBytes: Math.max(2, devMemGB * 0.55) * 1024 * 1024 * 1024,
          cpuModel: `${threads}-Thread Browser Host`,
          cpuCores: Math.max(1, Math.round(threads / 2)),
          cpuThreads: threads,
          gpuName,
          osPlatform: navigator.platform || 'win32',
          arch: 'x64',
        });
      },
      getModpackRecommendations: async (
        loader: ModLoader,
        gameVersion: string,
        playstyle?: ModpackPlaystyle
      ) => {
        const hardware = await (window.api as any).hardware.getProfile();
        const curatedBundles = buildCuratedRecommendations(hardware, loader);
        const cleanVer = (gameVersion || '1.21.4').replace(/\s*\(.*?\)/g, '').trim() || '1.21.4';
        const effectiveLoader = loader === 'all' ? 'fabric' : loader;
        const query =
          playstyle === 'fps' || hardware.tier === 'potato'
            ? 'optimization'
            : playstyle === 'shaders'
              ? 'shaders'
              : playstyle === 'heavy_modded'
                ? 'rpg'
                : '';

        let hits = [];
        try {
          const params = new URLSearchParams({
            query,
            facets: JSON.stringify([
              ['project_type:modpack'],
              [`categories:${effectiveLoader}`],
              [`versions:${cleanVer}`],
            ]),
            index: 'downloads',
            limit: '12',
          });
          const res = await fetch(`https://api.modrinth.com/v2/search?${params.toString()}`);
          if (res.ok) {
            const data = await res.json();
            hits = data.hits || [];
          }
          if (hits.length === 0) {
            const broad = new URLSearchParams({
              facets: JSON.stringify([['project_type:modpack'], [`categories:${effectiveLoader}`]]),
              index: 'downloads',
              limit: '12',
            });
            const resBroad = await fetch(`https://api.modrinth.com/v2/search?${broad.toString()}`);
            if (resBroad.ok) {
              const bData = await resBroad.json();
              hits = bData.hits || [];
            }
          }
        } catch {
          hits = [];
        }

        let liveModpacks = scoreLiveModpacks(hardware, hits);
        if (playstyle) {
          const matching = liveModpacks.filter((p) => p.playstyleTag === playstyle);
          const rest = liveModpacks.filter((p) => p.playstyleTag !== playstyle);
          liveModpacks = [...matching, ...rest];
        }

        return {
          hardware,
          curatedBundles,
          liveModpacks: liveModpacks.slice(0, 9),
        };
      },
    },
    system: {
      openExternal: async (url: string) => {
        try {
          const parsed = new URL(url);
          if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
            window.open(parsed.toString(), '_blank', 'noopener,noreferrer');
          }
        } catch {
          // Block invalid external URLs
        }
      },
      openLandingPage: async () => {
        window.open('./landing.html', '_blank', 'noopener,noreferrer');
        return '';
      },
      getMemoryStats: async (): Promise<AppMemoryStats> => ({
        totalWorkingMB: 0,
        totalPrivateMB: 0,
        mainMB: 0,
        gpuMB: 0,
        rendererMB: 0,
        otherMB: 0,
        processCount: 1,
      }),
      trimMemory: async (): Promise<AppMemoryStats> => ({
        totalWorkingMB: 0,
        totalPrivateMB: 0,
        mainMB: 0,
        gpuMB: 0,
        rendererMB: 0,
        otherMB: 0,
        processCount: 1,
      }),
    },
    skins: {
      fetchTexture: async (textureUrl: string) => {
        if (textureUrl.startsWith('data:image/png;base64,')) return textureUrl;
        const safeUrl = textureUrl.replace(/^http:\/\//i, 'https://');
        try {
          const res = await fetch(safeUrl);
          if (!res.ok) return safeUrl;
          const blob = await res.blob();
          return await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () =>
              resolve(typeof reader.result === 'string' ? reader.result : safeUrl);
            reader.onerror = () => resolve(safeUrl);
            reader.readAsDataURL(blob);
          });
        } catch {
          return safeUrl;
        }
      },
      lookupUsername: async (username: string) => {
        const clean = username.trim();
        if (!/^[A-Za-z0-9_]{1,16}$/.test(clean)) {
          throw new Error('Enter a valid Minecraft Java username (1–16 letters, numbers, or _).');
        }
        const sourceUrl = `https://mc-heads.net/skin/${encodeURIComponent(clean)}`;
        const res = await fetch(sourceUrl);
        if (!res.ok) {
          throw new Error(`Could not find player "${clean}" (HTTP ${res.status})`);
        }
        const blob = await res.blob();
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () =>
            typeof reader.result === 'string'
              ? resolve(reader.result)
              : reject(new Error('Failed to decode skin image'));
          reader.onerror = () => reject(new Error('Failed to read skin image'));
          reader.readAsDataURL(blob);
        });
        return {
          id: `player-${clean.toLowerCase()}`,
          name: clean,
          variant: 'classic' as SkinModelVariant,
          dataUrl,
          sourceUrl,
        };
      },
      getCommunity: async (page = 1): Promise<SkinEntry[]> => {
        const res = await fetch(`https://api.mineskin.org/get/list/${page}`);
        if (!res.ok) return [];
        const data = await res.json();
        const list = Array.isArray(data?.skins) ? data.skins : [];
        return list.slice(0, 18).map((item: any, idx: number) => ({
          id: `mineskin-${item.uuid || item.skinUuid || item.id || idx}`,
          name: item.name?.trim() || `Community #${String(item.uuid || idx).slice(0, 6)}`,
          author: 'MineSkin Public',
          category: 'community' as const,
          variant: item.variant === 'slim' ? 'slim' : 'classic',
          textureUrl: String(item.url || '').replace(/^http:\/\//i, 'https://'),
          tags: ['community', 'mineskin'],
          source: 'mineskin' as const,
        }));
      },
      importLocal: async () => {
        return null;
      },
      savePng: async (dataUrl: string, suggestedName: string) => {
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = `${suggestedName.replace(/[^A-Za-z0-9_-]+/g, '_') || 'skin'}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        return a.download;
      },
      applyResourcePack: async (
        rootPath: string,
        _dataUrl: string,
        skinName: string,
        variant: SkinModelVariant
      ) => {
        localStorage.setItem(
          `sculkdock_skin_${rootPath}`,
          JSON.stringify({ skinName, variant, installed: true, active: true })
        );
        return {
          success: true,
          packFileName: 'SculkDock-Active-Skin.zip',
          packPath: `${rootPath}\\resourcepacks\\SculkDock-Active-Skin.zip`,
          optionsUpdated: true,
          message: `Preview simulated applying "${skinName}" (${variant}) via SculkDock-Active-Skin.zip.`,
        };
      },
      getAppliedStatus: async (rootPath: string) => {
        const raw = localStorage.getItem(`sculkdock_skin_${rootPath}`);
        if (!raw) return { installed: false, active: false };
        try {
          const parsed = JSON.parse(raw);
          return { installed: Boolean(parsed.installed), active: Boolean(parsed.active) };
        } catch {
          return { installed: false, active: false };
        }
      },
      removeAppliedPack: async (rootPath: string) => {
        localStorage.removeItem(`sculkdock_skin_${rootPath}`);
        return true;
      },
    },
    appUpdate: {
      getCurrentVersion: async () => '1.2.3',
      check: async (_forceRefresh = false) => {
        const mockRaw = localStorage.getItem('sculkdock_mock_update');
        if (mockRaw) {
          try {
            return parseGitHubReleasePayload(JSON.parse(mockRaw), '1.2.3');
          } catch {
            // ignore invalid mock
          }
        }
        const res = await fetch(
          'https://api.github.com/repos/saksham-kumar1621/sculkdock/releases/latest',
          {
            headers: {
              Accept: 'application/vnd.github+json',
            },
          }
        );
        if (!res.ok) {
          throw new Error(`GitHub update check returned HTTP ${res.status}`);
        }
        const data = await res.json();
        return parseGitHubReleasePayload(data, '1.2.3');
      },
      installUpdate: async (downloadUrl: string) => {
        window.open(downloadUrl, '_blank', 'noopener,noreferrer');
        return { launched: false, installerPath: '', sha256: '', sha256Verified: false };
      },
      onInstallProgress: () => () => {},
    },
    coop: (() => {
      const listeners = new Set<(s: CoopTunnelState) => void>();
      let simState: CoopTunnelState = {
        status: 'idle',
        provider: 'pinggy',
        localPort: 25565,
        publicAddress: null,
        startedAt: null,
        expiresInMinutes: null,
        activeConnections: 0,
        totalConnections: 0,
        error: null,
        logs: [],
      };
      const emit = () => {
        const snap = { ...simState, logs: [...simState.logs] };
        listeners.forEach((cb) => cb(snap));
        return snap;
      };
      return {
        getToolsStatus: async () => ({
          pinggyBuiltinReady: true,
          boreInstalled: false,
          borePath: null,
          playitInstalled: false,
          playitPath: null,
        }),
        detectLanPorts: async () => [
          {
            port: 54321,
            source: 'latest_log' as const,
            label: 'Open to LAN (latest.log)',
            online: true,
            motd: 'SculkDock Co-Op World',
            versionName: 'Fabric 1.21.4',
          },
          {
            port: 25565,
            source: 'local_server' as const,
            label: 'Default MC Server Port',
            online: false,
          },
        ],
        pingServer: async (host: string, port = 25565) => ({
          host,
          port,
          online: true,
          latencyMs: 38,
          versionName: 'Fabric 1.21.4',
          protocol: 769,
          playersOnline: 1,
          playersMax: 8,
          motd: 'SculkDock Co-Op World (Preview)',
        }),
        startTunnel: async (
          provider: CoopTunnelProvider,
          localPort: number,
          pinggyToken?: string
        ) => {
          simState = {
            status: 'online',
            provider,
            localPort,
            publicAddress:
              provider === 'bore'
                ? 'bore.pub:41892'
                : 'preview-demo.a.free.pinggy.link:38412',
            startedAt: new Date().toISOString(),
            expiresInMinutes: provider === 'pinggy' && !pinggyToken ? 60 : null,
            activeConnections: 0,
            totalConnections: 0,
            error: null,
            logs: [`Preview simulated ${provider.toUpperCase()} tunnel -> 127.0.0.1:${localPort}`],
          };
          return emit();
        },
        stopTunnel: async () => {
          simState = {
            ...simState,
            status: 'idle',
            publicAddress: null,
            startedAt: null,
            expiresInMinutes: null,
            activeConnections: 0,
            error: null,
          };
          return emit();
        },
        getTunnelState: async () => ({ ...simState, logs: [...simState.logs] }),
        onTunnelStateChange: (cb: (s: CoopTunnelState) => void) => {
          listeners.add(cb);
          return () => listeners.delete(cb);
        },
      };
    })(),
    accounts: (() => {
      let store: AccountsState = {
        activeAccountId: 'offline_demo_player',
        accounts: [
          {
            id: 'offline_demo_player',
            type: 'offline',
            username: 'SteveLocal',
            uuid: 'a1b2c3d4-e5f6-3789-abcd-ef0123456789',
            avatarUrl: 'https://minotar.net/helm/Steve/64.png',
            addedAt: new Date().toISOString(),
          },
        ],
      };
      return {
        getState: async () => ({ ...store, accounts: [...store.accounts] }),
        addOffline: async (username: string) => {
          const clean = String(username || '').trim();
          if (!/^[A-Za-z0-9_]{3,16}$/.test(clean)) {
            throw new Error('Username must be 3–16 characters (letters, numbers, underscore).');
          }
          const existing = store.accounts.find((a) => a.username.toLowerCase() === clean.toLowerCase());
          if (existing) {
            store.activeAccountId = existing.id;
            return { ...store, accounts: [...store.accounts] };
          }
          const id = `offline_${clean.toLowerCase()}`;
          store.accounts = [
            ...store.accounts,
            {
              id,
              type: 'offline',
              username: clean,
              uuid: 'b2c3d4e5-f6a7-3890-abcd-ef0123456789',
              avatarUrl: `https://minotar.net/helm/${encodeURIComponent(clean)}/64.png`,
              addedAt: new Date().toISOString(),
            },
          ];
          store.activeAccountId = id;
          return { ...store, accounts: [...store.accounts] };
        },
        setQuickOffline: async (username: string) => {
          const clean = String(username || '').trim();
          if (!/^[A-Za-z0-9_]{3,16}$/.test(clean)) {
            throw new Error('Username must be 3–16 characters (letters, numbers, underscore).');
          }
          const existing = store.accounts.find((a) => a.username.toLowerCase() === clean.toLowerCase());
          if (existing) {
            store.activeAccountId = existing.id;
            return { ...store, accounts: [...store.accounts] };
          }
          const id = `offline_${clean.toLowerCase()}`;
          store.accounts = [
            ...store.accounts,
            {
              id,
              type: 'offline',
              username: clean,
              uuid: 'b2c3d4e5-f6a7-3890-abcd-ef0123456789',
              avatarUrl: `https://minotar.net/helm/${encodeURIComponent(clean)}/64.png`,
              addedAt: new Date().toISOString(),
            },
          ];
          store.activeAccountId = id;
          return { ...store, accounts: [...store.accounts] };
        },
        signInMicrosoft: async () => {
          throw new Error('Microsoft OAuth popup requires the SculkDock desktop app.');
        },
        select: async (accountId: string) => {
          store.activeAccountId = accountId;
          return { ...store, accounts: [...store.accounts] };
        },
        remove: async (accountId: string) => {
          store.accounts = store.accounts.filter((a) => a.id !== accountId);
          if (store.activeAccountId === accountId) {
            store.activeAccountId = store.accounts[0]?.id ?? null;
          }
          return { ...store, accounts: [...store.accounts] };
        },
      };
    })(),
    launcher: (() => {
      const progressListeners = new Set<(s: LauncherProgressState) => void>();
      const logListeners = new Set<(line: string) => void>();
      let simState: LauncherProgressState = {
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
      let logs: string[] = ['[SculkDock] Browser preview mode — ready.'];
      const emitState = () => {
        progressListeners.forEach((cb) => cb({ ...simState }));
        return { ...simState };
      };
      const pushLog = (line: string) => {
        logs = [...logs.slice(-300), line];
        logListeners.forEach((cb) => cb(line));
      };
      return {
        getVersions: async () => [
          {
            id: 'fabric-loader-0.16.9-1.21.4',
            label: 'fabric-loader-0.16.9-1.21.4',
            gameVersion: '1.21.4',
            loader: 'fabric' as ModLoader,
            isInstalledLocally: true,
            releaseType: 'modded' as const,
          },
          {
            id: '1.21.4',
            label: '1.21.4',
            gameVersion: '1.21.4',
            loader: 'vanilla' as const,
            isInstalledLocally: false,
            releaseType: 'release' as const,
          },
          {
            id: '1.20.1',
            label: '1.20.1',
            gameVersion: '1.20.1',
            loader: 'vanilla' as const,
            isInstalledLocally: false,
            releaseType: 'release' as const,
          },
          {
            id: '1.19.2',
            label: '1.19.2',
            gameVersion: '1.19.2',
            loader: 'vanilla' as const,
            isInstalledLocally: false,
            releaseType: 'release' as const,
          },
          {
            id: '1.16.5',
            label: '1.16.5',
            gameVersion: '1.16.5',
            loader: 'vanilla' as const,
            isInstalledLocally: false,
            releaseType: 'release' as const,
          },
          {
            id: '1.12.2',
            label: '1.12.2',
            gameVersion: '1.12.2',
            loader: 'vanilla' as const,
            isInstalledLocally: false,
            releaseType: 'release' as const,
          },
          {
            id: '1.8.9',
            label: '1.8.9',
            gameVersion: '1.8.9',
            loader: 'vanilla' as const,
            isInstalledLocally: false,
            releaseType: 'release' as const,
          },
        ],
        getProgress: async () => ({ ...simState }),
        getLogs: async () => [...logs],
        clearLogs: async () => {
          logs = [];
          pushLog('[SculkDock] Console cleared.');
        },
        launch: async (request: LaunchGameRequest) => {
          simState = {
            phase: 'running',
            message: `Minecraft ${request.versionId} is running (Preview)`,
            completedFiles: 120,
            totalFiles: 120,
            percentage: 100,
            versionId: request.versionId,
            instanceRoot: request.instanceRoot,
            pid: 9420,
            lastExitCode: null,
            error: null,
          };
          pushLog(
            `[SculkDock] Simulated launch: ${request.versionId} [${request.flavor || 'installed_profile'}] (${request.ramAllocationMB || 4096} MB)`
          );
          if (request.quickPlayServer) {
            pushLog(`[SculkDock] Direct Co-Op QuickPlay -> ${request.quickPlayServer.host}:${request.quickPlayServer.port}`);
          }
          return emitState();
        },
        stop: async () => {
          simState = {
            ...simState,
            phase: 'idle',
            message: 'Game session stopped.',
            percentage: 0,
            pid: null,
          };
          pushLog('[SculkDock] Simulated game session stopped.');
          return emitState();
        },
        onProgressChange: (cb: (s: LauncherProgressState) => void) => {
          progressListeners.add(cb);
          return () => progressListeners.delete(cb);
        },
        onConsoleLog: (cb: (line: string) => void) => {
          logListeners.add(cb);
          return () => logListeners.delete(cb);
        },
      };
    })(),
    friends: (() => {
      let fState: FriendsState = {
        identity: {
          friendCode: 'Saksham#7A3F',
          displayName: 'Saksham',
          publicKeySpki: 'PREVIEW_ED25519_PUBKEY',
          sharePresence: true,
          relayUrl: '',
        },
        friends: [
          {
            friendCode: 'BuddyAarav#9F2A',
            displayName: 'BuddyAarav',
            status: 'hosting',
            liveAddress: 'aarav-coop.run.pinggy-free.link:31402',
            mcVersion: '1.21.4',
            loader: 'fabric',
            playersOnline: 2,
            playersMax: 8,
            latencyMs: 36,
            lastSeenAt: new Date().toISOString(),
            addedAt: new Date().toISOString(),
          },
        ],
        incomingRequests: [
          {
            friendCode: 'KiranMC#4C11',
            displayName: 'KiranMC',
            publicKeySpki: 'PREVIEW_KIRAN_PUBKEY',
            receivedAt: new Date().toISOString(),
          },
        ],
        outgoingRequests: [],
        blockedCodes: [],
        relayConnected: false,
        lastSyncAt: null,
        lastSyncError: null,
      };
      return {
        getState: async () => ({
          ...fState,
          identity: { ...fState.identity },
          friends: [...fState.friends],
          incomingRequests: [...fState.incomingRequests],
        }),
        updateProfile: async (updates: { displayName?: string; sharePresence?: boolean }) => {
          if (updates.displayName) {
            const clean = updates.displayName.trim().slice(0, 16) || 'Player';
            fState.identity.displayName = clean;
            fState.identity.friendCode = `${clean}#7A3F`;
          }
          if (typeof updates.sharePresence === 'boolean') {
            fState.identity.sharePresence = updates.sharePresence;
          }
          return { ...fState, identity: { ...fState.identity }, friends: [...fState.friends] };
        },
        configureRelay: async (relayUrl: string) => {
          fState.identity.relayUrl = relayUrl.trim();
          fState.relayConnected = Boolean(fState.identity.relayUrl);
          return { ...fState, identity: { ...fState.identity }, friends: [...fState.friends] };
        },
        exportMyCard: async (liveBundle?: {
          liveAddress?: string;
          syncCode?: string;
          mcVersion?: string;
          loader?: string;
        }) => {
          const payload = {
            v: 1,
            friendCode: fState.identity.friendCode,
            displayName: fState.identity.displayName,
            ...liveBundle,
          };
          const b64 = btoa(JSON.stringify(payload)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
          return `SD-FR1:${b64}`;
        },
        addFromInput: async (rawInput: string) => {
          const clean = String(rawInput || '').trim();
          const now = new Date().toISOString();
          fState.friends = [
            {
              friendCode: clean.includes('SD-FR1:') ? 'CardFriend#88B1' : 'SquadFriend#1234',
              displayName: clean.includes('SD-FR1:') ? 'CardFriend' : clean.split(':')[0].slice(0, 14) || 'SquadFriend',
              status: clean.includes(':') ? 'hosting' : 'online',
              liveAddress: clean.includes(':') && !clean.startsWith('SD-FR1:') ? clean : 'squad-demo.run.pinggy-free.link:32910',
              mcVersion: '1.21.4',
              loader: 'fabric',
              lastSeenAt: now,
              addedAt: now,
            },
            ...fState.friends,
          ];
          return {
            state: { ...fState, identity: { ...fState.identity }, friends: [...fState.friends] },
            mode: 'card' as const,
          };
        },
        sendRelayRequest: async (targetCode: string) => {
          fState.outgoingRequests = [...fState.outgoingRequests, targetCode];
          return { ...fState, outgoingRequests: [...fState.outgoingRequests] };
        },
        acceptRelayRequest: async (fromCode: string) => {
          const item = fState.incomingRequests.find((r) => r.friendCode === fromCode);
          if (item) {
            fState.friends = [
              {
                friendCode: item.friendCode,
                displayName: item.displayName,
                status: 'online',
                lastSeenAt: new Date().toISOString(),
                addedAt: new Date().toISOString(),
              },
              ...fState.friends,
            ];
            fState.incomingRequests = fState.incomingRequests.filter((r) => r.friendCode !== fromCode);
          }
          return {
            ...fState,
            friends: [...fState.friends],
            incomingRequests: [...fState.incomingRequests],
          };
        },
        removeFriend: async (friendCode: string) => {
          fState.friends = fState.friends.filter((f) => f.friendCode !== friendCode);
          return { ...fState, friends: [...fState.friends] };
        },
        pingFriend: async (friendCode: string) => {
          fState.friends = fState.friends.map((f) =>
            f.friendCode === friendCode
              ? { ...f, latencyMs: 32, playersOnline: 2, playersMax: 8, status: 'hosting' as const }
              : f
          );
          return { ...fState, friends: [...fState.friends] };
        },
        syncRelay: async (_hb?: FriendPresenceHeartbeat) => ({
          ...fState,
          friends: [...fState.friends],
          incomingRequests: [...fState.incomingRequests],
        }),
        diffModpack: async () => {
          throw new Error('Friends Mod Sync diff requires the SculkDock desktop app.');
        },
        syncModsFromCode: async () => {
          throw new Error('Friends Mod Sync requires the SculkDock desktop app.');
        },
      };
    })(),
    externalLauncher: (() => {
      let custom: DetectedExternalLauncher | null = null;
      return {
        detect: async (): Promise<DetectedExternalLauncher[]> => {
          const list: DetectedExternalLauncher[] = [
            {
              id: 'legacy-ll',
              name: 'Legacy Launcher (LL.exe)',
              exePath: 'C:\\Users\\User\\AppData\\Roaming\\.tlauncher\\legacy\\Minecraft\\LL.exe',
              source: 'legacy',
              exists: true,
            },
          ];
          if (custom) list.push(custom);
          return list;
        },
        pickExe: async (): Promise<DetectedExternalLauncher | null> => {
          throw new Error('Selecting external launcher .exe requires the SculkDock desktop app.');
        },
        launch: async (exePath: string) => ({
          launched: true,
          name: exePath.split('\\').pop() || 'Legacy Launcher',
        }),
      };
    })(),
    localServer: (() => {
      const listeners = new Set<(s: LocalServerState) => void>();
      let worlds: LocalServerWorldConfig[] = [];
      let simState: LocalServerState = {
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
      const emit = () => {
        const snap = { ...simState, logs: [...simState.logs] };
        listeners.forEach((cb) => cb(snap));
        return snap;
      };
      return {
        getVersions: async () => ['26.3', '1.21.5', '1.21.4', '1.21.1', '1.20.4', '1.20.1', '1.19.4'],
        listWorlds: async () => [...worlds],
        saveWorld: async (config: LocalServerWorldConfig) => {
          const id = config.id || `world-${Math.random().toString(36).slice(2, 8)}`;
          const saved: LocalServerWorldConfig = { ...config, id };
          const idx = worlds.findIndex((w) => w.id === id);
          if (idx >= 0) worlds[idx] = saved;
          else worlds = [saved, ...worlds];
          return saved;
        },
        deleteWorld: async (worldId: string) => {
          worlds = worlds.filter((w) => w.id !== worldId);
          return true;
        },
        pickDatapacks: async () => [],
        openWorldFolder: async () => true,
        getState: async () => ({ ...simState, logs: [...simState.logs] }),
        startWorld: async (config: LocalServerWorldConfig): Promise<LocalServerStartResult> => {
          if (!config.eulaAccepted) {
            throw new Error('Accept the Mojang EULA before starting the local server.');
          }
          simState = {
            status: 'online',
            activeWorldId: config.id || 'preview-world',
            activeWorldName: config.name,
            mcVersion: config.mcVersion,
            port: config.port,
            offlineMode: config.offlineMode,
            playersOnline: 0,
            maxPlayers: config.maxPlayers,
            startedAt: new Date().toISOString(),
            downloadProgress: 100,
            logs: [
              `[Preview] Simulated official Minecraft ${config.mcVersion} server on 127.0.0.1:${config.port}`,
              `[Preview] online-mode=${!config.offlineMode} | Done (1.2s)! For help, type "help"`,
            ],
            error: null,
          };
          return { serverState: emit(), tunnelState: null };
        },
        stopServer: async () => {
          simState = {
            ...simState,
            status: 'idle',
            activeWorldId: null,
            activeWorldName: null,
            startedAt: null,
            playersOnline: 0,
            error: null,
          };
          return emit();
        },
        sendCommand: async (cmd: string) => {
          if (simState.status !== 'online') return false;
          simState.logs = [...simState.logs.slice(-119), `> ${cmd}`, '[Preview] Command sent.'];
          emit();
          return true;
        },
        managePlayer: async (action: string, username: string) => {
          if (simState.status !== 'online') return false;
          simState.logs = [...simState.logs.slice(-119), `[Preview] ${action} -> ${username}`];
          emit();
          return true;
        },
        onStateChange: (cb: (state: LocalServerState) => void) => {
          listeners.add(cb);
          return () => listeners.delete(cb);
        },
      };
    })(),
    windowControls: {
      isElectron: false,
      minimize: async () => { },
      toggleMaximize: async () => false,
      close: async () => { },
      isMaximized: async () => false,
      onMaximizedChange: () => () => { },
    },
  };
}
