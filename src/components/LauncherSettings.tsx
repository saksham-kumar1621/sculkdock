import React, { useState, useEffect } from 'react';
import { Copy, Activity, RefreshCw, Sparkles } from 'lucide-react';
import {
  McRedstoneIcon,
  McFolderIcon,
  McCheckIcon,
  McAnvilIcon,
  McChestIcon,
  McSwordIcon,
} from './McIcons';
import { AppMemoryStats, AppSettings, AppUpdateInfo, InstalledMod, MinecraftInstance, ModLoader } from '../types';
import { formatBytes } from '../utils/format';
import { RuntimeSetupPanel } from './RuntimeSetupPanel';

interface LauncherSettingsProps {
  settings: AppSettings;
  activeInstance: MinecraftInstance | null;
  installedMods?: InstalledMod[];
  onSaveSettings: (settings: Partial<AppSettings>) => void;
  onOpenFolder: (path: string) => void;
  onOpenInstanceModal: () => void;
  mcTheme?: 'dark' | 'classic';
  onToggleMcTheme?: () => void;
  activeLoader?: ModLoader;
  activeVersion?: string;
  onRequestInstallLoader?: (
    loader: Exclude<ModLoader, 'all'>,
    gameVersion: string,
    loaderVersion?: string
  ) => void;
  onRequestInstallJava?: (major: 8 | 17 | 21) => void;
  onRequestBindJava?: (javaExePath: string) => void;
  isRuntimeBusy?: boolean;
  runtimeRefreshTrigger?: number;
  appUpdateInfo?: AppUpdateInfo | null;
  appCurrentVersion?: string;
  isCheckingAppUpdate?: boolean;
  onCheckAppUpdates?: () => void;
  onOpenAppUpdateModal?: () => void;
}

type SettingsTabId = 'general' | 'jvm' | 'network' | 'storage' | 'privacy';

