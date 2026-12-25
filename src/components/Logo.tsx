import React, { useId } from 'react';

interface LogoProps {
  size?: number;
  showText?: boolean;
  className?: string;
}

export const Logo: React.FC<LogoProps> = ({
  size = 32,
  showText = false,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');

  return (
    <div className={`flex items-center gap-2.5 select-none ${className}`}>
      <div
        className="relative flex items-center justify-center flex-shrink-0"
        style={{ width: size, height: size }}
      >
        <svg
          viewBox="0 0 32 32"
          width={size}
          height={size}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full block"
          style={{ shapeRendering: 'geometricPrecision' }}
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

          {/* Outer Precision Hex Shield */}
          <polygon
            points="16,2 28.12,9 28.12,23 16,30 3.88,23 3.88,9"
            fill={`url(#${uid}-shield)`}
            stroke={`url(#${uid}-rim)`}
            strokeWidth="1.25"
            strokeLinejoin="round"
          />

          {/* Isometric Emerald Voxel Cube */}
          <polygon
            points="16,6.2 24.4,11 16,15.8 7.6,11"
            fill={`url(#${uid}-top)`}
          />
          <polygon
            points="7.6,11 16,15.8 16,25.4 7.6,20.6"
            fill={`url(#${uid}-left)`}
          />
          <polygon
            points="16,15.8 24.4,11 24.4,20.6 16,25.4"
            fill={`url(#${uid}-right)`}
          />

          {/* Crisp Facet Highlight Edges (strictly flush within cube silhouette) */}
          <path
            d="M7.85 11.15 L16 15.8 L24.15 11.15 M16 15.8 V25.1"
            stroke="#a7f3d0"
            strokeOpacity="0.65"
            strokeWidth="0.7"
            strokeLinecap="butt"
            strokeLinejoin="round"
          />

          {/* Vault Lock Core */}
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
        </svg>
      </div>

      {showText && (
        <div className="flex flex-col">
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-[15px] tracking-[-0.02em] text-white leading-none font-sans">
              SculkDock
            </span>
            <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-primary/10 text-primary border border-primary/20 leading-none">
              v1.2.3
            </span>
          </div>
          <span className="text-[11px] text-slate-400 leading-none mt-1.5">
            by <span className="text-slate-300 font-medium">Saksham</span>
          </span>
        </div>
      )}
    </div>
  );
};
