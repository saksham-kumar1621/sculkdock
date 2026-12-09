import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Terminal, Trash2, Copy, Square, Stethoscope } from 'lucide-react';
import { LauncherProgressState } from '../types';
import { useDialogA11y } from '../hooks/useDialogA11y';

interface GameConsoleModalProps {
  isOpen: boolean;
  onClose: () => void;
  logs: string[];
  progressState: LauncherProgressState;
  onClearLogs: () => void;
  onStopGame: () => void;
  onOpenCrashDoctor: () => void;
  onToast: (type: 'success' | 'error' | 'info', title: string, desc?: string) => void;
}

export const GameConsoleModal: React.FC<GameConsoleModalProps> = ({
  isOpen,
  onClose,
  logs,
  progressState,
  onClearLogs,
  onStopGame,
  onOpenCrashDoctor,
  onToast,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const logEndRef = useRef<HTMLDivElement>(null);
  useDialogA11y(isOpen, onClose, dialogRef);

  useEffect(() => {
    if (isOpen && logEndRef.current) {
      logEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, logs.length]);

  const handleCopyLogs = async () => {
    try {
      await navigator.clipboard.writeText(logs.join('\n'));
      onToast('success', 'Game Logs Copied', `${logs.length} lines copied to clipboard.`);
    } catch {
      onToast('error', 'Clipboard Blocked', 'Could not copy game console output.');
    }
  };

  const hasCrash =
    progressState.lastExitCode !== null && progressState.lastExitCode !== 0;

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="game-console-title"
        >
          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 10 }}
            transition={{ duration: 0.16 }}
            className="mc-panel w-full max-w-3xl p-5 space-y-4 outline-none flex flex-col max-h-[88vh]"
          >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-black/20 pb-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 bg-[#121614] border-2 border-black flex items-center justify-center text-[#86efac]">
                  <Terminal size={16} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 id="game-console-title" className="font-mc text-base font-bold mc-panel-text">
                      Minecraft Game Console
                    </h2>
                    <span
                      className={`text-[10px] font-mono px-2 py-0.5 border border-black font-bold ${
                        progressState.phase === 'running'
                          ? 'bg-[#193b14] text-[#86efac]'
                          : hasCrash
                            ? 'bg-[#451212] text-[#fca5a5]'
                            : 'bg-[#121614] text-[#9ec4bb]'
                      }`}
                    >
                      {progressState.phase === 'running'
                        ? `RUNNING PID ${progressState.pid ?? ''}`
                        : hasCrash
                          ? `EXIT CODE ${progressState.lastExitCode}`
                          : progressState.phase.toUpperCase()}
                    </span>
                  </div>
                  <p className="text-[11px] mc-panel-muted truncate max-w-lg">
                    {progressState.message}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {progressState.phase === 'running' && (
                  <button
                    type="button"
                    onClick={onStopGame}
                    className="mc-btn-danger px-2.5 py-1.5 text-xs font-bold flex items-center gap-1"
                  >
                    <Square size={12} /> Stop Game
                  </button>
                )}
                {hasCrash && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenCrashDoctor();
                    }}
                    className="mc-btn-sculk px-2.5 py-1.5 text-xs font-bold flex items-center gap-1"
                  >
                    <Stethoscope size={13} /> Open Crash Doctor
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCopyLogs}
                  className="mc-btn px-2.5 py-1.5 text-xs font-bold flex items-center gap-1"
                >
                  <Copy size={12} /> Copy
                </button>
                <button
                  type="button"
                  onClick={onClearLogs}
                  className="mc-btn px-2.5 py-1.5 text-xs font-bold flex items-center gap-1"
                >
                  <Trash2 size={12} /> Clear
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close Console"
                  className="mc-btn p-1.5"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            {/* Scrolling Log Area */}
            <div className="mc-well flex-1 p-3.5 overflow-y-auto font-mono text-[11px] leading-relaxed space-y-1 min-h-[280px]">
              {logs.length === 0 ? (
                <div className="text-[#64748b]">No console output yet. Click PLAY to launch Minecraft.</div>
              ) : (
                logs.map((line, i) => {
                  const isErr =
                    line.includes('[STDERR]') ||
                    line.includes('ERROR') ||
                    line.includes('Exception') ||
                    line.includes('Launch error');
                  const isSculk = line.startsWith('[SculkDock]');
                  return (
                    <div
                      key={`${i}-${line.slice(0, 12)}`}
                      className={`break-all ${
                        isErr
                          ? 'text-[#fca5a5]'
                          : isSculk
                            ? 'text-[#56f2e2] font-semibold'
                            : 'text-[#d8efe9]'
                      }`}
                    >
                      {line}
                    </div>
                  );
                })
              )}
              <div ref={logEndRef} />
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
