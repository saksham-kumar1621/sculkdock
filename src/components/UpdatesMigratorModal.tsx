import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, ArrowRight, ChevronDown, AlertTriangle } from 'lucide-react';
import {
  InstalledMod,
  MinecraftInstance,
  ModLoader,
  MigrationPlanPreview,
  MigrationExecuteOptions,
  MigrationExecuteResult,
} from '../types';
import { sanitizeMcVersion } from '../utils/format';
import { useDialogA11y } from '../hooks/useDialogA11y';
import {
  McAnvilIcon,
  McCheckIcon,
  McChestIcon,
  McRefreshIcon,
  McSearchIcon,
  McSwordIcon,
} from './McIcons';

interface UpdatesMigratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: 'update' | 'migrate';
  initialPlan?: MigrationPlanPreview | null;
  activeInstance: MinecraftInstance | null;
  installedMods: InstalledMod[];
  activeLoader: ModLoader;
  activeVersion: string;
  onFindAlternative: (modQuery: string, targetLoader: Exclude<ModLoader, 'all'>, targetVersion: string) => void;
  onCompleteExecution: (
    result: MigrationExecuteResult,
    targetLoader: Exclude<ModLoader, 'all'>,
    targetVersion: string
  ) => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', title: string, desc?: string) => void;
}

