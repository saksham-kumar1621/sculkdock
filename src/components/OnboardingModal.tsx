import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, ArrowLeft, BookOpen, X } from 'lucide-react';
import { McCheckIcon, McFolderIcon, McCompassIcon } from './McIcons';
import { MinecraftInstance } from '../types';
import { Logo } from './Logo';
import { useDialogA11y } from '../hooks/useDialogA11y';

interface OnboardingModalProps {
  isOpen: boolean;
  onFinish: () => void;
  instances: MinecraftInstance[];
  activeInstance: MinecraftInstance | null;
  onSelectInstance: (instance: MinecraftInstance) => void;
  onAddCustomFolder?: () => void;
  onOpenTutorial?: () => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  isOpen,
  onFinish,
  instances,
  activeInstance,
  onSelectInstance,
  onAddCustomFolder,
  onOpenTutorial,
}) => {
  const [step, setStep] = useState<number>(1);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) setStep(1);
  }, [isOpen]);

  useDialogA11y(isOpen, onFinish, dialogRef);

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
            className="relative w-full max-w-xl mc-panel p-6 overflow-hidden space-y-6"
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
                      className={`w-6 h-2 border border-black transition-colors ${s <= step ? 'bg-[#55ff55]' : 'bg-black/40'
                        }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  aria-label="Skip onboarding"
                  onClick={onFinish}
                  className="mc-btn p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Step 1: Welcome */}
            {step === 1 && (
              <div className="space-y-4 text-center py-4">
                <div className="flex justify-center mx-auto">
                  <Logo size={72} />
                </div>
                <div className="space-y-2">
                  <h2 id="onboarding-title" className="text-lg font-bold mc-panel-text">
                    Welcome to SculkDock
                  </h2>
                  <p className="text-sm font-mono mc-panel-muted max-w-md mx-auto leading-snug">
                    SculkDock is your desktop engine for installing, toggling, and resolving
                    Minecraft mods directly from Modrinth without manual JAR dragging.
                  </p>
                </div>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="mc-btn-green flex items-center justify-center gap-2 px-6 py-2.5 text-xs mx-auto"
                  >
                    <span>Detect Installations</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Step 2: Instance Selection */}
            {step === 2 && (
              <div className="space-y-4">
                <div className="space-y-1">
                  <h3 id="onboarding-title" className="text-base font-bold mc-panel-text">
                    Select Target Game Instance
                  </h3>
                  <p className="text-sm font-mono mc-panel-muted">
                    Scanned system directories for Legacy Launcher, Official Minecraft, Prism, Modrinth App, and custom folders.
                  </p>
                </div>

                <div className="space-y-2 max-h-56 overflow-y-auto mc-well p-3">
                  {instances.length === 0 ? (
                    <div className="p-4 mc-slot text-center space-y-2">
                      <p className="text-xs font-mono text-slate-300">No launchers auto-detected on default paths.</p>
                      {onAddCustomFolder && (
                        <button
                          type="button"
                          onClick={onAddCustomFolder}
                          className="mc-btn px-3 py-1.5 text-xs"
                        >
                          Browse for Minecraft folder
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
                          className={`w-full text-left p-3.5 mc-slot flex items-center justify-between transition-colors ${isSelected ? 'ring-2 ring-[#55ff55]' : 'hover:brightness-110'
                            }`}
                        >
                          <div className="min-w-0 pr-3">
                            <p className="text-xs font-bold text-white truncate">{inst.name}</p>
                            <p className="text-xs text-slate-400 font-mono truncate">{inst.rootPath}</p>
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
                    <span>Confirm Target</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Step 3: Ready to Launch */}
            {step === 3 && (
              <div className="space-y-4 text-center py-2">
                <div className="w-14 h-14 mc-slot flex items-center justify-center mx-auto">
                  <McFolderIcon className="w-7 h-7" />
                </div>

                <div className="space-y-1.5">
                  <h3 id="onboarding-title" className="text-base font-bold mc-panel-text">
                    Configuration Complete
                  </h3>
                  <p className="text-sm font-mono mc-panel-muted max-w-sm mx-auto">
                    SculkDock is bound to:
                  </p>
                  <code className="text-xs font-mono text-[#55ff55] mc-well px-3 py-1.5 inline-block max-w-full truncate">
                    {activeInstance?.modsPath || '%APPDATA%\\.minecraft\\mods'}
                  </code>
                </div>

                <p className="text-xs font-mono mc-panel-muted">
                  All mod installs and dependency resolutions will sync to this directory.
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
                        <span>7-Step Tutorial</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onFinish}
                      className="mc-btn-green flex items-center justify-center gap-2 px-5 py-2.5 text-xs"
                    >
                      <McCompassIcon className="w-4 h-4" />
                      <span>Start Discovering Mods</span>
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
