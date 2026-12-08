import React, { useEffect, useRef } from 'react';
import { useInView, useMotionValue, useSpring, useReducedMotion } from 'framer-motion';

interface NumberTickerProps extends React.HTMLAttributes<HTMLSpanElement> {
  value: number;
  direction?: 'up' | 'down';
  delay?: number;
  decimalPlaces?: number;
}

/**
 * Spring-driven numeric counter preserving tabular alignment.
 * Adapted from Magic UI NumberTicker (magicuidesign/magicui, MIT License)
 * and updated for framer-motion v12 ('change' subscription) + reduced motion.
 */
export const NumberTicker: React.FC<NumberTickerProps> = ({
  value,
  direction = 'up',
  delay = 0,
  decimalPlaces = 0,
  className = '',
  ...props
}) => {
  const ref = useRef<HTMLSpanElement>(null);
  const prefersReduced = useReducedMotion();
  const motionValue = useMotionValue(direction === 'down' ? value : 0);
  const springValue = useSpring(motionValue, {
    damping: 42,
    stiffness: 180,
  });
  const isInView = useInView(ref, { once: true, margin: '0px' });

  const formatNum = (num: number) =>
    Intl.NumberFormat('en-US', {
      minimumFractionDigits: decimalPlaces,
      maximumFractionDigits: decimalPlaces,
    }).format(Number(num.toFixed(decimalPlaces)));

  useEffect(() => {
    if (prefersReduced) {
      if (ref.current) ref.current.textContent = formatNum(value);
      return;
    }
    if (!isInView) return;
    const timer = window.setTimeout(() => {
      motionValue.set(direction === 'down' ? 0 : value);
    }, delay * 1000);
    return () => window.clearTimeout(timer);
  }, [motionValue, isInView, delay, value, direction, prefersReduced]);

  useEffect(() => {
    if (prefersReduced) return;
    return springValue.on('change', (latest) => {
      if (ref.current) {
        ref.current.textContent = formatNum(latest);
      }
    });
  }, [springValue, decimalPlaces, prefersReduced]);

  return (
    <span
      ref={ref}
      className={`inline-block tabular-nums ${className}`}
      {...props}
    >
      {formatNum(prefersReduced ? value : direction === 'down' ? value : 0)}
    </span>
  );
};
