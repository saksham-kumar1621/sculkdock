import React, { useRef, useEffect, useState } from 'react';
import { BookOpen, ChevronDown, Sparkles, X } from 'lucide-react';
import {
  McSearchIcon,
  McFolderIcon,
  McChestIcon,
  McSwordIcon,
  McRefreshIcon,
} from './McIcons';
import { MinecraftInstance, ModLoader, ModSearchFilter, ContentType } from '../types';
import { sanitizeMcVersion } from '../utils/format';
import { Logo } from './Logo';

interface HeaderProps {
  activeInstance: MinecraftInstance | null;
  onOpenInstanceModal: () => void;
  filter: ModSearchFilter;
  onFilterChange: (newFilter: Partial<ModSearchFilter>) => void;
  onSearchSubmitOrNavigate?: () => void;
  onRefresh: () => void;
  isLoading: boolean;
  activeDownloadsCount?: number;
  onOpenModsFolder?: () => void;
  onOpenDownloadManager?: () => void;
  onOpenTutorial?: () => void;
  hasAppUpdate?: boolean;
  appUpdateVersion?: string;
  onOpenUpdateModal?: () => void;
  currentTab?: string;
  mcTheme?: 'dark' | 'classic';
  onToggleMcTheme?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeInstance,
  onOpenInstanceModal,
  filter,
  onFilterChange,
  onSearchSubmitOrNavigate,
  onRefresh,
  isLoading,
  activeDownloadsCount = 0,
  onOpenModsFolder,
  onOpenDownloadManager,
  onOpenTutorial,
  hasAppUpdate = false,
  appUpdateVersion,
  onOpenUpdateModal,
  currentTab = 'explore',
  mcTheme = 'dark',
  onToggleMcTheme,
}) => {
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = React.useState(false);
  const hasCustomTitleBar =
    typeof window !== 'undefined' &&
    (Boolean(window.api?.windowControls?.isElectron) ||
      Boolean((window as any).__MODVAULT_PREVIEW_TITLEBAR__));

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const loaderOptions: { id: ModLoader; label: string }[] = [
    { id: 'all', label: 'All Loaders' },
    { id: 'fabric', label: 'Fabric' },
    { id: 'forge', label: 'Forge' },
    { id: 'neoforge', label: 'NeoForge' },
    { id: 'quilt', label: 'Quilt' },
  ];

  const fallbackVersions = [
    '26.4.1',
    '26.4',
    '26.3',
    '26.2',
    '26.1.2',
    '26.1.1',
    '26.1',
    '1.21.11',
    '1.21.10',
    '1.21.8',
    '1.21.5',
    '1.21.4',
    '1.21.1',
    '1.21',
    '1.20.6',
    '1.20.4',
    '1.20.2',
    '1.20.1',
    '1.19.4',
    '1.19.2',
    '1.18.2',
    '1.17.1',
    '1.16.5',
    '1.14.4',
    '1.12.2',
    '1.8.9',
    '1.7.10',
  ];

  const [liveReleaseVersions, setLiveReleaseVersions] = useState<string[]>(() => {
    try {
      const cached = sessionStorage.getItem('sd-mojang-releases-v3');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 20) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return fallbackVersions;
  });

  useEffect(() => {
    let active = true;
    fetch('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data?.versions) return;
        const releasesOnly: string[] = [...data.versions]
          .filter((v: any) => v.type === 'release')
          .sort((a: any, b: any) => (b.releaseTime || '').localeCompare(a.releaseTime || ''))
          .map((v: any) => v.id);
        if (releasesOnly.length > 0) {
          setLiveReleaseVersions(releasesOnly);
          try {
            sessionStorage.setItem('sd-mojang-releases-v3', JSON.stringify(releasesOnly));
          } catch {
            // ignore storage errors
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const commonVersions = liveReleaseVersions;

  const installedVersions = activeInstance?.availableVersions || [];
  const installedSet = new Set(
    installedVersions.map((v) => sanitizeMcVersion(v.gameVersion))
  );

  const versionOptions: { value: string; label: string }[] = [
    ...installedVersions.map((v) => {
      const cleanVer = sanitizeMcVersion(v.gameVersion);
      return {
        value: cleanVer,
        label: `MC ${cleanVer} (${v.loader.toUpperCase()})`,
      };
    }),
    ...commonVersions
      .filter((v) => !installedSet.has(v))
      .map((v) => ({
        value: v,
        label: `MC ${v}`,
      })),
  ];

  const projectType: ContentType = filter.projectType || 'mod';

  const categoriesByType: Record<ContentType, { id: string; label: string }[]> = {
    mod: [
      { id: 'all', label: 'All' },
      { id: 'optimization', label: 'Optimization' },
      { id: 'shaders', label: 'Shaders' },
      { id: 'utility', label: 'Utility' },
      { id: 'equipment', label: 'Combat' },
      { id: 'technology', label: 'Technology' },
      { id: 'worldgen', label: 'Worldgen' },
      { id: 'adventure', label: 'Adventure' },
    ],
    shader: [
      { id: 'all', label: 'All' },
      { id: 'realistic', label: 'Realistic' },
      { id: 'vanilla-like', label: 'Vanilla-like' },
      { id: 'fantasy', label: 'Fantasy' },
      { id: 'cartoon', label: 'Cartoon' },
      { id: 'shadows', label: 'Shadows' },
      { id: 'reflections', label: 'Reflections' },
    ],
    resourcepack: [
      { id: 'all', label: 'All' },
      { id: '16x', label: '16x' },
      { id: '32x', label: '32x' },
      { id: '64x', label: '64x' },
      { id: 'simplified', label: 'Simplified' },
      { id: 'combat', label: 'Combat' },
      { id: 'utility', label: 'Utility' },
      { id: 'gui', label: 'GUI' },
    ],
    modpack: [
      { id: 'all', label: 'All' },
      { id: 'optimization', label: 'Optimization' },
      { id: 'lightweight', label: 'Lightweight' },
      { id: 'adventure', label: 'Adventure' },
      { id: 'technology', label: 'Technology' },
      { id: 'magic', label: 'Magic' },
      { id: 'kitchen-sink', label: 'Kitchen Sink' },
    ],
  };

  const categories = categoriesByType[projectType];

  const sortOptions = [
    { id: 'downloads', label: 'Most Downloads' },
    { id: 'updated', label: 'Recently Updated' },
    { id: 'newest', label: 'Recently Published' },
    { id: 'relevance', label: 'Relevance' },
  ];

  const tabTitles: Record<string, string> = {
    dashboard: 'Overview',
    explore: 'Modrinth Catalog',
    installed: 'Installed Library',
    presets: 'Modpacks & Fit',
    skins: '3D Skin Library',
    coop: 'Co-Op TCP Tunnel Hub',
    settings: 'Preferences',
  };

  const handleSearchInputChange = (val: string) => {
    onFilterChange({ query: val, offset: 0 });
    if (val.trim().length > 0 && currentTab !== 'explore' && onSearchSubmitOrNavigate) {
      onSearchSubmitOrNavigate();
    }
  };

  return (
    <header className="mc-panel border-t-0 border-l-0 border-r-0 border-b-2 select-none z-30 shrink-0">
      {/* Primary Command Header */}
      <div className="min-h-[56px] px-3 sm:px-5 lg:px-6 py-2 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto sm:flex-1 sm:max-w-xl min-w-0">
          {/* Mobile & Tablet Brand Mark (only when top Electron TitleBar is absent) */}
          {!hasCustomTitleBar && (
            <div className="lg:hidden shrink-0">
              <Logo size={26} showText={false} />
            </div>
          )}

          {/* Desktop Scope Breadcrumb */}
          <div className="hidden xl:flex items-center pr-3 border-r-2 border-black/35 shrink-0">
            <span className="text-xs font-bold mc-panel-text tracking-tight">
              {tabTitles[currentTab] || 'SculkDock'}
            </span>
          </div>

          {/* Global Modrinth Command Search */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (currentTab !== 'explore' && onSearchSubmitOrNavigate) {
                onSearchSubmitOrNavigate();
              }
            }}
            className="flex-1 min-w-0 relative"
          >
            <McSearchIcon
              className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="text"
              aria-label="Search Modrinth mods"
              value={filter.query}
              onChange={(e) => handleSearchInputChange(e.target.value)}
              placeholder="Search mods & packs..."
              className="w-full min-w-0 mc-slot pl-9 pr-8 xl:pr-20 py-1.5 text-sm font-mono text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#55ff55]"
            />
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
              {filter.query && (
                <button
                  type="button"
                  aria-label="Clear search query"
                  onClick={() => onFilterChange({ query: '', offset: 0 })}
                  className="p-0.5 text-slate-300 hover:text-white transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <kbd className="hidden xl:inline-block text-[10px] bg-black/70 text-[#ffffa0] px-1.5 py-0.5 border border-obsidian-750 font-mono">
                Ctrl+K
              </kbd>
            </div>
          </form>
        </div>

        {/* Right Action Cluster */}
        <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2 w-full sm:w-auto sm:ml-auto">
          {hasAppUpdate && onOpenUpdateModal && (
            <button
              type="button"
              onClick={onOpenUpdateModal}
              data-testid="header-update-btn"
              className="mc-btn-green px-2.5 py-1.5 text-[11px] flex items-center gap-1 font-bold"
              title={`SculkDock v${appUpdateVersion || ''} available`}
              aria-label={`App update v${appUpdateVersion || ''} available`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">
                Update{appUpdateVersion ? ` v${appUpdateVersion}` : ''}
              </span>
            </button>
          )}
          {onOpenTutorial && (
            <button
              type="button"
              onClick={onOpenTutorial}
              data-testid="open-tutorial-btn"
              className="mc-btn px-2.5 py-1.5 text-[11px] flex items-center gap-1.5"
              title="Open 7-Step Interactive App Tutorial (F1)"
              aria-label="Open 7-Step App Tutorial"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#55ff55] shrink-0" aria-hidden="true" />
              <span className="hidden md:inline">Tutorial</span>
            </button>
          )}
          {onToggleMcTheme && (
            <button
              type="button"
              onClick={onToggleMcTheme}
              data-testid="theme-toggle-btn"
              className="mc-btn px-2.5 py-1.5 text-[11px] flex items-center gap-1.5"
              title="Toggle between Dark Deepslate and Classic Minecraft Stone (#C6C6C6) GUI"
              aria-label={`Switch GUI theme (active: ${mcTheme === 'classic' ? 'Stone' : 'Deepslate'})`}
            >
              <span
                className={`w-2.5 h-2.5 border border-black ${mcTheme === 'classic' ? 'bg-[#c6c6c6]' : 'bg-[#2a2e38]'
                  }`}
              />
              <span className="hidden sm:inline">
                {mcTheme === 'classic' ? 'Classic GUI' : 'Dark GUI'}
              </span>
            </button>
          )}

          {onOpenModsFolder && (
            <button
              type="button"
              onClick={onOpenModsFolder}
              className="mc-btn p-2"
              title="Open instance mods folder"
              aria-label="Open Mods Folder"
            >
              <McFolderIcon className="w-4 h-4" />
            </button>
          )}

          {onOpenDownloadManager && (
            <button
              type="button"
              onClick={onOpenDownloadManager}
              className="mc-btn p-2 relative"
              title="Download Queue"
              aria-label={`Download Manager (${activeDownloadsCount} active)`}
            >
              <McChestIcon className="w-4 h-4" />
              {activeDownloadsCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-4 px-1 bg-[#55ff55] text-[#0b1f09] border border-black text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {activeDownloadsCount}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="mc-btn p-2 disabled:opacity-50"
            title="Refresh Mod Catalog"
            aria-label="Refresh Catalog"
          >
            <McRefreshIcon className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={onOpenInstanceModal}
            className="mc-btn-green flex items-center space-x-2 px-3 sm:px-3.5 py-1.5 text-xs"
            title="Switch target Minecraft instance or launcher"
          >
            <McSwordIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Switch Instance</span>
            <span className="sm:hidden">Instance</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar (Explore View) */}
      {currentTab === 'explore' && (
        <div className="px-3 sm:px-5 lg:px-6 py-2 bg-black/25 space-y-2 text-xs border-t-2 border-black/35">
          {/* Content Type Switcher Row + Mobile Filter Toggle */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 min-w-0">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5 md:pb-0 md:flex-wrap min-w-0">
                {(
                  [
                    { id: 'mod', label: 'Mods' },
                    { id: 'shader', label: 'Shaders' },
                    { id: 'resourcepack', label: 'Resource Packs' },
                    { id: 'modpack', label: 'Modpacks (.mrpack)' },
                  ] as { id: ContentType; label: string }[]
                ).map((ct) => {
                  const isTypeActive = projectType === ct.id;
                  return (
                    <button
                      key={ct.id}
                      type="button"
                      onClick={() =>
                        onFilterChange({ projectType: ct.id, category: 'all', offset: 0 })
                      }
                      className={`px-2.5 sm:px-3 py-1 text-[11px] font-bold whitespace-nowrap shrink-0 ${isTypeActive ? 'mc-btn-green' : 'mc-btn'
                        }`}
                    >
                      {ct.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setMobileFiltersOpen((v) => !v)}
                aria-expanded={mobileFiltersOpen}
                className={`md:hidden shrink-0 px-2.5 py-1 text-[10px] font-mono flex items-center gap-1 ${mobileFiltersOpen ? 'mc-btn-green' : 'mc-btn'
                  }`}
              >
                <span>Filters</span>
                <ChevronDown
                  className={`w-3 h-3 transition-transform ${mobileFiltersOpen ? 'rotate-180' : ''}`}
                />
              </button>
            </div>

            <div
              className={`${mobileFiltersOpen ? 'grid' : 'hidden md:flex'
                } grid-cols-1 sm:grid-cols-3 md:flex-wrap items-center gap-1.5 sm:gap-2 text-xs font-mono min-w-0`}
            >
              {(projectType === 'mod' || projectType === 'modpack') && (
                <div className="relative min-w-0">
                  <select
                    aria-label="Filter by mod loader"
                    value={filter.loader}
                    onChange={(e) =>
                      onFilterChange({ loader: e.target.value as ModLoader, offset: 0 })
                    }
                    className="w-full md:w-auto min-w-0 mc-slot text-white text-xs pl-2.5 pr-6 py-1.5 focus:outline-none focus:ring-2 focus:ring-[#55ff55] cursor-pointer appearance-none font-mono truncate"
                  >
                    {loaderOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-300 absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              )}

              <div className="relative min-w-0">
                <select
                  aria-label="Filter by Minecraft version"
                  value={filter.version}
                  onChange={(e) => onFilterChange({ version: e.target.value, offset: 0 })}
                  className="w-full md:w-auto min-w-0 mc-slot text-white text-xs pl-2.5 pr-6 py-1.5 focus:outline-none focus:ring-2 focus:ring-[#55ff55] cursor-pointer appearance-none font-mono truncate"
                >
                  {versionOptions.map((opt, idx) => (
                    <option key={`${opt.value}-${idx}`} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-300 absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              <div className="relative min-w-0">
                <select
                  aria-label="Sort search results"
                  value={filter.sort}
                  onChange={(e) =>
                    onFilterChange({ sort: e.target.value as ModSearchFilter['sort'], offset: 0 })
                  }
                  className="w-full md:w-auto min-w-0 mc-slot text-white text-xs pl-2.5 pr-6 py-1.5 focus:outline-none focus:ring-2 focus:ring-[#55ff55] cursor-pointer appearance-none font-mono truncate"
                >
                  {sortOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-300 absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>
          </div>

          <div
            className={`${mobileFiltersOpen ? 'flex' : 'hidden md:flex'
              } items-center gap-1.5 overflow-x-auto pb-0.5 md:pb-0 scrollbar-none`}
          >
            {categories.map((cat) => {
              const isSelected = filter.category === cat.id;
              return (
                <button
                  type="button"
                  key={cat.id}
                  onClick={() => onFilterChange({ category: cat.id, offset: 0 })}
                  className={`px-2.5 py-1 text-[11px] whitespace-nowrap shrink-0 ${isSelected ? 'mc-btn-green' : 'mc-btn'
                    }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </header>
  );
};
