import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Cpu, HardDrive, Monitor, Sparkles, AlertTriangle, Download } from 'lucide-react';
import {
  McAnvilIcon,
  McCheckIcon,
  McChestIcon,
  McEmeraldIcon,
  McRefreshIcon,
  McSwordIcon,
} from './McIcons';
import {
  ModLoader,
  ModSearchResult,
  ModpackAdvisorResult,
  ModpackPlaystyle,
  PresetBundle,
  SystemHardwareProfile,
} from '../types';
import { SpotlightPanel } from './ui/SpotlightPanel';
import { formatNumber, sanitizeMcVersion } from '../utils/format';
import { getFitBadgeClasses } from '../utils/hardwareAdvisor';

interface QuickPresetsProps {
  activeLoader: ModLoader;
  activeVersion: string;
  ramAllocationMB?: number;
  initialHardware?: SystemHardwareProfile | null;
  onChangeRam?: (ramMB: number) => void;
  onInstallBundle: (bundle: PresetBundle) => void;
  installingBundleId: string | null;
  installedBundleIds: Set<string>;
  onInstallLiveModpack?: (mod: ModSearchResult) => void;
  onInspectLiveModpack?: (mod: ModSearchResult) => void;
  onBrowseAllModpacks?: () => void;
  onHardwareLoaded?: (profile: SystemHardwareProfile) => void;
}

const PLAYSTYLE_OPTIONS: Array<{ id: 'all' | ModpackPlaystyle; label: string; desc: string }> = [
  { id: 'all', label: 'Best Overall', desc: 'Ranked by your PC specs' },
  { id: 'fps', label: 'Max FPS', desc: 'Potato & smooth frame pacing' },
  { id: 'vanilla_plus', label: 'Vanilla+', desc: 'Lightweight QoL tweaks' },
  { id: 'shaders', label: 'Shaders', desc: 'Iris + GPU lighting' },
  { id: 'heavy_modded', label: 'Heavy Modded', desc: 'Large RPG & content packs' },
];

