import React, { useState, useRef, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sliders, List, Grid, X, Copy } from 'lucide-react';
import {
  McChestIcon,
  McSearchIcon,
  McTrashIcon,
  McFolderIcon,
  McRefreshIcon,
  McSwordIcon,
  McCheckIcon,
  McPlusIcon,
  McEmeraldIcon,
} from './McIcons';
import {
  InstalledMod,
  MinecraftInstance,
  ModVersion,
  HealthScanReport,
  VaultProfileState,
  InstalledPackItem,
  ShaderConfigStatus,
  MigrationPlanPreview,
} from '../types';
import { formatBytes, sanitizeMcVersion } from '../utils/format';
import { PacksManagerView } from './PacksManagerView';
import { VaultProfilesPanel } from './VaultProfilesPanel';

export type LibrarySubSection = 'mods' | 'shaders' | 'resourcepacks' | 'profiles';

interface InstalledModsViewProps {
  installedMods: InstalledMod[];
  modsPath: string;
  onToggleMod: (mod: InstalledMod) => void;
  onBatchToggle?: (mods: InstalledMod[], targetEnabled: boolean) => Promise<void>;
  onEnableAllDisabled?: (mods: InstalledMod[]) => void;
  onUninstallMod: (mod: InstalledMod) => void;
  onBatchUninstall: (mods: InstalledMod[]) => void;
  onInspectMod?: (mod: InstalledMod) => void;
  onUpdateMod?: (mod: InstalledMod, latestVersion: ModVersion) => Promise<void>;
  onRefresh: () => void;
  onOpenFolder: () => void;
  isLoading: boolean;
  activeInstance?: MinecraftInstance | null;
  onNavigateToExplore?: (contentType?: 'mod' | 'shader' | 'resourcepack') => void;
  onOpenInstanceModal?: () => void;
  // Integrated Health, Profiles, Packs & Modpacks props
  healthReport?: HealthScanReport | null;
  isScanningHealth?: boolean;
  onOpenCrashDoctor?: () => void;
  onOpenModpackModal?: (initialTab: 'import' | 'export') => void;
  pendingUpdatePlan?: MigrationPlanPreview | null;
  onOpenUpdatesMigrator?: (mode: 'update' | 'migrate') => void;
  profileState?: VaultProfileState | null;
  isProfileBusy?: boolean;
  onCreateProfile?: (name: string, cloneActive: boolean) => Promise<void>;
  onSwitchProfile?: (profileId: string) => Promise<void>;
  onDeleteProfile?: (profileId: string) => Promise<void>;
  onCreateSnapshot?: (label: string) => Promise<void>;
  onRestoreSnapshot?: (snapshotId: string, label: string) => void;
  onDeleteSnapshot?: (snapshotId: string) => Promise<void>;
  onPruneSnapshots?: () => Promise<void>;
  installedShaders?: InstalledPackItem[];
  installedResourcePacks?: InstalledPackItem[];
  shaderStatus?: ShaderConfigStatus | null;
  onActivateShader?: (shaderFileName: string | null) => Promise<void>;
  onInstallShaderLoader?: () => Promise<void>;
  onReorderResourcePacks?: (orderedFilenames: string[]) => Promise<void>;
  onTogglePack?: (pack: InstalledPackItem) => Promise<void>;
  onDeletePack?: (pack: InstalledPackItem) => void;
}

