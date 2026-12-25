import React, { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, AlertTriangle } from 'lucide-react';
import {
  HealthScanReport,
  ConflictFixAction,
  ConflictIssue,
  CrashLogFinding,
} from '../types';
import {
  McSwordIcon,
  McCheckIcon,
  McRefreshIcon,
  McRedstoneIcon,
  McAnvilIcon,
} from './McIcons';
import { useDialogA11y } from '../hooks/useDialogA11y';

interface CrashDoctorModalProps {
  isOpen: boolean;
  onClose: () => void;
  report: HealthScanReport | null;
  isScanning: boolean;
  onRescan: () => void;
  onRequestApplyFix: (action: ConflictFixAction, summary: string) => Promise<void>;
}

export const CrashDoctorModal: React.FC<CrashDoctorModalProps> = ({
  isOpen,
  onClose,
  report,
  isScanning,
  onRescan,
  onRequestApplyFix,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [applyingFixId, setApplyingFixId] = useState<string | null>(null);
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const [bisectState, setBisectState] = useState<{
    active: boolean;
    done: boolean;
    step: number;
    totalMods: number;
    remainingCount: number;
    testingCount: number;
    estimatedStepsLeft: number;
    culprit: string | null;
  } | null>(null);
  const [bisectBusy, setBisectBusy] = useState(false);
  const [copiedReport, setCopiedReport] = useState(false);

  React.useEffect(() => {
    if (!isOpen || !report?.instanceRoot || !window.api.doctor.bisectGetState) return;
    window.api.doctor
      .bisectGetState(report.instanceRoot)
      .then((s: any) => setBisectState(s || null))
      .catch(() => {});
  }, [isOpen, report?.instanceRoot]);

  const handleCopyRedacted = async () => {
    if (!report) return;
    const lines = [
      `SculkDock Diagnostic Report`,
      `MC: ${report.detectedVersion} | Loader: ${report.detectedLoader} | Mods: ${report.scannedModsCount}`,
      `Status: ${report.status}`,
      ...report.issues.map((i) => `[${i.severity.toUpperCase()}] ${i.title}: ${i.description}`),
      ...report.crashFindings.map((f) => `[CRASH] ${f.sourceFile} — ${f.title}: ${f.summary}`),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 1800);
    } catch {
      // ignore clipboard restriction
    }
  };

  useDialogA11y(isOpen, onClose, dialogRef);

  const handleApply = async (action: ConflictFixAction, summary: string) => {
    setApplyingFixId(action.id);
    try {
      await onRequestApplyFix(action, summary);
    } finally {
      setApplyingFixId(null);
    }
  };

  const issues: ConflictIssue[] = report?.issues || [];
  const crashFindings: CrashLogFinding[] = report?.crashFindings || [];
  const totalAlerts = issues.length + crashFindings.length;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="crash-doctor-title"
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
            className="relative w-full max-w-4xl max-h-[90vh] mc-panel flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b-2 border-black/40 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3">
                <div className="mc-slot p-1.5">
                  <McSwordIcon className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 id="crash-doctor-title" className="text-sm font-bold mc-panel-text">
                    Crash Doctor
                  </h2>
                  <p className="text-xs font-mono mc-panel-muted">
                    {report
                      ? `Minecraft ${report.detectedVersion} · ${report.detectedLoader.toUpperCase()} · ${report.scannedModsCount} mods checked`
                      : 'Check what happened, why, and how to fix it'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {report && (
                  <button
                    type="button"
                    onClick={handleCopyRedacted}
                    className="mc-btn px-2.5 py-1.5 text-[11px] font-mono"
                  >
                    {copiedReport ? 'Copied!' : 'Copy Report'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onRescan}
                  disabled={isScanning}
                  className="mc-btn-green px-3 py-1.5 text-xs flex items-center gap-1.5 disabled:opacity-50"
                >
                  <McRefreshIcon className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
                  <span>{isScanning ? 'Scanning...' : 'Run Scan'}</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close Crash Doctor"
                  className="mc-btn p-1.5"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Status Strip */}
            <div className="px-5 pt-4">
              <div
                className={`mc-slot p-3.5 flex flex-wrap items-center justify-between gap-3 border-l-4 ${
                  report?.status === 'critical'
                    ? 'border-l-[#e53935]'
                    : report?.status === 'warning'
                    ? 'border-l-[#ffff55]'
                    : 'border-l-[#55ff55]'
                }`}
              >
                <div className="flex items-center gap-3">
                  {report?.status === 'healthy' ? (
                    <McCheckIcon className="w-5 h-5 shrink-0" />
                  ) : report?.status === 'critical' ? (
                    <McRedstoneIcon className="w-5 h-5 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-5 h-5 text-[#ffff55] shrink-0" />
                  )}
                  <div>
                    <p className="text-xs font-bold text-white">
                      {isScanning
                        ? 'Checking your mods and crash logs...'
                        : !report
                        ? 'Not Checked Yet — Click "Run Scan" to Inspect'
                        : totalAlerts === 0
                        ? 'No Problems Found in Last Scan'
                        : `${totalAlerts} Problem${totalAlerts === 1 ? '' : 's'} Found`}
                    </p>
                    <p className="text-xs font-mono text-slate-300">
                      {!report
                        ? 'This checks for missing required mods, duplicate copies, and recent crash logs.'
                        : totalAlerts === 0
                        ? 'No missing mods, loader mixups, duplicates, or recent crashes were detected.'
                        : 'A backup copy of your mods is saved automatically before any fix runs.'}
                    </p>
                  </div>
                </div>
                {report && (
                  <span className="text-[11px] font-mono text-slate-400">
                    {new Date(report.scannedAt).toLocaleTimeString()}
                  </span>
                )}
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 m-4 mc-well space-y-5">
              {/* Automatic Mod Bisector (Binary Search Culprit Finder) */}
              {report?.instanceRoot && (
                <section className="mc-slot p-3.5 space-y-2.5 border-l-4 border-l-[#a78bfa]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-bold text-white">
                        Find Crashing Mods (Step-by-Step)
                      </h3>
                      <p className="text-[11px] font-mono text-slate-300">
                        {bisectState?.done && bisectState.culprit
                          ? `Likely culprit turned off: ${bisectState.culprit}`
                          : bisectState?.active
                          ? `Step ${bisectState.step}: ${bisectState.testingCount} mods enabled (${bisectState.remainingCount} left, about ${bisectState.estimatedStepsLeft} steps). Start Minecraft and tell us if it worked:`
                          : 'Temporarily turns off half your mods at a time to narrow down which mod causes crashes. You can cancel and restore everything anytime.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {!bisectState?.active ? (
                        <button
                          type="button"
                          disabled={bisectBusy}
                          onClick={async () => {
                            setBisectBusy(true);
                            try {
                              const next = await window.api.doctor.bisectStart(report.instanceRoot);
                              setBisectState(next);
                            } finally {
                              setBisectBusy(false);
                            }
                          }}
                          className="mc-btn-green px-3 py-1.5 text-xs disabled:opacity-50"
                        >
                          Find Crashing Mod
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={bisectBusy}
                            onClick={async () => {
                              setBisectBusy(true);
                              try {
                                setBisectState(await window.api.doctor.bisectAnswer(report.instanceRoot, true));
                              } finally {
                                setBisectBusy(false);
                              }
                            }}
                            className="mc-btn-danger px-2.5 py-1 text-xs disabled:opacity-50"
                          >
                            It Crashed
                          </button>
                          <button
                            type="button"
                            disabled={bisectBusy}
                            onClick={async () => {
                              setBisectBusy(true);
                              try {
                                setBisectState(await window.api.doctor.bisectAnswer(report.instanceRoot, false));
                              } finally {
                                setBisectBusy(false);
                              }
                            }}
                            className="mc-btn-green px-2.5 py-1 text-xs disabled:opacity-50"
                          >
                            Worked Fine
                          </button>
                          <button
                            type="button"
                            disabled={bisectBusy}
                            onClick={async () => {
                              setBisectBusy(true);
                              try {
                                await window.api.doctor.bisectCancel(report.instanceRoot);
                                setBisectState(null);
                              } finally {
                                setBisectBusy(false);
                              }
                            }}
                            className="mc-btn px-2.5 py-1 text-xs disabled:opacity-50"
                          >
                            Cancel &amp; Restore
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </section>
              )}

              {issues.length === 0 && crashFindings.length === 0 && !isScanning && (
                <div className="text-center py-12 space-y-2">
                  <McCheckIcon className="w-8 h-8 mx-auto" />
                  <p className="text-sm font-bold text-white">Ready to Launch Safely</p>
                  <p className="text-xs font-mono text-slate-300 max-w-md mx-auto">
                    No loader mixups, missing required mods, duplicate copies, or recent crash logs were found.
                  </p>
                </div>
              )}

              {/* Compatibility & Dependency Issues */}
              {issues.length > 0 && (
                <section className="space-y-2.5">
                  <h3 className="text-xs font-bold text-[#ffffa0] uppercase tracking-wider font-mono">
                    What Needs Fixing ({issues.length})
                  </h3>
                  {issues.map((issue) => (
                    <div
                      key={issue.id}
                      className={`mc-slot p-4 space-y-2.5 border-l-4 ${
                        issue.severity === 'critical'
                          ? 'border-l-[#e53935]'
                          : 'border-l-[#ffff55]'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`text-[10px] font-mono px-1.5 py-0.5 uppercase border ${
                                issue.severity === 'critical'
                                  ? 'bg-[#451313] text-[#ff7b7b] border-[#8b2828]'
                                  : 'bg-[#3b3314] text-[#ffff55] border-[#78651e]'
                              }`}
                            >
                              {issue.severity}
                            </span>
                            <h4 className="text-xs font-bold text-white">{issue.title}</h4>
                          </div>
                          <p className="text-sm font-mono text-slate-300 leading-snug">
                            {issue.description}
                          </p>
                        </div>

                        {issue.recommendedFix && (
                          <button
                            type="button"
                            disabled={applyingFixId === issue.recommendedFix.id}
                            onClick={() =>
                              handleApply(
                                issue.recommendedFix!,
                                `${issue.title} — ${issue.recommendedFix!.label}`
                              )
                            }
                            className="mc-btn-green px-3 py-1.5 text-xs shrink-0 flex items-center gap-1.5 disabled:opacity-50"
                          >
                            <McAnvilIcon className="w-3.5 h-3.5" />
                            <span>
                              {applyingFixId === issue.recommendedFix.id
                                ? 'Fixing...'
                                : issue.recommendedFix.label}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </section>
              )}

              {/* Log & Crash Report Findings */}
              {crashFindings.length > 0 && (
                <section className="space-y-2.5">
                  <h3 className="text-xs font-bold text-[#55ffff] uppercase tracking-wider font-mono">
                    Recent Crash Causes ({crashFindings.length})
                  </h3>
                  {crashFindings.map((finding) => {
                    const isExpanded = expandedLogId === finding.id;
                    return (
                      <div
                        key={finding.id}
                        className="mc-slot p-4 space-y-2.5 border-l-4 border-l-[#55ffff]"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[10px] font-mono px-1.5 py-0.5 bg-black/70 text-[#55ffff] border border-obsidian-750">
                                {finding.sourceFile}
                              </span>
                              <h4 className="text-xs font-bold text-white">{finding.title}</h4>
                            </div>
                            <p className="text-sm font-mono text-slate-300">{finding.summary}</p>
                            <p className="text-xs font-mono text-[#55ff55]">
                              Fix: {finding.suggestedAction}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedLogId(isExpanded ? null : finding.id)
                              }
                              className="mc-btn px-2.5 py-1 text-[10px] font-mono"
                            >
                              {isExpanded ? 'Hide Technical Details' : 'Show Technical Details'}
                            </button>
                            {finding.fixAction && (
                              <button
                                type="button"
                                disabled={applyingFixId === finding.fixAction.id}
                                onClick={() =>
                                  handleApply(
                                    finding.fixAction!,
                                    `${finding.title} — ${finding.fixAction!.label}`
                                  )
                                }
                                className="mc-btn-green px-3 py-1.5 text-xs flex items-center gap-1.5"
                              >
                                <McAnvilIcon className="w-3.5 h-3.5" />
                                <span>{finding.fixAction.label}</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {isExpanded && (
                          <pre className="p-2.5 bg-black border border-obsidian-750 text-xs font-mono text-[#ff7b7b] overflow-x-auto whitespace-pre-wrap">
                            {finding.rawExcerpt}
                          </pre>
                        )}
                      </div>
                    );
                  })}
                </section>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
