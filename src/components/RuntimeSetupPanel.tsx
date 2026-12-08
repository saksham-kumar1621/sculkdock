import React, { useEffect, useState, useCallback } from 'react';
import {
  MinecraftInstance,
  ModLoader,
  RuntimeEnvironmentStatus,
  LoaderVersionOption,
} from '../types';
import { sanitizeMcVersion } from '../utils/format';
import {
  McAnvilIcon,
  McCheckIcon,
  McPlusIcon,
  McRefreshIcon,
  McSwordIcon,
  McRedstoneIcon,
} from './McIcons';

interface RuntimeSetupPanelProps {
  activeInstance: MinecraftInstance | null;
  activeLoader: ModLoader;
  activeVersion: string;
  mode?: 'full' | 'java-only';
  onRequestInstallLoader?: (
    loader: Exclude<ModLoader, 'all'>,
    gameVersion: string,
    loaderVersion?: string
  ) => void;
  onRequestInstallJava: (major: 8 | 17 | 21) => void;
  onRequestBindJava: (javaExePath: string) => void;
  isBusy?: boolean;
  refreshTrigger?: number;
}

const MC_VERSIONS = [
  '1.21.4',
  '1.21.1',
  '1.20.6',
  '1.20.4',
  '1.20.1',
  '1.19.4',
  '1.19.2',
  '1.18.2',
  '1.16.5',
];

const INSTALLABLE_LOADERS: { id: Exclude<ModLoader, 'all'>; label: string; tag: string }[] = [
  { id: 'fabric', label: 'Fabric', tag: 'Fast / Iris + Sodium' },
  { id: 'neoforge', label: 'NeoForge', tag: 'Modern Content 1.20.1+' },
  { id: 'quilt', label: 'Quilt', tag: 'Fabric Compatible' },
  { id: 'forge', label: 'Forge', tag: 'Legacy Modpacks' },
];

