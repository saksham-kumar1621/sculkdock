import React from 'react';
import { McAnvilIcon, McCheckIcon, McEmeraldIcon, McSwordIcon } from './McIcons';
import { ModLoader } from '../types';

interface FeaturedHeroProps {
  onInstallBundle: () => void;
  isInstalling: boolean;
  isInstalled: boolean;
  activeLoader: ModLoader;
  activeVersion: string;
}

export const FeaturedHero: React.FC<FeaturedHeroProps> = ({
  onInstallBundle,
  isInstalling,
  isInstalled,
  activeLoader,
  activeVersion,
}) => {
  return (
    <div className="mc-panel border-l-4 border-l-[#55ff55] px-4 sm:px-5 py-3.5 select-none">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-2 mc-panel-text font-bold">
              <McAnvilIcon className="w-4 h-4" aria-hidden="true" />
              <span>Performance Core Pack</span>
            </span>
            <span className="mc-panel-muted font-mono">/</span>
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-black/55 text-[#55ff55] border border-black font-mono text-xs">
              <McSwordIcon className="w-3.5 h-3.5" aria-hidden="true" />
              {activeLoader.toUpperCase()} {activeVersion}
            </span>
          </div>

          <p className="text-sm font-mono mc-panel-muted text-pretty">
            One-click FPS baseline:{' '}
            <span className="mc-panel-text font-semibold">
              Sodium · Lithium · FerriteCore · Entity Culling
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={onInstallBundle}
          disabled={isInstalling || isInstalled}
          className={`flex items-center justify-center gap-2 px-4 py-2 text-xs shrink-0 ${
            isInstalled
              ? 'mc-btn cursor-default'
              : isInstalling
              ? 'mc-btn-green opacity-70 cursor-wait'
              : 'mc-btn-green'
          }`}
        >
          {isInstalled ? (
            <>
              <McCheckIcon className="w-4 h-4" aria-hidden="true" />
              <span>Bundle Installed</span>
            </>
          ) : isInstalling ? (
            <>
              <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent animate-spin" />
              <span>Installing Bundle...</span>
            </>
          ) : (
            <>
              <McEmeraldIcon className="w-4 h-4" aria-hidden="true" />
              <span>Install Bundle (4 Mods)</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
