import React, { useRef, useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Pause, Play } from 'lucide-react';
import { McChestIcon } from './McIcons';
import { DownloadItem } from '../types';
import { formatBytes, formatSpeed } from '../utils/format';
import { useDialogA11y } from '../hooks/useDialogA11y';

interface DownloadManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  downloadItems: DownloadItem[];
  onCancelDownload: (downloadId: string) => void;
  onClearCompleted: () => void;
}

export const DownloadManagerModal: React.FC<DownloadManagerModalProps> = ({
  isOpen,
  onClose,
  downloadItems,
  onCancelDownload,
  onClearCompleted,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(isOpen, onClose, dialogRef);
  const [queueState, setQueueState] = useState<{ bandwidthLimitKbps: number; items: any[] }>({
    bandwidthLimitKbps: 0,
    items: [],
  });
  const [bwInput, setBwInput] = useState('0');

  useEffect(() => {
    if (!isOpen) return;
    const qApi: any = (window.api as any)?.downloadQueue;
    if (!qApi) return;
    qApi.getState?.().then((s: any) => {
      if (s) {
        setQueueState(s);
        setBwInput(String(s.bandwidthLimitKbps || 0));
      }
    }).catch(() => {});
    const unsub = qApi.onQueueUpdated?.((next: any) => {
      if (next) setQueueState(next);
    });
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, [isOpen]);

  const activeCount =
    downloadItems.filter(
      (i) => i.status === 'downloading' || i.status === 'verifying' || i.status === 'installing'
    ).length +
    queueState.items.filter((i) => i.status === 'downloading' || i.status === 'verifying').length;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="download-manager-title"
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
            <div className="px-5 py-4 border-b-2 border-black/40 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="mc-slot p-1.5">
                  <McChestIcon className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 id="download-manager-title" className="font-bold text-sm mc-panel-text">
                    Download Queue
                  </h3>
                  <p className="text-xs mc-panel-muted font-mono tabular-nums">
                    {activeCount} active stream{activeCount === 1 ? '' : 's'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {downloadItems.some((i) => i.status === 'completed' || i.status === 'error') && (
                  <button
                    type="button"
                    onClick={onClearCompleted}
                    className="mc-btn px-3 py-1.5 text-xs"
                  >
                    Clear Finished
                  </button>
                )}

                <button
                  type="button"
                  aria-label="Close download manager"
                  onClick={onClose}
                  className="mc-btn p-1.5"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Downloads List inside recessed well */}
            <div className="p-5 space-y-3 max-h-[60vh] overflow-y-auto mc-well m-4">
              {downloadItems.length === 0 ? (
                <div className="text-center py-10 space-y-2">
                  <McChestIcon className="w-8 h-8 mx-auto opacity-60" aria-hidden="true" />
                  <p className="text-sm font-bold text-white">No active downloads</p>
                  <p className="text-sm font-mono text-slate-400 max-w-xs mx-auto">
                    Install mods from Discover Mods or Quick Presets to stream verified archives here.
                  </p>
                </div>
              ) : (
                downloadItems.map((item) => {
                  const isWorking =
                    item.status === 'downloading' ||
                    item.status === 'verifying' ||
                    item.status === 'installing';

                  return (
                    <div
                      key={item.id}
                      className="mc-slot p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-xs text-white truncate">
                              {item.modName}
                            </span>
                            <span
                              className={`text-[10px] font-mono px-2 py-0.5 border uppercase tracking-wider ${
                                item.status === 'completed'
                                  ? 'bg-[#193b14] text-[#55ff55] border-[#3d7a31]'
                                  : item.status === 'error'
                                  ? 'bg-[#451313] text-[#ff7b7b] border-[#8b2828]'
                                  : 'bg-[#142a3a] text-[#55ffff] border-[#295472]'
                              }`}
                            >
                              {item.status}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 font-mono truncate mt-0.5">
                            {item.fileName}
                          </p>
                        </div>

                        {isWorking && (
                          <button
                            type="button"
                            onClick={() => onCancelDownload(item.id)}
                            className="mc-btn-danger px-2.5 py-1 text-xs"
                          >
                            Cancel
                          </button>
                        )}
                      </div>

                      {/* Minecraft XP Progress Bar */}
                      <div className="mc-xp-bar">
                        <div
                          className="mc-xp-fill"
                          style={{
                            width: `${item.progressPercentage}%`,
                            background: item.status === 'error' ? '#e53935' : undefined,
                          }}
                        />
                        <div className="mc-xp-notches" />
                      </div>

                      {/* Telemetry Row */}
                      <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-300">
                        <span>
                          {formatBytes(item.bytesDownloaded)} / {formatBytes(item.totalBytes)} (
                          {item.progressPercentage}%)
                        </span>
                        {isWorking && (
                          <span className="text-[#55ff55] font-medium">
                            {formatSpeed(item.speedBytesPerSec)}
                          </span>
                        )}
                      </div>

                      {item.errorMessage && (
                        <p className="text-xs font-mono text-[#ff7b7b] bg-[#451313]/60 p-2 border border-[#8b2828]">
                          Error: {item.errorMessage}
                        </p>
                      )}
                    </div>
                  );
                })
              )}

              {/* Persistent Resumable Queue & Bandwidth Cap */}
              {(window.api as any)?.downloadQueue && (
                <div className="pt-3 mt-3 border-t border-white/10 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                    <span className="font-bold text-[#55ffff]">
                      Persistent Queue ({queueState.items.length})
                    </span>
                    <div className="flex items-center gap-1.5">
                      <label htmlFor="bw-limit-input" className="text-slate-400 text-[10px]">
                        Max KB/s (0=∞):
                      </label>
                      <input
                        id="bw-limit-input"
                        type="number"
                        min={0}
                        max={100000}
                        value={bwInput}
                        onChange={(e) => setBwInput(e.target.value)}
                        className="w-20 bg-black/70 border border-obsidian-750 px-1.5 py-0.5 text-[11px] text-white"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          (window.api as any)?.downloadQueue?.setBandwidthLimit?.(
                            Math.max(0, Number(bwInput) || 0)
                          )
                        }
                        className="mc-btn px-2 py-0.5 text-[10px]"
                      >
                        Apply
                      </button>
                      {queueState.items.some(
                        (i) => i.status === 'completed' || i.status === 'cancelled'
                      ) && (
                        <button
                          type="button"
                          onClick={() =>
                            (window.api as any)?.downloadQueue?.clearCompleted?.()
                          }
                          className="mc-btn px-2 py-0.5 text-[10px]"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                  {queueState.items.map((qi) => (
                    <div key={qi.id} className="mc-slot p-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-white truncate">{qi.label}</span>
                        <div className="flex items-center gap-1 shrink-0">
                          <select
                            aria-label="Priority"
                            value={qi.priority || 'normal'}
                            onChange={(e) =>
                              (window.api as any)?.downloadQueue?.setPriority?.(
                                qi.id,
                                e.target.value
                              )
                            }
                            className="bg-black/70 border border-obsidian-750 px-1 py-0.5 text-[10px] text-white"
                          >
                            <option value="high">High</option>
                            <option value="normal">Normal</option>
                            <option value="low">Low</option>
                          </select>
                          {qi.status === 'downloading' && (
                            <button
                              type="button"
                              aria-label="Pause download"
                              onClick={() =>
                                (window.api as any)?.downloadQueue?.pause?.(qi.id)
                              }
                              className="mc-btn p-1"
                            >
                              <Pause className="w-3 h-3" />
                            </button>
                          )}
                          {(qi.status === 'paused' || qi.status === 'error') && (
                            <button
                              type="button"
                              aria-label="Resume download"
                              onClick={() =>
                                (window.api as any)?.downloadQueue?.resume?.(qi.id)
                              }
                              className="mc-btn-green p-1"
                            >
                              <Play className="w-3 h-3 fill-current" />
                            </button>
                          )}
                          {qi.status !== 'completed' && qi.status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() =>
                                (window.api as any)?.downloadQueue?.cancel?.(qi.id)
                              }
                              className="mc-btn-danger px-2 py-0.5 text-[10px]"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 flex justify-between">
                        <span>
                          {qi.status.toUpperCase()} · {formatBytes(qi.bytesDownloaded || 0)}
                          {qi.totalBytes ? ` / ${formatBytes(qi.totalBytes)}` : ''}
                        </span>
                        {qi.speedBps > 0 && (
                          <span className="text-[#55ff55]">{formatSpeed(qi.speedBps)}</span>
                        )}
                      </div>
                      {qi.error && (
                        <p className="text-[10px] font-mono text-[#ff7b7b]">{qi.error}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