const TARGET_VERSIONS = [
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

const TARGET_LOADERS: Exclude<ModLoader, 'all'>[] = ['fabric', 'neoforge', 'quilt', 'forge'];

export const UpdatesMigratorModal: React.FC<UpdatesMigratorModalProps> = ({
  isOpen,
  onClose,
  initialMode = 'update',
  initialPlan = null,
  activeInstance,
  installedMods,
  activeLoader,
  activeVersion,
  onFindAlternative,
  onCompleteExecution,
  onToast,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(isOpen, onClose, dialogRef);

  const sourceVersionClean = sanitizeMcVersion(activeVersion, '1.20.1');
  const sourceLoaderSafe: Exclude<ModLoader, 'all'> =
    activeLoader === 'all' ? 'fabric' : activeLoader;

  const [modeTab, setModeTab] = useState<'update' | 'migrate'>(initialMode);
  const [targetLoader, setTargetLoader] = useState<Exclude<ModLoader, 'all'>>(sourceLoaderSafe);
  const [targetVersion, setTargetVersion] = useState<string>(
    initialMode === 'migrate' && sourceVersionClean !== '1.21.4' ? '1.21.4' : sourceVersionClean
  );

  const [plan, setPlan] = useState<MigrationPlanPreview | null>(initialPlan);
  const [isScanning, setIsScanning] = useState(false);
  const [isExecuting, setIsExecuting] = useState(false);
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());
  const [expandedChangelog, setExpandedChangelog] = useState<string | null>(null);

  const [profileMode, setProfileMode] = useState<'new_profile' | 'current_profile'>(
    initialMode === 'migrate' ? 'new_profile' : 'current_profile'
  );
  const [newProfileName, setNewProfileName] = useState('');
  const [disableUnsupported, setDisableUnsupported] = useState(true);
  const [installLoaderIfMissing, setInstallLoaderIfMissing] = useState(true);
  const [installJavaIfMissing, setInstallJavaIfMissing] = useState(true);

  useEffect(() => {
    if (!isOpen) return;
    setModeTab(initialMode);
    setTargetLoader(sourceLoaderSafe);
    const nextTargetVer =
      initialMode === 'migrate' && sourceVersionClean !== '1.21.4' ? '1.21.4' : sourceVersionClean;
    setTargetVersion(nextTargetVer);
    setProfileMode(initialMode === 'migrate' ? 'new_profile' : 'current_profile');
    setNewProfileName(`${sourceLoaderSafe.toUpperCase()} ${nextTargetVer}`);
    if (initialPlan && initialMode === 'update') {
      setPlan(initialPlan);
      setSelectedPaths(
        new Set(
          initialPlan.items
            .filter((i) => i.status === 'update_available')
            .map((i) => i.installedMod.filePath)
        )
      );
    }
  }, [isOpen, initialMode, initialPlan, sourceLoaderSafe, sourceVersionClean]);

  const runPlanScan = async (
    ldr: Exclude<ModLoader, 'all'>,
    ver: string
  ) => {
    if (!activeInstance) return;
    setIsScanning(true);
    try {
      const result = await window.api.updater.plan(
        activeInstance.rootPath,
        activeLoader,
        sourceVersionClean,
        ldr,
        ver,
        installedMods
      );
      setPlan(result);
      setSelectedPaths(
        new Set(
          result.items
            .filter((i) => i.status === 'update_available')
            .map((i) => i.installedMod.filePath)
        )
      );
    } catch (err: any) {
      onToast('error', 'Update Scan Failed', err?.message || 'Could not inspect Modrinth updates.');
    } finally {
      setIsScanning(false);
    }
  };

  // Auto-scan when modal opens or user switches target loader/version inside Migrator
  useEffect(() => {
    if (!isOpen || !activeInstance) return;
    if (
      modeTab === 'update' &&
      initialPlan &&
      initialPlan.targetLoader === targetLoader &&
      initialPlan.targetVersion === targetVersion
    ) {
      return;
    }
    runPlanScan(targetLoader, targetVersion);
  }, [isOpen, modeTab, targetLoader, targetVersion, activeInstance?.id]);

  const handleModeSwitch = (nextMode: 'update' | 'migrate') => {
    setModeTab(nextMode);
    if (nextMode === 'update') {
      setTargetLoader(sourceLoaderSafe);
      setTargetVersion(sourceVersionClean);
      setProfileMode('current_profile');
    } else {
      const jumpVer = sourceVersionClean === '1.21.4' ? '1.21.1' : '1.21.4';
      setTargetVersion(jumpVer);
      setProfileMode('new_profile');
      setNewProfileName(`${targetLoader.toUpperCase()} ${jumpVer}`);
    }
  };

  const toggleItemSelected = (filePath: string) => {
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(filePath)) next.delete(filePath);
      else next.add(filePath);
      return next;
    });
  };

  const handleExecute = async () => {
    if (!activeInstance || !plan) return;
    setIsExecuting(true);
    try {
      const opts: MigrationExecuteOptions = {
        rootPath: activeInstance.rootPath,
        targetLoader,
        targetVersion,
        selectedUpdateFilePaths: Array.from(selectedPaths),
        mode: profileMode,
        newProfileName:
          profileMode === 'new_profile'
            ? newProfileName.trim() || `${targetLoader.toUpperCase()} ${targetVersion}`
            : undefined,
        disableUnsupported,
        installTargetLoaderIfMissing: plan.isCrossVersionOrLoader ? installLoaderIfMissing : false,
        installRequiredJavaIfMissing: plan.isCrossVersionOrLoader ? installJavaIfMissing : false,
        createSnapshotFirst: true,
        autoResolveDependencies: true,
      };
      const result = await window.api.updater.execute(opts, activeLoader, sourceVersionClean);
      onToast(
        'success',
        plan.isCrossVersionOrLoader ? 'MC Migration Complete' : 'Bulk Update Complete',
        `Updated ${result.updatedCount} mod(s)${
          result.disabledUnsupportedCount > 0
            ? `, safely disabled ${result.disabledUnsupportedCount} unsupported`
            : ''
        }${result.failedItems.length > 0 ? ` (${result.failedItems.length} failed)` : ''}.`
      );
      await onCompleteExecution(result, targetLoader, targetVersion);
      onClose();
    } catch (err: any) {
      onToast(
        'error',
        'Update / Migration Blocked',
        err?.message || 'Rolled back cleanly to pre-update snapshot.'
      );
    } finally {
      setIsExecuting(false);
    }
  };

  const readyItems = (plan?.items || []).filter((i) => i.status === 'update_available');
  const blockedItems = (plan?.items || []).filter(
    (i) => i.status === 'no_compatible_release' || i.status === 'unindexed_local'
  );
  const upToDateItems = (plan?.items || []).filter((i) => i.status === 'up_to_date');

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="updates-migrator-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-sm select-none"
        >
          <motion.div
            ref={dialogRef}
            initial={{ opacity: 0, transform: 'scale(0.97) translateY(8px)' }}
            animate={{ opacity: 1, transform: 'scale(1) translateY(0px)' }}
            exit={{ opacity: 0, transform: 'scale(0.97) translateY(8px)' }}
            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-4xl max-h-[92vh] mc-panel flex flex-col overflow-y-auto sm:overflow-hidden"
          >
            {/* Header */}
            <div className="px-3.5 sm:px-5 py-3 sm:py-4 border-b-2 border-black/40 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="mc-slot p-1.5 shrink-0">
                  <McAnvilIcon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 id="updates-migrator-title" className="text-sm font-bold mc-panel-text">
                    Bulk Mod Updater &amp; MC Version Migrator
                  </h2>
                  <p className="text-xs font-mono mc-panel-muted truncate">
                    {activeInstance?.name || 'Active Instance'} · Snapshot-protected updates &amp; cross-version checks
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close updater and migrator"
                className="mc-btn p-1.5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Mode Switcher + Target Picker */}
            <div className="px-3.5 sm:px-5 pt-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shrink-0">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleModeSwitch('update')}
                  className={`px-3.5 py-1.5 text-xs ${
                    modeTab === 'update' ? 'mc-btn-green' : 'mc-btn'
                  }`}
                >
                  Update Current ({sourceLoaderSafe.toUpperCase()} {sourceVersionClean})
                </button>
                <button
                  type="button"
                  onClick={() => handleModeSwitch('migrate')}
                  className={`px-3.5 py-1.5 text-xs ${
                    modeTab === 'migrate' ? 'mc-btn-green' : 'mc-btn'
                  }`}
                >
                  Upgrade MC Version (e.g. 1.21.4)
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                {modeTab === 'migrate' && (
                  <>
                    <select
                      aria-label="Migration target loader"
                      value={targetLoader}
                      onChange={(e) => {
                        const ldr = e.target.value as Exclude<ModLoader, 'all'>;
                        setTargetLoader(ldr);
                        setNewProfileName(`${ldr.toUpperCase()} ${targetVersion}`);
                      }}
                      className="mc-slot text-white px-2.5 py-1.5"
                    >
                      {TARGET_LOADERS.map((l) => (
                        <option key={l} value={l}>
                          {l.toUpperCase()}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Migration target Minecraft version"
                      value={targetVersion}
                      onChange={(e) => {
                        const ver = e.target.value;
                        setTargetVersion(ver);
                        setNewProfileName(`${targetLoader.toUpperCase()} ${ver}`);
                      }}
                      className="mc-slot text-white px-2.5 py-1.5"
                    >
                      {TARGET_VERSIONS.map((v) => (
                        <option key={v} value={v}>
                          MC {v}
                        </option>
                      ))}
                    </select>
                  </>
                )}

                <button
                  type="button"
                  disabled={isScanning}
                  onClick={() => runPlanScan(targetLoader, targetVersion)}
                  className="mc-btn px-3 py-1.5 flex items-center gap-1.5"
                >
                  <McRefreshIcon className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
                  <span>{isScanning ? 'Scanning...' : 'Re-check'}</span>
                </button>
              </div>
            </div>

            {/* Summary KPI Bar */}
            {plan && (
              <div className="px-3.5 sm:px-5 pt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono tabular-nums shrink-0">
                <div className="mc-slot p-2.5 flex items-center justify-between">
                  <span className="text-slate-300">Updates Ready</span>
                  <span className="font-bold text-[#55ff55] text-sm">{plan.readyToUpdateCount}</span>
                </div>
                <div className="mc-slot p-2.5 flex items-center justify-between">
                  <span className="text-slate-300">Up to Date</span>
                  <span className="font-bold text-[#55ffff] text-sm">{plan.upToDateCount}</span>
                </div>
                <div className="mc-slot p-2.5 flex items-center justify-between">
                  <span className="text-slate-300">Unsupported</span>
                  <span
                    className={`font-bold text-sm ${
                      plan.blockedCount + plan.unindexedCount > 0 ? 'text-[#ffff55]' : 'text-slate-300'
                    }`}
                  >
                    {plan.blockedCount + plan.unindexedCount}
                  </span>
                </div>
                <div className="mc-slot p-2.5 flex items-center justify-between">
                  <span className="text-slate-300">Target Java</span>
                  <span className="font-bold text-[#ffffa0] text-sm">Java {plan.recommendedJavaMajor}</span>
                </div>
              </div>
            )}

            {/* Main Item Plan List */}
            <div className="flex-1 min-h-[190px] sm:min-h-0 overflow-y-auto p-3 sm:p-4 m-3 sm:m-4 mc-well space-y-4">
              {isScanning && !plan ? (
                <div className="space-y-2.5">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="h-14 mc-slot shimmer-mask" />
                  ))}
                </div>
              ) : !plan || plan.items.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <McChestIcon className="w-8 h-8 mx-auto opacity-75" />
                  <p className="text-sm font-bold text-white">No installed mod JARs to check</p>
                  <p className="text-xs font-mono text-slate-400">
                    Install mods from Discover first, then run bulk updates or MC version migration here.
                  </p>
                </div>
              ) : (
                <>
                  {/* Ready Updates */}
                  {readyItems.length > 0 && (
                    <section className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold text-[#55ff55] uppercase font-mono">
                          Updates / Upgrades Ready ({readyItems.length})
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            if (selectedPaths.size === readyItems.length) {
                              setSelectedPaths(new Set());
                            } else {
                              setSelectedPaths(new Set(readyItems.map((i) => i.installedMod.filePath)));
                            }
                          }}
                          className="text-[11px] font-mono text-[#ffffa0] hover:underline"
                        >
                          {selectedPaths.size === readyItems.length ? 'Deselect All' : 'Select All'}
                        </button>
                      </div>

                      {readyItems.map((item) => {
                        const checked = selectedPaths.has(item.installedMod.filePath);
                        const isChangelogOpen = expandedChangelog === item.installedMod.filePath;
                        return (
                          <div
                            key={item.installedMod.filePath}
                            className={`mc-slot p-3 space-y-2 ${
                              checked ? 'border-l-4 border-l-[#55ff55]' : 'opacity-75'
                            }`}
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <label className="flex items-center gap-2.5 cursor-pointer min-w-0">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleItemSelected(item.installedMod.filePath)}
                                  className="accent-[#55ff55] shrink-0"
                                />
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-white truncate">
                                    {item.installedMod.name}
                                  </p>
                                  <p className="text-[11px] font-mono text-slate-300 flex flex-wrap items-center gap-1.5">
                                    <span>{item.currentVersionLabel}</span>
                                    <ArrowRight className="w-3 h-3 text-[#55ff55]" />
                                    <span className="text-[#55ff55] font-bold">
                                      {item.targetVersion?.version_number}
                                    </span>
                                  </p>
                                </div>
                              </label>

                              {item.changelogPreview && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedChangelog(
                                      isChangelogOpen ? null : item.installedMod.filePath
                                    )
                                  }
                                  className="mc-btn px-2 py-1 text-[10px] font-mono inline-flex items-center gap-1 shrink-0"
                                >
                                  <span>What&apos;s New</span>
                                  <ChevronDown
                                    className={`w-3 h-3 transition-transform ${
                                      isChangelogOpen ? 'rotate-180' : ''
                                    }`}
                                  />
                                </button>
                              )}
                            </div>

                            {isChangelogOpen && item.changelogPreview && (
                              <p className="text-[11px] font-mono text-slate-300 bg-black/50 p-2 border border-obsidian-800">
                                {item.changelogPreview}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </section>
                  )}

                  {/* Blocking / Unsupported Mods */}
                  {blockedItems.length > 0 && (
                    <section className="space-y-2">
                      <h3 className="text-xs font-bold text-[#ffff55] uppercase font-mono flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>
                          Unsupported / Local Mods ({blockedItems.length}) — Safely Disabled if Migrating
                        </span>
                      </h3>
                      {blockedItems.map((item) => (
                        <div
                          key={item.installedMod.filePath}
                          className="mc-slot p-3 border-l-4 border-l-[#ffff55] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-white truncate">
                              {item.installedMod.name}
                            </p>
                            <p className="text-[11px] font-mono text-slate-300">{item.reason}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              onFindAlternative(
                                item.installedMod.name.replace(/[-_]\d.*$/, ''),
                                targetLoader,
                                targetVersion
                              );
                              onClose();
                            }}
                            className="mc-btn px-2.5 py-1 text-[11px] inline-flex items-center gap-1 shrink-0"
                          >
                            <McSearchIcon className="w-3 h-3" />
                            <span>Find Alternative</span>
                          </button>
                        </div>
                      ))}
                    </section>
                  )}

                  {/* Already Up to Date */}
                  {upToDateItems.length > 0 && (
                    <section className="space-y-1.5">
                      <h3 className="text-xs font-bold text-[#55ffff] uppercase font-mono">
                        Already Up-to-Date ({upToDateItems.length})
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {upToDateItems.map((item) => (
                          <div
                            key={item.installedMod.filePath}
                            className="mc-slot px-3 py-2 flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="text-white truncate flex items-center gap-1.5">
                              <McCheckIcon className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{item.installedMod.name}</span>
                            </span>
                            <span className="text-[11px] font-mono text-slate-400 shrink-0">
                              {item.currentVersionLabel}
                            </span>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}
                </>
              )}
            </div>

            {/* Footer Controls & Safety Options */}
            <div className="px-3.5 sm:px-5 py-3 sm:py-4 border-t-2 border-black/40 space-y-3 shrink-0">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs font-mono">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 mc-panel-text cursor-pointer">
                    <input
                      type="radio"
                      name="migrator-profile-mode"
                      checked={profileMode === 'new_profile'}
                      onChange={() => setProfileMode('new_profile')}
                      className="accent-[#55ff55]"
                    />
                    <span>Clone into New Vault Profile</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 mc-panel-text cursor-pointer">
                    <input
                      type="radio"
                      name="migrator-profile-mode"
                      checked={profileMode === 'current_profile'}
                      onChange={() => setProfileMode('current_profile')}
                      className="accent-[#55ff55]"
                    />
                    <span>Update Current Profile</span>
                  </label>
                </div>

                {profileMode === 'new_profile' && (
                  <input
                    type="text"
                    value={newProfileName}
                    onChange={(e) => setNewProfileName(e.target.value)}
                    placeholder="New Vault profile name..."
                    aria-label="Target migration Vault profile name"
                    className="bg-black/60 border border-obsidian-750 px-2.5 py-1 text-xs font-mono text-white w-full md:w-56"
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono mc-panel-muted">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={disableUnsupported}
                      onChange={(e) => setDisableUnsupported(e.target.checked)}
                      className="accent-[#55ff55]"
                    />
                    <span>Stage unsupported as .jar.disabled</span>
                  </label>

                  {plan?.isCrossVersionOrLoader && (
                    <>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={installLoaderIfMissing}
                          onChange={(e) => setInstallLoaderIfMissing(e.target.checked)}
                          className="accent-[#55ff55]"
                        />
                        <span>Auto-install {targetLoader.toUpperCase()}</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={installJavaIfMissing}
                          onChange={(e) => setInstallJavaIfMissing(e.target.checked)}
                          className="accent-[#55ff55]"
                        />
                        <span>Ensure Java {plan.recommendedJavaMajor}</span>
                      </label>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  disabled={
                    isExecuting ||
                    isScanning ||
                    !plan ||
                    (selectedPaths.size === 0 && !plan.isCrossVersionOrLoader)
                  }
                  onClick={handleExecute}
                  className="mc-btn-green px-5 py-2 text-xs font-bold flex items-center gap-2 shrink-0 disabled:opacity-50"
                >
                  <McSwordIcon className="w-3.5 h-3.5" />
                  <span>
                    {isExecuting
                      ? 'Snapshotting & Applying...'
                      : plan?.isCrossVersionOrLoader
                      ? `Snapshot & Migrate (${selectedPaths.size} Updates)`
                      : `Snapshot & Update All (${selectedPaths.size})`}
                  </span>
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