export const InstalledModsView: React.FC<InstalledModsViewProps> = ({
  installedMods,
  modsPath,
  onToggleMod,
  onBatchToggle,
  onEnableAllDisabled,
  onUninstallMod,
  onBatchUninstall,
  onInspectMod,
  onUpdateMod,
  onRefresh,
  onOpenFolder,
  isLoading,
  activeInstance,
  onNavigateToExplore,
  onOpenInstanceModal,
  healthReport = null,
  isScanningHealth = false,
  onOpenCrashDoctor,
  onOpenModpackModal,
  pendingUpdatePlan = null,
  onOpenUpdatesMigrator,
  profileState = null,
  isProfileBusy = false,
  onCreateProfile,
  onSwitchProfile,
  onDeleteProfile,
  onCreateSnapshot,
  onRestoreSnapshot,
  onDeleteSnapshot,
  onPruneSnapshots,
  installedShaders = [],
  installedResourcePacks = [],
  shaderStatus = null,
  onActivateShader,
  onInstallShaderLoader,
  onReorderResourcePacks,
  onTogglePack,
  onDeletePack,
}) => {
  const [librarySection, setLibrarySection] = useState<LibrarySubSection>('mods');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<'all' | 'active' | 'disabled'>('all');
  const [sortBy, setSortBy] = useState<'name' | 'size' | 'date'>('name');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());
  const [isCheckingUpdates, setIsCheckingUpdates] = useState(false);
  const [updatesChecked, setUpdatesChecked] = useState(false);
  const [updatesByPath, setUpdatesByPath] = useState<Record<string, ModVersion>>({});
  const [updatingPath, setUpdatingPath] = useState<string | null>(null);
  const [copiedModlist, setCopiedModlist] = useState(false);

  const filterInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        filterInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const validPaths = new Set(installedMods.map((m) => m.filePath));
    setSelectedPaths((prev) => {
      const next = new Set<string>();
      for (const p of prev) {
        if (validPaths.has(p)) next.add(p);
      }
      return next.size === prev.size ? prev : next;
    });
  }, [installedMods]);

  // Sync background/auto-launch update plan into inline row update badges
  useEffect(() => {
    if (!pendingUpdatePlan) return;
    const found: Record<string, ModVersion> = {};
    for (const item of pendingUpdatePlan.items) {
      if (item.status === 'update_available' && item.targetVersion) {
        found[item.installedMod.filePath] = item.targetVersion;
      }
    }
    setUpdatesByPath(found);
    setUpdatesChecked(true);
  }, [pendingUpdatePlan]);

  const handleCheckUpdates = async () => {
    const modsWithIds = installedMods.filter((m) => Boolean(m.modId));
    if (modsWithIds.length === 0) {
      setUpdatesChecked(true);
      return;
    }

    setIsCheckingUpdates(true);
    const loader = activeInstance?.detectedLoader;
    const version = activeInstance?.detectedVersion
      ? sanitizeMcVersion(activeInstance.detectedVersion)
      : undefined;
    const found: Record<string, ModVersion> = {};

    try {
      await Promise.all(
        modsWithIds.map(async (mod) => {
          try {
            const versions = await window.api.modrinth.getVersions(
              mod.modId!,
              loader && loader !== 'all' ? [loader] : undefined,
              version ? [version] : undefined
            );
            if (versions.length > 0 && mod.version && versions[0].version_number !== mod.version) {
              found[mod.filePath] = versions[0];
            }
          } catch {
            // Skip individual version lookup failure
          }
        })
      );
      setUpdatesByPath(found);
      setUpdatesChecked(true);
    } finally {
      setIsCheckingUpdates(false);
    }
  };

  const handleTriggerUpdate = async (mod: InstalledMod, latest: ModVersion) => {
    if (!onUpdateMod) return;
    setUpdatingPath(mod.filePath);
    try {
      await onUpdateMod(mod, latest);
      setUpdatesByPath((prev) => {
        const next = { ...prev };
        delete next[mod.filePath];
        return next;
      });
    } finally {
      setUpdatingPath(null);
    }
  };

  // Detect duplicate active mods & wrong Minecraft version JARs (e.g. Iris 1.7.6+mc1.20.1 alongside Iris 1.12.3+mc26.3!)
  const targetMcVersion = activeInstance?.detectedVersion
    ? sanitizeMcVersion(activeInstance.detectedVersion)
    : '';

  const getModKey = (mod: InstalledMod): string => {
    if (mod.modId && mod.modId.trim()) return mod.modId.trim().toLowerCase();
    const skip = new Set(['fabric', 'forge', 'neoforge', 'quilt', 'mc', 'client', 'universal', 'release']);
    const stem = mod.fileName.toLowerCase().replace(/\.disabled$/, '').replace(/\.jar$/, '');
    const parts: string[] = [];
    for (const seg of stem.split(/[-_+]/)) {
      if (!seg) continue;
      if (/^\d/.test(seg) || /^v\d/.test(seg) || /^mc\d/.test(seg)) break;
      if (skip.has(seg)) continue;
      parts.push(seg);
    }
    return parts.join('-') || stem;
  };

  const getEmbeddedMcVersion = (mod: InstalledMod): string | null => {
    if (mod.mcVersion) return mod.mcVersion;
    const m = mod.fileName.toLowerCase().match(/(?:^|[+_-])mc(\d+\.\d+(?:\.\d+)?)/);
    return m ? m[1] : null;
  };

  const { duplicatePaths, wrongMcPaths, autoDisableCandidates } = useMemo(() => {
    const groups = new Map<string, InstalledMod[]>();
    const wrong = new Set<string>();
    for (const m of installedMods) {
      if (m.enabled === false) continue;
      const emb = getEmbeddedMcVersion(m);
      if (targetMcVersion && targetMcVersion !== 'all' && emb && emb !== targetMcVersion) {
        wrong.add(m.filePath);
      }
      const key = getModKey(m);
      if (key.length >= 2) {
        const list = groups.get(key) || [];
        list.push(m);
        groups.set(key, list);
      }
    }
    const dups = new Set<string>();
    const toDisable: InstalledMod[] = [];
    for (const list of groups.values()) {
      if (list.length > 1) {
        for (const m of list) dups.add(m.filePath);
        // Prefer keeping the mod matching targetMcVersion (or the largest/newest filename); disable the rest
        const sorted = [...list].sort((a, b) => {
          const aMatch = getEmbeddedMcVersion(a) === targetMcVersion ? 1 : 0;
          const bMatch = getEmbeddedMcVersion(b) === targetMcVersion ? 1 : 0;
          if (aMatch !== bMatch) return bMatch - aMatch;
          return b.fileName.localeCompare(a.fileName, undefined, { numeric: true });
        });
        toDisable.push(...sorted.slice(1));
      }
    }
    // Also include standalone wrong-MC mods in 1-click Auto-Fix? Keep duplicate cleanup focused & clear!
    return { duplicatePaths: dups, wrongMcPaths: wrong, autoDisableCandidates: toDisable };
  }, [installedMods, targetMcVersion]);

  const handleCopyModlist = async () => {
    const summary = installedMods
      .map(
        (m) =>
          `${m.name || m.fileName} (${m.version || 'local'}) [${
            m.enabled !== false ? 'ENABLED' : 'DISABLED'
          }]`
      )
      .join('\n');
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(summary || 'No mods installed.');
        setCopiedModlist(true);
        setTimeout(() => setCopiedModlist(false), 1800);
      }
    } catch {
      // Clipboard blocked
    }
  };

  const filteredMods = installedMods
    .filter((mod) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        mod.name.toLowerCase().includes(q) || mod.fileName.toLowerCase().includes(q);

      if (filterTab === 'active') return matchesSearch && mod.enabled !== false;
      if (filterTab === 'disabled') return matchesSearch && mod.enabled === false;
      return matchesSearch;
    })
    .sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'size') return b.fileSize - a.fileSize;
      if (sortBy === 'date')
        return new Date(b.dateModified).getTime() - new Date(a.dateModified).getTime();
      return 0;
    });

  const totalInstalled = installedMods.length;
  const totalEnabled = installedMods.filter((m) => m.enabled !== false).length;
  const totalDisabled = totalInstalled - totalEnabled;
  const totalSizeBytes = installedMods.reduce((acc, m) => acc + (m.fileSize || 0), 0);
  const totalSizeFormatted = formatBytes(totalSizeBytes);
  const updatesCount = Object.keys(updatesByPath).length;

  const toggleSelectAll = () => {
    if (selectedPaths.size === filteredMods.length && filteredMods.length > 0) {
      setSelectedPaths(new Set());
    } else {
      setSelectedPaths(new Set(filteredMods.map((m) => m.filePath)));
    }
  };

  const toggleSelectItem = (filePath: string) => {
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(filePath)) {
        next.delete(filePath);
      } else {
        next.add(filePath);
      }
      return next;
    });
  };

  const selectedModsList = installedMods.filter((m) => selectedPaths.has(m.filePath));

  const handleBatchDelete = () => {
    if (selectedModsList.length > 0) {
      onBatchUninstall(selectedModsList);
      setSelectedPaths(new Set());
    }
  };

  const handleBatchSetEnabled = async (targetEnabled: boolean) => {
    if (selectedModsList.length === 0) return;
    if (onBatchToggle) {
      await onBatchToggle(selectedModsList, targetEnabled);
    } else {
      selectedModsList
        .filter((m) => (m.enabled !== false) !== targetEnabled)
        .forEach((m) => onToggleMod(m));
    }
    setSelectedPaths(new Set());
  };

  const handleEnableAll = () => {
    const disabledMods = installedMods.filter((mod) => mod.enabled === false);
    if (disabledMods.length === 0) return;
    if (onEnableAllDisabled) {
      onEnableAllDisabled(disabledMods);
    } else {
      disabledMods.forEach((mod) => onToggleMod(mod));
    }
  };

  const activePercent = totalInstalled > 0 ? Math.round((totalEnabled / totalInstalled) * 100) : 0;

  return (
    <div className="flex flex-col w-full max-w-7xl mx-auto select-none space-y-5 pb-4">
      {/* Zone 1: Minecraft Chest Library Header */}
      <section className="mc-panel p-4 sm:p-6 grid grid-cols-1 xl:grid-cols-12 gap-5 xl:gap-6 items-end">
        <div className="xl:col-span-7 space-y-2.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-[#193b14] text-[#55ff55] border border-[#3d7a31]">
              <McChestIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>My Mods &amp; Backups</span>
            </span>
            <span className="px-2 py-0.5 bg-black/55 text-[#ffffa0] border border-black">
              MC {sanitizeMcVersion(activeInstance?.detectedVersion)} ·{' '}
              {activeInstance?.detectedLoader ? activeInstance.detectedLoader.toUpperCase() : 'FABRIC'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-xl sm:text-2xl font-bold mc-panel-text tracking-[-0.02em]">
              {activeInstance?.name || 'Minecraft Instance'}
            </h2>
            {onOpenInstanceModal && (
              <button
                type="button"
                onClick={onOpenInstanceModal}
                className="mc-btn inline-flex items-center gap-1 px-2.5 py-1 text-[11px]"
              >
                <Sliders className="w-3 h-3" aria-hidden="true" />
                <span>Change Setup</span>
              </button>
            )}
            <button
              type="button"
              onClick={onRefresh}
              className="mc-btn inline-flex items-center gap-1 px-2.5 py-1 text-[11px]"
            >
              <McRefreshIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Rescan</span>
            </button>
          </div>

          <p className="text-sm font-mono mc-panel-muted truncate max-w-2xl" title={modsPath}>
            {modsPath}
          </p>
        </div>

        {/* Inventory Slot KPI Counters + XP Bar */}
        <div className="xl:col-span-5 space-y-3 tabular-nums min-w-0">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="mc-slot p-2 text-center">
              <span className="text-[10px] font-mono text-slate-300 block">Total</span>
              <span className="text-lg font-bold font-mono text-white leading-none">{totalInstalled}</span>
            </div>
            <div className="mc-slot p-2 text-center">
              <span className="text-[10px] font-mono text-slate-300 block">Active</span>
              <span className="text-lg font-bold font-mono text-[#55ff55] leading-none">{totalEnabled}</span>
            </div>
            <div className="mc-slot p-2 text-center">
              <span className="text-[10px] font-mono text-slate-300 block">Off</span>
              <span className="text-lg font-bold font-mono text-slate-300 leading-none">{totalDisabled}</span>
            </div>
            <div className="mc-slot p-2 text-center">
              <span className="text-[10px] font-mono text-slate-300 block">Size</span>
              <span className="text-xs font-bold font-mono text-[#ffffa0] leading-none">{totalSizeFormatted}</span>
            </div>
          </div>

          <div className="mc-xp-bar" title={`${activePercent}% active mods`}>
            <div className="mc-xp-fill" style={{ width: `${activePercent}%` }} />
            <div className="mc-xp-notches" />
          </div>
        </div>
      </section>

      {/* Sub-Section Switcher + Health & Modpack Actions Bar */}
      <div className="mc-panel p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'mods', label: `Mods (${totalInstalled})` },
              { id: 'shaders', label: `Shaders (${installedShaders.length})` },
              { id: 'resourcepacks', label: `Resource Packs (${installedResourcePacks.length})` },
              { id: 'profiles', label: `Setups & Backups (${profileState?.profiles.length || 1})` },
            ] as { id: LibrarySubSection; label: string }[]
          ).map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => setLibrarySection(sec.id)}
              className={`px-3 py-1.5 text-xs ${
                librarySection === sec.id ? 'mc-btn-green' : 'mc-btn'
              }`}
            >
              {sec.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenCrashDoctor && (() => {
            const totalIssues =
              (healthReport?.issues.length || 0) + (healthReport?.crashFindings.length || 0);
            return (
              <button
                type="button"
                onClick={onOpenCrashDoctor}
                className={`${totalIssues > 0 ? 'mc-btn-danger' : 'mc-btn'} px-3 py-1.5 text-xs flex items-center gap-1.5`}
              >
                <McSwordIcon className="w-3.5 h-3.5" />
                <span>
                  {isScanningHealth
                    ? 'Checking...'
                    : totalIssues > 0
                    ? `Fix Problems (${totalIssues})`
                    : healthReport
                    ? 'Health: OK'
                    : 'Check Health'}
                </span>
              </button>
            );
          })()}

          {onOpenModpackModal && (
            <button
              type="button"
              onClick={() => onOpenModpackModal('import')}
              className="mc-btn px-3 py-1.5 text-xs flex items-center gap-1.5"
            >
              <McChestIcon className="w-3.5 h-3.5" />
              <span>Modpacks</span>
            </button>
          )}
        </div>
      </div>

      {/* Conditional Library Sections */}
      {librarySection === 'shaders' && onTogglePack && onDeletePack ? (
        <div className="mc-panel p-4 sm:p-5">
          <PacksManagerView
            mode="shader"
            packs={installedShaders}
            shaderStatus={shaderStatus}
            onActivateShader={onActivateShader}
            onInstallShaderLoader={onInstallShaderLoader}
            onTogglePack={onTogglePack}
            onDeletePack={onDeletePack}
            onBrowsePacks={() => onNavigateToExplore?.('shader')}
            onOpenFolder={onOpenFolder}
          />
        </div>
      ) : librarySection === 'resourcepacks' && onTogglePack && onDeletePack ? (
        <div className="mc-panel p-4 sm:p-5">
          <PacksManagerView
            mode="resourcepack"
            packs={installedResourcePacks}
            onReorderResourcePacks={onReorderResourcePacks}
            onTogglePack={onTogglePack}
            onDeletePack={onDeletePack}
            onBrowsePacks={() => onNavigateToExplore?.('resourcepack')}
            onOpenFolder={onOpenFolder}
          />
        </div>
      ) : librarySection === 'profiles' &&
        onCreateProfile &&
        onSwitchProfile &&
        onDeleteProfile &&
        onCreateSnapshot &&
        onRestoreSnapshot &&
        onDeleteSnapshot &&
        onPruneSnapshots ? (
        <div className="mc-panel p-4 sm:p-5">
          <VaultProfilesPanel
            profileState={profileState}
            instanceRoot={activeInstance?.rootPath}
            activeLoader={activeInstance?.detectedLoader || 'fabric'}
            activeVersion={sanitizeMcVersion(activeInstance?.detectedVersion)}
            isBusy={isProfileBusy}
            onCreateProfile={onCreateProfile}
            onSwitchProfile={onSwitchProfile}
            onDeleteProfile={onDeleteProfile}
            onCreateSnapshot={onCreateSnapshot}
            onRestoreSnapshot={onRestoreSnapshot}
            onDeleteSnapshot={onDeleteSnapshot}
            onPruneSnapshots={onPruneSnapshots}
          />
        </div>
      ) : (
      /* Main Chest Panel Wrapping Toolbar & Mod Well */
      <div className="mc-panel p-4 sm:p-5 space-y-4">
        {/* Duplicate / Wrong MC Version Alert Banner */}
        {(autoDisableCandidates.length > 0 || wrongMcPaths.size > 0) && (
          <div className="mc-slot border-2 border-[#ef4444]/80 bg-[#2d1212] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 text-xs font-mono text-[#fecaca]">
              <strong className="text-[#fca5a5]">Heads Up — Possible Crash Risk:</strong>{' '}
              {autoDisableCandidates.length > 0 && (
                <span>
                  {autoDisableCandidates.length === 1
                    ? 'Two copies of the same mod are turned on. Keep one to prevent problems'
                    : `${autoDisableCandidates.length} duplicate mods are turned on. Keep one copy of each to prevent problems`}
                </span>
              )}
              {autoDisableCandidates.length > 0 && wrongMcPaths.size > 0 && ' · '}
              {wrongMcPaths.size > 0 && (
                <span>
                  {wrongMcPaths.size} mod{wrongMcPaths.size === 1 ? ' was' : 's were'} made for a different Minecraft version (you&apos;re using {targetMcVersion})
                </span>
              )}
              .
            </div>
            {autoDisableCandidates.length > 0 && (
              <button
                type="button"
                onClick={async () => {
                  if (onBatchToggle) {
                    await onBatchToggle(autoDisableCandidates, false);
                  } else {
                    for (const d of autoDisableCandidates) onToggleMod(d);
                  }
                }}
                className="mc-btn-green px-3 py-1.5 text-[11px] font-bold shrink-0"
              >
                Auto-Fix Duplicates ({autoDisableCandidates.length})
              </button>
            )}
          </div>
        )}

        {/* Unified Filter & Action Toolbar */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 border-b-2 border-black/35 pb-4">
          <div className="flex flex-wrap items-center gap-2">
            {/* Status Filter Tabs */}
            <div className="flex items-center gap-1.5 text-xs">
              {(
                [
                  { id: 'all', label: `All (${totalInstalled})` },
                  { id: 'active', label: `Active (${totalEnabled})` },
                  { id: 'disabled', label: `Disabled (${totalDisabled})` },
                ] as const
              ).map((tab) => {
                const isSelected = filterTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterTab(tab.id)}
                    className={`px-3 py-1.5 text-xs tabular-nums ${
                      isSelected ? 'mc-btn-green' : 'mc-btn'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* View Mode Toggle */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="List view"
                onClick={() => setViewMode('list')}
                className={`px-2.5 py-1.5 text-xs font-mono flex items-center space-x-1 ${
                  viewMode === 'list' ? 'mc-btn-green' : 'mc-btn'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>List</span>
              </button>
              <button
                type="button"
                aria-label="Grid view"
                onClick={() => setViewMode('grid')}
                className={`px-2.5 py-1.5 text-xs font-mono flex items-center space-x-1 ${
                  viewMode === 'grid' ? 'mc-btn-green' : 'mc-btn'
                }`}
              >
                <Grid className="w-3.5 h-3.5" />
                <span>Grid</span>
              </button>
            </div>

            {totalDisabled > 0 && (
              <button
                type="button"
                onClick={handleEnableAll}
                className="mc-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
              >
                <McCheckIcon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Enable All ({totalDisabled})</span>
              </button>
            )}
          </div>

          {/* Search, Updates, Copy, Folder, Add */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-initial min-w-0 sm:min-w-[180px] flex items-center mc-slot px-2.5 py-1">
              <McSearchIcon className="w-3.5 h-3.5 mr-2 shrink-0" aria-hidden="true" />
              <input
                ref={filterInputRef}
                type="text"
                aria-label="Filter installed mods"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter mods..."
                className="bg-transparent text-white font-mono text-sm w-full focus:outline-none placeholder-slate-400"
              />
              {searchQuery ? (
                <button
                  type="button"
                  aria-label="Clear filter"
                  onClick={() => setSearchQuery('')}
                  className="text-slate-300 hover:text-white ml-1"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : (
                <kbd className="text-[10px] text-[#ffffa0] bg-black/70 px-1.5 py-0.5 font-mono border border-obsidian-800">
                  /
                </kbd>
              )}
            </div>

            <select
              aria-label="Sort installed mods"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'name' | 'size' | 'date')}
              className="mc-slot text-white text-xs font-mono px-2.5 py-1.5 cursor-pointer"
            >
              <option value="name">Sort: Name</option>
              <option value="size">Sort: Size</option>
              <option value="date">Sort: Updated</option>
            </select>

            <button
              type="button"
              onClick={handleCheckUpdates}
              disabled={isCheckingUpdates || installedMods.length === 0}
              className="mc-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs disabled:opacity-50"
            >
              <McRefreshIcon className={`w-3.5 h-3.5 ${isCheckingUpdates ? 'animate-spin' : ''}`} />
              <span>
                {isCheckingUpdates
                  ? 'Checking...'
                  : updatesChecked
                  ? updatesCount > 0
                    ? `${updatesCount} Update${updatesCount === 1 ? '' : 's'}`
                    : 'Up to date'
                  : 'Check Updates'}
              </span>
            </button>

            {onOpenUpdatesMigrator && (
              <button
                type="button"
                onClick={() => onOpenUpdatesMigrator(updatesCount > 0 ? 'update' : 'migrate')}
                disabled={installedMods.length === 0}
                className={`${
                  updatesCount > 0 ? 'mc-btn-green' : 'mc-btn'
                } inline-flex items-center gap-1.5 px-3 py-1.5 text-xs disabled:opacity-50`}
                title="Bulk update mods safely or migrate instance to a newer Minecraft version"
              >
                <McEmeraldIcon className="w-3.5 h-3.5" />
                <span>
                  {updatesCount > 0 ? `Update All (${updatesCount})` : 'Migrate MC'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleCopyModlist}
              disabled={installedMods.length === 0}
              className="mc-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs disabled:opacity-50"
              title="Copy formatted mod list to clipboard"
            >
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{copiedModlist ? 'Copied!' : 'Copy List'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenFolder}
              className="mc-btn flex items-center space-x-1.5 px-3 py-1.5 text-xs"
              title={modsPath}
            >
              <McFolderIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Folder</span>
            </button>

            {onNavigateToExplore && (
              <button
                type="button"
                onClick={() => onNavigateToExplore('mod')}
                className="mc-btn-green flex items-center space-x-1.5 px-3.5 py-1.5 text-xs"
              >
                <McPlusIcon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Mod</span>
              </button>
            )}
          </div>
        </div>

        {/* Main Recessed Chest Well */}
        {isLoading ? (
          <div className="mc-well p-3 space-y-2.5">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-16 mc-slot shimmer-mask" />
            ))}
          </div>
        ) : filteredMods.length === 0 ? (
          <div className="mc-well py-14 px-6 text-center text-slate-300 text-xs space-y-3">
            <McSwordIcon className="w-10 h-10 mx-auto opacity-75" aria-hidden="true" />
            {totalInstalled === 0 ? (
              <>
                <p className="font-bold text-white text-base">
                  No mods installed yet.
                </p>
                <p className="text-slate-300 font-mono text-sm max-w-md mx-auto leading-relaxed">
                  Add your first mod to customize Minecraft. Required mods are installed automatically.
                </p>
                {onNavigateToExplore && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => onNavigateToExplore('mod')}
                      className="mc-btn-green inline-flex items-center space-x-1.5 px-4 py-2 text-xs"
                    >
                      <McPlusIcon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Browse Mods</span>
                    </button>
                  </div>
                )}
              </>
            ) : (
              <>
                <p className="font-bold text-white text-base">
                  No installed mods match your filter.
                </p>
                <p className="text-slate-300 font-mono text-sm max-w-md mx-auto">
                  Try clearing your search query or resetting status filters to see all {totalInstalled} mods.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setFilterTab('all');
                    }}
                    className="mc-btn inline-flex items-center space-x-1.5 px-4 py-2 text-xs"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Clear Filters</span>
                  </button>
                </div>
              </>
            )}
          </div>
        ) : viewMode === 'list' ? (
          <div className="mc-well overflow-x-auto p-2.5">
            <div className="min-w-[700px] space-y-1.5">
              <div className="grid grid-cols-12 items-center px-3 py-2 text-slate-300 text-xs font-mono border-b border-obsidian-800">
                <div className="col-span-2 flex items-center space-x-2">
                  <input
                    type="checkbox"
                    aria-label="Select all filtered mods"
                    checked={filteredMods.length > 0 && selectedPaths.size === filteredMods.length}
                    onChange={toggleSelectAll}
                    className="bg-black border-obsidian-700 cursor-pointer w-3.5 h-3.5 accent-[#55ff55]"
                  />
                  <span>State</span>
                </div>
                <div className="col-span-5">Mod &amp; Archive</div>
                <div className="col-span-2">Version</div>
                <div className="col-span-2 text-right">Size</div>
                <div className="col-span-1 text-right">Action</div>
              </div>

              <div className="space-y-1.5">
                {filteredMods.map((mod) => {
                  const isSelected = selectedPaths.has(mod.filePath);
                  const isEnabled = mod.enabled !== false;
                  const loaderBadge = mod.loader
                    ? mod.loader.toUpperCase()
                    : (activeInstance?.detectedLoader || 'JAR').toUpperCase();
                  const latestVer = updatesByPath[mod.filePath];
                  const isUpdatingThis = updatingPath === mod.filePath;
                  const isDuplicate = isEnabled && duplicatePaths.has(mod.filePath);
                  const isAutoFixTarget = isEnabled && autoDisableCandidates.some((c) => c.filePath === mod.filePath);
                  const embMc = getEmbeddedMcVersion(mod);
                  const isWrongMc = isEnabled && wrongMcPaths.has(mod.filePath);

                  return (
                    <div
                      key={mod.filePath}
                      className={`mc-slot grid grid-cols-12 items-center px-3 py-2.5 transition-all ${
                        isSelected ? 'ring-2 ring-[#55ff55]' : 'hover:ring-1 hover:ring-[#ffffa0]/70'
                      }`}
                    >
                      <div className="col-span-2 flex items-center space-x-2.5">
                        <input
                          type="checkbox"
                          aria-label={`Select ${mod.name}`}
                          checked={isSelected}
                          onChange={() => toggleSelectItem(mod.filePath)}
                          className="bg-black border-obsidian-700 cursor-pointer w-3.5 h-3.5 accent-[#55ff55]"
                        />
                        <button
                          type="button"
                          onClick={() => onToggleMod(mod)}
                          aria-label={`${isEnabled ? 'Disable' : 'Enable'} ${mod.name}`}
                          className={`px-2 py-0.5 text-[10px] font-mono ${
                            isEnabled ? 'mc-btn-green' : 'mc-btn text-slate-300'
                          }`}
                        >
                          {isEnabled ? 'ON' : 'OFF'}
                        </button>
                      </div>

                      <div className="col-span-5 flex items-center space-x-3 min-w-0 pr-4">
                        <button
                          type="button"
                          onClick={() => onInspectMod && onInspectMod(mod)}
                          className="w-9 h-9 bg-black/70 border border-obsidian-750 flex-shrink-0 flex items-center justify-center overflow-hidden hover:border-[#ffffa0]"
                          title={mod.modId ? 'Inspect on Modrinth' : 'Local archive'}
                        >
                          <McEmeraldIcon className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <div className="min-w-0">
                          <div className="flex items-center space-x-2">
                            <button
                              type="button"
                              onClick={() => onInspectMod && onInspectMod(mod)}
                              className={`text-xs font-bold truncate text-left hover:text-[#ffffa0] ${
                                isEnabled ? 'text-white' : 'text-slate-400 line-through'
                              }`}
                            >
                              {mod.name}
                            </button>
                            <span className="px-1.5 py-0.5 bg-black/70 text-[10px] font-mono text-[#55ff55] border border-obsidian-800 shrink-0">
                              {loaderBadge}
                            </span>
                            {isDuplicate && (
                              <span className="px-1.5 py-0.5 bg-[#451313] text-[10px] font-mono text-[#ff7b7b] border border-[#8b2828] shrink-0">
                                DUPLICATE
                              </span>
                            )}
                            {isWrongMc && embMc && (
                              <span className="px-1.5 py-0.5 bg-[#3b2910] text-[10px] font-mono text-[#fde68a] border border-[#a16207] shrink-0">
                                MC {embMc} ≠ {targetMcVersion}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-400 font-mono truncate">
                            {mod.fileName}
                          </p>
                        </div>
                      </div>

                      <div className="col-span-2 font-mono text-xs text-slate-200 min-w-0">
                        <span className="truncate block">{mod.version || 'Local'}</span>
                        {isAutoFixTarget ? (
                          <button
                            type="button"
                            onClick={() => onToggleMod(mod)}
                            className="mc-btn-danger px-1.5 py-0.5 text-[10px] mt-0.5 inline-flex items-center gap-1"
                            title="A matching newer version is already active in mods/"
                          >
                            <span>Disable Duplicate</span>
                          </button>
                        ) : latestVer && !isWrongMc ? (
                          <button
                            type="button"
                            disabled={isUpdatingThis}
                            onClick={() => handleTriggerUpdate(mod, latestVer)}
                            className="mc-btn-green px-1.5 py-0.5 text-[10px] mt-0.5 inline-flex items-center gap-1"
                          >
                            <span>
                              {isUpdatingThis ? 'Updating...' : `Update ${latestVer.version_number}`}
                            </span>
                          </button>
                        ) : (
                          <span
                            className={`block text-[11px] ${
                              isWrongMc
                                ? 'text-[#fde68a]'
                                : isEnabled
                                ? 'text-[#55ff55]'
                                : 'text-slate-400'
                            }`}
                          >
                            {isWrongMc ? 'Wrong MC Version' : isEnabled ? 'Active' : 'Disabled'}
                          </span>
                        )}
                      </div>

                      <div className="col-span-2 text-right font-mono text-xs text-slate-300 tabular-nums">
                        {formatBytes(mod.fileSize)}
                      </div>

                      <div className="col-span-1 flex items-center justify-end">
                        <button
                          type="button"
                          aria-label={`Delete ${mod.name}`}
                          onClick={() => onUninstallMod(mod)}
                          className="mc-btn-danger p-1.5"
                          title="Delete mod"
                        >
                          <McTrashIcon className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="mc-well p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredMods.map((mod) => {
              const isEnabled = mod.enabled !== false;
              const isSelected = selectedPaths.has(mod.filePath);
              const latestVer = updatesByPath[mod.filePath];
              const isUpdatingThis = updatingPath === mod.filePath;

              return (
                <div
                  key={mod.filePath}
                  className={`mc-slot p-4 flex flex-col justify-between space-y-3 transition-all ${
                    isSelected ? 'ring-2 ring-[#55ff55]' : 'hover:ring-1 hover:ring-[#ffffa0]/70'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center space-x-2.5 min-w-0">
                      <input
                        type="checkbox"
                        aria-label={`Select ${mod.name}`}
                        checked={isSelected}
                        onChange={() => toggleSelectItem(mod.filePath)}
                        className="bg-black border-obsidian-700 cursor-pointer w-3.5 h-3.5 accent-[#55ff55] shrink-0"
                      />
                      <button
                        type="button"
                        onClick={() => onInspectMod && onInspectMod(mod)}
                        className="w-9 h-9 bg-black/70 border border-obsidian-750 flex items-center justify-center shrink-0 overflow-hidden"
                      >
                        <McEmeraldIcon className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onInspectMod && onInspectMod(mod)}
                          className={`text-xs font-bold truncate block text-left hover:text-[#ffffa0] ${
                            isEnabled ? 'text-white' : 'text-slate-400 line-through'
                          }`}
                        >
                          {mod.name}
                        </button>
                        <p className="text-xs text-slate-400 font-mono truncate">
                          {mod.fileName}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleMod(mod)}
                      aria-label={`${isEnabled ? 'Disable' : 'Enable'} ${mod.name}`}
                      className={`px-2 py-0.5 text-[10px] font-mono shrink-0 ${
                        isEnabled ? 'mc-btn-green' : 'mc-btn'
                      }`}
                    >
                      {isEnabled ? 'ON' : 'OFF'}
                    </button>
                  </div>

                  {isEnabled && autoDisableCandidates.some((c) => c.filePath === mod.filePath) ? (
                    <button
                      type="button"
                      onClick={() => onToggleMod(mod)}
                      className="mc-btn-danger w-full py-1 text-[10px] font-mono"
                    >
                      Disable Duplicate
                    </button>
                  ) : latestVer && !(isEnabled && wrongMcPaths.has(mod.filePath)) ? (
                    <button
                      type="button"
                      disabled={isUpdatingThis}
                      onClick={() => handleTriggerUpdate(mod, latestVer)}
                      className="mc-btn-green w-full py-1 text-[10px] font-mono"
                    >
                      {isUpdatingThis ? 'Updating...' : `Update to ${latestVer.version_number}`}
                    </button>
                  ) : null}

                  <div className="flex items-center justify-between text-xs font-mono text-slate-300 pt-2 border-t border-obsidian-800 tabular-nums">
                    <span>{formatBytes(mod.fileSize)}</span>
                    <button
                      type="button"
                      aria-label={`Uninstall ${mod.name}`}
                      onClick={() => onUninstallMod(mod)}
                      className="mc-btn-danger p-1.5"
                      title="Uninstall"
                    >
                      <McTrashIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      )}

      {/* Floating 9-Slot Minecraft Hotbar Batch Dock */}
      <AnimatePresence>
        {selectedPaths.size > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-40 mc-panel px-4 py-2.5 flex flex-wrap items-center gap-2.5 text-xs"
          >
            <span className="mc-slot px-2.5 py-1 font-mono text-[#ffffa0] font-bold tabular-nums">
              {selectedPaths.size} Slot{selectedPaths.size === 1 ? '' : 's'}
            </span>

            <button
              type="button"
              onClick={() => handleBatchSetEnabled(true)}
              className="mc-btn-green px-3 py-1.5 text-xs flex items-center gap-1.5"
            >
              <McCheckIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Enable</span>
            </button>

            <button
              type="button"
              onClick={() => handleBatchSetEnabled(false)}
              className="mc-btn px-3 py-1.5 text-xs"
            >
              Disable
            </button>

            <button
              type="button"
              onClick={handleBatchDelete}
              className="mc-btn-danger inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <McTrashIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Delete</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedPaths(new Set())}
              className="mc-btn px-2.5 py-1.5 text-xs"
            >
              Clear
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
