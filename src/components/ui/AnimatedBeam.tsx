import React, { useEffect, useId, useState, RefObject } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

export interface AnimatedBeamProps {
  className?: string;
  containerRef: RefObject<HTMLElement | null>;
  fromRef: RefObject<HTMLElement | null>;
  toRef: RefObject<HTMLElement | null>;
  curvature?: number;
  reverse?: boolean;
  pathColor?: string;
  pathWidth?: number;
  pathOpacity?: number;
  gradientStartColor?: string;
  gradientStopColor?: string;
  delay?: number;
  duration?: number;
}

/**
 * Dynamic ResizeObserver-backed SVG gradient beam connecting pipeline nodes.
 * Adapted from Magic UI AnimatedBeam (magicuidesign/magicui, MIT License)
 * with reduced-motion fallback and ModVault emerald-cyan palette.
 */
export const AnimatedBeam: React.FC<AnimatedBeamProps> = ({
  className = '',
  containerRef,
  fromRef,
  toRef,
  curvature = 0,
  reverse = false,
  pathColor = '#1d2736',
  pathWidth = 1.75,
  pathOpacity = 0.7,
  gradientStartColor = '#00dc82',
  gradientStopColor = '#22d3ee',
  delay = 0,
  duration = 3.2,
}) => {
  const id = useId().replace(/:/g, '');
  const prefersReduced = useReducedMotion();
  const [svgPath, setSvgPath] = useState('');
  const [dims, setDims] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const updatePath = () => {
      if (!containerRef.current || !fromRef.current || !toRef.current) return;
      const containerRect = containerRef.current.getBoundingClientRect();
      const rectA = fromRef.current.getBoundingClientRect();
      const rectB = toRef.current.getBoundingClientRect();

      setDims({ width: containerRect.width, height: containerRect.height });

      const startX = rectA.left - containerRect.left + rectA.width / 2;
      const startY = rectA.top - containerRect.top + rectA.height / 2;
      const endX = rectB.left - containerRect.left + rectB.width / 2;
      const endY = rectB.top - containerRect.top + rectB.height / 2;

      const controlX = (startX + endX) / 2;
      const controlY = (startY + endY) / 2 + curvature;

      setSvgPath(`M ${startX},${startY} Q ${controlX},${controlY} ${endX},${endY}`);
    };

    const resizeObserver = new ResizeObserver(updatePath);
    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }
    updatePath();

    return () => resizeObserver.disconnect();
  }, [containerRef, fromRef, toRef, curvature]);

  if (!svgPath || dims.width === 0) return null;

  return (
    <svg
      fill="none"
      width={dims.width}
      height={dims.height}
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`pointer-events-none absolute left-0 top-0 transform-gpu ${className}`}
    >
      <path
        d={svgPath}
        stroke={pathColor}
        strokeWidth={pathWidth}
        strokeOpacity={pathOpacity}
        strokeLinecap="round"
      />
      {!prefersReduced && (
        <>
          <path
            d={svgPath}
            strokeWidth={pathWidth}
            stroke={`url(#${id})`}
            strokeOpacity="1"
            strokeLinecap="round"
          />
          <defs>
            <motion.linearGradient
              id={id}
              gradientUnits="userSpaceOnUse"
              initial={{ x1: '0%', x2: '0%', y1: '0%', y2: '0%' }}
              animate={{
                x1: reverse ? ['100%', '-20%'] : ['-20%', '100%'],
                x2: reverse ? ['120%', '0%'] : ['0%', '120%'],
                y1: ['0%', '0%'],
                y2: ['0%', '0%'],
              }}
              transition={{
                duration,
                ease: [0.16, 1, 0.3, 1],
                repeat: Infinity,
                delay,
              }}
            >
              <stop stopColor={gradientStartColor} stopOpacity="0" />
              <stop offset="35%" stopColor={gradientStartColor} />
              <stop offset="70%" stopColor={gradientStopColor} />
              <stop offset="100%" stopColor={gradientStopColor} stopOpacity="0" />
            </motion.linearGradient>
          </defs>
        </>
      )}
    </svg>
  );
};
