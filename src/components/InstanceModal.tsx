import React, { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, ChevronRight, Activity } from 'lucide-react';
import { McChestIcon, McFolderIcon, McCheckIcon, McSwordIcon, McAnvilIcon } from './McIcons';
import { MinecraftInstance, LauncherType, ModLoader } from '../types';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { RuntimeSetupPanel } from './RuntimeSetupPanel';

interface InstanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  instances: MinecraftInstance[];
  activeInstanceId: string | null;
  activeLoader?: ModLoader;
  activeVersion?: string;
  onSelectInstance: (instance: MinecraftInstance) => void;
  onAddCustomFolder: () => void;
  onRescan: () => void;
  isScanning: boolean;
  onRequestInstallLoader?: (
    loader: Exclude<ModLoader, 'all'>,
    gameVersion: string,
    loaderVersion?: string
  ) => void;
  onRequestInstallJava?: (major: 8 | 17 | 21) => void;
  onRequestBindJava?: (javaExePath: string) => void;
  isRuntimeBusy?: boolean;
  runtimeRefreshTrigger?: number;
}

export const InstanceModal: React.FC<InstanceModalProps> = ({
  isOpen,
  onClose,
  instances,
  activeInstanceId,
  activeLoader = 'fabric',
  activeVersion = '1.20.1',
  onSelectInstance,
  onAddCustomFolder,
  onRescan,
  isScanning,
  onRequestInstallLoader,
  onRequestInstallJava,
  onRequestBindJava,
  isRuntimeBusy = false,
  runtimeRefreshTrigger = 0,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [modalTab, setModalTab] = useState<'instances' | 'runtime'>('instances');
  useDialogA11y(isOpen, onClose, dialogRef);

  const activeInstance = instances.find((i) => i.id === activeInstanceId) || null;

  const getLauncherBadge = (type: LauncherType) => {
    switch (type) {
      case 'legacy':
        return { label: 'Legacy Launcher', color: 'bg-[#10b981]/15 text-[#10b981] border-[#10b981]/40' };
      case 'modrinth':
        return { label: 'Modrinth App', color: 'bg-[#00af5c]/15 text-[#00af5c] border-[#00af5c]/40' };
      case 'prism':
        return { label: 'Prism Launcher', color: 'bg-[#06b6d4]/15 text-[#06b6d4] border-[#06b6d4]/40' };
      case 'multimc':
        return { label: 'MultiMC', color: 'bg-[#f59e0b]/15 text-[#f59e0b] border-[#f59e0b]/40' };
      case 'curseforge':
        return { label: 'CurseForge', color: 'bg-[#f97316]/15 text-[#f97316] border-[#f97316]/40' };
      case 'official':
        return { label: 'Official / Vanilla', color: 'bg-[#3b82f6]/15 text-[#3b82f6] border-[#3b82f6]/40' };
      case 'tlauncher':
        return { label: 'TLauncher', color: 'bg-[#0ea5e9]/15 text-[#0ea5e9] border-[#0ea5e9]/40' };
      case 'feather':
        return { label: 'Feather Client', color: 'bg-[#38bdf8]/15 text-[#38bdf8] border-[#38bdf8]/40' };
      case 'lunar':
        return { label: 'Lunar Client', color: 'bg-[#a855f7]/15 text-[#a855f7] border-[#a855f7]/40' };
      case 'badlion':
        return { label: 'Badlion Client', color: 'bg-[#eab308]/15 text-[#eab308] border-[#eab308]/40' };
      default:
        return { label: 'Custom Directory', color: 'bg-[#64748b]/15 text-[#94a3b8] border-[#64748b]/40' };
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="instance-modal-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm select-none"
        >
          <motion.div
            ref={dialogRef}
            initial={{ opacity: 0, transform: 'scale(0.96)' }}
            animate={{ opacity: 1, transform: 'scale(1)' }}
            exit={{ opacity: 0, transform: 'scale(0.96)' }}
            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-2xl mc-panel overflow-hidden flex flex-col"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b-2 border-black/40 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="mc-slot p-1.5 shrink-0">
                  <McSwordIcon className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 id="instance-modal-title" className="font-bold text-sm mc-panel-text">
                    Minecraft Instances &amp; Launchers
                  </h3>
                  <p className="text-xs font-mono mc-panel-muted">
                    Auto-detected from installed launchers and custom game folders
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close instance switcher"
                onClick={onClose}
                className="mc-btn p-1.5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Mode Switcher Tabs: Switch Instance | Loader & Java Setup */}
            <div className="px-5 pt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setModalTab('instances')}
                className={`px-3.5 py-1.5 text-xs flex items-center gap-1.5 ${
                  modalTab === 'instances' ? 'mc-btn-green' : 'mc-btn'
                }`}
              >
                <McSwordIcon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Select Instance ({instances.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setModalTab('runtime')}
                className={`px-3.5 py-1.5 text-xs flex items-center gap-1.5 ${
                  modalTab === 'runtime' ? 'mc-btn-green' : 'mc-btn'
                }`}
              >
                <McAnvilIcon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Loader &amp; Java Setup</span>
              </button>
            </div>

            {modalTab === 'runtime' && onRequestInstallJava && onRequestBindJava ? (
              <div className="p-4 max-h-[62vh] overflow-y-auto mc-well m-4">
                <RuntimeSetupPanel
                  activeInstance={activeInstance}
                  activeLoader={activeLoader}
                  activeVersion={activeVersion}
                  mode="full"
                  onRequestInstallLoader={onRequestInstallLoader}
                  onRequestInstallJava={onRequestInstallJava}
                  onRequestBindJava={onRequestBindJava}
                  isBusy={isRuntimeBusy}
                  refreshTrigger={runtimeRefreshTrigger}
                />
              </div>
            ) : (
              <>
                {/* Instances List inside dark Minecraft inventory well */}
                <div className="p-4 space-y-2.5 max-h-[60vh] overflow-y-auto mc-well m-4">
              {instances.length === 0 ? (
                <div className="text-center py-10 space-y-2">
                  <p className="text-sm font-bold text-white">No Minecraft instances detected</p>
                  <p className="text-xs font-mono text-slate-400">
                    Click &ldquo;Add Custom Minecraft Folder&rdquo; below to bind any mods directory.
                  </p>
                </div>
              ) : (
                instances.map((inst) => {
                  const isSelected = inst.id === activeInstanceId;
                  const badge = getLauncherBadge(inst.launcherType);

                  return (
                    <button
                      type="button"
                      key={inst.id}
                      onClick={() => {
                        onSelectInstance(inst);
                        onClose();
                      }}
                      className={`w-full text-left p-3.5 mc-slot flex items-center justify-between gap-4 transition-colors ${
                        isSelected
                          ? 'ring-2 ring-[#55ff55]'
                          : 'hover:brightness-110'
                      }`}
                    >
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-white truncate">{inst.name}</span>
                          <span className={`text-[10px] font-mono px-2 py-0.5 border ${badge.color}`}>
                            {badge.label}
                          </span>

                          {inst.isRunning && (
                            <span className="flex items-center gap-1 text-[10px] px-2 py-0.5 bg-[#193b14] text-[#55ff55] border border-[#3d7a31] font-mono">
                              <Activity className="w-3 h-3" aria-hidden="true" />
                              RUNNING
                            </span>
                          )}

                          {inst.isDefault && (
                            <span className="text-[10px] px-1.5 py-0.5 bg-black/60 text-slate-300 border border-obsidian-750 font-mono">
                              DEFAULT
                            </span>
                          )}

                          {inst.modsCount !== undefined && inst.modsCount > 0 && (
                            <span className="flex items-center gap-1 text-[10px] px-2 py-0.5 bg-black/60 text-[#55ff55] border border-obsidian-750 font-mono">
                              <McChestIcon className="w-3.5 h-3.5" aria-hidden="true" />
                              {inst.modsCount} mods
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-slate-300 font-mono truncate" title={inst.rootPath}>
                          {inst.rootPath}
                        </p>

                        {/* Installed Versions tags */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <span className="text-xs font-mono text-slate-400 mr-1">Versions:</span>
                          {inst.availableVersions.slice(0, 4).map((v) => (
                            <span
                              key={v.id}
                              className="text-[10px] px-1.5 py-0.5 bg-black/60 text-[#55ff55] border border-[#3d7a31] font-mono"
                            >
                              {v.name}
                            </span>
                          ))}
                          {inst.availableVersions.length > 4 && (
                            <span className="text-xs font-mono text-slate-400">
                              +{inst.availableVersions.length - 4} more
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex-shrink-0">
                        {isSelected ? (
                          <McCheckIcon className="w-5 h-5" aria-label="Selected instance" />
                        ) : (
                          <ChevronRight className="w-5 h-5 text-slate-400" aria-hidden="true" />
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Footer Actions */}
            <div className="px-5 py-4 border-t-2 border-black/40 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={onRescan}
                disabled={isScanning}
                className="mc-btn px-3.5 py-2 text-xs disabled:opacity-50"
              >
                {isScanning ? 'Scanning Launchers...' : 'Rescan All Launchers'}
              </button>

              <button
                type="button"
                onClick={onAddCustomFolder}
                className="mc-btn-green flex items-center gap-2 px-4 py-2 text-xs"
              >
                <McFolderIcon className="w-4 h-4" aria-hidden="true" />
                <span>Add Custom Minecraft Folder</span>
              </button>
            </div>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
