import React, { useState, useEffect, useMemo } from 'react';
import {
  Play,
  Square,
  Terminal,
  User,
  Download,
  ChevronDown,
  AlertTriangle,
  Settings2,
  ExternalLink,
} from 'lucide-react';
import {
  DetectedExternalLauncher,
  GameFlavorId,
  LaunchableVersionEntry,
  LauncherProgressState,
  MinecraftAccount,
  MinecraftInstance,
} from '../types';
import { GAME_FLAVOR_PRESETS, getGameFlavorPreset } from '../utils/gameFlavors';

interface BottomPlayBarProps {
  activeInstance: MinecraftInstance | null;
  activeAccount: MinecraftAccount | null;
  launchableVersions: LaunchableVersionEntry[];
  selectedVersionId: string;
  onSelectVersionId: (versionId: string) => void;
  selectedFlavor: GameFlavorId;
  onSelectFlavor: (flavor: GameFlavorId) => void;
  onQuickOfflineRename: (username: string) => Promise<void>;
  ramAllocationMB: number;
  progressState: LauncherProgressState;
  activeDownloadsCount: number;
  onOpenAccountModal: () => void;
  onOpenConsoleModal: () => void;
  onOpenDownloadManager: () => void;
  primaryExternalLauncher?: DetectedExternalLauncher | null;
  onLaunchExternalLauncher?: (exePath: string) => Promise<void>;
  onPlayClick: () => void;
  onStopClick: () => void;
}