export const QuickPresets: React.FC<QuickPresetsProps> = ({
  activeLoader,
  activeVersion,
  ramAllocationMB = 8192,
  initialHardware = null,
  onChangeRam,
  onInstallBundle,
  installingBundleId,
  installedBundleIds,
  onInstallLiveModpack,
  onInspectLiveModpack,
  onBrowseAllModpacks,
  onHardwareLoaded,
}) => {
  const effectiveLoader: Exclude<ModLoader, 'all'> =
    activeLoader === 'all' ? 'fabric' : activeLoader;
  const cleanVer = sanitizeMcVersion(activeVersion, '1.21.4');

  const [playstyle, setPlaystyle] = useState<'all' | ModpackPlaystyle>('all');
  const [advisorData, setAdvisorData] = useState<ModpackAdvisorResult | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [autoTuneRamOnInstall, setAutoTuneRamOnInstall] = useState<boolean>(true);

  const loadRecommendations = useCallback(
    async (selectedStyle: 'all' | ModpackPlaystyle, forceRefreshHw = false) => {
      setIsLoading(true);
      try {
        const result = await window.api.hardware.getModpackRecommendations(
          effectiveLoader,
          cleanVer,
          selectedStyle === 'all' ? undefined : selectedStyle,
          forceRefreshHw
        );
        setAdvisorData(result);
        onHardwareLoaded?.(result.hardware);
      } catch (err) {
        console.error('Failed loading hardware-aware modpack recommendations:', err);
      } finally {
        setIsLoading(false);
      }
    },
    [effectiveLoader, cleanVer, onHardwareLoaded]
  );

  useEffect(() => {
    loadRecommendations(playstyle, false);
  }, [playstyle, loadRecommendations]);

  const hardware = advisorData?.hardware || initialHardware;

  const filteredCurated = useMemo(() => {
    const list = advisorData?.curatedBundles || [];
    if (playstyle === 'all') return list;
    const matches = list.filter((item) => item.playstyle === playstyle);
    return matches.length > 0 ? matches : list;
  }, [advisorData, playstyle]);

  const heroRec = filteredCurated[0] || null;
  const secondaryRecs = filteredCurated.slice(1);
  const liveModpacks = advisorData?.liveModpacks || [];

  const handleEquipRecommendation = (bundle: PresetBundle, recommendedRamMB: number) => {
    if (autoTuneRamOnInstall && onChangeRam && Math.abs(ramAllocationMB - recommendedRamMB) >= 512) {
      onChangeRam(recommendedRamMB);
    }
    onInstallBundle(bundle);
  };

  const ramNeedsTuning =
    hardware && Math.abs(ramAllocationMB - hardware.recommendedJvmRamMB) >= 512;

  return (
    <div className="space-y-6 max-w-7xl mx-auto select-none">
      {/* System Hardware Telemetry Header Slab */}
      <div className="mc-panel p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 px-2 py-0.5 bg-[#193b14] text-[#55ff55] border border-[#3d7a31] text-xs font-mono">
                <McAnvilIcon className="w-4 h-4" aria-hidden="true" />
                <span>System-Aware Modpack Engine</span>
              </div>
              {hardware && (
                <span className="px-2 py-0.5 bg-black/65 text-[#ffffa0] border border-obsidian-750 text-xs font-mono font-bold">
                  {hardware.tierLabel}
                </span>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-bold mc-panel-text tracking-[-0.02em]">
              Modpacks Tuned For Your PC
            </h2>
            <p className="text-sm font-mono mc-panel-muted text-pretty max-w-2xl">
              Live hardware detection checks your RAM, CPU, GPU, and target{' '}
              <span className="text-[#55ff55] bg-black/55 px-1.5 py-0.5 border border-black font-mono">
                {effectiveLoader.toUpperCase()} {cleanVer}
              </span>{' '}
              to score every modpack and optimize Java heap headroom.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {hardware && onChangeRam && (
              <button
                type="button"
                onClick={() => onChangeRam(hardware.recommendedJvmRamMB)}
                disabled={!ramNeedsTuning}
                className={`${
                  ramNeedsTuning ? 'mc-btn-green' : 'mc-btn'
                } px-3.5 py-2 text-xs inline-flex items-center gap-1.5 disabled:opacity-75`}
                title="Set recommended safe JVM -Xmx allocation based on your PC RAM"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {ramNeedsTuning
                    ? `Auto-Tune RAM (${(hardware.recommendedJvmRamMB / 1024).toFixed(1).replace(/\.0$/, '')} GB)`
                    : `RAM Tuned (${(ramAllocationMB / 1024).toFixed(1).replace(/\.0$/, '')} GB)`}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => loadRecommendations(playstyle, true)}
              disabled={isLoading}
              className="mc-btn px-3 py-2 text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <McRefreshIcon className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Re-scan Specs</span>
            </button>
          </div>
        </div>

        {/* Hardware 4-Tile Strip */}
        {hardware ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5 text-xs font-mono">
            <div className="mc-slot p-3 flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 bg-black/65 border border-obsidian-750 flex items-center justify-center shrink-0">
                <HardDrive className="w-4 h-4 text-[#55ff55]" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="text-[10px] uppercase text-slate-400 block">Memory / Safe -Xmx</span>
                <span className="text-white font-bold block truncate">
                  {hardware.totalRamGB.toFixed(0)} GB RAM →{' '}
                  <span className="text-[#55ff55]">
                    {(hardware.recommendedJvmRamMB / 1024).toFixed(1).replace(/\.0$/, '')} GB Heap
                  </span>
                </span>
              </div>
            </div>

            <div className="mc-slot p-3 flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 bg-black/65 border border-obsidian-750 flex items-center justify-center shrink-0">
                <Cpu className="w-4 h-4 text-[#55ffff]" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="text-[10px] uppercase text-slate-400 block">Processor</span>
                <span className="text-white font-bold block truncate" title={hardware.cpuModel}>
                  {hardware.cpuThreads} Threads · {hardware.cpuModel}
                </span>
              </div>
            </div>

            <div className="mc-slot p-3 flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 bg-black/65 border border-obsidian-750 flex items-center justify-center shrink-0">
                <Monitor className="w-4 h-4 text-[#ffff55]" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="text-[10px] uppercase text-slate-400 block">
                  {hardware.isDedicatedGpu ? 'Dedicated GPU' : 'Integrated GPU'}
                </span>
                <span className="text-white font-bold block truncate" title={hardware.gpuName}>
                  {hardware.gpuName}
                </span>
              </div>
            </div>

            <div className="mc-slot p-3 flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 bg-black/65 border border-obsidian-750 flex items-center justify-center shrink-0">
                <McEmeraldIcon className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="text-[10px] uppercase text-slate-400 block">Shader Verdict</span>
                <span className="text-white font-bold block truncate">
                  {hardware.supportsShaders
                    ? `Ready (${hardware.recommendedShaderTier.toUpperCase()} presets)`
                    : 'Use Pure FPS (No Shaders)'}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-14 mc-slot shimmer-mask" />
            ))}
          </div>
        )}

        {hardware && hardware.warnings.length > 0 && (
          <div className="mc-slot border border-[#ffaa00]/40 bg-[#2a1f0a]/80 px-3.5 py-2 flex items-start gap-2.5 text-xs font-mono text-[#ffdd88]">
            <AlertTriangle className="w-4 h-4 text-[#ffaa00] shrink-0 mt-0.5" aria-hidden="true" />
            <span>{hardware.warnings[0]}</span>
          </div>
        )}

        {/* Playstyle Chooser Pills */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {PLAYSTYLE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPlaystyle(opt.id)}
                className={`px-3 py-1.5 text-xs transition-none ${
                  playstyle === opt.id ? 'mc-btn-green' : 'mc-btn'
                }`}
                title={opt.desc}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-mono mc-panel-muted cursor-pointer">
            <input
              type="checkbox"
              checked={autoTuneRamOnInstall}
              onChange={(e) => setAutoTuneRamOnInstall(e.target.checked)}
              className="accent-[#55ff55]"
            />
            <span>Auto-tune -Xmx RAM when equipping pack</span>
          </label>
        </div>
      </div>

      {/* #1 Top System Match Spotlight */}
      {heroRec && (
        <div className="mc-panel p-4 sm:p-5">
          <SpotlightPanel
            spotlightColor="rgba(85, 255, 85, 0.14)"
            className="mc-slot border-l-4 border-l-[#55ff55] p-5 sm:p-6"
          >
            <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-center">
              <div className="xl:col-span-7 space-y-3 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 bg-[#193b14] text-[#55ff55] border border-[#3d7a31] text-xs font-mono font-bold">
                    #1 Pick For Your PC
                  </span>
                  <span
                    className={`px-2 py-0.5 text-xs font-mono border ${getFitBadgeClasses(
                      heroRec.fit.fitBadge
                    )}`}
                  >
                    {heroRec.fit.fitLabel}
                  </span>
                  <span className="text-xs font-mono text-slate-300">
                    Recommended -Xmx: {(heroRec.recommendedRamMB / 1024).toFixed(1).replace(/\.0$/, '')} GB
                  </span>
                </div>

                <div>
                  <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                    {heroRec.bundle.title}
                  </h3>
                  <p className="text-xs font-mono text-[#ffffa0] mt-0.5">{heroRec.bundle.subtitle}</p>
                </div>

                <p className="text-sm font-mono text-slate-300 leading-relaxed text-pretty max-w-xl">
                  {heroRec.bundle.description}
                </p>

                {heroRec.shaderHint && (
                  <p className="text-xs font-mono text-[#55ffff]">Tip: {heroRec.shaderHint}</p>
                )}

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {heroRec.bundle.modNames.map((name) => (
                    <span
                      key={name}
                      className="px-2 py-0.5 text-xs font-mono bg-black/65 text-[#55ff55] border border-obsidian-750"
                    >
                      {name}
                    </span>
                  ))}
                </div>
              </div>

              <div className="xl:col-span-5 flex flex-col sm:flex-row xl:flex-col items-stretch sm:items-center xl:items-stretch justify-between gap-4 bg-black/35 border border-black/50 p-4">
                <div className="grid grid-cols-3 gap-2 text-center font-mono">
                  <div className="p-2 bg-black/55 border border-obsidian-800">
                    <span className="text-base font-bold text-[#55ff55] block">
                      {heroRec.fit.fitScore}%
                    </span>
                    <span className="text-[11px] text-slate-400">PC Fit</span>
                  </div>
                  <div className="p-2 bg-black/55 border border-obsidian-800">
                    <span className="text-base font-bold text-white block">
                      {(heroRec.recommendedRamMB / 1024).toFixed(1).replace(/\.0$/, '')}G
                    </span>
                    <span className="text-[11px] text-slate-400">Target Heap</span>
                  </div>
                  <div className="p-2 bg-black/55 border border-obsidian-800">
                    <span className="text-base font-bold text-[#ffffa0] block truncate">
                      {effectiveLoader.toUpperCase()}
                    </span>
                    <span className="text-[11px] text-slate-400">Loader</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleEquipRecommendation(heroRec.bundle, heroRec.recommendedRamMB)}
                  disabled={
                    installingBundleId === heroRec.bundle.id ||
                    installedBundleIds.has(heroRec.bundle.id)
                  }
                  className={`flex items-center justify-center gap-2 py-3 px-4 text-xs font-bold ${
                    installedBundleIds.has(heroRec.bundle.id)
                      ? 'mc-btn cursor-default'
                      : installingBundleId === heroRec.bundle.id
                      ? 'mc-btn-green opacity-75 cursor-wait'
                      : 'mc-btn-green'
                  }`}
                >
                  {installedBundleIds.has(heroRec.bundle.id) ? (
                    <>
                      <McCheckIcon className="w-4 h-4" aria-hidden="true" />
                      <span>Installed on Active Instance</span>
                    </>
                  ) : installingBundleId === heroRec.bundle.id ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent animate-spin" />
                      <span>Installing Stack ({heroRec.bundle.modSlugs.length} Mods)...</span>
                    </>
                  ) : (
                    <>
                      <McSwordIcon className="w-4 h-4" aria-hidden="true" />
                      <span>Equip Recommended Stack</span>
                    </>
                  )}
                </button>
              </div>
            </section>
          </SpotlightPanel>
        </div>
      )}

      {/* Additional System-Scored Starter Stacks */}
      {secondaryRecs.length > 0 && (
        <div className="mc-panel p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold mc-panel-text">
              Other Tailored Mod Stacks ({secondaryRecs.length})
            </h3>
            <span className="text-xs font-mono mc-panel-muted">
              Sorted by fit score for your hardware
            </span>
          </div>

          <div className="mc-well p-3 sm:p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            {secondaryRecs.map((rec, idx) => {
              const isInstalling = installingBundleId === rec.bundle.id;
              const isInstalled = installedBundleIds.has(rec.bundle.id);

              return (
                <motion.div
                  key={rec.bundle.id}
                  initial={{ opacity: 0.92, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.025, duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="mc-slot p-5 flex flex-col justify-between gap-4 hover:ring-2 hover:ring-[#ffffa0] transition-all"
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                      <span
                        title={rec.fit.reasons.join(' ')}
                        className={`px-2 py-0.5 border font-bold ${getFitBadgeClasses(
                          rec.fit.fitBadge
                        )}`}
                      >
                        {rec.fit.fitLabel} ({rec.fit.fitScore}%)
                      </span>
                      <span className="text-slate-300 tabular-nums">
                        -Xmx {(rec.recommendedRamMB / 1024).toFixed(1).replace(/\.0$/, '')} GB ·{' '}
                        {rec.bundle.modSlugs.length} mods
                      </span>
                    </div>

                    <div>
                      <h4 className="font-bold text-base text-white">{rec.bundle.title}</h4>
                      <p className="text-xs font-mono text-[#ffffa0] mt-0.5">{rec.bundle.subtitle}</p>
                    </div>

                    <p className="text-sm font-mono text-slate-300 leading-snug text-pretty">
                      {rec.bundle.description}
                    </p>

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {rec.bundle.modNames.map((name) => (
                        <span
                          key={name}
                          className="px-2 py-0.5 text-xs font-mono bg-black/60 text-slate-200 border border-obsidian-750"
                        >
                          {name}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-obsidian-800 flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-400 font-mono">
                      {effectiveLoader.toUpperCase()} {cleanVer}
                    </span>

                    <button
                      type="button"
                      onClick={() => handleEquipRecommendation(rec.bundle, rec.recommendedRamMB)}
                      disabled={isInstalling || isInstalled}
                      className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs ${
                        isInstalled
                          ? 'mc-btn cursor-default'
                          : isInstalling
                          ? 'mc-btn-green opacity-70 cursor-wait'
                          : 'mc-btn-green'
                      }`}
                    >
                      {isInstalled ? (
                        <>
                          <McCheckIcon className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Installed</span>
                        </>
                      ) : isInstalling ? (
                        <>
                          <span className="w-3 h-3 border-2 border-white border-t-transparent animate-spin" />
                          <span>Installing...</span>
                        </>
                      ) : (
                        <>
                          <McEmeraldIcon className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Install Stack</span>
                        </>
                      )}
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      )}

      {/* Live Modrinth Modpacks (.mrpack) Ranked For This System */}
      <div className="mc-panel p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold mc-panel-text">
              Live Modrinth Modpacks (.mrpack) Ranked For Your PC
            </h3>
            <p className="text-xs font-mono mc-panel-muted">
              Verified {effectiveLoader.toUpperCase()} {cleanVer} modpacks scored by your{' '}
              {hardware ? `${hardware.totalRamGB.toFixed(0)} GB RAM & ${hardware.gpuVendor} GPU` : 'system'}
            </p>
          </div>

          {onBrowseAllModpacks && (
            <button
              type="button"
              onClick={onBrowseAllModpacks}
              className="mc-btn px-3 py-1.5 text-xs"
            >
              Browse All Modpacks →
            </button>
          )}
        </div>

        {isLoading && liveModpacks.length === 0 ? (
          <div className="mc-well p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-44 mc-slot shimmer-mask" />
            ))}
          </div>
        ) : liveModpacks.length === 0 ? (
          <div className="mc-well p-6 text-center text-xs font-mono text-slate-400">
            Could not fetch live Modrinth modpacks for {effectiveLoader.toUpperCase()} {cleanVer}. Check your network connection or try switching version.
          </div>
        ) : (
          <div className="mc-well p-3 sm:p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {liveModpacks.map(({ mod, fit, playstyleTag }) => (
              <div
                key={mod.project_id}
                className="mc-slot p-4 flex flex-col justify-between gap-3 hover:ring-2 hover:ring-[#ffffa0] transition-all"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={() => onInspectLiveModpack?.(mod)}
                      className="flex items-center gap-2.5 min-w-0 text-left group"
                    >
                      <div className="w-10 h-10 bg-black/70 border border-obsidian-750 p-1 flex items-center justify-center shrink-0 overflow-hidden">
                        {mod.icon_url ? (
                          <img src={mod.icon_url} alt="" loading="lazy" className="w-full h-full object-contain" />
                        ) : (
                          <McChestIcon className="w-5 h-5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold text-white group-hover:text-[#ffffa0] truncate">
                          {mod.title}
                        </h4>
                        <span className="text-[11px] font-mono text-slate-400 block truncate">
                          by {mod.author} · <Download className="w-3 h-3 inline text-[#55ff55]" />{' '}
                          {formatNumber(mod.downloads)}
                        </span>
                      </div>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                    <span className={`px-2 py-0.5 border font-bold ${getFitBadgeClasses(fit.fitBadge)}`}>
                      {fit.fitLabel}
                    </span>
                    <span className="px-1.5 py-0.5 bg-black/65 text-slate-300 border border-obsidian-800 uppercase">
                      {playstyleTag.replace('_', '+')}
                    </span>
                  </div>

                  <p className="text-xs font-mono text-slate-300 line-clamp-2 leading-snug">
                    {mod.description}
                  </p>
                  {fit.reasons[0] && (
                    <p className="text-[11px] font-mono text-slate-400 leading-snug">
                      {fit.reasons[0]}
                    </p>
                  )}
                </div>

                <div className="pt-2 border-t border-obsidian-800 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => (onInstallLiveModpack || onInspectLiveModpack)?.(mod)}
                    className="mc-btn-green flex-1 py-1.5 px-3 text-xs font-bold"
                  >
                    Inspect &amp; Install .mrpack
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
