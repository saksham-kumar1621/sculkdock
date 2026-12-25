import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import './StartupSplash.css';

interface StartupSplashProps {
  isAppReady: boolean;
  statusText?: string;
  enabled: boolean;
  lowRamMode: boolean;
  onComplete: () => void;
}

interface SculkMote {
  id: number;
  startX: number;
  startY: number;
  size: number;
  delay: number;
  color: string;
}

// Deterministic symmetric-organic pixel fragment ring (zero runtime Math.random flicker)
const SCULK_MOTES: SculkMote[] = [
  { id: 0, startX: -124, startY: -82, size: 4, delay: 0, color: '#36f1d0' },
  { id: 1, startX: 118, startY: -88, size: 3, delay: 35, color: '#45f99c' },
  { id: 2, startX: -148, startY: 8, size: 3, delay: 70, color: '#06b6d4' },
  { id: 3, startX: 146, startY: 14, size: 4, delay: 20, color: '#36f1d0' },
  { id: 4, startX: -108, startY: 96, size: 3, delay: 90, color: '#00dc82' },
  { id: 5, startX: 114, startY: 92, size: 4, delay: 55, color: '#06b6d4' },
  { id: 6, startX: -62, startY: -122, size: 3, delay: 110, color: '#6ee7b7' },
  { id: 7, startX: 68, startY: -116, size: 4, delay: 80, color: '#36f1d0' },
  { id: 8, startX: -54, startY: 124, size: 4, delay: 45, color: '#06b6d4' },
  { id: 9, startX: 58, startY: 120, size: 3, delay: 120, color: '#45f99c' },
  { id: 10, startX: -168, startY: -36, size: 2, delay: 130, color: '#a7f3d0' },
  { id: 11, startX: 164, startY: -32, size: 2, delay: 95, color: '#36f1d0' },
  { id: 12, startX: -160, startY: 54, size: 2, delay: 65, color: '#06b6d4' },
  { id: 13, startX: 158, startY: 58, size: 2, delay: 140, color: '#00dc82' },
  { id: 14, startX: 0, startY: -140, size: 3, delay: 10, color: '#a7f3d0' },
  { id: 15, startX: 0, startY: 142, size: 3, delay: 60, color: '#06b6d4' },
];

