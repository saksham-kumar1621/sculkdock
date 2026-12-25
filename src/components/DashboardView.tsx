import React, { useState } from 'react';
import { ArrowRight, BookOpen, ExternalLink, FolderSearch, Play, Terminal } from 'lucide-react';
import {
  McChestIcon,
  McCompassIcon,
  McAnvilIcon,
  McEmeraldIcon,
  McFolderIcon,
  McHeartIcon,
  McClockIcon,
  McCheckIcon,
  McPlusIcon,
  McSwordIcon,
  McLanIcon,
} from './McIcons';
import {
  MinecraftInstance,
  ModSearchResult,
  InstalledMod,
  DownloadItem,
  HealthScanReport,
  DetectedExternalLauncher,
  LauncherProgressState,
} from '../types';
import { formatBytes, formatNumber, sanitizeMcVersion } from '../utils/format';
import { SpotlightPanel } from './ui/SpotlightPanel';
import { NumberTicker } from './ui/NumberTicker';
import { McAdvancedSection } from './ui/McAdvancedSection';

interface DashboardViewProps {
  activeInstance: MinecraftInstance | null;
  installedMods: InstalledMod[];
  recommendedMods: ModSearchResult[];
  downloadItems: Map<string, DownloadItem>;
  ramAllocationMB?: number;
  healthReport?: HealthScanReport | null;
  isScanningHealth?: boolean;
  activeProfileName?: string;
  launchProgress?: LauncherProgressState;
  onPlayClick?: () => void;
  onOpenConsoleModal?: () => void;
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
  onNavigateToCoop?: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  activeInstance,
  installedMods,
  recommendedMods,
  downloadItems,
  ramAllocationMB = 8192,
  healthReport = null,
  isScanningHealth = false,
  activeProfileName = 'Default Setup',
  launchProgress,
  onPlayClick,
  onOpenConsoleModal,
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
  onNavigateToCoop,
}) => {
  const [failedImages, setFailedImages] = useState<Set<string>>(new Set());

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

  // Honest health status — never claim healthy before a real scan completes
  const totalIssues =
    (healthReport?.issues.length || 0) + (healthReport?.crashFindings.length || 0);
  const hasCriticalIssue = healthReport?.status === 'critical';
  const hasWarningIssue = healthReport?.status === 'warning';
  const hasCompletedScan = healthReport !== null && !isScanningHealth;

  const isPreparing =
    launchProgress?.phase === 'resolving' ||
    launchProgress?.phase === 'downloading_libs' ||
    launchProgress?.phase === 'downloading_assets' ||
    launchProgress?.phase === 'preparing_java' ||
    launchProgress?.phase === 'launching';
  const isRunning = launchProgress?.phase === 'running';

  const matchedExternalLauncher =
    externalLaunchers.find((l) => l.source === activeInstance?.launcherType) ||
    externalLaunchers[0];

  const renderPrimaryCta = () => {
    if (!activeInstance) {
      return (
        <button
          type="button"
          onClick={onOpenInstanceModal}
          className="mc-btn-green px-6 py-3.5 text-sm sm:text-base font-bold flex items-center justify-center gap-2.5 w-full sm:w-auto"
        >
          <McFolderIcon className="w-5 h-5" aria-hidden="true" />
          <span>Choose Minecraft Folder</span>
        </button>
      );
    }
    if (isRunning && onOpenConsoleModal) {
      return (
        <button
          type="button"
          onClick={onOpenConsoleModal}
          className="mc-btn-green px-6 py-3.5 text-sm sm:text-base font-bold flex items-center justify-center gap-2.5 w-full sm:w-auto"
        >
          <Terminal className="w-5 h-5" aria-hidden="true" />
          <span>View Running Game</span>
        </button>
      );
    }
    if (isPreparing && onOpenConsoleModal) {
      return (
        <button
          type="button"
          onClick={onOpenConsoleModal}
          className="mc-btn px-6 py-3.5 text-sm sm:text-base font-bold flex items-center justify-center gap-2.5 w-full sm:w-auto"
        >
          <McClockIcon className="w-5 h-5" aria-hidden="true" />
          <span>Starting... {launchProgress?.percentage ?? 0}%</span>
        </button>
      );
    }
    if (hasCriticalIssue && onOpenCrashDoctor) {
      return (
        <button
          type="button"
          onClick={onOpenCrashDoctor}
          className="mc-btn-danger px-6 py-3.5 text-sm sm:text-base font-bold flex items-center justify-center gap-2.5 w-full sm:w-auto"
        >
          <McSwordIcon className="w-5 h-5" aria-hidden="true" />
          <span>Fix Problem First</span>
        </button>
      );
    }
    if (onPlayClick) {
      return (
        <button
          type="button"
          onClick={onPlayClick}
          data-testid="home-play-minecraft-btn"
          className="mc-btn-green px-7 py-3.5 text-sm sm:text-base font-bold flex items-center justify-center gap-2.5 w-full sm:w-auto tracking-wide"
        >
          <Play className="w-5 h-5 fill-current" aria-hidden="true" />
          <span>PLAY MINECRAFT</span>
        </button>
      );
    }
    return (
      <button
        type="button"
        onClick={onNavigateToExplore}
        className="mc-btn-green px-6 py-3.5 text-sm font-bold flex items-center justify-center gap-2 w-full sm:w-auto"
      >
        <McCompassIcon className="w-5 h-5" aria-hidden="true" />
        <span>Browse Mods</span>
      </button>
    );
  };

  return (
    <div className="space-y-5 max-w-7xl mx-auto select-none">
      {/* PRIMARY AREA: Play Minecraft */}
      <section className="mc-panel p-5 sm:p-6 space-y-5" aria-label="Play Minecraft">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2.5 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
              <span
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 border ${
                  !activeInstance
                    ? 'bg-[#3b3314] text-[#ffff55] border-[#78651e]'
                    : hasCriticalIssue
                    ? 'bg-[#451313] text-[#ff7b7b] border-[#8b2828]'
                    : isRunning
                    ? 'bg-[#193b14] text-[#55ff55] border-[#3d7a31]'
                    : 'bg-[#193b14] text-[#55ff55] border-[#3d7a31]'
                }`}
              >
                <span
                  className={`w-2 h-2 ${
                    !activeInstance
                      ? 'bg-[#ffff55]'
                      : hasCriticalIssue
                      ? 'bg-[#ff7b7b]'
                      : 'bg-[#55ff55]'
                  }`}
                />
                {!activeInstance
                  ? 'Setup Needed'
                  : isRunning
                  ? 'Minecraft Is Running'
                  : isPreparing
                  ? 'Getting Ready...'
                  : hasCriticalIssue
                  ? 'Needs Attention'
                  : hasCompletedScan && totalIssues === 0
                  ? 'Ready to Play'
                  : 'Setup Selected'}
              </span>
              <span className="px-2 py-0.5 bg-black/50 text-[#ffffa0] border border-black">
                Minecraft {activeVersion}
              </span>
              <span className="px-2 py-0.5 bg-black/50 text-white border border-black">
                {activeLoader}
              </span>
              <span className="px-2 py-0.5 bg-black/50 text-[#55ffff] border border-black">
                {activeProfileName}
              </span>
            </div>

            <div className="space-y-1">
              <h2 className="text-2xl sm:text-3xl font-bold mc-panel-text tracking-[-0.02em] leading-tight">
                {activeInstance?.name || 'Welcome to SculkDock'}
              </h2>
              <p className="text-sm font-mono mc-panel-muted">
                {activeInstance
                  ? `${enabledMods} mod${enabledMods === 1 ? '' : 's'} turned on (${totalInstalled} installed) · ${(ramAllocationMB / 1024).toFixed(0)} GB game memory`
                  : 'Pick your Minecraft folder once and start playing with friends.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={onOpenInstanceModal}
                className="mc-btn px-3 py-1.5 text-xs"
              >
                Change Setup
              </button>
              {matchedExternalLauncher && onLaunchExternalLauncher && (
                <button
                  type="button"
                  onClick={() => onLaunchExternalLauncher(matchedExternalLauncher.exePath)}
                  data-testid="dashboard-open-external-btn"
                  className="mc-btn px-3 py-1.5 text-xs flex items-center gap-1.5"
                  title={`Open ${matchedExternalLauncher.exePath}`}
                >
                  <ExternalLink size={12} />
                  <span>Open {matchedExternalLauncher.name.replace(/\s*\(.*?\)/, '')}</span>
                </button>
              )}
              {onOpenTutorial && (
                <button
                  type="button"
                  onClick={onOpenTutorial}
                  className="mc-btn px-3 py-1.5 text-xs flex items-center gap-1.5"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#55ff55]" aria-hidden="true" />
                  <span>Guide</span>
                </button>
              )}
            </div>
          </div>

          {/* Dominant Play CTA + Clear Action Reason */}
          <div className="flex flex-col items-stretch sm:items-end gap-2 shrink-0">
            {renderPrimaryCta()}
            <span className="text-[11px] font-mono mc-panel-muted text-center sm:text-right">
              {hasCriticalIssue
                ? `${totalIssues} blocking issue found — fix before launching`
                : isRunning
                ? 'Game is open — view live logs anytime'
                : isPreparing
                ? launchProgress?.message || 'Preparing game files...'
                : 'Starts Minecraft with your current mods and settings'}
            </span>
          </div>
        </div>

        {/* First-time empty mods helper */}
        {totalInstalled === 0 && onEquipFpsStarter && activeInstance && (
          <div className="mc-slot p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 border-l-4 border-l-[#55ff55]">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-9 h-9 bg-[#193b14] border border-[#3d7a31] flex items-center justify-center shrink-0">
                <McAnvilIcon className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h3 className="text-xs font-bold text-[#ffffa0]">
                  New setup? Add the Starter Performance Mods
                </h3>
                <p className="text-xs font-mono text-slate-300 mt-0.5">
                  Installs Sodium, Lithium, FerriteCore, and Entity Culling for {activeLoader} {activeVersion} in one click.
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
              <span>{isInstallingStarter ? 'Installing...' : 'Add Starter Mods'}</span>
            </button>
          </div>
        )}

        {/* Updates Ready Notice */}
        {onOpenUpdatesModal && pendingUpdatesCount > 0 && (
          <div className="mc-slot border border-[#55ff55]/45 bg-[#112416]/80 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <McEmeraldIcon className="w-4 h-4 text-[#55ff55] shrink-0" />
              <div className="min-w-0">
                <span className="text-xs font-bold text-[#55ff55]">
                  {pendingUpdatesCount} Mod Update{pendingUpdatesCount === 1 ? '' : 's'} Available
                </span>
                <p className="text-xs font-mono text-slate-300 truncate">
                  A backup copy is saved automatically before updating your mods.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenUpdatesModal('update')}
              className="mc-btn-green px-3 py-1.5 text-xs shrink-0"
            >
              Review Updates
            </button>
          </div>
        )}
      </section>

      {/* THREE SUPPORTING GOAL AREAS */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* 1. Play With Friends */}
        <section className="mc-panel p-4 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <McLanIcon className="w-5 h-5 shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-bold mc-panel-text">Play With Friends</h3>
            </div>
            <p className="text-xs font-mono mc-panel-muted leading-snug">
              Host a world from your PC, share a link, or sync mods with your squad without paid servers.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {onNavigateToCoop && (
              <>
                <button
                  type="button"
                  onClick={onNavigateToCoop}
                  className="mc-btn-green px-3 py-2 text-xs flex-1"
                >
                  Host a World
                </button>
                <button
                  type="button"
                  onClick={onNavigateToCoop}
                  className="mc-btn px-3 py-2 text-xs flex-1"
                >
                  Join a Friend
                </button>
              </>
            )}
          </div>
        </section>

        {/* 2. Mods & Performance */}
        <section className="mc-panel p-4 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <McCompassIcon className="w-5 h-5 shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-bold mc-panel-text">Mods &amp; Performance</h3>
            </div>
            <p className="text-xs font-mono mc-panel-muted leading-snug">
              {totalInstalled} mod{totalInstalled === 1 ? '' : 's'} installed ({formatBytes(totalBytes)}). Add compatible mods or adjust game memory.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onNavigateToExplore}
              className="mc-btn-green px-3 py-2 text-xs flex-1"
            >
              Browse Mods
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="mc-btn px-3 py-2 text-xs flex-1"
            >
              Game Speed
            </button>
          </div>
        </section>

        {/* 3. Health & Backups (Honest Status — never claims healthy before real scan) */}
        <section className="mc-panel p-4 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <McSwordIcon className="w-5 h-5 shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-bold mc-panel-text">Health &amp; Backups</h3>
            </div>
            <p
              className={`text-xs font-mono leading-snug ${
                hasCriticalIssue
                  ? 'text-[#ff7b7b]'
                  : hasWarningIssue
                  ? 'text-[#ffffa0]'
                  : hasCompletedScan && totalIssues === 0
                  ? 'text-[#55ff55]'
                  : 'mc-panel-muted'
              }`}
            >
              {isScanningHealth
                ? 'Checking your mods and crash logs...'
                : !hasCompletedScan
                ? 'Health check has not run yet. Run a quick scan anytime.'
                : totalIssues > 0
                ? `${totalIssues} issue${totalIssues === 1 ? '' : 's'} found in last scan. Review before playing.`
                : 'No conflicts or crash logs found in the last scan.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {onOpenCrashDoctor && (
              <button
                type="button"
                onClick={onOpenCrashDoctor}
                className={`${totalIssues > 0 ? 'mc-btn-danger' : 'mc-btn'} px-3 py-2 text-xs flex-1`}
              >
                {totalIssues > 0 ? 'Fix Problems' : 'Check Health'}
              </button>
            )}
            <button
              type="button"
              onClick={onNavigateToInstalled}
              className="mc-btn px-3 py-2 text-xs flex-1"
            >
              Manage Backups
            </button>
          </div>
        </section>
      </div>

      {/* Expandable Technical Details (Progressive Disclosure) */}
      <McAdvancedSection
        title="Advanced Options & Setup Details"
        description="Game memory presets, folder location, and external launcher link"
        badge={`${(ramAllocationMB / 1024).toFixed(0)} GB RAM`}
        testId="home-advanced-section"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          <div className="lg:col-span-6 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span className="text-slate-200">
                Game Memory:{' '}
                <strong className="text-[#55ff55]">
                  {(ramAllocationMB / 1024).toFixed(0)} GB (-Xmx{ramAllocationMB}M)
                </strong>
              </span>
              <div className="flex items-center gap-1.5">
                {ramPresets.map((preset) => (
                  <button
                    key={preset.mb}
                    type="button"
                    onClick={() => (onChangeRam ? onChangeRam(preset.mb) : onOpenSettings())}
                    className={`px-2 py-0.5 text-[10px] font-mono ${
                      ramAllocationMB === preset.mb ? 'mc-btn-green' : 'mc-btn'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="mc-xp-bar" title={`Game memory: ${ramAllocationMB} MB`}>
              <div className="mc-xp-fill" style={{ width: `${ramRatio}%` }} />
              <div className="mc-xp-notches" />
            </div>
          </div>

          <div className="lg:col-span-6 space-y-2 min-w-0">
            <p className="text-[11px] font-mono text-slate-400">Game Folder</p>
            <div className="flex items-center gap-2">
              <p
                className="text-xs font-mono text-slate-200 bg-black/50 px-2.5 py-1.5 border border-black truncate flex-1"
                title={activeInstance?.modsPath}
              >
                {activeInstance?.modsPath || 'No folder selected yet.'}
              </p>
              {onPickExternalLauncher && (
                <button
                  type="button"
                  onClick={onPickExternalLauncher}
                  data-testid="dashboard-pick-exe-btn"
                  className="mc-btn px-2.5 py-1.5 text-[11px] flex items-center gap-1 shrink-0"
                  title="Link another Minecraft launcher (.exe)"
                >
                  <FolderSearch size={12} />
                  <span>Link .exe</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </McAdvancedSection>

      {/* Recommended Mods + Recent Activity */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <section className="xl:col-span-8 mc-panel p-4 sm:p-5 space-y-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold mc-panel-text tracking-tight">
                Popular Mods for {activeLoader} {activeVersion}
              </h3>
              <p className="text-xs font-mono mc-panel-muted">
                Matched to your active Minecraft setup
              </p>
            </div>
            <button
              type="button"
              onClick={onNavigateToExplore}
              className="mc-btn px-3 py-1.5 text-xs flex items-center gap-1.5 shrink-0"
            >
              <span>See All</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {recommendedMods.length === 0 ? (
            <div className="space-y-3 mc-well p-3">
              <div className="h-28 mc-slot shimmer-mask" />
              <div className="h-36 mc-slot shimmer-mask" />
            </div>
          ) : (
            <div className="mc-well p-3 space-y-3">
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
                  <SpotlightPanel spotlightColor="rgba(85, 255, 85, 0.14)" className="mc-slot">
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
                        aria-label={`View details for ${spotlightMod.title}`}
                        style={{
                          background: spotlightMod.featured_gallery
                            ? '#0b0f10'
                            : `radial-gradient(circle at 50% 45%, ${hexColor}33 0%, rgba(16,18,24,0.96) 72%)`,
                        }}
                        className="sm:w-36 h-32 sm:h-auto relative overflow-hidden shrink-0 cursor-pointer flex items-center justify-center border-b-2 sm:border-b-0 sm:border-r-2 border-black"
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
                          Featured
                        </span>
                      </div>

                      <div className="p-4 flex-1 flex flex-col justify-between gap-3 min-w-0">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => onSelectMod(spotlightMod)}
                              className="text-sm font-bold text-white hover:text-[#ffffa0] truncate text-left"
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
                            {formatNumber(spotlightMod.downloads)} downloads · by {spotlightMod.author}
                          </span>
                          <button
                            type="button"
                            onClick={() => onInstallMod(spotlightMod)}
                            disabled={isSpotlightDownloading}
                            className="mc-btn-green px-3 py-1.5 text-xs flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                          >
                            <McPlusIcon className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{isSpotlightDownloading ? 'Installing...' : 'Install'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </SpotlightPanel>
                );
              })()}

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
                          <div className="w-9 h-9 bg-black/60 border border-obsidian-750 flex items-center justify-center overflow-hidden shrink-0">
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
                            <p className="text-xs font-bold text-white group-hover:text-[#ffffa0] truncate">
                              {mod.title}
                            </p>
                            <p className="text-xs font-mono text-slate-400 truncate">
                              {mod.description}
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => onInstallMod(mod)}
                          disabled={isDownloading}
                          className="mc-btn-green px-2.5 py-1 text-xs flex items-center gap-1 shrink-0 disabled:opacity-50"
                        >
                          <McPlusIcon className="w-3 h-3" aria-hidden="true" />
                          <span>{isDownloading ? 'Adding...' : 'Install'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Right 4 Cols: Your Installed Mods Snapshot */}
        <aside className="xl:col-span-4 mc-panel p-4 sm:p-5 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-bold mc-panel-text flex items-center gap-2">
              <McChestIcon className="w-4 h-4" aria-hidden="true" />
              <span>Your Mods</span>
            </h4>
            <button
              type="button"
              onClick={onNavigateToInstalled}
              className="mc-btn px-2 py-0.5 text-[10px]"
            >
              Manage
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 tabular-nums">
            <div className="mc-slot p-2.5 text-center">
              <span className="text-[10px] font-mono text-slate-300 block">Turned On</span>
              <span className="text-xl font-bold text-[#55ff55] font-mono leading-none">
                <NumberTicker value={enabledMods} />
              </span>
            </div>
            <div className="mc-slot p-2.5 text-center">
              <span className="text-[10px] font-mono text-slate-300 block">Total</span>
              <span className="text-xl font-bold text-white font-mono leading-none">
                <NumberTicker value={totalInstalled} delay={0.05} />
              </span>
            </div>
          </div>

          {recentMods.length === 0 ? (
            <div className="mc-well p-3 text-xs font-mono text-slate-300 flex flex-col gap-2.5 text-center">
              <span>No mods installed yet.</span>
              <button
                type="button"
                onClick={onNavigateToExplore}
                className="mc-btn-green px-3 py-1.5 text-xs mx-auto"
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
                  <span className="text-[11px] font-mono text-slate-400 shrink-0">
                    {mod.enabled !== false ? 'ON' : 'OFF'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
