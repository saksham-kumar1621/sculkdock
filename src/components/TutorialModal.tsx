import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, BookOpen, ExternalLink, List, Play, X } from 'lucide-react';
import { useDialogA11y } from '../hooks/useDialogA11y';
import type { NavTab } from './Sidebar';

import step1Img from '../assets/tutorial/step1_onboarding.jpg';
import step2Img from '../assets/tutorial/step2_hardware_modpacks.jpg';
import step3Img from '../assets/tutorial/step3_discover.jpg';
import step4Img from '../assets/tutorial/step4_library.jpg';
import step5Img from '../assets/tutorial/step5_runtime_java.jpg';
import step6Img from '../assets/tutorial/step6_crash_doctor.jpg';
import step7Img from '../assets/tutorial/step7_migrator.jpg';

export type TutorialActionTarget =
  | { type: 'tab'; tab: NavTab; label: string }
  | { type: 'instance'; label: string }
  | { type: 'doctor'; label: string }
  | { type: 'migrator'; label: string };

interface TutorialStepItem {
  id: number;
  shortLabel: string;
  stepTag: string;
  duration: string;
  title: string;
  summary: string;
  bullets: string[];
  tip: string;
  img: string;
  caption: string;
  action: TutorialActionTarget;
}

const TUTORIAL_STEPS: TutorialStepItem[] = [
  {
    id: 0,
    shortLabel: '01 · Detect',
    stepTag: 'STEP 01 OF 07',
    duration: '~30 sec',
    title: 'Bind & Auto-Detect Your Minecraft Folder',
    summary:
      'SculkDock automatically scans Legacy Launcher (TL), TLauncher, Official Minecraft, Prism, CurseForge, and Modrinth App so you never hunt for .minecraft manually.',
    bullets: [
      'Click "Switch Instance" in the top-right bar (or sidebar) to view detected launchers.',
      'Select your launcher and confirm the bound mods/ folder path and active loader.',
      'Installed on D: or E: drive? Click "Browse Custom Folder" anytime to add it.',
    ],
    tip: 'Pro Tip: Switching instances refreshes your installed JAR list, loader version, and compatibility badges automatically.',
    img: step1Img,
    caption: 'Screen 01 · Welcome & Auto Launcher Detection',
    action: { type: 'instance', label: 'Open Switch Instance' },
  },
  {
    id: 1,
    shortLabel: '02 · PC Fit',
    stepTag: 'STEP 02 OF 07',
    duration: '~30 sec',
    title: 'Pick FPS Packs Tuned for Your Exact PC',
    summary:
      'Open Modpacks & Fit to let SculkDock read your live RAM, CPU threads, and GPU tier, then assign Potato, Recommended, Safe, or Lag Risk badges automatically.',
    bullets: [
      'Adjust your Minecraft RAM slider right on the Hardware Profile card (4 GB – 16 GB).',
      'Compare Curated Stacks (FPS Booster, Vanilla+) or live Modrinth packs with fit tags.',
      'Inspect any pack to view mod contents before deploying straight into your mods/ folder.',
    ],
    tip: 'Pro Tip: For 8 GB RAM PCs, keep Minecraft at 4 GB–6 GB so Windows and background apps stay stutter-free.',
    img: step2Img,
    caption: 'Screen 02 · Hardware Fit Advisor & Modpacks',
    action: { type: 'tab', tab: 'presets', label: 'Go to Modpacks & Fit' },
  },
  {
    id: 2,
    shortLabel: '03 · Install',
    stepTag: 'STEP 03 OF 07',
    duration: '~45 sec',
    title: '1-Click Mod & Dependency Installation',
    summary:
      'Search Modrinth mods, shaders, resource packs, and datapacks directly inside Discover Mods. Required libraries like Fabric API or Cloth Config are fetched automatically.',
    bullets: [
      'Switch between Mods, Shaders, Resource Packs, Modpacks, and Datapacks tabs.',
      'Click any card for screenshots, changelog details, and dependency previews.',
      'Click "Install" — every file is SHA-512 verified before moving into your active folder.',
    ],
    tip: 'Pro Tip: Press Ctrl+K from any screen to jump straight to the Modrinth search bar.',
    img: step3Img,
    caption: 'Screen 03 · Discover Mods & Auto Dependencies',
    action: { type: 'tab', tab: 'explore', label: 'Go to Discover Mods' },
  },
  {
    id: 3,
    shortLabel: '04 · Library',
    stepTag: 'STEP 04 OF 07',
    duration: '~30 sec',
    title: 'Manage JARs, Toggle Mods & Switch Profiles',
    summary:
      'In Installed Library, toggle mods on/off instantly without deleting files (.jar <-> .jar.disabled), save Vault Profiles for different worlds, and revert using Snapshots.',
    bullets: [
      'Use batch selection to enable/disable or uninstall multiple JARs in one click.',
      'Create Vault Profiles (e.g. PvP vs SMP vs Create) to isolate mod sets cleanly.',
      'Save a Snapshot before testing heavy mods so 1-click restore always protects your setup.',
    ],
    tip: 'Pro Tip: Switch inside Installed Library to manage Shaders (Iris/Oculus ready) and Resource Pack load priority.',
    img: step4Img,
    caption: 'Screen 04 · Installed Library, Profiles & Snapshots',
    action: { type: 'tab', tab: 'installed', label: 'Go to Installed Library' },
  },
  {
    id: 4,
    shortLabel: '05 · Settings',
    stepTag: 'STEP 05 OF 07',
    duration: '~20 sec',
    title: 'Install Fabric Loader, Java 21 & Check Paths',
    summary:
      'Missing Fabric Loader or stuck on an old Java build? Preferences displays live Engine Health, folder paths, Download Concurrency, and 1-click Java / Loader installers.',
    bullets: [
      'Check Preferences -> Minecraft Java & Mod Loader Engine for missing runtime warnings.',
      'Use Install Java 21 or Install Fabric/NeoForge without hunting external installers.',
      'Toggle Deepslate Dark vs Classic Minecraft Stone (#C6C6C6) GUI style anytime.',
    ],
    tip: 'Pro Tip: Minecraft 1.20.5+ and 1.21+ require Java 21 — SculkDock installs and binds it automatically.',
    img: step5Img,
    caption: 'Screen 05 · Preferences, Paths & Java Runtime Engine',
    action: { type: 'tab', tab: 'settings', label: 'Go to Preferences' },
  },
  {
    id: 5,
    shortLabel: '06 · Doctor',
    stepTag: 'STEP 06 OF 07',
    duration: '~30 sec',
    title: 'Fix Exit Code 1 With Crash Doctor',
    summary:
      'Before launching Minecraft (or after a crash), run Crash Doctor to inspect latest.log traces, detect duplicate engines like OptiFine + Sodium, and catch missing dependencies.',
    bullets: [
      'Open Crash Doctor from Overview or the Installed Library banner.',
      'Review detected loader mismatches, conflicting mods, and required library JARs.',
      'Click "Snapshot & Fix" — SculkDock backs up your mods/ folder before repairing anything.',
    ],
    tip: 'Pro Tip: Never run OptiFine and Sodium together; Crash Doctor flags duplicate rendering engines immediately.',
    img: step6Img,
    caption: 'Screen 06 · Crash Doctor Pre-Flight Verification',
    action: { type: 'doctor', label: 'Open Crash Doctor' },
  },
  {
    id: 6,
    shortLabel: '07 · Migrate',
    stepTag: 'STEP 07 OF 07',
    duration: '~1 min',
    title: 'Bulk Update or Migrate MC Versions Safely',
    summary:
      'Keep your mods fresh or upgrade from Minecraft 1.20.1 to 1.21.4 cleanly. SculkDock clones your mods into a new Vault Profile, updates compatible mods, and disables unported JARs.',
    bullets: [
      'Click "Update All / Migrate MC" in Overview or Installed Library.',
      'Use "Upgrade MC Version" to preview which mods already have builds for 1.21.4.',
      'Keep "Clone into New Vault Profile" checked so your old world profile stays untouched.',
    ],
    tip: 'Pro Tip: Any unported mod includes a 1-click "Find Alternative" action pre-filtered for your new MC version.',
    img: step7Img,
    caption: 'Screen 07 · Bulk Mod Updater & Cross-Version Migrator',
    action: { type: 'migrator', label: 'Open Updater & Migrator' },
  },
];