export const RuntimeSetupPanel: React.FC<RuntimeSetupPanelProps> = ({
  activeInstance,
  activeLoader,
  activeVersion,
  mode = 'full',
  onRequestInstallLoader,
  onRequestInstallJava,
  onRequestBindJava,
  isBusy = false,
  refreshTrigger = 0,
}) => {
  const cleanActiveVer = sanitizeMcVersion(activeVersion, '1.20.1');
  const [targetLoader, setTargetLoader] = useState<Exclude<ModLoader, 'all'>>(
    activeLoader !== 'all' ? activeLoader : 'fabric'
  );
  const [targetVersion, setTargetVersion] = useState<string>(cleanActiveVer);
  const [loaderVersions, setLoaderVersions] = useState<LoaderVersionOption[]>([]);
  const [selectedLoaderVer, setSelectedLoaderVer] = useState<string>('');
  const [isLoadingLoaderVers, setIsLoadingLoaderVers] = useState(false);

  const [envStatus, setEnvStatus] = useState<RuntimeEnvironmentStatus | null>(null);
  const [isLoadingEnv, setIsLoadingEnv] = useState(false);
  const [envError, setEnvError] = useState<string | null>(null);

  const loadEnvironment = useCallback(async () => {
    if (!activeInstance) return;
    setIsLoadingEnv(true);
    setEnvError(null);
    try {
      const status = await window.api.runtime.getEnvironmentStatus(
        activeInstance.rootPath,
        targetVersion
      );
      setEnvStatus(status);
    } catch (err: any) {
      setEnvError(err?.message || 'Could not inspect Java runtimes.');
    } finally {
      setIsLoadingEnv(false);
    }
  }, [activeInstance, targetVersion]);

  useEffect(() => {
    loadEnvironment();
  }, [loadEnvironment, refreshTrigger]);

  useEffect(() => {
    if (mode === 'java-only') return;
    let cancelled = false;
    setIsLoadingLoaderVers(true);
    window.api.runtime
      .getLoaderVersions(targetLoader, targetVersion)
      .then((list) => {
        if (!cancelled) {
          setLoaderVersions(list);
          setSelectedLoaderVer(list[0]?.version || '');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoaderVersions([]);
          setSelectedLoaderVer('');
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingLoaderVers(false);
      });
    return () => {
      cancelled = true;
    };
  }, [targetLoader, targetVersion, mode]);

  if (!activeInstance) {
    return (
      <div className="mc-slot p-4 text-xs font-mono text-slate-300">
        Select a Minecraft instance first to manage mod loaders and Java runtimes.
      </div>
    );
  }

  const runtimes = envStatus?.runtimes || [];
  const recommendedJava = envStatus?.recommendedJavaMajor || 21;
  const hasRecommendedJava = runtimes.some((r) => r.majorVersion === recommendedJava);

  return (
    <div className="space-y-4 select-none">
      {/* Mod Loader Auto-Installer Section */}
      {mode === 'full' && onRequestInstallLoader && (
        <div className="mc-slot p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-obsidian-800 pb-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <McAnvilIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <h4 className="text-xs font-bold text-white">Mod Loader Profile Installer</h4>
                <p className="text-xs font-mono text-slate-400">
                  Mounts clean Fabric, Quilt, NeoForge, or Forge profiles into versions/
                </p>
              </div>
            </div>
            {envStatus && envStatus.installedLoaderProfiles.length > 0 && (
              <span className="text-[10px] font-mono px-2 py-0.5 bg-[#193b14] text-[#55ff55] border border-[#3d7a31]">
                {envStatus.installedLoaderProfiles.length} Installed
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {INSTALLABLE_LOADERS.map((ldr) => {
              const isSelected = targetLoader === ldr.id;
              return (
                <button
                  key={ldr.id}
                  type="button"
                  onClick={() => setTargetLoader(ldr.id)}
                  className={`p-2 text-left transition-none ${
                    isSelected ? 'mc-btn-green' : 'mc-btn'
                  }`}
                >
                  <div className="text-xs font-bold">{ldr.label}</div>
                  <div className="text-[10px] font-mono opacity-85 truncate">{ldr.tag}</div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs font-mono">
            <div>
              <label htmlFor="loader-mc-ver" className="text-slate-300 block mb-1">
                Target Minecraft Version
              </label>
              <select
                id="loader-mc-ver"
                value={targetVersion}
                onChange={(e) => setTargetVersion(e.target.value)}
                className="w-full mc-slot text-white px-2.5 py-1.5"
              >
                {Array.from(new Set([cleanActiveVer, ...MC_VERSIONS])).map((v) => (
                  <option key={v} value={v}>
                    Minecraft {v}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="loader-build-ver" className="text-slate-300 block mb-1">
                Loader Build Version
              </label>
              <select
                id="loader-build-ver"
                value={selectedLoaderVer}
                disabled={isLoadingLoaderVers || loaderVersions.length === 0}
                onChange={(e) => setSelectedLoaderVer(e.target.value)}
                className="w-full mc-slot text-white px-2.5 py-1.5 disabled:opacity-60"
              >
                {isLoadingLoaderVers ? (
                  <option value="">Fetching official builds...</option>
                ) : loaderVersions.length === 0 ? (
                  <option value="">Latest compatible</option>
                ) : (
                  loaderVersions.map((lv) => (
                    <option key={lv.version} value={lv.version}>
                      {lv.version} {lv.stable ? '(Stable)' : '(Latest)'}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[11px] font-mono text-slate-400">
              {targetLoader === 'neoforge' || targetLoader === 'forge'
                ? 'Requires verified Java runtime (auto-fetches Temurin JRE if absent).'
                : 'Installs directly via official profile metadata JSON.'}
            </span>
            <button
              type="button"
              disabled={isBusy}
              onClick={() =>
                onRequestInstallLoader(
                  targetLoader,
                  targetVersion,
                  selectedLoaderVer || undefined
                )
              }
              className="mc-btn-green px-3.5 py-1.5 text-xs flex items-center gap-1.5 disabled:opacity-50"
            >
              <McPlusIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                Install {targetLoader.toUpperCase()} {targetVersion}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Java Runtime Detector & Portable Eclipse Temurin Installer */}
      <div className="mc-slot p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-obsidian-800 pb-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <McSwordIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h4 className="text-xs font-bold text-white">Java Runtime (JRE) &amp; Launcher Binding</h4>
              <p className="text-xs font-mono text-slate-400">
                Recommended for MC {targetVersion}:{' '}
                <strong className="text-[#55ff55]">Java {recommendedJava}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isLoadingEnv}
            onClick={loadEnvironment}
            className="mc-btn px-2.5 py-1 text-[11px] flex items-center gap-1.5"
          >
            <McRefreshIcon className={`w-3 h-3 ${isLoadingEnv ? 'animate-spin' : ''}`} />
            <span>Scan JVMs</span>
          </button>
        </div>

        {envError && (
          <div className="p-2.5 bg-[#451313]/60 border border-[#8b2828] text-xs font-mono text-[#ff7b7b] flex items-center gap-2">
            <McRedstoneIcon className="w-3.5 h-3.5 shrink-0" />
            <span>{envError}</span>
          </div>
        )}

        {/* Active Bound Runtime Readout */}
        <div className="bg-black/50 border border-obsidian-800 p-2.5 text-xs font-mono space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Bound Launcher Java Path</span>
            <span className="text-[#ffffa0] uppercase text-[10px]">
              Config: {envStatus?.launcherConfigKind || 'checking'}
            </span>
          </div>
          <p className="text-[#55ff55] truncate" title={envStatus?.boundJavaPath || ''}>
            {envStatus?.boundJavaPath || 'Launcher Default Runtime'}
          </p>
        </div>

        {/* Detected Local JVMs List */}
        {runtimes.length === 0 && !isLoadingEnv ? (
          <div className="p-3 bg-black/40 border border-obsidian-800 text-xs font-mono text-slate-300">
            No local Java runtimes detected automatically. Install portable Eclipse Temurin JRE below.
          </div>
        ) : (
          <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
            {runtimes.map((rt) => {
              const isBound =
                envStatus?.boundJavaPath &&
                envStatus.boundJavaPath.toLowerCase() === rt.path.toLowerCase();
              const isMatch = rt.majorVersion === recommendedJava;

              return (
                <div
                  key={rt.path}
                  className={`p-2.5 bg-black/50 border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                    isBound ? 'border-[#55ff55]' : 'border-obsidian-800'
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-bold text-white">
                        Java {rt.majorVersion} ({rt.vendor})
                      </span>
                      <span className="text-[10px] font-mono text-slate-300 bg-black/60 px-1.5 py-0.5 border border-obsidian-750">
                        {rt.versionLabel} · {rt.arch}
                      </span>
                      {isMatch && (
                        <span className="text-[10px] font-mono text-[#55ff55] bg-[#193b14] px-1.5 py-0.5 border border-[#3d7a31]">
                          IDEAL
                        </span>
                      )}
                      {rt.isPortableModVault && (
                        <span className="text-[10px] font-mono text-[#ffffa0] bg-black/60 px-1.5 py-0.5 border border-obsidian-750">
                          PORTABLE
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-mono text-slate-400 truncate" title={rt.path}>
                      {rt.path}
                    </p>
                  </div>

                  {isBound ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#55ff55] shrink-0">
                      <McCheckIcon className="w-3.5 h-3.5" />
                      <span>Active</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onRequestBindJava(rt.path)}
                      className="mc-btn px-2.5 py-1 text-[11px] shrink-0 disabled:opacity-50"
                    >
                      Bind Runtime
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Portable Adoptium Temurin 1-Click Installers */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-obsidian-800">
          <span className="text-[11px] font-mono text-slate-300">
            Portable Temurin JRE (Userland · No Admin):
          </span>
          <div className="flex flex-wrap gap-1.5">
            {([21, 17, 8] as const).map((maj) => {
              const isRec = maj === recommendedJava;
              return (
                <button
                  key={maj}
                  type="button"
                  disabled={isBusy}
                  onClick={() => onRequestInstallJava(maj)}
                  className={`${
                    isRec && !hasRecommendedJava ? 'mc-btn-green' : 'mc-btn'
                  } px-2.5 py-1 text-[11px] font-mono flex items-center gap-1 disabled:opacity-50`}
                >
                  <McPlusIcon className="w-3 h-3" />
                  <span>Java {maj}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
