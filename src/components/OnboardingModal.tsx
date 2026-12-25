import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, ArrowLeft, BookOpen, X, AlertTriangle } from 'lucide-react';
import { McCheckIcon, McFolderIcon, McCompassIcon, McLanIcon, McSwordIcon, McPlusIcon } from './McIcons';
import { MinecraftInstance } from '../types';
import { Logo } from './Logo';
import { useDialogA11y } from '../hooks/useDialogA11y';

type OnboardingGoal = 'play' | 'mods' | 'friends' | 'existing';

interface OnboardingModalProps {
  isOpen: boolean;
  onFinish: () => void;
  instances: MinecraftInstance[];
  activeInstance: MinecraftInstance | null;
  onSelectInstance: (instance: MinecraftInstance) => void;
  onAddCustomFolder?: () => void;
  onOpenTutorial?: () => void;
  onChooseFreeGames?: () => void;
  onChooseMicrosoftSignIn?: () => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  isOpen,
  onFinish,
  instances,
  activeInstance,
  onSelectInstance,
  onAddCustomFolder,
  onOpenTutorial,
  onChooseFreeGames,
  onChooseMicrosoftSignIn,
}) => {
  const [step, setStep] = useState<number>(1);
  const [selectedGoal, setSelectedGoal] = useState<OnboardingGoal>('play');
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) setStep(1);
  }, [isOpen]);

  useDialogA11y(isOpen, onFinish, dialogRef);

  const goals: { id: OnboardingGoal; label: string; hint: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'play', label: 'Play Free Games', hint: 'Open-source Luanti voxel games — no account needed', icon: McLanIcon },
    { id: 'mods', label: 'Sign in with Microsoft', hint: 'Official Minecraft Java Edition (licensed account)', icon: McSwordIcon },
    { id: 'friends', label: 'Try Minecraft Demo', hint: 'Official Mojang trial or purchase info', icon: McPlusIcon },
    { id: 'existing', label: 'Use Existing Setup', hint: 'Keep mods from an existing launcher folder', icon: McFolderIcon },
  ];

  const deviceMemGB =
    typeof navigator !== 'undefined' && 'deviceMemory' in navigator
      ? Number((navigator as any).deviceMemory) || null
      : null;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="onboarding-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm select-none"
        >
          <motion.div
            ref={dialogRef}
            initial={{ opacity: 0, transform: 'scale(0.96)' }}
            animate={{ opacity: 1, transform: 'scale(1)' }}
            exit={{ opacity: 0, transform: 'scale(0.96)' }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            className="relative w-full max-w-xl mc-panel p-6 overflow-hidden space-y-5"
          >
            {/* Progress indicator */}
            <div className="flex items-center justify-between pb-3 border-b-2 border-black/40">
              <span className="text-xs font-bold text-[#55ff55] uppercase tracking-wider font-mono">
                Step {step} of 3
              </span>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  {[1, 2, 3].map((s) => (
                    <div
                      key={s}
                      className={`w-6 h-2 border border-black transition-colors ${
                        s <= step ? 'bg-[#55ff55]' : 'bg-black/40'
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  aria-label="Skip setup"
                  onClick={onFinish}
                  className="mc-btn px-2 py-1 text-[10px] font-mono flex items-center gap-1"
                >
                  <span>Skip</span>
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Step 1: Welcome — Goal First */}
            {step === 1 && (
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <Logo size={48} />
                  <div>
                    <h2 id="onboarding-title" className="text-lg font-bold mc-panel-text">
                      What would you like to do?
                    </h2>
                    <p className="text-xs font-mono mc-panel-muted">
                      No account required. Pick a starting goal — you can do everything anytime.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {goals.map((g) => {
                    const Icon = g.icon;
                    const active = selectedGoal === g.id;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setSelectedGoal(g.id)}
                        className={`mc-slot p-3.5 text-left flex items-start gap-3 transition-colors border-2 ${
                          active
                            ? 'border-[#55ff55] bg-[#193b14]/40'
                            : 'border-black/70 hover:brightness-110'
                        }`}
                      >
                        <Icon className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <span className="text-xs font-bold text-white flex items-center justify-between gap-2">
                            <span>{g.label}</span>
                            {active && (
                              <span className="text-[10px] font-mono text-[#55ff55] shrink-0">✓</span>
                            )}
                          </span>
                          <span className="text-[11px] font-mono text-slate-400 block mt-0.5 leading-snug">
                            {g.hint}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedGoal === 'play' && onChooseFreeGames) {
                        onFinish();
                        onChooseFreeGames();
                      } else if ((selectedGoal === 'mods' || selectedGoal === 'friends') && onChooseMicrosoftSignIn) {
                        onFinish();
                        onChooseMicrosoftSignIn();
                      } else {
                        setStep(2);
                      }
                    }}
                    className="mc-btn-green flex items-center justify-center gap-2 px-6 py-2.5 text-xs"
                  >
                    <span>
                      {selectedGoal === 'play'
                        ? 'Open Free Games'
                        : selectedGoal === 'mods'
                        ? 'Sign In / Demo'
                        : selectedGoal === 'friends'
                        ? 'View Demo Options'
                        : 'Check My PC'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Step 2: Check My PC & Pick Setup */}
            {step === 2 && (
              <div className="space-y-4">
                <div className="space-y-1">
                  <h3 id="onboarding-title" className="text-base font-bold mc-panel-text">
                    Check My PC
                  </h3>
                  <p className="text-xs font-mono mc-panel-muted">
                    Here is what SculkDock found on your computer.
                  </p>
                </div>

                <div className="mc-well p-3 space-y-2 text-xs font-mono">
                  <div className="flex items-center gap-2 text-slate-200">
                    {instances.length > 0 ? (
                      <McCheckIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-[#ffff55] shrink-0" aria-hidden="true" />
                    )}
                    <span>
                      {instances.length > 0
                        ? `Found ${instances.length} Minecraft setup${instances.length === 1 ? '' : 's'}`
                        : 'No existing Minecraft folder found yet'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-200">
                    <McCheckIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      {deviceMemGB
                        ? `Approx. ${deviceMemGB} GB RAM detected (estimated by browser)`
                        : 'Memory settings can be tuned anytime in Settings'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-300">
                    <McCheckIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Java can be checked or installed automatically before playing</span>
                  </div>
                </div>

                <div className="space-y-2 max-h-48 overflow-y-auto mc-well p-3">
                  {instances.length === 0 ? (
                    <div className="p-3 mc-slot text-center space-y-2">
                      <p className="text-xs font-mono text-slate-300">
                        Choose your Minecraft folder manually, or continue and pick one later.
                      </p>
                      {onAddCustomFolder && (
                        <button
                          type="button"
                          onClick={onAddCustomFolder}
                          className="mc-btn px-3 py-1.5 text-xs"
                        >
                          Choose Minecraft Folder
                        </button>
                      )}
                    </div>
                  ) : (
                    instances.map((inst) => {
                      const isSelected = activeInstance?.id === inst.id;
                      return (
                        <button
                          type="button"
                          key={inst.id}
                          onClick={() => onSelectInstance(inst)}
                          className={`w-full text-left p-3 mc-slot flex items-center justify-between transition-colors ${
                            isSelected ? 'ring-2 ring-[#55ff55]' : 'hover:brightness-110'
                          }`}
                        >
                          <div className="min-w-0 pr-3">
                            <p className="text-xs font-bold text-white truncate">{inst.name}</p>
                            <p className="text-[11px] text-slate-400 font-mono truncate">
                              {inst.rootPath}
                            </p>
                          </div>
                          {isSelected && <McCheckIcon className="w-4 h-4 shrink-0" />}
                        </button>
                      );
                    })
                  )}
                </div>

                <div className="pt-2 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="mc-btn flex items-center gap-1.5 px-4 py-2 text-xs"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="mc-btn-green flex items-center gap-2 px-5 py-2.5 text-xs"
                  >
                    <span>Looks Good</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Step 3: Ready to Play */}
            {step === 3 && (
              <div className="space-y-4 text-center py-2">
                <div className="w-14 h-14 mc-slot flex items-center justify-center mx-auto">
                  <McFolderIcon className="w-7 h-7" />
                </div>

                <div className="space-y-1.5">
                  <h3 id="onboarding-title" className="text-base font-bold mc-panel-text">
                    You&apos;re Ready to Play!
                  </h3>
                  <p className="text-sm font-mono mc-panel-muted max-w-sm mx-auto">
                    {activeInstance
                      ? `SculkDock will use ${activeInstance.name}.`
                      : 'You can select a Minecraft folder anytime from Home.'}
                  </p>
                  {activeInstance?.modsPath && (
                    <code className="text-[11px] font-mono text-[#55ff55] mc-well px-3 py-1.5 inline-block max-w-full truncate">
                      {activeInstance.modsPath}
                    </code>
                  )}
                </div>

                <p className="text-xs font-mono mc-panel-muted">
                  Your existing worlds stay untouched. You can change setups or restore backups anytime.
                </p>

                <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="mc-btn flex items-center gap-1.5 px-4 py-2 text-xs"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back</span>
                  </button>
                  <div className="flex items-center gap-2 ml-auto">
                    {onOpenTutorial && (
                      <button
                        type="button"
                        onClick={() => {
                          onFinish();
                          onOpenTutorial();
                        }}
                        className="mc-btn flex items-center gap-1.5 px-4 py-2 text-xs"
                      >
                        <BookOpen className="w-3.5 h-3.5 text-[#55ff55]" />
                        <span>Quick Guide</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onFinish}
                      className="mc-btn-green flex items-center justify-center gap-2 px-5 py-2.5 text-xs"
                    >
                      <McCompassIcon className="w-4 h-4" />
                      <span>Go to Home</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