interface TutorialModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateTab: (tab: NavTab) => void;
  onOpenInstanceModal: () => void;
  onOpenCrashDoctor: () => void;
  onOpenMigrator: () => void;
}

export const TutorialModal: React.FC<TutorialModalProps> = ({
  isOpen,
  onClose,
  onNavigateTab,
  onOpenInstanceModal,
  onOpenCrashDoctor,
  onOpenMigrator,
}) => {
  const [currentStep, setCurrentStep] = useState(0);
  const [viewMode, setViewMode] = useState<'interactive' | 'all'>('interactive');
  const dialogRef = useRef<HTMLDivElement>(null);

  useDialogA11y(isOpen, onClose, dialogRef);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeys = (e: KeyboardEvent) => {
      if (viewMode !== 'interactive') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight') {
        setCurrentStep((prev) => Math.min(TUTORIAL_STEPS.length - 1, prev + 1));
      } else if (e.key === 'ArrowLeft') {
        setCurrentStep((prev) => Math.max(0, prev - 1));
      }
    };
    window.addEventListener('keydown', handleKeys);
    return () => window.removeEventListener('keydown', handleKeys);
  }, [isOpen, viewMode]);

  const active = TUTORIAL_STEPS[currentStep];
  const progressPct = Math.round(((currentStep + 1) / TUTORIAL_STEPS.length) * 100);

  const triggerStepAction = (action: TutorialActionTarget) => {
    onClose();
    if (action.type === 'tab') {
      onNavigateTab(action.tab);
    } else if (action.type === 'instance') {
      onOpenInstanceModal();
    } else if (action.type === 'doctor') {
      onOpenCrashDoctor();
    } else if (action.type === 'migrator') {
      onOpenMigrator();
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="inapp-tutorial-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-sm select-none"
        >
          <motion.div
            ref={dialogRef}
            initial={{ opacity: 0, transform: 'scale(0.97)' }}
            animate={{ opacity: 1, transform: 'scale(1)' }}
            exit={{ opacity: 0, transform: 'scale(0.97)' }}
            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
            className="relative w-full max-w-5xl max-h-[92vh] mc-panel flex flex-col overflow-hidden"
          >
            {/* Top Modal Header */}
            <div className="px-4 sm:px-5 py-2.5 border-b-2 border-black/45 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 mc-slot flex items-center justify-center shrink-0">
                  <BookOpen className="w-4 h-4 text-[#55ff55]" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 id="inapp-tutorial-title" className="text-sm sm:text-base font-bold mc-panel-text truncate">
                    SculkDock Interactive App Tutorial
                  </h2>
                  <p className="text-[11px] font-mono mc-panel-muted truncate">
                    7 quick steps from first launcher detection to safe modpacks &amp; Crash Doctor
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => setViewMode('interactive')}
                  className={`px-2.5 py-1.5 text-[11px] flex items-center gap-1.5 ${
                    viewMode === 'interactive' ? 'mc-btn-green' : 'mc-btn'
                  }`}
                >
                  <Play className="w-3 h-3" aria-hidden="true" />
                  <span className="hidden sm:inline">Stepper</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('all')}
                  className={`px-2.5 py-1.5 text-[11px] flex items-center gap-1.5 ${
                    viewMode === 'all' ? 'mc-btn-green' : 'mc-btn'
                  }`}
                >
                  <List className="w-3 h-3" aria-hidden="true" />
                  <span className="hidden sm:inline">All 7 Steps</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close app tutorial"
                  className="mc-btn p-1.5"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-3.5">
              {viewMode === 'interactive' ? (
                <>
                  {/* XP Progress Bar + Quick Jump Pills */}
                  <div className="mc-well p-3 space-y-2">
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="text-slate-300">Walkthrough Progress</span>
                      <span className="text-[#55ff55] font-bold">
                        Step {currentStep + 1} of {TUTORIAL_STEPS.length} ({progressPct}%)
                      </span>
                    </div>
                    <div className="mc-xp-bar">
                      <div className="mc-xp-fill" style={{ width: `${progressPct}%` }} />
                      <div className="mc-xp-notches" />
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-1.5 pt-0.5 text-[11px] font-mono">
                      {TUTORIAL_STEPS.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setCurrentStep(s.id)}
                          className={`px-2 py-1 text-left truncate ${
                            s.id === currentStep ? 'mc-btn-green' : 'mc-btn'
                          }`}
                        >
                          {s.shortLabel}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Active Step Content + Live Preview */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                    <div className="lg:col-span-5 space-y-2.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                        <span className="px-2 py-0.5 bg-[#193b14] text-[#55ff55] border border-[#3d7a31] font-bold">
                          {active.stepTag}
                        </span>
                        <span className="px-2 py-0.5 bg-[#121614] text-[#ffffa0] border border-[#2c3430]">
                          {active.duration}
                        </span>
                      </div>

                      <h3 className="text-base sm:text-lg font-bold mc-panel-text leading-snug">
                        {active.title}
                      </h3>

                      <p className="text-xs font-mono mc-panel-muted leading-relaxed">
                        {active.summary}
                      </p>

                      <div className="mc-well p-3 space-y-1.5 text-xs font-mono">
                        <div className="text-[#55ff55] font-bold uppercase tracking-wider text-[11px]">
                          What to do right now:
                        </div>
                        <ul className="space-y-1 text-slate-200">
                          {active.bullets.map((b, i) => (
                            <li key={i} className="leading-snug">
                              {i + 1}. {b}
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="mc-slot border border-[#55ffff]/40 p-2.5 text-[11px] font-mono text-[#55ffff] leading-snug">
                        {active.tip}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setCurrentStep((s) => Math.max(0, s - 1))}
                            disabled={currentStep === 0}
                            className="mc-btn px-2.5 py-1.5 text-xs flex items-center gap-1 disabled:opacity-40"
                          >
                            <ArrowLeft className="w-3.5 h-3.5" />
                            <span>Prev</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setCurrentStep((s) => Math.min(TUTORIAL_STEPS.length - 1, s + 1))
                            }
                            disabled={currentStep === TUTORIAL_STEPS.length - 1}
                            className="mc-btn px-2.5 py-1.5 text-xs flex items-center gap-1 disabled:opacity-40"
                          >
                            <span>Next</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => triggerStepAction(active.action)}
                          className="mc-btn-green px-3 py-1.5 text-xs font-bold flex items-center gap-1.5"
                        >
                          <span>{active.action.label}</span>
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="lg:col-span-7 mc-well p-2.5 space-y-2">
                      <div className="bg-black border-2 border-black overflow-hidden">
                        <img
                          src={active.img}
                          alt={active.title}
                          className="w-full h-auto object-contain block"
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-mono text-slate-300 px-1">
                        <span className="truncate">{active.caption}</span>
                        <span className="text-[#55ff55] shrink-0">SculkDock Live Screen</span>
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="space-y-4">
                  {TUTORIAL_STEPS.map((s) => (
                    <article
                      key={s.id}
                      className="mc-well p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center"
                    >
                      <div className="lg:col-span-6 space-y-2.5 min-w-0">
                        <div className="flex items-center gap-2 text-xs font-mono">
                          <span className="px-2 py-0.5 bg-[#193b14] text-[#55ff55] border border-[#3d7a31] font-bold">
                            {s.stepTag}
                          </span>
                          <span className="px-2 py-0.5 bg-[#121614] text-[#ffffa0] border border-[#2c3430]">
                            {s.duration}
                          </span>
                        </div>
                        <h3 className="text-base sm:text-lg font-bold text-white">{s.title}</h3>
                        <p className="text-xs font-mono text-slate-300 leading-relaxed">{s.summary}</p>
                        <ul className="space-y-1 text-xs font-mono text-slate-200 bg-black/40 border border-black p-3">
                          {s.bullets.map((b, i) => (
                            <li key={i}>
                              {i + 1}. {b}
                            </li>
                          ))}
                        </ul>
                        <button
                          type="button"
                          onClick={() => triggerStepAction(s.action)}
                          className="mc-btn-green px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          <span>{s.action.label}</span>
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                      <div className="lg:col-span-6 bg-black border-2 border-black overflow-hidden">
                        <img src={s.img} alt={s.title} className="w-full h-auto block" />
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-4 sm:px-6 py-3 border-t-2 border-black/45 flex items-center justify-between gap-3 text-xs font-mono shrink-0">
              <span className="mc-panel-muted hidden sm:inline">
                Tip: Press <kbd className="px-1.5 py-0.5 bg-black/60 text-[#ffffa0] border border-black">F1</kbd> or <kbd className="px-1.5 py-0.5 bg-black/60 text-[#ffffa0] border border-black">←</kbd>/<kbd className="px-1.5 py-0.5 bg-black/60 text-[#ffffa0] border border-black">→</kbd> anytime
              </span>
              <button type="button" onClick={onClose} className="mc-btn px-4 py-1.5 text-xs ml-auto">
                Close Guide
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
