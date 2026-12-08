import React, { useEffect, useState } from 'react';
import { Logo } from './Logo';
import { sanitizeMcVersion } from '../utils/format';
import { ModLoader } from '../types';

interface WindowTitleBarProps {
  activeLoader?: ModLoader;
  activeVersion?: string;
}

export const WindowTitleBar: React.FC<WindowTitleBarProps> = ({
  activeLoader,
  activeVersion,
}) => {
  const [isMaximized, setIsMaximized] = useState(false);

  const previewForced =
    typeof window !== 'undefined' && Boolean((window as any).__MODVAULT_PREVIEW_TITLEBAR__);
  const isElectron = Boolean(window.api?.windowControls?.isElectron) || previewForced;

  useEffect(() => {
    if (!window.api?.windowControls?.isElectron) return;

    window.api.windowControls
      .isMaximized()
      .then((val) => setIsMaximized(Boolean(val)))
      .catch(() => {});

    const cleanup = window.api.windowControls.onMaximizedChange((val) => {
      setIsMaximized(Boolean(val));
    });

    return () => {
      cleanup();
    };
  }, []);

  if (!isElectron) return null;

  const cleanVersion = activeVersion ? sanitizeMcVersion(activeVersion) : null;
  const loaderLabel = activeLoader && activeLoader !== 'all' ? activeLoader.toUpperCase() : null;

  return (
    <div
      onDoubleClick={() => window.api?.windowControls?.toggleMaximize()}
      className="mc-panel border-t-0 border-l-0 border-r-0 border-b-2 h-9 px-2.5 flex items-center justify-between gap-2 shrink-0 z-50 mc-drag-region select-none"
      role="banner"
      aria-label="Window Title Bar"
    >
      {/* Left Brand Lockup & Active Target Tag */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="w-6 h-6 mc-slot flex items-center justify-center p-0.5 shrink-0">
          <Logo size={16} showText={false} />
        </div>
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-bold mc-panel-text tracking-tight whitespace-nowrap">
            SCULKDOCK
          </span>
          <span className="text-[10px] font-mono px-1.5 py-0.5 bg-[#193b14] text-[#55ff55] border border-[#3d7a31] leading-none shrink-0">
            v1.0
          </span>
          <span className="hidden sm:inline text-xs font-mono mc-panel-muted whitespace-nowrap">
            by <span className="mc-panel-text font-semibold">Saksham</span>
          </span>
          {loaderLabel && cleanVersion && (
            <span className="hidden md:inline-flex items-center gap-1 px-1.5 py-0.5 bg-black/45 text-[#55ff55] border border-black/50 text-[10px] font-mono leading-none whitespace-nowrap">
              <span className="w-1.5 h-1.5 bg-[#55ff55]" />
              {loaderLabel} {cleanVersion}
            </span>
          )}
        </div>
      </div>

      {/* Right Pixel-Sharp Minecraft Lobby Window Controls */}
      <div className="flex items-center gap-1 shrink-0 mc-no-drag">
        <button
          type="button"
          onClick={() => window.api?.windowControls?.minimize()}
          aria-label="Minimize Window"
          title="Minimize"
          className="mc-btn w-7 h-6 flex items-center justify-center !p-0"
        >
          <svg className="w-3 h-3" viewBox="0 0 12 12" shapeRendering="crispEdges" fill="none">
            <rect x="2" y="8" width="8" height="2" fill="currentColor" />
          </svg>
        </button>

        <button
          type="button"
          onClick={async () => {
            if (!window.api?.windowControls) return;
            const next = await window.api.windowControls.toggleMaximize();
            setIsMaximized(Boolean(next));
          }}
          aria-label={isMaximized ? 'Restore Window' : 'Maximize Window'}
          title={isMaximized ? 'Restore' : 'Maximize'}
          className="mc-btn w-7 h-6 flex items-center justify-center !p-0"
        >
          {isMaximized ? (
            <svg className="w-3 h-3" viewBox="0 0 12 12" shapeRendering="crispEdges" fill="none">
              <path
                d="M4 1h7v7H9V3H4V1zm-3 3h7v7H1V4zm2 2v3h3V6H3z"
                fill="currentColor"
              />
            </svg>
          ) : (
            <svg className="w-3 h-3" viewBox="0 0 12 12" shapeRendering="crispEdges" fill="none">
              <path
                fillRule="evenodd"
                clipRule="evenodd"
                d="M2 2h8v8H2V2zm2 2v4h4V4H4z"
                fill="currentColor"
              />
            </svg>
          )}
        </button>

        <button
          type="button"
          onClick={() => window.api?.windowControls?.close()}
          aria-label="Close Window"
          title="Close"
          className="mc-btn-danger w-7 h-6 flex items-center justify-center !p-0"
        >
          <svg className="w-3 h-3" viewBox="0 0 12 12" shapeRendering="crispEdges" fill="none">
            <path
              d="M2 2h2v2h2V2h2v2h2v2H8v2h2v2H8V8H6v2H4V8H2V6h2V4H2V2z"
              fill="currentColor"
            />
          </svg>
        </button>
      </div>
    </div>
  );
};