export const LauncherSettings: React.FC<LauncherSettingsProps> = ({
  settings,
  activeInstance,
  installedMods = [],
  onSaveSettings,
  onOpenFolder,
  onOpenInstanceModal,
  mcTheme = 'dark',
  onToggleMcTheme,
  activeLoader = 'fabric',
  activeVersion = '1.20.1',
  onRequestInstallLoader,
  onRequestInstallJava,
  onRequestBindJava,
  isRuntimeBusy = false,
  runtimeRefreshTrigger = 0,
  appUpdateInfo = null,
  appCurrentVersion = '1.0.3',
  isCheckingAppUpdate = false,
  onCheckAppUpdates,
  onOpenAppUpdateModal,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<SettingsTabId>('general');
  const [ramAllocation, setRamAllocation] = useState<number>(settings.ramAllocationMB || 8192);
  const [autoResolve, setAutoResolve] = useState<boolean>(settings.autoResolveDependencies ?? true);
  const [keepOpen, setKeepOpen] = useState<boolean>(settings.keepLauncherOpen ?? true);
  const [checkUpdates, setCheckUpdates] = useState<boolean>(settings.checkUpdatesOnLaunch ?? true);
  const [maxDownloads, setMaxDownloads] = useState<number>(settings.maxConcurrentDownloads || 3);
  const [maxSnapshots, setMaxSnapshots] = useState<number>(settings.maxSnapshots || 12);
  const [lowRamMode, setLowRamMode] = useState<'auto' | 'on' | 'off'>(settings.lowRamMode || 'auto');
  const [startupAnimation, setStartupAnimation] = useState<boolean>(settings.startupAnimation !== false);
  const [memStats, setMemStats] = useState<AppMemoryStats | null>(null);
  const [isTrimmingMem, setIsTrimmingMem] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState<boolean>(false);
  const [copiedFlags, setCopiedFlags] = useState<boolean>(false);
  const [apiPingMs, setApiPingMs] = useState<number | null>(null);
  const [isPinging, setIsPinging] = useState<boolean>(false);
  const [fpsStatus, setFpsStatus] = useState<{
    hasOptionsTxt: boolean;
    hasBackup: boolean;
    currentSettings: Record<string, string>;
    jvmRecommendation: {
      totalRamGB: number;
      cpuCores: number;
      recommendedMinMB: number;
      recommendedMaxMB: number;
      gcProfile: string;
      jvmArgs: string;
      explanation: string;
    } | null;
  } | null>(null);
  const [fpsBusy, setFpsBusy] = useState(false);
  const [fpsNotice, setFpsNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!activeInstance?.rootPath || !window.api.fpsOptimizer) return;
    window.api.fpsOptimizer
      .getStatus(activeInstance.rootPath)
      .then((st: any) => setFpsStatus(st || null))
      .catch(() => {});
  }, [activeInstance?.rootPath]);

  useEffect(() => {
    setRamAllocation(settings.ramAllocationMB || 8192);
    setAutoResolve(settings.autoResolveDependencies ?? true);
    setKeepOpen(settings.keepLauncherOpen ?? true);
    setCheckUpdates(settings.checkUpdatesOnLaunch ?? true);
    setMaxDownloads(settings.maxConcurrentDownloads || 3);
    setMaxSnapshots(settings.maxSnapshots || 12);
    setLowRamMode(settings.lowRamMode || 'auto');
    setStartupAnimation(settings.startupAnimation !== false);
  }, [settings]);

  useEffect(() => {
    let mounted = true;
    const loadStats = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      window.api.system
        .getMemoryStats()
        .then((stats) => {
          if (mounted) setMemStats(stats);
        })
        .catch(() => {});
    };
    loadStats();
    const id = setInterval(loadStats, 8000);
    return () => {
      mounted = false;
      clearInterval(id);
    };
  }, []);

  const handleTrimMemory = async () => {
    setIsTrimmingMem(true);
    try {
      const stats = await window.api.system.trimMemory();
      setMemStats(stats);
    } finally {
      setIsTrimmingMem(false);
    }
  };

  const measureModrinthLatency = async () => {
    setIsPinging(true);
    const t0 = performance.now();
    try {
      const res = await fetch('https://api.modrinth.com/');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setApiPingMs(Math.round(performance.now() - t0));
    } catch {
      setApiPingMs(null);
    } finally {
      setIsPinging(false);
    }
  };

  useEffect(() => {
    measureModrinthLatency();
  }, []);

  const handleSave = () => {
    onSaveSettings({
      autoResolveDependencies: autoResolve,
      checkUpdatesOnLaunch: checkUpdates,
      maxConcurrentDownloads: maxDownloads,
      ramAllocationMB: ramAllocation,
      keepLauncherOpen: keepOpen,
      maxSnapshots,
      lowRamMode,
      startupAnimation,
    });
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 2000);
  };

  const jvmFlags = `-Xmx${ramAllocation}M -Xms2048M`;

  const handleCopyFlags = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(jvmFlags);
        setCopiedFlags(true);
        setTimeout(() => setCopiedFlags(false), 1800);
      }
    } catch {
      // Clipboard restricted
    }
  };

  const ramGB = (ramAllocation / 1024).toFixed(1);
  const ramRatio = Math.min(100, Math.round((ramAllocation / 16384) * 100));
  const totalModBytes = installedMods.reduce((sum, m) => sum + (m.fileSize || 0), 0);

  const subTabs: {
    id: SettingsTabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
  }[] = [
    { id: 'general', label: 'General', icon: McRedstoneIcon },
    { id: 'jvm', label: 'Game & RAM', icon: McAnvilIcon, badge: `${ramGB.replace(/\.0$/, '')} GB` },
    { id: 'network', label: 'Downloads', icon: McChestIcon },
    { id: 'storage', label: 'Folders', icon: McFolderIcon },
    { id: 'privacy', label: 'Safety', icon: McSwordIcon },
  ];

  const activeTabMeta = subTabs.find((t) => t.id === activeSubTab) || subTabs[0];
  const showAllOr = (tab: SettingsTabId) => activeSubTab === 'general' || activeSubTab === tab;

  const ramPresets = [
    { mb: 4096, label: '4 GB' },
    { mb: 6144, label: '6 GB' },
    { mb: 8192, label: '8 GB' },
    { mb: 12288, label: '12 GB' },
    { mb: 16384, label: '16 GB' },
  ];

  return (
    <div className="flex flex-col xl:flex-row gap-6 w-full max-w-6xl mx-auto select-none pb-8">
      {/* Left Navigation Panel */}
      <div className="w-full xl:w-64 flex-shrink-0 mc-panel p-4 space-y-5 self-start">
        <div className="space-y-1">
          <div className="inline-flex items-center space-x-1.5 px-2 py-0.5 bg-[#193b14] text-[#55ff55] border border-[#3d7a31] text-xs font-mono">
            <McRedstoneIcon className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Options</span>
          </div>
          <h2 className="text-xl font-bold mc-panel-text tracking-[-0.02em]">Settings</h2>
          <p className="text-xs font-mono mc-panel-muted leading-snug">
            Game memory, performance presets, folders, and updates. Click Save Settings to keep changes.
          </p>
        </div>

        <nav aria-label="Settings sections" className="space-y-1.5">
          {subTabs.map((tab) => {
            const Icon = tab.icon;
            const isSelected = activeSubTab === tab.id;
            return (
              <button
                type="button"
                key={tab.id}
                onClick={() => setActiveSubTab(tab.id)}
                className={`w-full flex items-center justify-between px-3 py-2 text-xs ${
                  isSelected ? 'mc-btn-green' : 'mc-btn'
                }`}
              >
                <div className="flex items-center space-x-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate whitespace-nowrap">{tab.label}</span>
                </div>
                {tab.badge && (
                  <span className="text-[11px] font-mono tabular-nums text-[#ffffa0] whitespace-nowrap shrink-0 ml-2">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Compact Diagnostics Slot */}
        <div className="pt-3 border-t-2 border-black/35 space-y-2">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="mc-panel-text font-bold">Engine Health</span>
            <button
              type="button"
              onClick={measureModrinthLatency}
              disabled={isPinging}
              className="mc-btn px-2 py-0.5 text-[10px] flex items-center gap-1"
            >
              <Activity className="w-3 h-3" aria-hidden="true" />
              <span>{isPinging ? '...' : 'Ping'}</span>
            </button>
          </div>
          <div className="mc-slot p-2.5 space-y-1.5 text-xs font-mono tabular-nums">
            <div className="flex justify-between text-slate-300">
              <span>Mirror</span>
              <span className="text-[#55ff55]">
                {apiPingMs !== null ? 'Online' : isPinging ? 'Checking' : 'Offline'}
              </span>
            </div>
            <div className="flex justify-between text-slate-300">
              <span>Hash</span>
              <span className="text-[#55ff55]">SHA-512</span>
            </div>
            <div className="flex justify-between text-slate-300">
              <span>Latency</span>
              <span className="text-[#ffffa0]">
                {apiPingMs !== null ? `${apiPingMs}ms` : '—'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Right Preferences Slab */}
      <div className="flex-1 min-w-0 mc-panel p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b-2 border-black/35">
          <div>
            <p className="text-xs font-mono text-[#55ff55] bg-black/55 px-2 py-0.5 border border-black inline-block">
              Options / {activeTabMeta.label}
            </p>
            <h3 className="text-lg font-bold mc-panel-text tracking-tight mt-1">
              {activeTabMeta.label} Settings
            </h3>
          </div>

          <button
            type="button"
            onClick={handleSave}
            className="mc-btn-green px-4 py-2 text-xs flex items-center gap-1.5"
          >
            <McCheckIcon className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{savedFeedback ? 'Settings Saved' : 'Save Settings'}</span>
          </button>
        </div>

        <div className="mc-well p-4 sm:p-5 space-y-6">
          {/* GUI Style Selector */}
          {activeSubTab === 'general' && onToggleMcTheme && (
            <section className="mc-slot p-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h4 className="text-xs font-bold text-white">Minecraft GUI Palette</h4>
                <p className="text-xs font-mono text-slate-300 mt-0.5">
                  Switch between Dark Deepslate UI and Classic Minecraft Stone (#C6C6C6) menus.
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleMcTheme}
                className="mc-btn px-3.5 py-2 text-xs font-mono"
              >
                Active: {mcTheme === 'classic' ? 'Classic Stone #C6C6C6' : 'Dark Deepslate'}
              </button>
            </section>
          )}

          {/* Ultra-Low RAM Mode & Live Memory Trimmer */}
          {activeSubTab === 'general' && (
            <section className="mc-slot p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="text-xs font-bold text-white">Ultra-Low RAM Mode</h4>
                  <p className="text-xs font-mono text-slate-300 mt-0.5">
                    Drops backdrop blurs, wallpaper texture, idle pulses, and pauses animations so Minecraft &amp; servers get maximum RAM.
                  </p>
                </div>
                <select
                  aria-label="Ultra-Low RAM Mode"
                  value={lowRamMode}
                  onChange={(e) => {
                    const next = e.target.value as 'auto' | 'on' | 'off';
                    setLowRamMode(next);
                    onSaveSettings({ lowRamMode: next });
                  }}
                  className="mc-slot text-white text-xs font-mono px-3 py-1.5"
                >
                  <option value="auto">Auto (ON for ≤8 GB PCs)</option>
                  <option value="on">Always ON (Lowest RAM)</option>
                  <option value="off">OFF (Visual Effects)</option>
                </select>
              </div>

              <div className="mc-slot p-3.5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-bold text-white">Startup Animation</p>
                  <p className="text-xs font-mono text-slate-400">
                    Plays the SculkDock logo assembly splash once on fresh launch (lightweight in Potato Mode).
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="toggle-startup-animation"
                  onClick={() => {
                    const next = !startupAnimation;
                    setStartupAnimation(next);
                    try {
                      window.localStorage.setItem('sculkdock-startup-animation', String(next));
                    } catch {
                      // ignore storage restriction
                    }
                    onSaveSettings({ startupAnimation: next });
                  }}
                  aria-label="Toggle startup splash animation"
                  className={`px-3 py-1 text-xs font-mono shrink-0 ${
                    startupAnimation ? 'mc-btn-green' : 'mc-btn'
                  }`}
                >
                  {startupAnimation ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-black/30">
                <div className="text-xs font-mono text-slate-300 tabular-nums">
                  {memStats && memStats.totalWorkingMB > 0 ? (
                    <>
                      App RAM: <strong className="text-[#55ff55]">{memStats.totalWorkingMB} MB</strong>{' '}
                      <span className="text-slate-400">
                        (Main {memStats.mainMB} · UI {memStats.rendererMB} · GPU {memStats.gpuMB} MB)
                      </span>
                    </>
                  ) : (
                    <span className="text-slate-400">Desktop memory meter ready in Electron app.</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleTrimMemory}
                  disabled={isTrimmingMem}
                  className="mc-btn px-3 py-1.5 text-xs font-mono disabled:opacity-50"
                >
                  {isTrimmingMem ? 'Trimming...' : 'Free RAM Now'}
                </button>
              </div>
            </section>
          )}

          {/* SECTION 1: Directories & Storage */}
          {showAllOr('storage') && (
            <section className="space-y-3 border-b border-obsidian-800 pb-5">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-white">Target Directories</h4>
                  <p className="text-xs font-mono text-slate-400">
                    Storage destination for bound Minecraft instances and mod archives.
                  </p>
                </div>
                <span className="text-xs font-mono text-[#55ff55]">Userland Safe</span>
              </div>

              <div className="space-y-2">
                <label htmlFor="active-mods-dir" className="text-xs font-mono text-slate-300 block">
                  Active Instance Mods Directory
                </label>
                <div className="flex items-center gap-2 mc-slot p-1.5">
                  <McFolderIcon className="w-4 h-4 ml-2 shrink-0" aria-hidden="true" />
                  <input
                    id="active-mods-dir"
                    type="text"
                    readOnly
                    value={activeInstance?.modsPath || '%APPDATA%\\.minecraft\\mods'}
                    className="bg-transparent text-white font-mono text-xs flex-1 focus:outline-none px-1 py-1"
                  />
                  <button
                    type="button"
                    onClick={() => onOpenFolder(activeInstance?.modsPath || '')}
                    className="mc-btn px-3 py-1.5 text-xs font-mono flex items-center gap-1.5"
                  >
                    <McFolderIcon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Open</span>
                  </button>
                </div>
                <div className="flex items-center justify-between text-xs pt-1 font-mono">
                  <span className="text-slate-300 tabular-nums">
                    Footprint: <strong className="text-[#ffffa0]">{formatBytes(totalModBytes)}</strong> across {installedMods.length} files
                  </span>
                  <button
                    type="button"
                    onClick={onOpenInstanceModal}
                    className="mc-btn px-2.5 py-1 text-xs"
                  >
                    Switch Instance
                  </button>
                </div>
              </div>

              <div className="mc-slot p-3.5 flex items-center justify-between gap-4">
                <div>
                  <label htmlFor="snapshot-retention-select" className="text-xs font-bold text-white block">
                    Vault Snapshot Retention Limit
                  </label>
                  <p className="text-xs font-mono text-slate-400">
                    Oldest automatic pre-switch/pre-fix snapshots prune cleanly above this count.
                  </p>
                </div>
                <select
                  id="snapshot-retention-select"
                  value={maxSnapshots}
                  onChange={(e) => setMaxSnapshots(Number(e.target.value))}
                  className="mc-slot text-white text-xs font-mono px-3 py-1.5"
                >
                  {[5, 8, 12, 20, 30].map((n) => (
                    <option key={n} value={n}>
                      {n} snapshots
                    </option>
                  ))}
                </select>
              </div>
            </section>
          )}

          {/* SECTION 2: Orchestration & JVM Allocation */}
          {showAllOr('jvm') && (
            <section className="space-y-4 border-b border-obsidian-800 pb-5">
              <div>
                <h4 className="text-sm font-bold text-white">Mods &amp; Game Memory</h4>
                <p className="text-xs font-mono text-slate-400">
                  Automatic required-mod downloads and how much RAM Minecraft can use.
                </p>
              </div>

              <div className="space-y-3">
                <div className="mc-slot p-3.5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold text-white">Install Required Mods Automatically</p>
                    <p className="text-xs font-mono text-slate-400">
                      Automatically downloads helper mods (like Fabric API or Cloth Config) when a mod needs them.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAutoResolve(!autoResolve)}
                    aria-label="Toggle auto-resolve dependencies"
                    className={`px-3 py-1 text-xs font-mono shrink-0 ${
                      autoResolve ? 'mc-btn-green' : 'mc-btn'
                    }`}
                  >
                    {autoResolve ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div className="mc-slot p-3.5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold text-white">Keep Client Active in Background</p>
                    <p className="text-xs font-mono text-slate-400">
                      Preserves background verification queue after mods are staged.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setKeepOpen(!keepOpen)}
                    aria-label="Toggle keep client active"
                    className={`px-3 py-1 text-xs font-mono shrink-0 ${
                      keepOpen ? 'mc-btn-green' : 'mc-btn'
                    }`}
                  >
                    {keepOpen ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>

              {/* Visual JVM Memory Allocation XP Widget */}
              <div className="mc-slot p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <label htmlFor="jvm-ram-range" className="text-xs font-bold text-white block">
                      Game Memory
                    </label>
                    <p className="text-xs font-mono text-slate-400">
                      Recommended for most setups: 4 GB - 8 GB (more for heavy modpacks).
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="text-lg font-bold text-[#55ff55] font-mono">{ramAllocation} MB</span>
                    <span className="text-xs text-[#ffffa0] block font-mono">({ramGB} GB)</span>
                  </div>
                </div>

                {/* Preset Quick Chips */}
                <div className="flex flex-wrap gap-1.5">
                  {ramPresets.map((preset) => (
                    <button
                      type="button"
                      key={preset.mb}
                      onClick={() => setRamAllocation(preset.mb)}
                      className={`px-3 py-1 text-xs font-mono ${
                        ramAllocation === preset.mb ? 'mc-btn-green' : 'mc-btn'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                {/* Minecraft XP Bar */}
                <div className="mc-xp-bar">
                  <div className="mc-xp-fill" style={{ width: `${ramRatio}%` }} />
                  <div className="mc-xp-notches" />
                </div>

                <input
                  id="jvm-ram-range"
                  type="range"
                  min="2048"
                  max="16384"
                  step="512"
                  value={ramAllocation}
                  onChange={(e) => setRamAllocation(Number(e.target.value))}
                  className="w-full h-2 appearance-none cursor-pointer bg-black border border-obsidian-750 accent-[#55ff55]"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300 font-mono pt-2 border-t border-obsidian-800">
                  <span className="text-xs font-mono text-slate-400">Memory Management (Advanced):</span>
                  <div className="flex items-center gap-2">
                    <code className="text-[#55ff55]">{jvmFlags}</code>
                    <button
                      type="button"
                      onClick={handleCopyFlags}
                      aria-label="Copy JVM arguments"
                      className="mc-btn inline-flex items-center space-x-1 px-2.5 py-1 text-xs"
                    >
                      {copiedFlags ? (
                        <>
                          <McCheckIcon className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" aria-hidden="true" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {onRequestInstallJava && onRequestBindJava && (
                <RuntimeSetupPanel
                  activeInstance={activeInstance}
                  activeLoader={activeLoader}
                  activeVersion={activeVersion}
                  mode="java-only"
                  onRequestInstallLoader={onRequestInstallLoader}
                  onRequestInstallJava={onRequestInstallJava}
                  onRequestBindJava={onRequestBindJava}
                  isBusy={isRuntimeBusy}
                  refreshTrigger={runtimeRefreshTrigger}
                />
              )}
            </section>
          )}

          {/* SECTION 3: Network & Concurrent Streams */}
          {showAllOr('network') && (
            <section className="space-y-4 border-b border-obsidian-800 pb-5">
              <div>
                <h4 className="text-sm font-bold text-white">Network &amp; Concurrent Streams</h4>
                <p className="text-xs font-mono text-slate-400">
                  Configure simultaneous Modrinth CDN transfers and launch update checks.
                </p>
              </div>

              <div className="mc-slot p-3.5 flex items-center justify-between gap-4">
                <div>
                  <label htmlFor="concurrent-dl-select" className="text-xs font-bold text-white block">
                    Max Concurrent Downloads
                  </label>
                  <p className="text-xs font-mono text-slate-400">
                    Controls parallel streams when installing multi-mod preset bundles.
                  </p>
                </div>
                <select
                  id="concurrent-dl-select"
                  value={maxDownloads}
                  onChange={(e) => setMaxDownloads(Number(e.target.value))}
                  className="mc-slot text-white text-xs font-mono px-3 py-1.5"
                >
                  {[1, 2, 3, 4, 6].map((n) => (
                    <option key={n} value={n}>
                      {n} streams
                    </option>
                  ))}
                </select>
              </div>

              <div className="mc-slot p-3.5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-bold text-white">Check Mod Updates on Launch</p>
                  <p className="text-xs font-mono text-slate-400">
                    Queries Modrinth version_files by local hash on startup.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCheckUpdates(!checkUpdates)}
                  aria-label="Toggle update checks on launch"
                  className={`px-3 py-1 text-xs font-mono shrink-0 ${
                    checkUpdates ? 'mc-btn-green' : 'mc-btn'
                  }`}
                >
                  {checkUpdates ? 'ON' : 'OFF'}
                </button>
              </div>

              {onCheckAppUpdates && (
                <div className="mc-slot p-3.5 flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs font-bold text-white">SculkDock App Updates</p>
                      <span
                        className={`px-1.5 py-0.5 text-[10px] font-mono border ${
                          appUpdateInfo?.hasUpdate
                            ? 'bg-[#193b14] text-[#55ff55] border-[#3d7a31] font-bold'
                            : 'bg-black/60 text-slate-300 border-black'
                        }`}
                      >
                        {appUpdateInfo?.hasUpdate
                          ? `New v${appUpdateInfo.latestVersion} Ready!`
                          : `v${appCurrentVersion} Installed`}
                      </span>
                    </div>
                    <p className="text-xs font-mono text-slate-400 mt-0.5">
                      {appUpdateInfo?.hasUpdate
                        ? `${appUpdateInfo.releaseName} is available on GitHub Releases.`
                        : appUpdateInfo?.checkedAt
                          ? `Last checked ${new Date(appUpdateInfo.checkedAt).toLocaleTimeString()} via GitHub Releases.`
                          : 'Checks official GitHub Releases for newer SculkDock versions.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {appUpdateInfo?.hasUpdate && onOpenAppUpdateModal && (
                      <button
                        type="button"
                        onClick={onOpenAppUpdateModal}
                        className="mc-btn-green px-3 py-1.5 text-xs font-bold flex items-center gap-1.5"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>View Update</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onCheckAppUpdates}
                      disabled={isCheckingAppUpdate}
                      data-testid="settings-check-updates-btn"
                      className="mc-btn px-3 py-1.5 text-xs font-mono flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isCheckingAppUpdate ? 'animate-spin' : ''}`} />
                      <span>{isCheckingAppUpdate ? 'Checking...' : 'Check Updates'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* FPS Optimizer & Hardware-Aware JVM GC Tuner */}
              {activeInstance?.rootPath && (
                <div className="mc-slot p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-white">FPS Optimizer (Safe options.txt Presets)</p>
                      <p className="text-[11px] font-mono text-slate-400">
                        Preserves all keybinds &amp; unknown lines. Original options.txt is backed up automatically.
                      </p>
                    </div>
                    {fpsStatus?.hasBackup && (
                      <button
                        type="button"
                        disabled={fpsBusy}
                        onClick={async () => {
                          setFpsBusy(true);
                          setFpsNotice(null);
                          try {
                            const res = await window.api.fpsOptimizer.restoreOptions(activeInstance.rootPath);
                            setFpsStatus(res.status);
                            setFpsNotice('Restored original options.txt backup.');
                          } catch (err: any) {
                            setFpsNotice(err?.message || 'Restore failed.');
                          } finally {
                            setFpsBusy(false);
                          }
                        }}
                        className="mc-btn px-2.5 py-1 text-[10px] font-mono"
                      >
                        Restore Backup
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(
                      [
                        ['potato', 'Potato', 'RD 6 · Fast'],
                        ['balanced', 'Balanced', 'RD 10 · Smooth'],
                        ['pvp', 'PvP', 'RD 8 · Max FPS'],
                        ['quality', 'Quality', 'RD 16 · Fancy'],
                      ] as const
                    ).map(([id, label, hint]) => (
                      <button
                        key={id}
                        type="button"
                        disabled={fpsBusy}
                        onClick={async () => {
                          setFpsBusy(true);
                          setFpsNotice(null);
                          try {
                            const res = await window.api.fpsOptimizer.applyPreset(activeInstance.rootPath, id);
                            setFpsStatus(res.status);
                            setFpsNotice(`Applied ${label} preset (${res.settingsCount} settings updated).`);
                          } catch (err: any) {
                            setFpsNotice(err?.message || 'Preset failed.');
                          } finally {
                            setFpsBusy(false);
                          }
                        }}
                        className="mc-btn px-2.5 py-2 text-left disabled:opacity-50"
                      >
                        <div className="text-xs font-bold text-white">{label}</div>
                        <div className="text-[10px] font-mono text-slate-400">{hint}</div>
                      </button>
                    ))}
                  </div>

                  {fpsNotice && (
                    <p className="text-[11px] font-mono text-[#86efac]">{fpsNotice}</p>
                  )}

                  {fpsStatus?.jvmRecommendation && (
                    <div className="bg-black/50 border border-obsidian-750 p-2.5 space-y-1 text-[11px] font-mono">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[#55ffff] font-bold">
                          Recommended: {fpsStatus.jvmRecommendation.gcProfile} ({fpsStatus.jvmRecommendation.recommendedMaxMB} MB)
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await navigator.clipboard.writeText(fpsStatus.jvmRecommendation!.jvmArgs).catch(() => {});
                            setFpsNotice('Copied recommended JVM GC flags to clipboard.');
                          }}
                          className="mc-btn px-2 py-0.5 text-[10px]"
                        >
                          Copy Flags
                        </button>
                      </div>
                      <p className="text-slate-400 text-[10px]">{fpsStatus.jvmRecommendation.explanation}</p>
                      <code className="block text-[10px] text-slate-200 break-all">{fpsStatus.jvmRecommendation.jvmArgs}</code>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* SECTION 4: Privacy & Cryptographic Enforcement */}
          {showAllOr('privacy') && (
            <section className="space-y-4">
              <div>
                <h4 className="text-sm font-bold text-white">
                  Safety &amp; File Integrity Checks
                </h4>
                <p className="text-xs font-mono text-slate-400">
                  How SculkDock verifies downloads and limits network access.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="mc-slot p-4 space-y-1.5">
                  <p className="font-bold text-[#55ff55]">File Integrity Verified</p>
                  <p className="text-xs font-mono text-slate-300 leading-snug">
                    Downloaded mod files are checked against official SHA-512/SHA-1 hashes to detect corruption or tampering.
                  </p>
                </div>
                <div className="mc-slot p-4 space-y-1.5">
                  <p className="font-bold text-[#ffffa0]">No Tracking</p>
                  <p className="text-xs font-mono text-slate-300 leading-snug">
                    No analytics or ad trackers. Downloads come from official Modrinth, Mojang, PaperMC, and Eclipse Temurin sources.
                  </p>
                </div>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
