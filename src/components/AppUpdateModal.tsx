import React, { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { AppUpdateInfo } from '../types';
import { formatBytes } from '../utils/format';
import { useDialogA11y } from '../hooks/useDialogA11y';

interface AppUpdateBannerProps {
  updateInfo: AppUpdateInfo;
  onOpenDetails: () => void;
  onDownloadUpdate: () => void;
  onDismiss: () => void;
}

export const AppUpdateBanner: React.FC<AppUpdateBannerProps> = ({
  updateInfo,
  onOpenDetails,
  onDownloadUpdate,
  onDismiss,
}) => {
  if (!updateInfo.hasUpdate) return null;

  return (
    <div
      data-testid="app-update-banner"
      className="mc-panel border-2 border-[#3d7a31] bg-[#101c13] px-4 py-3 flex flex-wrap items-center justify-between gap-3 max-w-7xl mx-auto"
    >
      <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
        <div className="w-8 h-8 mc-slot border border-[#3d7a31] bg-[#193b14] flex items-center justify-center shrink-0">
          <Sparkles className="w-4 h-4 text-[#55ff55]" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <span className="px-2 py-0.5 bg-[#193b14] text-[#55ff55] border border-[#3d7a31] font-bold">
              NEW UPDATE · v{updateInfo.latestVersion}
            </span>
            <span className="mc-panel-muted">
              Installed: v{updateInfo.currentVersion}
            </span>
            {updateInfo.assetSizeBytes && (
              <span className="px-1.5 py-0.5 bg-[#121614] text-[#ffffa0] border border-black hidden sm:inline">
                {formatBytes(updateInfo.assetSizeBytes)}
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm font-bold mc-panel-text truncate mt-1">
            {updateInfo.releaseName}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenDetails}
          data-testid="update-notes-btn"
          className="mc-btn px-3 py-1.5 text-xs font-mono"
        >
          What&apos;s New
        </button>
        <button
          type="button"
          onClick={onDownloadUpdate}
          data-testid="update-download-btn"
          className="mc-btn-green px-3.5 py-1.5 text-xs font-bold flex items-center gap-1.5"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Update (.exe)</span>
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss update notification"
          title="Remind me on a newer release"
          className="mc-btn p-1.5"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

interface AppUpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  updateInfo: AppUpdateInfo | null;
  currentVersion: string;
  isChecking: boolean;
  checkError: string | null;
  isInstalling?: boolean;
  installProgress?: {
    status: 'downloading' | 'verifying' | 'launching' | 'error';
    downloadedBytes: number;
    totalBytes: number;
    progressPercentage: number;
    error?: string;
  } | null;
  onCheckNow: () => void;
  onDownloadUpdate: () => void;
}

export const AppUpdateModal: React.FC<AppUpdateModalProps> = ({
  isOpen,
  onClose,
  updateInfo,
  currentVersion,
  isChecking,
  checkError,
  isInstalling = false,
  installProgress = null,
  onCheckNow,
  onDownloadUpdate,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [copiedSha, setCopiedSha] = useState(false);

  useDialogA11y(isOpen, onClose, dialogRef);

  const handleCopySha = async () => {
    if (!updateInfo?.sha256) return;
    try {
      await navigator.clipboard.writeText(updateInfo.sha256);
      setCopiedSha(true);
      setTimeout(() => setCopiedSha(false), 1800);
    } catch {
      // ignore clipboard restriction
    }
  };

  const hasUpdate = Boolean(updateInfo?.hasUpdate);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="app-update-modal-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm select-none"
        >
          <motion.div
            ref={dialogRef}
            initial={{ opacity: 0, transform: 'scale(0.97)' }}
            animate={{ opacity: 1, transform: 'scale(1)' }}
            exit={{ opacity: 0, transform: 'scale(0.97)' }}
            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
            className="relative w-full max-w-xl max-h-[88vh] mc-panel flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-5 py-3.5 border-b-2 border-black/45 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 mc-slot flex items-center justify-center shrink-0">
                  {hasUpdate ? (
                    <Sparkles className="w-4 h-4 text-[#55ff55]" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-[#55ff55]" />
                  )}
                </div>
                <div className="min-w-0">
                  <h2 id="app-update-modal-title" className="text-sm sm:text-base font-bold mc-panel-text truncate">
                    {hasUpdate ? 'SculkDock Update Available' : 'SculkDock Version Status'}
                  </h2>
                  <p className="text-[11px] font-mono mc-panel-muted truncate">
                    Official GitHub Releases Channel
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close update modal"
                className="mc-btn p-1.5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Version Comparison Strip */}
              <div className="grid grid-cols-2 gap-3 text-xs font-mono">
                <div className="mc-well p-3 space-y-1">
                  <span className="text-slate-400 block text-[11px]">Installed Version</span>
                  <span className="text-base font-bold text-white">v{currentVersion}</span>
                </div>
                <div className="mc-well p-3 space-y-1">
                  <span className="text-slate-400 block text-[11px]">Latest on GitHub</span>
                  <span className={`text-base font-bold ${hasUpdate ? 'text-[#55ff55]' : 'text-[#55ffff]'}`}>
                    {updateInfo ? `v${updateInfo.latestVersion}` : isChecking ? 'Checking...' : 'Unknown'}
                  </span>
                </div>
              </div>

              {checkError && (
                <div className="mc-well border border-red-500/40 p-3 text-xs font-mono text-red-300">
                  Could not check GitHub Releases: {checkError}
                </div>
              )}

              {installProgress && (
                <div
                  className={`mc-well p-3 text-xs font-mono space-y-2 border ${
                    installProgress.status === 'error'
                      ? 'border-red-500/50 text-red-300'
                      : 'border-[#3d7a31] text-[#55ff55]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold">
                      {installProgress.status === 'downloading'
                        ? 'Downloading Installer...'
                        : installProgress.status === 'verifying'
                        ? 'Verifying SHA-256 Checksum...'
                        : installProgress.status === 'launching'
                        ? 'Launching Setup & Restarting...'
                        : 'Update Failed'}
                    </span>
                    {installProgress.status !== 'error' && (
                      <span>{installProgress.progressPercentage}%</span>
                    )}
                  </div>
                  {installProgress.status !== 'error' && (
                    <div className="w-full h-2 bg-black/60 border border-black overflow-hidden">
                      <div
                        className="h-full bg-[#55ff55] transition-all duration-150"
                        style={{ width: `${installProgress.progressPercentage}%` }}
                      />
                    </div>
                  )}
                  {installProgress.error && (
                    <p className="text-[11px] text-red-300">{installProgress.error}</p>
                  )}
                </div>
              )}

              {updateInfo && (
                <>
                  <div className="mc-well p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                      <span className="font-bold text-white">{updateInfo.releaseName}</span>
                      {updateInfo.publishedAt && (
                        <span className="text-slate-400 text-[11px]">
                          {new Date(updateInfo.publishedAt).toLocaleDateString()}
                        </span>
                      )}
                    </div>

                    {updateInfo.releaseNotes ? (
                      <pre className="whitespace-pre-wrap font-mono text-xs text-slate-200 bg-black/50 border border-black p-3 max-h-48 overflow-y-auto leading-relaxed">
                        {updateInfo.releaseNotes}
                      </pre>
                    ) : (
                      <p className="text-xs font-mono text-slate-300">
                        Includes stability improvements and latest release fixes.
                      </p>
                    )}

                    {updateInfo.sha256 && (
                      <div className="bg-black/55 border border-black p-2.5 flex items-center justify-between gap-2 text-[11px] font-mono">
                        <div className="min-w-0">
                          <span className="text-slate-400 block">Verified Installer SHA-256:</span>
                          <span className="text-[#55ff55] truncate block">{updateInfo.sha256}</span>
                        </div>
                        <button
                          type="button"
                          onClick={handleCopySha}
                          className="mc-btn px-2 py-1 text-[10px] flex items-center gap-1 shrink-0"
                        >
                          <Copy className="w-3 h-3" />
                          <span>{copiedSha ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {!hasUpdate && (
                    <div className="mc-slot border border-[#3d7a31] bg-[#193b14]/50 p-3 text-xs font-mono text-[#55ff55]">
                      You are running the latest official release of SculkDock!
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-3 border-t-2 border-black/45 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={onCheckNow}
                disabled={isChecking}
                data-testid="recheck-update-btn"
                className="mc-btn px-3 py-1.5 text-xs flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
                <span>{isChecking ? 'Checking...' : 'Check Now'}</span>
              </button>

              <div className="flex items-center gap-2 ml-auto">
                {updateInfo && (
                  <button
                    type="button"
                    onClick={() => window.api.system.openExternal(updateInfo.releaseUrl)}
                    className="mc-btn px-3 py-1.5 text-xs flex items-center gap-1.5"
                  >
                    <span>Release Page</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                )}
                {hasUpdate && (
                  <button
                    type="button"
                    onClick={onDownloadUpdate}
                    disabled={isInstalling}
                    className="mc-btn-green px-4 py-1.5 text-xs font-bold flex items-center gap-1.5 disabled:opacity-60"
                  >
                    <Download className={`w-3.5 h-3.5 ${isInstalling ? 'animate-bounce' : ''}`} />
                    <span>
                      {isInstalling
                        ? 'Installing...'
                        : `Update Now (.exe)${
                            updateInfo?.assetSizeBytes
                              ? ` · ${(updateInfo.assetSizeBytes / (1024 * 1024)).toFixed(1)} MB`
                              : ''
                          }`}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
