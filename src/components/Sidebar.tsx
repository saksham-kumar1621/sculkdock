import React from 'react';
import { ArrowLeftRight, BookOpen, Sparkles } from 'lucide-react';
import {
  McGrassBlockIcon,
  McCompassIcon,
  McChestIcon,
  McAnvilIcon,
  McRedstoneIcon,
  McSwordIcon,
  McFolderIcon,
  McSkinIcon,
  McLanIcon,
  McEmeraldIcon,
} from './McIcons';
import { MinecraftInstance, DownloadStatus } from '../types';
import { Logo } from './Logo';
import { sanitizeMcVersion } from '../utils/format';
import { TextShimmer } from './ui/TextShimmer';

export type NavTab = 'dashboard' | 'free_games' | 'explore' | 'installed' | 'presets' | 'skins' | 'coop' | 'settings';

interface SidebarProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  installedCount: number;
  activeInstance: MinecraftInstance | null;
  onOpenInstanceModal: () => void;
  onOpenModsFolder: () => void;
  engineState?: DownloadStatus | 'idle' | 'searching';
  ramAllocationMB?: number;
  mcTheme?: 'dark' | 'classic';
  onToggleMcTheme?: () => void;
  onOpenTutorial?: () => void;
  hasAppUpdate?: boolean;
  appUpdateVersion?: string;
  currentAppVersion?: string;
  onOpenUpdateModal?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  installedCount,
  activeInstance,
  onOpenInstanceModal,
  onOpenModsFolder,
  engineState = 'idle',
  ramAllocationMB = 8192,
  mcTheme = 'dark',
  onToggleMcTheme,
  onOpenTutorial,
  hasAppUpdate = false,
  appUpdateVersion,
  currentAppVersion = '1.2.3',
  onOpenUpdateModal,
}) => {
  const navItems = [
    { id: 'dashboard' as NavTab, label: 'Home', hint: 'Play & status', icon: McGrassBlockIcon },
    { id: 'free_games' as NavTab, label: 'Free Games', hint: 'Luanti open-source games', icon: McEmeraldIcon },
    { id: 'explore' as NavTab, label: 'Mods', hint: 'Find & install', icon: McCompassIcon },
    { id: 'installed' as NavTab, label: 'My Mods', hint: 'Manage & backups', icon: McChestIcon, badge: installedCount },
    { id: 'presets' as NavTab, label: 'Modpacks', hint: 'Complete setups', icon: McAnvilIcon },
    { id: 'coop' as NavTab, label: 'Play Together', hint: 'Host or join friends', icon: McLanIcon },
    { id: 'skins' as NavTab, label: 'Customize', hint: 'Skins & look', icon: McSkinIcon },
    { id: 'settings' as NavTab, label: 'Settings', hint: 'Memory & options', icon: McRedstoneIcon },
  ];

  const isWorking = engineState !== 'idle';
  const hasCustomTitleBar =
    typeof window !== 'undefined' &&
    (Boolean(window.api?.windowControls?.isElectron) ||
      Boolean((window as any).__MODVAULT_PREVIEW_TITLEBAR__));

  return (
    <aside className="lg:w-64 xl:w-[276px] mc-panel border-r-2 border-t-0 border-b-0 border-l-0 hidden lg:flex flex-col justify-between p-3.5 xl:p-4 z-40 shrink-0 select-none">
      <div className={hasCustomTitleBar ? 'space-y-3' : 'space-y-5'}>
        {/* Brand Lockup Header (rendered in web preview when top Electron TitleBar isn't present) */}
        {hasCustomTitleBar ? (
          <div className="flex items-center justify-between px-1 pt-0.5">
            <span className="text-[10px] font-mono uppercase tracking-wider mc-panel-muted">
              Workspace Menu
            </span>
            <span className="text-[10px] font-mono text-[#55ff55] bg-black/50 px-1.5 py-0.5 border border-black/40">
              Client
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-3 px-1 pt-1 group">
            <div className="w-11 h-11 mc-slot flex items-center justify-center shrink-0">
              <Logo size={30} showText={false} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="font-bold mc-panel-text tracking-[-0.02em] text-sm leading-none">
                  SculkDock
                </h1>
                <span className="text-[10px] font-mono px-1.5 py-0.5 bg-[#193b14] text-[#55ff55] border border-[#3d7a31] leading-none">
                  v{currentAppVersion}
                </span>
              </div>
              <span className="text-xs font-mono mc-panel-muted mt-1 block leading-none">
                by <span className="mc-panel-text font-semibold">Saksham</span>
              </span>
            </div>
          </div>
        )}

        {/* Navigation Section — Tactile Minecraft Push Buttons */}
        <nav aria-label="Primary Navigation" className="space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;
            return (
              <button
                type="button"
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                title={item.hint}
                className={`w-full flex items-center justify-between px-2.5 py-2.5 text-xs transition-none ${isActive ? 'mc-btn-green' : 'mc-btn'
                  }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </div>

                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`px-1.5 py-0.5 text-[10px] font-mono tabular-nums border ${isActive
                      ? 'bg-black/35 text-white border-black/40 font-bold'
                      : 'bg-black/45 text-[#55ff55] border-black/40'
                      }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Bound Environment & Live Engine Telemetry */}
      <div className="space-y-3 pt-4 border-t-2 border-black/35">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-mono mc-panel-muted">
            <span>Active Setup</span>
            <button
              type="button"
              onClick={onOpenInstanceModal}
              className="mc-btn px-2 py-0.5 text-[10px] flex items-center gap-1"
            >
              <ArrowLeftRight className="w-3 h-3" aria-hidden="true" />
              <span>Change</span>
            </button>
          </div>

          <div className="mc-slot p-2.5 flex items-center gap-2.5">
            <div className="w-8 h-8 bg-black/50 border border-obsidian-750 flex items-center justify-center shrink-0">
              <McSwordIcon className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <p
                className="text-xs font-bold text-white truncate"
                title={activeInstance?.name || 'Minecraft Instance'}
              >
                {activeInstance?.name || 'Detecting...'}
              </p>
              <p className="text-xs text-[#55ff55] font-mono truncate tabular-nums">
                MC {sanitizeMcVersion(activeInstance?.detectedVersion)} ·{' '}
                {activeInstance?.detectedLoader ? activeInstance.detectedLoader.toUpperCase() : 'FABRIC'}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenModsFolder}
              aria-label="Open mods folder"
              title="Open instance mods folder"
              className="mc-btn p-1.5 shrink-0"
            >
              <McFolderIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Game Memory & Status Strip */}
        <div className="mc-slot px-2.5 py-2 flex items-center justify-between text-xs font-mono tabular-nums">
          <span className="flex items-center gap-1.5 text-slate-200">
            <span
              className={`w-2 h-2 bg-[#55ff55] ${isWorking ? 'animate-ping' : ''}`}
            />
            {isWorking ? (
              <TextShimmer>Working...</TextShimmer>
            ) : (
              <span>Game Memory</span>
            )}
          </span>
          <span className="text-[#55ff55] font-bold">
            {(ramAllocationMB / 1024).toFixed(0)} GB
          </span>
        </div>

        {onToggleMcTheme && (
          <button
            type="button"
            onClick={onToggleMcTheme}
            className="mc-btn w-full py-1.5 px-2.5 text-[11px] flex items-center justify-between"
            aria-label={`Switch theme (current: ${mcTheme === 'classic' ? 'Classic Stone' : 'Dark'})`}
          >
            <span>Theme</span>
            <span className="font-mono text-[#ffffa0] uppercase">
              {mcTheme === 'classic' ? 'Classic' : 'Dark'}
            </span>
          </button>
        )}

        {onOpenTutorial && (
          <button
            type="button"
            onClick={onOpenTutorial}
            data-testid="sidebar-tutorial-btn"
            className="mc-btn w-full py-1.5 px-2.5 text-[11px] flex items-center justify-between"
            aria-label="Open 7-step interactive app tutorial"
          >
            <span className="flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-[#55ff55]" aria-hidden="true" />
              <span>App Tutorial</span>
            </span>
            <span className="font-mono text-[#55ff55] uppercase">7 Steps</span>
          </button>
        )}

        {onOpenUpdateModal && (
          <button
            type="button"
            onClick={onOpenUpdateModal}
            data-testid="sidebar-update-btn"
            className={`w-full py-1.5 px-2.5 text-[11px] flex items-center justify-between ${
              hasAppUpdate ? 'mc-btn-green font-bold' : 'mc-btn'
            }`}
            aria-label="Check SculkDock app updates"
          >
            <span className="flex items-center gap-1.5">
              <Sparkles
                className={`w-3.5 h-3.5 ${hasAppUpdate ? 'text-white' : 'text-[#55ffff]'}`}
                aria-hidden="true"
              />
              <span>{hasAppUpdate ? 'Update Ready!' : 'App Updates'}</span>
            </span>
            <span className="font-mono uppercase">
              {hasAppUpdate && appUpdateVersion ? `v${appUpdateVersion}` : `v${currentAppVersion}`}
            </span>
          </button>
        )}
      </div>
    </aside>
  );
};
