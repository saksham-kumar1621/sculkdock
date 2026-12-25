import React, { useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Upload, Copy } from 'lucide-react';
import {
  ModLoader,
  MrpackPreview,
  MrpackExportOptions,
  MrpackInstallOptions,
  VaultProfileState,
  SystemHardwareProfile,
} from '../types';
import { formatBytes } from '../utils/format';
import { getFitBadgeClasses, scoreModpackFit } from '../utils/hardwareAdvisor';
import { useDialogA11y } from '../hooks/useDialogA11y';
import {
  McChestIcon,
  McCheckIcon,
  McEmeraldIcon,
  McFolderIcon,
  McRedstoneIcon,
  McSwordIcon,
} from './McIcons';

interface ModpackModalProps {
  isOpen: boolean;
  initialTab?: 'import' | 'export';
  initialPreview?: (MrpackPreview & { resolvedFilePath?: string; sourceCode?: string }) | null;
  onClose: () => void;
  instanceRoot: string;
  activeLoader: ModLoader;
  activeVersion: string;
  profileState: VaultProfileState | null;
  hardwareProfile?: SystemHardwareProfile | null;
  onApplyRecommendedRam?: (ramMB: number) => void;
  onCompleteInstall: () => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', title: string, desc?: string) => void;
}

export const ModpackModal: React.FC<ModpackModalProps> = ({
  isOpen,
  initialTab = 'import',
  initialPreview = null,
  onClose,
  instanceRoot,
  activeLoader,
  activeVersion,
  profileState,
  hardwareProfile = null,
  onApplyRecommendedRam,
  onCompleteInstall,
  onToast,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(isOpen, onClose, dialogRef);

  const [tab, setTab] = useState<'import' | 'export'>(initialTab);
  const [shareCodeInput, setShareCodeInput] = useState('');
  const [preview, setPreview] = useState<(MrpackPreview & { resolvedFilePath?: string; sourceCode?: string }) | null>(
    initialPreview
  );
  const [isInspecting, setIsInspecting] = useState(false);
  const [isInstalling, setIsInstalling] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [installMode, setInstallMode] = useState<'new_profile' | 'current_profile'>('new_profile');
  const [newProfileName, setNewProfileName] = useState('');
  const [createSnapshotFirst, setCreateSnapshotFirst] = useState(true);

  // Export state
  const [exportName, setExportName] = useState('SculkDock Custom Pack');
  const [exportVersion, setExportVersion] = useState('1.0.0');
  const [exportSummary, setExportSummary] = useState('Built and verified with SculkDock.');
  const [includePacks, setIncludePacks] = useState(true);
  const [includeConfigs, setIncludeConfigs] = useState(false);
  const [selectedProfileId, setSelectedProfileId] = useState<string>('');
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [cfApiKey, setCfApiKey] = useState('');
  const [cfPreview, setCfPreview] = useState<{
    name: string;
    version: string;
    author: string;
    gameVersion: string;
    loader: string;
    filesCount: number;
    overrideFilesCount: number;
    unsafeEntriesBlocked: number;
    filePath: string;
  } | null>(null);
  const [cfResult, setCfResult] = useState<{
    overridesExtracted: number;
    modsTotal: number;
    modsDownloaded: number;
    usedApiKey: boolean;
    restrictedLinks: Array<{ projectID: number; fileName?: string; url: string }>;
  } | null>(null);
  const [cfBusy, setCfBusy] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTab(initialPreview ? 'import' : initialTab);
      setPreview(initialPreview);
      if (initialPreview) {
        setNewProfileName(`${initialPreview.manifest.name} (${initialPreview.gameVersion})`);
      }
      setSelectedProfileId(profileState?.activeProfileId || 'default');
      setGeneratedCode(null);
    }
  }, [isOpen, initialTab, initialPreview, profileState?.activeProfileId]);

  const handleBrowseMrpack = async () => {
    setIsInspecting(true);
    try {
      const res = await window.api.modpacks.pickAndInspectMrpack(
        instanceRoot,
        activeLoader,
        activeVersion
      );
      if (res) {
        setPreview(res);
        setNewProfileName(`${res.manifest.name} (${res.gameVersion})`);
      }
    } catch (err: any) {
      onToast('error', 'Modpack Read Failed', err.message || 'Could not inspect .mrpack file.');
    } finally {
      setIsInspecting(false);
    }
  };

  const handleDropFile = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0] as (File & { path?: string }) | undefined;
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.mrpack')) {
      onToast('error', 'Invalid File', 'Please drop a valid .mrpack archive.');
      return;
    }
    if (!file.path) {
      onToast('info', 'Browser Mode Limitation', 'Use the desktop Electron client to drag local .mrpack paths.');
      return;
    }
    setIsInspecting(true);
    try {
      const inspected = await window.api.modpacks.inspectMrpackPath(
        file.path,
        instanceRoot,
        activeLoader,
        activeVersion
      );
      setPreview({ ...inspected, resolvedFilePath: file.path });
      setNewProfileName(`${inspected.manifest.name} (${inspected.gameVersion})`);
    } catch (err: any) {
      onToast('error', 'Inspection Failed', err.message);
    } finally {
      setIsInspecting(false);
    }
  };

  const handleInspectShareCode = async () => {
    if (!shareCodeInput.trim()) return;
    setIsInspecting(true);
    try {
      const inspected = await window.api.modpacks.inspectShareCode(
        shareCodeInput.trim(),
        instanceRoot,
        activeLoader,
        activeVersion
      );
      setPreview({ ...inspected, sourceCode: shareCodeInput.trim() });
      setNewProfileName(`${inspected.manifest.name} (${inspected.gameVersion})`);
    } catch (err: any) {
      onToast('error', 'Invalid Share Code', err.message);
    } finally {
      setIsInspecting(false);
    }
  };

  const handleInstallPack = async () => {
    if (!preview) return;
    const sourceKey = preview.resolvedFilePath || preview.sourceCode;
    if (!sourceKey) return;

    setIsInstalling(true);
    try {
      const opts: MrpackInstallOptions = {
        targetMode: installMode,
        newProfileName: newProfileName.trim() || preview.manifest.name,
        createSnapshotFirst,
      };
      const result = await window.api.modpacks.installFromSource(
        sourceKey,
        instanceRoot,
        opts,
        activeLoader,
        activeVersion
      );
      onToast(
        'success',
        'Modpack Installed',
        `Installed ${result.installedFilesCount} archive(s) and ${result.overridesApplied} config overrides.`
      );
      await onCompleteInstall();
      onClose();
    } catch (err: any) {
      onToast('error', 'Modpack Import Failed', err.message || 'Rolled back cleanly.');
    } finally {
      setIsInstalling(false);
    }
  };

  const buildExportOpts = (): MrpackExportOptions => ({
    profileId: selectedProfileId || profileState?.activeProfileId,
    name: exportName.trim() || 'SculkDock Custom Pack',
    versionId: exportVersion.trim() || '1.0.0',
    summary: exportSummary.trim(),
    includeShadersAndResourcePacks: includePacks,
    includeSafeConfigs: includeConfigs,
  });

  const handleExportMrpack = async () => {
    try {
      const res = await window.api.modpacks.exportMrpackDialog(
        instanceRoot,
        buildExportOpts(),
        activeLoader,
        activeVersion
      );
      if (!res) return;
      const skipMsg =
        res.skippedUnindexed.length > 0
          ? ` (${res.skippedUnindexed.length} unindexed local JARs omitted to respect redistribution licenses)`
          : '';
      onToast(
        'success',
        'Exported .mrpack Archive',
        `Bundled ${res.fileCount} Modrinth CDN mods + ${res.overridesCount} safe config overrides.${skipMsg}`
      );
    } catch (err: any) {
      onToast('error', 'Export Failed', err.message);
    }
  };

  const handleGenerateShareCode = async () => {
    try {
      const res = await window.api.modpacks.exportShareCode(
        instanceRoot,
        buildExportOpts(),
        activeLoader,
        activeVersion
      );
      setGeneratedCode(res.shareCode);
      onToast('success', 'Share Code Ready', `Encoded ${res.fileCount} verified Modrinth entries.`);
    } catch (err: any) {
      onToast('error', 'Share Code Failed', err.message);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modpack-modal-title"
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
            className="relative w-full max-w-3xl max-h-[90vh] mc-panel flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b-2 border-black/40 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="mc-slot p-1.5">
                  <McChestIcon className="w-5 h-5" />
                </div>
                <div>
                  <h2 id="modpack-modal-title" className="text-sm font-bold mc-panel-text">
                    Modpacks &amp; Invite Codes
                  </h2>
                  <p className="text-xs font-mono mc-panel-muted">
                    Install or share complete Minecraft setups with built-in compatibility checks
                  </p>
                </div>
              </div>
              <button type="button" onClick={onClose} aria-label="Close modpack manager" className="mc-btn p-1.5">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Mode Switch */}
            <div className="px-5 pt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTab('import')}
                className={`px-4 py-1.5 text-xs ${tab === 'import' ? 'mc-btn-green' : 'mc-btn'}`}
              >
                Import Modpack or Invite Code
              </button>
              <button
                type="button"
                onClick={() => setTab('export')}
                className={`px-4 py-1.5 text-xs ${tab === 'export' ? 'mc-btn-green' : 'mc-btn'}`}
              >
                Share My Setup
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 m-4 mc-well space-y-4">
              {tab === 'import' ? (
                <>
                  {/* CurseForge .zip Modpack Importer */}
                  <div className="mc-slot p-3 space-y-2.5 border-l-4 border-l-[#f97316]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-white">CurseForge Modpack (.zip)</p>
                        <p className="text-[11px] font-mono text-slate-400">
                          Inspect manifest.json &amp; extract overrides safely. Add optional API key to auto-download jars.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={cfBusy}
                        onClick={async () => {
                          setCfBusy(true);
                          setCfResult(null);
                          try {
                            const info = await window.api.curseforge.pickAndInspectZip();
                            if (info) setCfPreview(info);
                          } catch (err: any) {
                            onToast('error', 'CurseForge Import Failed', err?.message || 'Could not read .zip.');
                          } finally {
                            setCfBusy(false);
                          }
                        }}
                        className="mc-btn px-3 py-1.5 text-xs shrink-0 disabled:opacity-50"
                      >
                        {cfBusy ? 'Reading...' : 'Pick CurseForge .zip'}
                      </button>
                    </div>

                    {cfPreview && (
                      <div className="bg-black/50 border border-obsidian-750 p-2.5 space-y-2 text-xs font-mono">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-white font-bold">
                            {cfPreview.name} v{cfPreview.version}
                          </span>
                          <span className="text-[#fde68a]">
                            {cfPreview.loader.toUpperCase()} {cfPreview.gameVersion} · {cfPreview.filesCount} mods · {cfPreview.overrideFilesCount} overrides
                          </span>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="password"
                            value={cfApiKey}
                            onChange={(e) => setCfApiKey(e.target.value)}
                            placeholder="Optional CurseForge API key (blank = overrides only)"
                            className="flex-1 bg-black/70 border border-obsidian-750 px-2.5 py-1 text-[11px] text-white outline-none"
                          />
                          <button
                            type="button"
                            disabled={cfBusy}
                            onClick={async () => {
                              setCfBusy(true);
                              try {
                                const res = await window.api.curseforge.installZip(
                                  cfPreview.filePath,
                                  instanceRoot,
                                  cfApiKey.trim() || undefined
                                );
                                setCfResult(res);
                                onToast(
                                  'success',
                                  'CurseForge Pack Processed',
                                  `Extracted ${res.overridesExtracted} overrides · downloaded ${res.modsDownloaded}/${res.modsTotal} mods.`
                                );
                                await onCompleteInstall();
                              } catch (err: any) {
                                onToast('error', 'Install Failed', err?.message || 'Could not install pack.');
                              } finally {
                                setCfBusy(false);
                              }
                            }}
                            className="mc-btn-green px-3 py-1 text-[11px] font-bold shrink-0 disabled:opacity-50"
                          >
                            Extract &amp; Install
                          </button>
                        </div>
                        {cfResult && cfResult.restrictedLinks.length > 0 && (
                          <div className="text-[10px] text-[#fde68a] space-y-1">
                            <div>
                              {cfResult.restrictedLinks.length} mod(s) need manual download (API key missing or author-restricted).
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Dropzone + Share Code Input */}
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={handleDropFile}
                    className={`mc-slot p-5 text-center space-y-3 border-dashed transition-colors ${
                      isDragging ? 'border-[#55ff55] bg-[#193b14]/30' : ''
                    }`}
                  >
                    <Upload className="w-6 h-6 text-[#55ff55] mx-auto" />
                    <div>
                      <p className="text-xs font-bold text-white">
                        Drop a .mrpack Modrinth Modpack Archive Here
                      </p>
                      <p className="text-xs font-mono text-slate-400">
                        File integrity verification, path safety checks &amp; automatic backup before import
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isInspecting}
                      onClick={handleBrowseMrpack}
                      className="mc-btn-green px-4 py-1.5 text-xs inline-flex items-center gap-2"
                    >
                      <McFolderIcon className="w-3.5 h-3.5" />
                      <span>{isInspecting ? 'Inspecting Archive...' : 'Browse .mrpack File'}</span>
                    </button>
                  </div>

                  <div className="mc-slot p-3.5 space-y-2">
                    <label htmlFor="sd1-share-code-input" className="text-xs font-bold text-white block">
                      Or Paste a Modpack Invite Code
                    </label>
                    <p className="text-[11px] font-mono text-slate-400">
                      Supports SculkDock invite codes (SD1: or legacy MV1:)
                    </p>
                    <div className="flex gap-2">
                      <input
                        id="sd1-share-code-input"
                        type="text"
                        value={shareCodeInput}
                        onChange={(e) => setShareCodeInput(e.target.value)}
                        placeholder="SD1:H4sIAAAAAAAA..."
                        className="flex-1 bg-black/60 border border-obsidian-750 px-3 py-1.5 text-xs font-mono text-white placeholder-slate-400"
                      />
                      <button
                        type="button"
                        disabled={isInspecting || !shareCodeInput.trim()}
                        onClick={handleInspectShareCode}
                        className="mc-btn px-3 py-1.5 text-xs shrink-0"
                      >
                        Inspect Code
                      </button>
                    </div>
                  </div>

                  {/* Pre-Import Preview & Safety Report */}
                  {preview && (
                    <div className="mc-slot p-4 space-y-4 border-l-4 border-l-[#55ff55]">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-bold text-white">{preview.manifest.name}</h3>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 bg-black/70 text-[#55ff55] border border-[#3d7a31]">
                              {preview.manifest.versionId}
                            </span>
                          </div>
                          {preview.manifest.summary && (
                            <p className="text-xs font-mono text-slate-300 mt-0.5">{preview.manifest.summary}</p>
                          )}
                        </div>
                        <span className="text-xs font-mono text-[#ffffa0]">
                          {preview.loader.toUpperCase()} {preview.gameVersion}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                        <div className="bg-black/60 p-2 border border-obsidian-800">
                          <span className="text-slate-400 block text-[10px]">CDN Archives</span>
                          <span className="text-white font-bold">{preview.manifest.files.length}</span>
                        </div>
                        <div className="bg-black/60 p-2 border border-obsidian-800">
                          <span className="text-slate-400 block text-[10px]">Download Size</span>
                          <span className="text-[#55ff55] font-bold">{formatBytes(preview.totalDownloadBytes)}</span>
                        </div>
                        <div className="bg-black/60 p-2 border border-obsidian-800">
                          <span className="text-slate-400 block text-[10px]">Config Overrides</span>
                          <span className="text-white font-bold">{preview.overrideFilesCount}</span>
                        </div>
                        <div className="bg-black/60 p-2 border border-obsidian-800">
                          <span className="text-slate-400 block text-[10px]">Unsafe Blocked</span>
                          <span className={`font-bold ${preview.unsafeEntriesBlocked > 0 ? 'text-[#ff7b7b]' : 'text-[#55ff55]'}`}>
                            {preview.unsafeEntriesBlocked}
                          </span>
                        </div>
                      </div>

                      {preview.compatibilityReport.issues.length > 0 && (
                        <div className="p-3 bg-[#3b3314]/60 border border-[#78651e] space-y-1">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-[#ffff55]">
                            <McRedstoneIcon className="w-4 h-4" />
                            <span>Crash Doctor Compatibility Advisory</span>
                          </div>
                          {preview.compatibilityReport.issues.map((iss) => (
                            <p key={iss.id} className="text-xs font-mono text-slate-200">
                              · {iss.title} — {iss.description}
                            </p>
                          ))}
                        </div>
                      )}

                      {hardwareProfile && (() => {
                        const fit = scoreModpackFit(hardwareProfile, {
                          title: preview.manifest.name,
                          description: preview.manifest.summary,
                          modCount: preview.manifest.files.length,
                        });
                        return (
                          <div className="p-3 bg-black/55 border border-obsidian-750 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className={`px-2 py-0.5 border font-bold ${getFitBadgeClasses(fit.fitBadge)}`}>
                                  System Check: {fit.fitLabel} ({fit.fitScore}%)
                                </span>
                                <span className="text-slate-300">
                                  Your Rig: {hardwareProfile.totalRamGB.toFixed(0)} GB RAM · {hardwareProfile.gpuName}
                                </span>
                              </div>
                              {fit.reasons[0] && (
                                <p className="text-[11px] text-slate-300">{fit.reasons[0]}</p>
                              )}
                            </div>
                            {onApplyRecommendedRam && (
                              <button
                                type="button"
                                onClick={() => onApplyRecommendedRam(Math.min(hardwareProfile.maxSafeJvmRamMB, fit.estimatedRamMB))}
                                className="mc-btn px-2.5 py-1 text-[11px] shrink-0"
                              >
                                Set -Xmx {(Math.min(hardwareProfile.maxSafeJvmRamMB, fit.estimatedRamMB) / 1024).toFixed(1).replace(/\.0$/, '')} GB
                              </button>
                            )}
                          </div>
                        );
                      })()}

                      {/* Install Destination Options */}
                      <div className="space-y-2.5 pt-2 border-t border-obsidian-800 text-xs font-mono">
                        <label className="flex items-center gap-2 text-white cursor-pointer">
                          <input
                            type="radio"
                            checked={installMode === 'new_profile'}
                            onChange={() => setInstallMode('new_profile')}
                            className="accent-[#55ff55]"
                          />
                          <span>Create a separate Minecraft Setup (Recommended)</span>
                        </label>
                        {installMode === 'new_profile' && (
                          <input
                            type="text"
                            value={newProfileName}
                            onChange={(e) => setNewProfileName(e.target.value)}
                            className="w-full bg-black/60 border border-obsidian-750 px-3 py-1.5 text-xs text-white"
                            placeholder="New profile name..."
                          />
                        )}
                        <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                          <input
                            type="radio"
                            checked={installMode === 'current_profile'}
                            onChange={() => setInstallMode('current_profile')}
                            className="accent-[#55ff55]"
                          />
                          <span>Install directly into current active setup</span>
                        </label>
                        <label className="flex items-center gap-2 text-[#55ff55] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={createSnapshotFirst}
                            onChange={(e) => setCreateSnapshotFirst(e.target.checked)}
                            className="accent-[#55ff55]"
                          />
                          <span>Save a backup copy first so you can undo this</span>
                        </label>
                      </div>

                      <button
                        type="button"
                        disabled={isInstalling}
                        onClick={handleInstallPack}
                        className="mc-btn-green w-full py-2.5 text-xs flex items-center justify-center gap-2"
                      >
                        <McEmeraldIcon className="w-4 h-4" />
                        <span>
                          {isInstalling
                            ? 'Downloading & Verifying Modpack...'
                            : `Install Modpack (${preview.manifest.files.length} Files)`}
                        </span>
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="mc-slot p-4 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
                    <div>
                      <label className="text-slate-300 block mb-1">Modpack Name</label>
                      <input
                        type="text"
                        value={exportName}
                        onChange={(e) => setExportName(e.target.value)}
                        className="w-full bg-black/60 border border-obsidian-750 px-3 py-1.5 text-white"
                      />
                    </div>
                    <div>
                      <label className="text-slate-300 block mb-1">Version ID</label>
                      <input
                        type="text"
                        value={exportVersion}
                        onChange={(e) => setExportVersion(e.target.value)}
                        className="w-full bg-black/60 border border-obsidian-750 px-3 py-1.5 text-white"
                      />
                    </div>
                  </div>

                  <div className="text-xs font-mono">
                    <label className="text-slate-300 block mb-1">Summary</label>
                    <input
                      type="text"
                      value={exportSummary}
                      onChange={(e) => setExportSummary(e.target.value)}
                      className="w-full bg-black/60 border border-obsidian-750 px-3 py-1.5 text-white"
                    />
                  </div>

                  {profileState && profileState.profiles.length > 0 && (
                    <div className="text-xs font-mono">
                      <label className="text-slate-300 block mb-1">Setup to Share</label>
                      <select
                        value={selectedProfileId}
                        onChange={(e) => setSelectedProfileId(e.target.value)}
                        className="w-full bg-black/60 border border-obsidian-750 px-3 py-1.5 text-white"
                      >
                        {profileState.profiles.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.entries.length} mods)
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="space-y-2 text-xs font-mono text-slate-300">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includePacks}
                        onChange={(e) => setIncludePacks(e.target.checked)}
                        className="accent-[#55ff55]"
                      />
                      <span>Include indexed Shaders &amp; Resource Packs</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeConfigs}
                        onChange={(e) => setIncludeConfigs(e.target.checked)}
                        className="accent-[#55ff55]"
                      />
                      <span>
                        Include safe config/ &amp; optionsiris.txt overrides (strictly excludes accounts, saves &amp; tokens)
                      </span>
                    </label>
                  </div>

                  <div className="flex flex-wrap gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={handleExportMrpack}
                      className="mc-btn-green flex-1 py-2 text-xs flex items-center justify-center gap-2"
                    >
                      <McSwordIcon className="w-4 h-4" />
                      <span>Export .mrpack Archive</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleGenerateShareCode}
                      className="mc-btn flex-1 py-2 text-xs flex items-center justify-center gap-2"
                    >
                      <McCheckIcon className="w-4 h-4" />
                      <span>Create Invite Code</span>
                    </button>
                  </div>

                  {generatedCode && (
                    <div className="p-3 bg-black border border-[#3d7a31] space-y-2">
                      <div className="flex items-center justify-between text-xs font-mono text-[#55ff55]">
                        <span>Your Modpack Invite Code (share with friends):</span>
                        <button
                          type="button"
                          onClick={async () => {
                            await navigator.clipboard?.writeText(generatedCode);
                            setCopiedCode(true);
                            setTimeout(() => setCopiedCode(false), 1800);
                          }}
                          className="mc-btn px-2.5 py-0.5 text-[11px] flex items-center gap-1"
                        >
                          <Copy className="w-3 h-3" />
                          <span>{copiedCode ? 'Copied!' : 'Copy'}</span>
                        </button>
                      </div>
                      <textarea
                        readOnly
                        rows={3}
                        value={generatedCode}
                        className="w-full bg-black text-slate-300 font-mono text-xs p-2 border border-obsidian-800 focus:outline-none"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
