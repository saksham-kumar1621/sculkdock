import React, { useCallback } from 'react';
import { motion, useMotionTemplate, useMotionValue, useSpring, useReducedMotion } from 'framer-motion';

interface SpotlightPanelProps {
  children: React.ReactNode;
  className?: string;
  spotlightColor?: string;
  size?: number;
}

/**
 * Pointer-tracking radial edge illumination panel.
 * Adapted from Motion Primitives Spotlight (ibelick/motion-primitives, MIT License).
 * Uses useMotionValue + useSpring outside React render cycle with reduced-motion safeguard.
 */
export const SpotlightPanel: React.FC<SpotlightPanelProps> = ({
  children,
  className = '',
  spotlightColor = 'rgba(0, 220, 130, 0.09)',
  size = 360,
}) => {
  const prefersReduced = useReducedMotion();
  const mouseX = useMotionValue(-size);
  const mouseY = useMotionValue(-size);

  const springConfig = { damping: 32, stiffness: 260, mass: 0.4 };
  const smoothX = useSpring(mouseX, springConfig);
  const smoothY = useSpring(mouseY, springConfig);

  const spotlightBackground = useMotionTemplate`radial-gradient(${size}px circle at ${smoothX}px ${smoothY}px, ${spotlightColor}, transparent 75%)`;

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (prefersReduced || e.pointerType !== 'mouse') return;
      const rect = e.currentTarget.getBoundingClientRect();
      mouseX.set(e.clientX - rect.left);
      mouseY.set(e.clientY - rect.top);
    },
    [mouseX, mouseY, prefersReduced]
  );

  return (
    <div
      onPointerMove={handlePointerMove}
      className={`group relative overflow-hidden ${className}`}
    >
      {!prefersReduced && (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-px rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          style={{ background: spotlightBackground }}
        />
      )}
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
};
