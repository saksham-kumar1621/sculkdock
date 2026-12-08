import React from 'react';

interface TextShimmerProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Pure CSS hardware-composited text shimmer for active engine telemetry.
 * Adapted from Motion Primitives TextShimmer (ibelick/motion-primitives, MIT License).
 */
export const TextShimmer: React.FC<TextShimmerProps> = ({ children, className = '' }) => {
  return (
    <span className={`mv-text-shimmer inline-block ${className}`}>
      {children}
    </span>
  );
};