export const BottomPlayBar: React.FC<BottomPlayBarProps> = ({
  activeInstance,
  activeAccount,
  launchableVersions,
  selectedVersionId,
  onSelectVersionId,
  selectedFlavor,
  onSelectFlavor,
  onQuickOfflineRename,
  ramAllocationMB,
  progressState,
  activeDownloadsCount,
  onOpenAccountModal,
  onOpenConsoleModal,
  onOpenDownloadManager,
  primaryExternalLauncher = null,
  onLaunchExternalLauncher,
  onPlayClick,
  onStopClick,
}) => {
  const [inlineUsername, setInlineUsername] = useState(activeAccount?.username || 'Player');
  const [showAllVersionTypes, setShowAllVersionTypes] = useState(false);

  useEffect(() => {
    setInlineUsername(activeAccount?.username || 'Player');
  }, [activeAccount?.username]);

  const installedProfiles = useMemo(
    () => launchableVersions.filter((v) => v.isInstalledLocally),
    [launchableVersions]
  );
  const onlineReleases = useMemo(
    () => launchableVersions.filter((v) => !v.isInstalledLocally && v.releaseType === 'release'),
    [launchableVersions]
  );
  const onlineSnapshots = useMemo(
    () => launchableVersions.filter((v) => !v.isInstalledLocally && v.releaseType === 'snapshot'),
    [launchableVersions]
  );
  const onlineOldVersions = useMemo(
    () =>
      launchableVersions.filter(
        (v) => !v.isInstalledLocally && (v.releaseType === 'old_beta' || v.releaseType === 'old_alpha')
      ),
    [launchableVersions]
  );

  const selectedVersionObj = useMemo(
    () => launchableVersions.find((v) => v.id === selectedVersionId),
    [launchableVersions, selectedVersionId]
  );

  const isPreparing =
    progressState.phase === 'resolving' ||
    progressState.phase === 'downloading_libs' ||
    progressState.phase === 'downloading_assets' ||
    progressState.phase === 'preparing_java' ||
    progressState.phase === 'launching';
  const isRunning = progressState.phase === 'running';
  const isBusy = isPreparing || isRunning;

  const commitInlineName = async () => {
    const trimmed = inlineUsername.trim();
    if (!trimmed || trimmed === (activeAccount?.username || '')) return;
    await onQuickOfflineRename(trimmed);
  };

  const activeFlavorPreset = getGameFlavorPreset(selectedFlavor);

  return (
    <footer
      data-testid="bottom-play-bar"
      className="mc-panel border-t-2 px-2.5 sm:px-4 py-2 flex flex-col gap-2 shrink-0 z-40"
    >
      {/* Row 1 (Mobile) / Left+Center+Right flex layout */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap xl:flex-nowrap items-stretch sm:items-center justify-between gap-2 w-full min-w-0">
        {/* Player Identity + Actions Row on <sm, Left Group on sm+ */}
        <div className="flex items-center justify-between gap-2 min-w-0 shrink-0">
          <div className="bg-[#121614] border-2 border-black px-2 py-1 flex items-center gap-1.5 min-w-0 flex-1 sm:flex-initial">
            <div className="w-6 h-6 bg-[#1e2623] border border-black shrink-0 overflow-hidden flex items-center justify-center">
              {activeAccount?.avatarUrl ? (
                <img
                  src={activeAccount.avatarUrl}
                  alt={activeAccount.username}
                  className="w-full h-full object-cover"
                />
              ) : (
                <User size={13} className="text-[#56f2e2]" />
              )}
            </div>

            {activeAccount?.type === 'microsoft' ? (
              <button
                type="button"
                onClick={onOpenAccountModal}
                data-testid="playbar-account-btn"
                className="text-left min-w-0 flex-1 sm:max-w-[100px]"
              >
                <div className="font-mc text-xs font-bold text-white truncate">
                  {activeAccount.username}
                </div>
                <div className="text-[9px] font-mono text-[#86efac]">MS</div>
              </button>
            ) : (
              <input
                type="text"
                maxLength={16}
                disabled={isBusy}
                aria-label="Minecraft Player Name"
                data-testid="playbar-username-input"
                value={inlineUsername}
                onChange={(e) => setInlineUsername(e.target.value)}
                onBlur={commitInlineName}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.currentTarget.blur();
                  }
                }}
                placeholder="Player"
                className="min-w-0 flex-1 sm:w-24 bg-transparent font-mc text-xs font-bold text-white outline-none border-b border-transparent focus:border-[#56f2e2]"
              />
            )}

            <button
              type="button"
              onClick={onOpenAccountModal}
              data-testid="playbar-account-btn"
              title="Player Profiles & Optional Microsoft Sign-In"
              className="p-1 text-[#9ec4bb] hover:text-[#56f2e2] transition-colors shrink-0"
            >
              <Settings2 size={13} />
            </button>
          </div>

          {/* Mobile-Only Console + PLAY right next to player name cleanly without wrapping overlap */}
          <div className="flex sm:hidden items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenConsoleModal}
              aria-label="Open Game Console"
              className="mc-btn p-2 text-xs font-bold flex items-center"
            >
              <Terminal size={14} />
            </button>

            {!isBusy ? (
              <button
                type="button"
                disabled={!activeInstance || !selectedVersionId}
                onClick={onPlayClick}
                className="mc-btn-green px-3.5 py-2 font-mc text-xs font-bold flex items-center gap-1.5 disabled:opacity-45"
              >
                <Play size={13} className="fill-current" />
                <span>PLAY</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onStopClick}
                className="mc-btn-danger px-3 py-2 font-mc text-xs font-bold flex items-center gap-1.5"
              >
                <Square size={12} />
                <span>{isRunning ? 'STOP' : 'CANCEL'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Version + Game Stack Dropdowns (50/50 split on <sm, flexible inline on sm+) */}
        <div className="grid grid-cols-2 sm:flex sm:flex-1 items-center gap-1.5 min-w-0">
          {/* 1. Target Version Selector (clean Releases by default, toggle Snap/Old for all 936 chronologically) */}
          <div className="relative flex-1 sm:max-w-[220px] min-w-[120px] flex items-center gap-1">
            <div className="relative flex-1 min-w-0">
              <select
                aria-label="Select Minecraft Version"
                data-testid="playbar-version-select"
                disabled={isBusy || !activeInstance}
                value={selectedVersionId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  onSelectVersionId(nextId);
                  const found = launchableVersions.find((v) => v.id === nextId);
                  if (found?.isInstalledLocally && found.releaseType === 'modded') {
                    onSelectFlavor('installed_profile');
                  } else if (found && !found.isInstalledLocally && selectedFlavor === 'installed_profile') {
                    onSelectFlavor('fabric-iris');
                  }
                }}
                className="mc-well appearance-none w-full pl-2.5 pr-6 py-1.5 sm:py-2 font-mono text-xs font-bold text-[#f8fafc] truncate disabled:opacity-60 cursor-pointer"
              >
                {launchableVersions.length === 0 && (
                  <option value="">{activeInstance ? 'Loading...' : 'No Instance'}</option>
                )}
                {installedProfiles.length > 0 && (
                  <optgroup label="Installed Profiles" className="bg-[#121614] text-[#86efac]">
                    {installedProfiles.map((v) => (
                      <option key={v.id} value={v.id} className="bg-[#121614] text-white">
                        {v.label}
                      </option>
                    ))}
                  </optgroup>
                )}
                {!showAllVersionTypes && onlineReleases.length > 0 && (
                  <optgroup label={`Releases · New → Old (${onlineReleases.length})`} className="bg-[#121614] text-[#56f2e2]">
                    {onlineReleases.map((v) => (
                      <option key={v.id} value={v.id} className="bg-[#121614] text-white">
                        {v.label || `MC ${v.gameVersion}`}
                      </option>
                    ))}
                  </optgroup>
                )}
                {showAllVersionTypes && (
                  <optgroup
                    label={`All Versions · New → Old (${onlineReleases.length + onlineSnapshots.length + onlineOldVersions.length})`}
                    className="bg-[#121614] text-[#fde047]"
                  >
                    {launchableVersions
                      .filter((v) => !v.isInstalledLocally)
                      .map((v) => (
                        <option key={v.id} value={v.id} className="bg-[#121614] text-white">
                          {v.label || v.gameVersion}
                        </option>
                      ))}
                  </optgroup>
                )}
              </select>
              <ChevronDown
                size={12}
                className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#9ec4bb]"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowAllVersionTypes((prev) => !prev)}
              title={
                showAllVersionTypes
                  ? 'Showing all Minecraft versions (including Snapshots, Beta & Alpha). Click for stable Releases only.'
                  : 'Click to show Snapshots, Pre-Releases, Beta & Alpha versions'
              }
              className={`shrink-0 px-2 py-1.5 sm:py-2 text-[10px] font-mono font-bold border-2 border-black ${
                showAllVersionTypes ? 'bg-[#fde047] text-black' : 'bg-[#1a1f26] text-[#9ec4bb] hover:text-white'
              }`}
            >
              {showAllVersionTypes ? 'ALL' : 'REL'}
            </button>
          </div>

          {/* 2. Ready-to-Play Optimization / Shader Stack */}
          <div
            className="relative flex-1 sm:max-w-[180px] min-w-[100px]"
            title={`${activeFlavorPreset.description} (Iris+Sodium & Oculus+Embeddium run OptiFine shaderpacks with better FPS!)`}
          >
            <select
              aria-label="Select Mod Stack or Vanilla"
              data-testid="playbar-flavor-select"
              disabled={isBusy || !activeInstance}
              value={selectedFlavor}
              onChange={(e) => onSelectFlavor(e.target.value as GameFlavorId)}
              className="mc-well appearance-none w-full pl-2.5 pr-6 py-1.5 sm:py-2 font-mono text-xs font-bold text-[#56f2e2] truncate disabled:opacity-60 cursor-pointer"
            >
              {GAME_FLAVOR_PRESETS.map((preset) => (
                <option
                  key={preset.id}
                  value={preset.id}
                  disabled={
                    preset.id === 'installed_profile' && !selectedVersionObj?.isInstalledLocally
                  }
                  className="bg-[#121614] text-white"
                >
                  {preset.shortLabel}
                </option>
              ))}
            </select>
            <ChevronDown
              size={12}
              className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#56f2e2]"
            />
          </div>
        </div>

        {/* Center Telemetry / Live XP Progress Bar (shown only on 2xl+ or while preparing so dropdowns never collide) */}
        <div className={`${isPreparing || progressState.error ? 'flex' : 'hidden 2xl:flex'} flex-1 flex-col justify-center min-w-[120px] max-w-xs px-2`}>
          {isPreparing ? (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px] font-mono mc-panel-text font-bold">
                <span className="truncate">{progressState.message}</span>
                <span>{progressState.percentage}%</span>
              </div>
              <div className="mc-xp-bar">
                <div
                  className="mc-xp-fill"
                  style={{ width: `${Math.max(4, progressState.percentage)}%` }}
                />
                <div className="mc-xp-notches" />
              </div>
            </div>
          ) : progressState.error ? (
            <div className="flex items-center gap-1.5 text-[11px] font-mono bg-[#451212] text-[#fecaca] px-2 py-1 border border-black truncate">
              <AlertTriangle size={13} className="shrink-0 text-[#f87171]" />
              <span className="truncate">{progressState.error}</span>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-2 text-[11px] font-mono mc-panel-muted tabular-nums truncate">
              <span className="px-2 py-0.5 bg-[#121614] text-[#56f2e2] border border-black font-bold" title="Game Memory">
                {Math.round(ramAllocationMB / 1024)} GB RAM
              </span>
              <span className="truncate">
                {isRunning
                  ? `PID ${progressState.pid ?? ''}`
                  : activeFlavorPreset.shortLabel}
              </span>
            </div>
          )}
        </div>

        {/* Desktop / Tablet (sm+) Right CTA: Queue, Console & Big PLAY / STOP */}
        <div className="hidden sm:flex items-center gap-2 shrink-0 ml-auto">
          {activeDownloadsCount > 0 && (
            <button
              type="button"
              onClick={onOpenDownloadManager}
              className="mc-btn px-2 py-1.5 text-xs font-mono font-bold flex items-center gap-1"
              title="Active Mod Downloads"
            >
              <Download size={13} />
              <span>{activeDownloadsCount}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenConsoleModal}
            data-testid="playbar-console-btn"
            className="mc-btn px-2.5 py-2 text-xs font-bold flex items-center gap-1.5 shrink-0"
            title="Open Game Console Logs"
          >
            <Terminal size={14} />
            <span className="hidden lg:inline">Console</span>
          </button>

          {primaryExternalLauncher && onLaunchExternalLauncher && (
            <button
              type="button"
              onClick={() => onLaunchExternalLauncher(primaryExternalLauncher.exePath)}
              data-testid="playbar-external-btn"
              className="hidden lg:flex mc-btn-sculk px-2.5 py-2 text-xs font-bold items-center gap-1.5 shrink-0"
              title={`Open ${primaryExternalLauncher.name} (${primaryExternalLauncher.exePath})`}
            >
              <ExternalLink size={13} />
              <span className="hidden xl:inline">Open {primaryExternalLauncher.source === 'legacy' ? 'Legacy' : 'App'}</span>
            </button>
          )}

          {!isBusy ? (
            <button
              type="button"
              disabled={!activeInstance || !selectedVersionId}
              onClick={onPlayClick}
              data-testid="playbar-play-btn"
              className="mc-btn-green px-5 lg:px-6 py-2 font-mc text-sm font-bold flex items-center gap-2 tracking-wide disabled:opacity-45"
            >
              <Play size={15} className="fill-current" />
              <span>PLAY</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onStopClick}
              data-testid="playbar-stop-btn"
              className="mc-btn-danger px-4 lg:px-5 py-2 font-mc text-sm font-bold flex items-center gap-2"
            >
              <Square size={14} />
              <span>{isRunning ? 'STOP' : 'CANCEL'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Slim Progress Strip visible on <xl when preparing/downloading */}
      {isPreparing && (
        <div className="xl:hidden w-full space-y-1 pt-0.5">
          <div className="flex items-center justify-between text-[10px] font-mono mc-panel-text font-bold">
            <span className="truncate">{progressState.message}</span>
            <span>{progressState.percentage}%</span>
          </div>
          <div className="mc-xp-bar">
            <div
              className="mc-xp-fill"
              style={{ width: `${Math.max(4, progressState.percentage)}%` }}
            />
            <div className="mc-xp-notches" />
          </div>
        </div>
      )}
    </footer>
  );
};
