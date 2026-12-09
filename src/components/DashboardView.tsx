import React, { useState, useRef } from 'react';
import { ArrowRight, BookOpen, ChevronRight, ExternalLink, FolderSearch } from 'lucide-react';
import {
  McChestIcon,
  McCompassIcon,
  McAnvilIcon,
  McRedstoneIcon,
  McEmeraldIcon,
  McFolderIcon,
  McHeartIcon,
  McClockIcon,
  McCheckIcon,
  McPlusIcon,
  McSwordIcon,
} from './McIcons';
import {
  MinecraftInstance,
  ModSearchResult,
  InstalledMod,
  DownloadItem,
  HealthScanReport,
  DetectedExternalLauncher,
} from '../types';
import { formatBytes, formatNumber, sanitizeMcVersion } from '../utils/format';
import { SpotlightPanel } from './ui/SpotlightPanel';
import { NumberTicker } from './ui/NumberTicker';
import { AnimatedBeam } from './ui/AnimatedBeam';

interface DashboardViewProps {
  activeInstance: MinecraftInstance | null;
  installedMods: InstalledMod[];
  recommendedMods: ModSearchResult[];
  downloadItems: Map<string, DownloadItem>;
  ramAllocationMB?: number;
  healthReport?: HealthScanReport | null;
  isScanningHealth?: boolean;
  activeProfileName?: string;
  onOpenCrashDoctor?: () => void;
  pendingUpdatesCount?: number;
  onOpenUpdatesModal?: (mode?: 'update' | 'migrate') => void;
  onSelectMod: (mod: ModSearchResult) => void;
  onInstallMod: (mod: ModSearchResult) => void;
  onEquipFpsStarter?: () => void;
  isInstallingStarter?: boolean;
  onChangeRam?: (ramMB: number) => void;
  onOpenInstanceModal: () => void;
  externalLaunchers?: DetectedExternalLauncher[];
  onLaunchExternalLauncher?: (exePath: string) => Promise<void>;
  onPickExternalLauncher?: () => Promise<void>;
  onOpenSettings: () => void;
  onOpenTutorial?: () => void;
  onNavigateToInstalled: () => void;
  onNavigateToExplore: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  activeInstance,
  installedMods,
  recommendedMods,
  downloadItems,
  ramAllocationMB = 8192,
  healthReport = null,
  isScanningHealth = false,
  activeProfileName = 'Default Instance',
  onOpenCrashDoctor,
  pendingUpdatesCount = 0,
  onOpenUpdatesModal,
  onSelectMod,
  onInstallMod,
  onEquipFpsStarter,
  isInstallingStarter = false,
  onChangeRam,
  onOpenInstanceModal,
  externalLaunchers = [],
  onLaunchExternalLauncher,
  onPickExternalLauncher,
  onOpenSettings,
  onOpenTutorial,
  onNavigateToInstalled,
  onNavigateToExplore,
}) => {
  const [failedImages, setFailedImages] = useState<Set<string>>(new Set());
  const beamContainerRef = useRef<HTMLDivElement>(null);
  const node0Ref = useRef<HTMLDivElement>(null);
  const node1Ref = useRef<HTMLDivElement>(null);
  const node2Ref = useRef<HTMLDivElement>(null);
  const node3Ref = useRef<HTMLDivElement>(null);
  const nodeRefs = [node0Ref, node1Ref, node2Ref, node3Ref];

  const totalInstalled = installedMods.length;
  const enabledMods = installedMods.filter((m) => m.enabled !== false).length;
  const totalBytes = installedMods.reduce((acc, m) => acc + (m.fileSize || 0), 0);
  const activeVersion = sanitizeMcVersion(activeInstance?.detectedVersion, '1.20.1');
  const activeLoader = activeInstance?.detectedLoader
    ? activeInstance.detectedLoader.toUpperCase()
    : 'FABRIC';

  const spotlightMod = recommendedMods[0] || null;
  const secondaryMods = recommendedMods.slice(1, 5);
  const recentMods = installedMods.slice(0, 4);
  const ramRatio = Math.min(100, Math.round((ramAllocationMB / 16384) * 100));

  const ramPresets = [
    { label: '4 GB', mb: 4096 },
    { label: '8 GB', mb: 8192 },
    { label: '12 GB', mb: 12288 },
  ];

  const pipelineStages = [
    { step: '01', label: 'Detect', detail: activeLoader },
    { step: '02', label: 'Resolve', detail: 'Modrinth' },
    { step: '03', label: 'Verify', detail: 'SHA-512' },
    { step: '04', label: 'Stage', detail: '.jar' },
  ];

  const workspaceCommands = [
    {
      label: 'Installed Library',
      hint: `${totalInstalled} JARs · toggle or remove`,
      icon: McChestIcon,
      onClick: onNavigateToInstalled,
    },
    {
      label: 'Switch Launcher',
      hint: 'Auto-scan local directories',
      icon: McFolderIcon,
      onClick: onOpenInstanceModal,
    },
    {
      label: 'Engine & JVM Settings',
      hint: `${(ramAllocationMB / 1024).toFixed(0)} GB allocated`,
      icon: McRedstoneIcon,
      onClick: onOpenSettings,
    },
    ...(onOpenTutorial
      ? [
          {
            label: '7-Step App Tutorial',
            hint: 'Interactive walkthrough & F1 guide',
            icon: BookOpen,
            onClick: onOpenTutorial,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto select-none">
      {/* Zone 1: Minecraft Lobby Header & JVM XP Meter Slab */}
      <section className="mc-panel p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-end">
          <div className="lg:col-span-7 space-y-4 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-[#193b14] text-[#55ff55] border border-[#3d7a31]">
                <span className="w-2 h-2 bg-[#55ff55]" />
                {activeInstance ? 'Instance Bound' : 'Scanning Launchers'}
              </span>
              <span className="px-2 py-0.5 bg-black/50 text-white border border-black">
                {activeLoader}
              </span>
              <span className="px-2 py-0.5 bg-black/50 text-[#ffffa0] border border-black">
                MC {activeVersion}
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                <h2 className="text-xl sm:text-2xl font-bold mc-panel-text tracking-[-0.02em] leading-tight">
                  {activeInstance?.name || 'No Minecraft Instance Selected'}
                </h2>
                <button
                  type="button"
                  onClick={onOpenInstanceModal}
                  className="mc-btn px-2.5 py-1 text-[11px]"
                >
                  Switch
                </button>
                {(() => {
                  const matched =
                    externalLaunchers.find((l) => l.source === activeInstance?.launcherType) ||
                    externalLaunchers[0];
                  if (matched && onLaunchExternalLauncher) {
                    return (
                      <button
                        type="button"
                        onClick={() => onLaunchExternalLauncher(matched.exePath)}
                        data-testid="dashboard-open-external-btn"
                        className="mc-btn-sculk px-2.5 py-1 text-[11px] font-bold flex items-center gap-1.5"
                        title={`Launch installed app: ${matched.exePath}`}
                      >
                        <ExternalLink size={12} />
                        <span>Open {matched.name.replace(/\s*\(.*?\)/, '')}</span>
                      </button>
                    );
                  }
                  return null;
                })()}
                {onPickExternalLauncher && (
                  <button
                    type="button"
                    onClick={onPickExternalLauncher}
                    data-testid="dashboard-pick-exe-btn"
                    className="mc-btn px-2.5 py-1 text-[11px] flex items-center gap-1"
                    title="Select Legacy / Modrinth / Minecraft Launcher .exe on your PC"
                  >
                    <FolderSearch size={12} />
                    <span>Link .exe</span>
                  </button>
                )}
              </div>
              <p
                className="text-sm font-mono mc-panel-muted truncate max-w-2xl"
                title={activeInstance?.modsPath}
              >
                {activeInstance?.modsPath || 'Select a target Minecraft folder to stage mods.'}
              </p>
            </div>

            {/* Interactive Minecraft XP Bar for JVM Heap */}
            <div className="pt-1 max-w-lg space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
                <span className="mc-panel-text">
                  JVM Heap Target{' '}
                  <span className="text-[#55ff55] font-bold bg-black/60 px-1.5 py-0.5 border border-black">
                    {(ramAllocationMB / 1024).toFixed(0)} GB (-Xmx{ramAllocationMB}M)
                  </span>
                </span>
                <div className="flex items-center gap-1.5">
                  {ramPresets.map((preset) => {
                    const isSelected = ramAllocationMB === preset.mb;
                    return (
                      <button
                        key={preset.mb}
                        type="button"
                        onClick={() => (onChangeRam ? onChangeRam(preset.mb) : onOpenSettings())}
                        className={`px-2 py-0.5 text-[10px] font-mono ${
                          isSelected ? 'mc-btn-green' : 'mc-btn'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="mc-btn px-2 py-0.5 text-[10px] font-mono"
                  >
                    Tune
                  </button>
                </div>
              </div>
              <div className="mc-xp-bar" title={`Allocated ${ramAllocationMB} MB / 16384 MB`}>
                <div className="mc-xp-fill" style={{ width: `${ramRatio}%` }} />
                <div className="mc-xp-notches" />
              </div>
            </div>
          </div>

          {/* Inventory Slot Stat Counters */}
          <div className="lg:col-span-5 grid grid-cols-3 gap-2 sm:gap-2.5 tabular-nums min-w-0">
            <div className="mc-slot p-2.5 sm:p-3 text-center min-w-0">
              <span className="text-[11px] font-mono text-slate-300 block mb-1">Installed</span>
              <span className="text-xl sm:text-2xl font-bold text-white font-mono leading-none">
                <NumberTicker value={totalInstalled} />
              </span>
            </div>
            <div className="mc-slot p-2.5 sm:p-3 text-center min-w-0">
              <span className="text-[11px] font-mono text-slate-300 block mb-1">Active</span>
              <span className="text-xl sm:text-2xl font-bold text-[#55ff55] font-mono leading-none">
                <NumberTicker value={enabledMods} delay={0.05} />
              </span>
            </div>
            <div className="mc-slot p-2.5 sm:p-3 text-center min-w-0">
              <span className="text-[11px] font-mono text-slate-300 block mb-1">Disk Size</span>
              <span className="text-sm sm:text-lg font-bold text-[#ffffa0] font-mono leading-none truncate block">
                {formatBytes(totalBytes)}
              </span>
            </div>
          </div>
        </div>

        {/* Zero-State Quick-Start Pack (Rendered when mods folder has 0 installed JARs) */}
        {totalInstalled === 0 && onEquipFpsStarter && (
          <div className="mc-slot p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 border-l-4 border-l-[#55ff55]">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 bg-[#193b14] border border-[#3d7a31] flex items-center justify-center shrink-0">
                <McAnvilIcon className="w-6 h-6" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h3 className="text-xs font-bold text-[#ffffa0]">
                  Empty Mods Folder Detected — Start With Core FPS Stack
                </h3>
                <p className="text-sm font-mono text-slate-300 mt-0.5">
                  Equip Sodium + Lithium + FerriteCore + Entity Culling for {activeLoader} {activeVersion} in one click.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onEquipFpsStarter}
              disabled={isInstallingStarter}
              className="mc-btn-green px-4 py-2 text-xs shrink-0 flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <McEmeraldIcon className="w-4 h-4" aria-hidden="true" />
              <span>{isInstallingStarter ? 'Equipping...' : 'Equip FPS Starter Pack'}</span>
            </button>
          </div>
        )}

        {/* Integrated ModVault Health & Active Vault Profile Strip */}
        {onOpenCrashDoctor && (() => {
          const totalIssues = (healthReport?.issues.length || 0) + (healthReport?.crashFindings.length || 0);
          const statusColor =
            healthReport?.status === 'critical'
              ? 'border-l-[#e53935]'
              : healthReport?.status === 'warning'
              ? 'border-l-[#ffff55]'
              : 'border-l-[#55ff55]';

          return (
            <div className={`mc-slot p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-l-4 ${statusColor}`}>
              <div className="flex items-center gap-3 min-w-0">
                <McSwordIcon className="w-5 h-5 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-white">
                      {isScanningHealth
                        ? 'Scanning Instance Health...'
                        : totalIssues > 0
                        ? `Crash Doctor: ${totalIssues} Issue${totalIssues === 1 ? '' : 's'} Found`
                        : 'Crash Doctor: Instance Verified Healthy'}
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 bg-black/70 text-[#55ffff] border border-obsidian-750">
                      Profile: {activeProfileName}
                    </span>
                  </div>
                  <p className="text-xs font-mono text-slate-300 truncate">
                    {totalIssues > 0
                      ? healthReport?.issues[0]?.title || healthReport?.crashFindings[0]?.title
                      : 'Pre-install compatibility guard & automatic snapshot rollback active.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenCrashDoctor}
                className={`${totalIssues > 0 ? 'mc-btn-danger' : 'mc-btn'} px-3 py-1.5 text-xs shrink-0`}
              >
                {totalIssues > 0 ? 'Inspect & Fix' : 'Open Crash Doctor'}
              </button>
            </div>
          );
        })()}

        {/* Priority 6: Background Update & MC Version Migration Strip */}
        {onOpenUpdatesModal && pendingUpdatesCount > 0 && (
          <div className="mc-slot border border-[#55ff55]/45 bg-[#112416]/80 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 mc-slot flex items-center justify-center shrink-0">
                <McEmeraldIcon className="w-4 h-4 text-[#55ff55]" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-[#55ff55]">
                    {pendingUpdatesCount} Mod Update{pendingUpdatesCount === 1 ? '' : 's'} Ready
                  </span>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 bg-black/70 text-[#ffaa00] border border-obsidian-750">
                    Auto-Snapshot Guard
                  </span>
                </div>
                <p className="text-xs font-mono text-slate-300 truncate">
                  Safe bulk update for {activeLoader} {activeVersion} or clone to a newer MC version.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onOpenUpdatesModal('update')}
                className="mc-btn-green px-3 py-1.5 text-xs"
              >
                Update All / Migrate
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Zone 2: Asymmetric Minecraft Workbench Split (2 cols at 1280px+, clean full-width stack below) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left 7 Cols: Featured Spotlight + Scannable Inventory Rows */}
        <section className="xl:col-span-7 mc-panel p-4 sm:p-5 space-y-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold mc-panel-text tracking-tight">
                Top Compatible for {activeLoader} {activeVersion}
              </h3>
              <p className="text-xs font-mono mc-panel-muted">
                Verified Modrinth builds matched to your active instance
              </p>
            </div>
            <button
              type="button"
              onClick={onNavigateToExplore}
              className="mc-btn px-3 py-1.5 text-xs flex items-center gap-1.5 shrink-0"
            >
              <span>Full Catalog</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {recommendedMods.length === 0 ? (
            <div className="space-y-3 mc-well p-3">
              <div className="h-32 mc-slot shimmer-mask" />
              <div className="h-44 mc-slot shimmer-mask" />
            </div>
          ) : (
            <div className="mc-well p-3 space-y-3">
              {/* Spotlight Feature Card */}
              {spotlightMod && (() => {
                const spotlightDl = downloadItems.get(spotlightMod.project_id);
                const isSpotlightDownloading = Boolean(
                  spotlightDl && spotlightDl.status !== 'completed' && spotlightDl.status !== 'error'
                );
                const spotlightImage = spotlightMod.featured_gallery || spotlightMod.icon_url;
                const spotlightFailed = failedImages.has(spotlightMod.project_id);
                const hexColor = spotlightMod.color
                  ? `#${spotlightMod.color.toString(16).padStart(6, '0')}`
                  : '#55ff55';

                return (
                  <SpotlightPanel
                    spotlightColor="rgba(85, 255, 85, 0.14)"
                    className="mc-slot transition-colors"
                  >
                    <div className="flex flex-col sm:flex-row">
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => onSelectMod(spotlightMod)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelectMod(spotlightMod);
                          }
                        }}
                        aria-label={`Inspect ${spotlightMod.title}`}
                        style={{
                          background: spotlightMod.featured_gallery
                            ? '#0b0f10'
                            : `radial-gradient(circle at 50% 45%, ${hexColor}33 0%, rgba(16,18,24,0.96) 72%)`,
                        }}
                        className="sm:w-36 md:w-40 h-32 sm:h-auto relative overflow-hidden shrink-0 cursor-pointer flex items-center justify-center border-b-2 sm:border-b-0 sm:border-r-2 border-black"
                      >
                        {spotlightImage && !spotlightFailed ? (
                          <img
                            src={spotlightImage}
                            alt={spotlightMod.title}
                            onError={() =>
                              setFailedImages((prev) => new Set(prev).add(spotlightMod.project_id))
                            }
                            className={
                              spotlightMod.featured_gallery
                                ? 'w-full h-full object-cover'
                                : 'w-14 h-14 object-contain'
                            }
                          />
                        ) : (
                          <McEmeraldIcon className="w-8 h-8" />
                        )}
                        <span className="absolute top-2 left-2 px-2 py-0.5 bg-black/80 border border-[#3d7a31] text-[10px] font-mono text-[#55ff55]">
                          Top Pick
                        </span>
                      </div>

                      <div className="p-4 flex-1 flex flex-col justify-between gap-3 min-w-0">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => onSelectMod(spotlightMod)}
                              className="text-sm font-bold text-white hover:text-[#ffffa0] transition-colors truncate text-left"
                            >
                              {spotlightMod.title}
                            </button>
                            <span className="text-xs font-mono text-[#ff6b8b] tabular-nums shrink-0 flex items-center gap-1">
                              <McHeartIcon className="w-3.5 h-3.5" aria-hidden="true" />
                              {formatNumber(spotlightMod.follows)}
                            </span>
                          </div>
                          <p className="text-sm font-mono text-slate-300 line-clamp-2 leading-snug">
                            {spotlightMod.description}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-obsidian-800">
                          <span className="text-xs text-slate-400 font-mono tabular-nums truncate">
                            {formatNumber(spotlightMod.downloads)} DLs · {spotlightMod.author}
                          </span>
                          <button
                            type="button"
                            onClick={() => onInstallMod(spotlightMod)}
                            disabled={isSpotlightDownloading}
                            className="mc-btn-green px-3 py-1.5 text-xs flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                          >
                            <McPlusIcon className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{isSpotlightDownloading ? 'Adding...' : 'Install'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </SpotlightPanel>
                );
              })()}

              {/* Scannable Inventory Mod Rows */}
              {secondaryMods.length > 0 && (
                <div className="space-y-2">
                  {secondaryMods.map((mod) => {
                    const activeDl = downloadItems.get(mod.project_id);
                    const isDownloading = Boolean(
                      activeDl && activeDl.status !== 'completed' && activeDl.status !== 'error'
                    );
                    const hasFailed = failedImages.has(mod.project_id);

                    return (
                      <div
                        key={mod.project_id}
                        className="mc-slot flex items-center justify-between gap-3 px-3.5 py-2.5 hover:brightness-110 transition-all"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectMod(mod)}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left group"
                        >
                          <div className="w-10 h-10 bg-black/60 border border-obsidian-750 flex items-center justify-center overflow-hidden shrink-0">
                            {mod.icon_url && !hasFailed ? (
                              <img
                                src={mod.icon_url}
                                alt=""
                                loading="lazy"
                                onError={() =>
                                  setFailedImages((prev) => new Set(prev).add(mod.project_id))
                                }
                                className="w-full h-full object-contain p-1"
                              />
                            ) : (
                              <McEmeraldIcon className="w-5 h-5" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-white group-hover:text-[#ffffa0] transition-colors truncate">
                              {mod.title}
                            </p>
                            <p className="text-xs font-mono text-slate-400 truncate">
                              {mod.description}
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-3 shrink-0 tabular-nums">
                          <span className="hidden sm:inline text-xs font-mono text-slate-300">
                            {formatNumber(mod.downloads)} DLs
                          </span>
                          <button
                            type="button"
                            onClick={() => onInstallMod(mod)}
                            disabled={isDownloading}
                            className="mc-btn-green px-2.5 py-1 text-xs flex items-center gap-1 disabled:opacity-50"
                          >
                            <McPlusIcon className="w-3 h-3" aria-hidden="true" />
                            <span>{isDownloading ? 'Adding...' : 'Install'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Right 5 Cols: Crafting Dependency Pipeline + Shortcuts + Activity */}
        <aside className="xl:col-span-5 space-y-5 min-w-0">
          {/* Modrinth Dependency Graph Engine Panel */}
          <div className="mc-panel p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <McAnvilIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <h4 className="text-xs font-bold mc-panel-text">Dependency Pipeline</h4>
              </div>
              <span className="text-xs font-mono text-[#55ff55] bg-black/60 px-2 py-0.5 border border-black whitespace-nowrap shrink-0">
                SHA-512 Ready
              </span>
            </div>

            {/* Connected 4-Stage Crafting Slots with AnimatedBeam */}
            <div
              ref={beamContainerRef}
              className="relative mc-well grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-4 gap-1.5 sm:gap-2 text-center p-2.5"
            >
              {pipelineStages.map((stage, idx) => (
                <div
                  key={stage.step}
                  ref={nodeRefs[idx]}
                  className="relative z-10 mc-slot py-2 px-1 min-w-0"
                >
                  <span className="text-[10px] font-mono text-slate-400 block">{stage.step}</span>
                  <span className="text-[10px] font-bold text-white block mt-0.5 tracking-tight">
                    {stage.label}
                  </span>
                  <span className="text-[10px] font-mono text-[#55ff55] block truncate">{stage.detail}</span>
                </div>
              ))}
              <AnimatedBeam containerRef={beamContainerRef} fromRef={node0Ref} toRef={node1Ref} delay={0} duration={2.8} />
              <AnimatedBeam containerRef={beamContainerRef} fromRef={node1Ref} toRef={node2Ref} delay={0.45} duration={2.8} />
              <AnimatedBeam containerRef={beamContainerRef} fromRef={node2Ref} toRef={node3Ref} delay={0.9} duration={2.8} />
            </div>

            <button
              type="button"
              onClick={onNavigateToExplore}
              className="mc-btn-green w-full py-2.5 text-xs flex items-center justify-center gap-2"
            >
              <McCompassIcon className="w-4 h-4" aria-hidden="true" />
              <span>Explore Mod Catalog</span>
            </button>
          </div>

          {/* Workspace Command Shortcuts */}
          <div className="mc-panel p-5 space-y-3">
            <h4 className="text-xs font-bold mc-panel-text">Workspace Shortcuts</h4>
            <div className="mc-well p-2.5 space-y-2">
              {workspaceCommands.map((cmd) => {
                const Icon = cmd.icon;
                return (
                  <button
                    type="button"
                    key={cmd.label}
                    onClick={cmd.onClick}
                    className="mc-btn w-full px-3 py-2 flex items-center justify-between text-left"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">{cmd.label}</p>
                        <p className="text-xs font-mono opacity-80 truncate">{cmd.hint}</p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Recent Instance JAR Activity */}
          <div className="mc-panel p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold mc-panel-text flex items-center gap-2">
                <McClockIcon className="w-4 h-4" aria-hidden="true" />
                <span>Recent Library Activity</span>
              </h4>
              {totalInstalled > 0 && (
                <button
                  type="button"
                  onClick={onNavigateToInstalled}
                  className="mc-btn px-2 py-0.5 text-[10px]"
                >
                  Manage All
                </button>
              )}
            </div>

            {recentMods.length === 0 ? (
              <div className="mc-well p-3 text-xs font-mono text-slate-300 flex items-center justify-between gap-3">
                <span>No JAR files detected yet.</span>
                <button
                  type="button"
                  onClick={onNavigateToExplore}
                  className="mc-btn-green px-2.5 py-1 text-[10px] shrink-0"
                >
                  Browse Mods
                </button>
              </div>
            ) : (
              <div className="mc-well p-2.5 space-y-1.5">
                {recentMods.map((mod) => (
                  <div
                    key={mod.filePath}
                    className="mc-slot px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <McCheckIcon
                        className={`w-3.5 h-3.5 shrink-0 ${
                          mod.enabled !== false ? 'opacity-100' : 'opacity-30'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="font-bold text-white truncate">
                        {mod.name || mod.fileName}
                      </span>
                    </div>
                    <span className="text-xs font-mono text-slate-300 tabular-nums shrink-0">
                      {formatBytes(mod.fileSize)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