export const StartupSplash: React.FC<StartupSplashProps> = ({
  isAppReady,
  statusText,
  enabled,
  lowRamMode,
  onComplete,
}) => {
  const uid = useId().replace(/:/g, '');
  const [phase, setPhase] = useState<'playing' | 'exiting' | 'done'>('playing');
  const [minSequenceDone, setMinSequenceDone] = useState(false);
  const completedRef = useRef(false);
  const exitTimerRef = useRef<number | null>(null);

  const prefersReducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const isLightweight = lowRamMode || prefersReducedMotion;

  const triggerExit = useRef(() => {});
  triggerExit.current = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    setPhase('exiting');
    const exitMs = isLightweight ? 200 : 380;
    exitTimerRef.current = window.setTimeout(() => {
      setPhase('done');
      onComplete();
    }, exitMs);
  };

  // Remove the instant pre-React obsidian shield cleanly now that React has mounted
  useEffect(() => {
    const boot = document.getElementById('sd-boot-shield');
    if (boot) {
      boot.remove();
    }
  }, []);

  // Skip immediately if disabled via Settings
  useEffect(() => {
    if (!enabled && !completedRef.current) {
      completedRef.current = true;
      setPhase('done');
      onComplete();
    }
  }, [enabled, onComplete]);

  // Sequence timing + hard fail-safe ceiling so users can NEVER get stuck
  useEffect(() => {
    if (!enabled) return;
    const minMs = isLightweight ? 300 : 1200;
    const hardCapMs = isLightweight ? 4500 : 8000;

    const minTimer = window.setTimeout(() => setMinSequenceDone(true), minMs);
    const safetyTimer = window.setTimeout(() => triggerExit.current(), hardCapMs);

    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(safetyTimer);
      if (exitTimerRef.current) window.clearTimeout(exitTimerRef.current);
    };
  }, [enabled, isLightweight]);

  // Transition as soon as BOTH minimum choreography and real app init finish
  useEffect(() => {
    if (enabled && minSequenceDone && isAppReady && phase === 'playing') {
      triggerExit.current();
    }
  }, [enabled, minSequenceDone, isAppReady, phase]);

  // Keyboard skip (Esc / Enter / Space)
  useEffect(() => {
    if (!enabled || phase !== 'playing') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        triggerExit.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled, phase]);

  if (!enabled || phase === 'done') return null;

  return (
    <div
      data-testid="startup-splash"
      data-phase={phase}
      data-lightweight={isLightweight ? 'true' : 'false'}
      onClick={() => triggerExit.current()}
      role="status"
      aria-label="SculkDock starting"
      className={`sd-splash ${isLightweight ? 'sd-splash--light' : ''} ${
        phase === 'exiting' ? 'sd-splash--exit' : ''
      }`}
    >
      {/* Subtle deep-dark volumetric ambient illumination (centered, zero excessive neon) */}
      <div className="sd-splash__ambient" aria-hidden="true" />
      <div className="sd-splash__vignette" aria-hidden="true" />

      {/* Center Stage: Official SculkDock Logo + Wordmark */}
      <div className="sd-splash__stage">
        <div className="sd-splash__emblem-wrap">
          {/* Converging Sculk pixel fragments (omitted in Potato / reduced-motion modes) */}
          {!isLightweight && (
            <div className="sd-splash__motes" aria-hidden="true">
              {SCULK_MOTES.map((m) => (
                <span
                  key={m.id}
                  className="sd-splash__mote"
                  style={
                    {
                      width: `${m.size}px`,
                      height: `${m.size}px`,
                      backgroundColor: m.color,
                      '--sx': `${m.startX}px`,
                      '--sy': `${m.startY}px`,
                      animationDelay: `${m.delay}ms`,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          )}

          {/* Single Sculk Sensor acoustic pulse ring */}
          {!isLightweight && (
            <svg
              className="sd-splash__pulse-ring"
              viewBox="0 0 120 120"
              fill="none"
              aria-hidden="true"
            >
              <polygon
                points="60,8 105,34 105,86 60,112 15,86 15,34"
                stroke="#36f1d0"
                strokeWidth="1.25"
                strokeLinejoin="round"
              />
            </svg>
          )}

          {/* Official SculkDock Logo — exact geometry & gradients from src/components/Logo.tsx */}
          <svg
            viewBox="0 0 32 32"
            width={112}
            height={112}
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="sd-splash__logo"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={`${uid}-shield`} x1="16" y1="2" x2="16" y2="30" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#182230" />
                <stop offset="100%" stopColor="#090e14" />
              </linearGradient>
              <linearGradient id={`${uid}-rim`} x1="4" y1="3" x2="28" y2="29" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#45f99c" />
                <stop offset="50%" stopColor="#00dc82" />
                <stop offset="100%" stopColor="#06b6d4" />
              </linearGradient>
              <linearGradient id={`${uid}-top`} x1="16" y1="6.5" x2="16" y2="15.5" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#6ee7b7" />
                <stop offset="100%" stopColor="#00dc82" />
              </linearGradient>
              <linearGradient id={`${uid}-left`} x1="8" y1="11" x2="16" y2="25.5" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#065f46" />
                <stop offset="100%" stopColor="#022c22" />
              </linearGradient>
              <linearGradient id={`${uid}-right`} x1="24" y1="11" x2="16" y2="25.5" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#0e7490" />
                <stop offset="100%" stopColor="#08202b" />
              </linearGradient>
              <linearGradient id={`${uid}-key`} x1="16" y1="16.5" x2="16" y2="21.2" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#a7f3d0" />
                <stop offset="50%" stopColor="#6ee7b7" />
                <stop offset="100%" stopColor="#00dc82" />
              </linearGradient>
            </defs>

            {/* Outer Hex Shield Fill + Traced Rim */}
            <polygon
              className="sd-part sd-part--shield-fill"
              points="16,2 28.12,9 28.12,23 16,30 3.88,23 3.88,9"
              fill={`url(#${uid}-shield)`}
            />
            <polygon
              className="sd-part sd-part--shield-rim"
              points="16,2 28.12,9 28.12,23 16,30 3.88,23 3.88,9"
              fill="none"
              stroke={`url(#${uid}-rim)`}
              strokeWidth="1.25"
              strokeLinejoin="round"
              pathLength="100"
            />

            {/* Isometric Emerald Voxel Cube — 3 precise facets locking together */}
            <polygon
              className="sd-part sd-part--facet-top"
              points="16,6.2 24.4,11 16,15.8 7.6,11"
              fill={`url(#${uid}-top)`}
            />
            <polygon
              className="sd-part sd-part--facet-left"
              points="7.6,11 16,15.8 16,25.4 7.6,20.6"
              fill={`url(#${uid}-left)`}
            />
            <polygon
              className="sd-part sd-part--facet-right"
              points="16,15.8 24.4,11 24.4,20.6 16,25.4"
              fill={`url(#${uid}-right)`}
            />

            {/* Crisp Facet Highlight Edges */}
            <path
              className="sd-part sd-part--edges"
              d="M7.85 11.15 L16 15.8 L24.15 11.15 M16 15.8 V25.1"
              stroke="#a7f3d0"
              strokeOpacity="0.7"
              strokeWidth="0.7"
              strokeLinecap="butt"
              strokeLinejoin="round"
            />

            {/* Vault Lock Core */}
            <g className="sd-part sd-part--core">
              <polygon
                points="12.6,15.6 19.4,15.6 20.1,20.8 16,22.9 11.9,20.8"
                fill="#090e14"
                stroke="#34d399"
                strokeWidth="1.1"
                strokeLinejoin="round"
              />
              <circle cx="16" cy="17.9" r="1.3" fill={`url(#${uid}-key)`} />
              <path
                d="M15.35 18.6 L16.65 18.6 L16.95 21 L15.05 21 Z"
                fill={`url(#${uid}-key)`}
              />
            </g>
          </svg>
        </div>

        {/* Refined Wordmark Reveal */}
        <div className="sd-splash__wordmark-wrap">
          <h1 className="sd-splash__wordmark">SculkDock</h1>
          <div className="sd-splash__rule" aria-hidden="true" />
          {statusText && (
            <p className="sd-splash__status" data-testid="splash-status">
              {statusText}
            </p>
          )}
        </div>
      </div>

      {/* Whisper-quiet skip affordance */}
      <span className="sd-splash__skip" aria-hidden="true">
        Click or press Esc to skip
      </span>
    </div>
  );
};
