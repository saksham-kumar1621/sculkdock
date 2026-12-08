import React, { useRef, useEffect, useState, useMemo } from 'react';
import {
  ModSearchResult,
  DownloadItem,
  InstalledMod,
  ContentType,
  SystemHardwareProfile,
} from '../types';
import { ModCard } from './ModCard';
import { formatNumber } from '../utils/format';
import { getFitBadgeClasses, scoreModpackFit } from '../utils/hardwareAdvisor';
import { ChevronDown, Grid, List } from 'lucide-react';
import {
  McCheckIcon,
  McEmeraldIcon,
  McPlusIcon,
  McRedstoneIcon,
  McRefreshIcon,
  McSearchIcon,
  McTrashIcon,
} from './McIcons';

interface ModGridProps {
  mods: ModSearchResult[];
  contentType?: ContentType;
  hardwareProfile?: SystemHardwareProfile | null;
  installedModSlugs: Set<string>;
  installedMods?: InstalledMod[];
  downloadItems: Map<string, DownloadItem>;
  isLoading: boolean;
  searchError?: string | null;
  onRetrySearch?: () => void;
  onInstallMod: (mod: ModSearchResult) => void;
  onUninstallMod: (mod: ModSearchResult) => void;
  onToggleInstalledMod?: (mod: InstalledMod) => void;
  onSelectMod: (mod: ModSearchResult) => void;
  onLoadMore: () => void;
  hasMore: boolean;
  onResetFilter: () => void;
  totalModsCount?: number;
}

export const ModGrid: React.FC<ModGridProps> = ({
  mods,
  contentType = 'mod',
  hardwareProfile = null,
  installedModSlugs,
  installedMods = [],
  downloadItems,
  isLoading,
  searchError,
  onRetrySearch,
  onInstallMod,
  onUninstallMod,
  onToggleInstalledMod,
  onSelectMod,
  onLoadMore,
  hasMore,
  onResetFilter,
  totalModsCount,
}) => {
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const findInstalledMatch = useMemo(() => {
    return (mod: ModSearchResult): InstalledMod | undefined =>
      installedMods.find(
        (m) =>
          (m.modId && m.modId.toLowerCase() === mod.project_id.toLowerCase()) ||
          m.name.toLowerCase() === mod.title.toLowerCase() ||
          (mod.slug && m.fileName.toLowerCase().includes(mod.slug.toLowerCase()))
      );
  }, [installedMods]);

  // Dual-engine robust infinite scroll: container & viewport observers + active scroll listener
  useEffect(() => {
    if (!hasMore || isLoading || searchError) return;

    const target = sentinelRef.current;
    if (!target) return;

    const scrollContainer = target.closest('main') || document.querySelector('main');

    const containerObserver = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !isLoading && hasMore) {
          onLoadMore();
        }
      },
      {
        root: scrollContainer,
        rootMargin: '500px',
        threshold: 0,
      }
    );
    containerObserver.observe(target);

    const viewportObserver = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !isLoading && hasMore) {
          onLoadMore();
        }
      },
      {
        root: null,
        rootMargin: '500px',
        threshold: 0,
      }
    );
    viewportObserver.observe(target);

    let rafId: number | null = null;

    const checkAndTrigger = (container: HTMLElement | Window) => {
      if (isLoading || !hasMore) return;
      if (container instanceof HTMLElement) {
        const { scrollTop, scrollHeight, clientHeight } = container;
        if (scrollHeight - (scrollTop + clientHeight) < 600) {
          onLoadMore();
        }
      } else {
        const scrollY = window.scrollY || document.documentElement.scrollTop;
        const windowHeight = window.innerHeight;
        const docHeight = document.documentElement.scrollHeight;
        if (docHeight - (scrollY + windowHeight) < 600) {
          onLoadMore();
        }
      }
    };

    const handleScroll = () => {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        if (scrollContainer) checkAndTrigger(scrollContainer);
        checkAndTrigger(window);
      });
    };

    if (scrollContainer) {
      scrollContainer.addEventListener('scroll', handleScroll, { passive: true });
    }
    window.addEventListener('scroll', handleScroll, { passive: true });

    return () => {
      containerObserver.disconnect();
      viewportObserver.disconnect();
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (scrollContainer) {
        scrollContainer.removeEventListener('scroll', handleScroll);
      }
      window.removeEventListener('scroll', handleScroll);
    };
  }, [hasMore, isLoading, searchError, onLoadMore]);

  if (isLoading && mods.length === 0) {
    return (
      <div className="mc-panel p-4 space-y-4">
        <div className="h-10 mc-slot shimmer-mask" />
        {viewMode === 'list' ? (
          <div className="mc-well p-3 space-y-2">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="mc-slot p-3 flex items-center justify-between gap-3 shimmer-mask">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-black/60 border border-obsidian-800" />
                  <div className="space-y-1.5">
                    <div className="w-36 h-3 bg-obsidian-750" />
                    <div className="w-64 h-2.5 bg-obsidian-800" />
                  </div>
                </div>
                <div className="w-20 h-7 bg-obsidian-800" />
              </div>
            ))}
          </div>
        ) : (
          <div className="mc-well p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="mc-slot overflow-hidden flex flex-col justify-between shimmer-mask"
              >
                <div>
                  <div className="relative w-full h-36 bg-black/60 border-b-2 border-black" />
                  <div className="p-4 space-y-2.5">
                    <div className="w-28 h-4 bg-obsidian-750" />
                    <div className="w-full h-2.5 bg-obsidian-800" />
                    <div className="w-4/5 h-2.5 bg-obsidian-800" />
                  </div>
                </div>
                <div className="p-4 pt-0">
                  <div className="w-full h-8 bg-obsidian-800" />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (searchError && mods.length === 0) {
    return (
      <div className="mc-panel flex flex-col items-center justify-center p-10 text-center my-6 select-none">
        <div className="w-12 h-12 mc-slot flex items-center justify-center mb-4">
          <McRedstoneIcon className="w-6 h-6" />
        </div>
        <h3 className="text-base font-bold mc-panel-text">Modrinth Catalog Unreachable</h3>
        <p className="text-sm font-mono mc-panel-muted max-w-sm mt-1 leading-relaxed">
          {searchError}
        </p>
        <div className="flex items-center gap-2.5 mt-4">
          {onRetrySearch && (
            <button
              type="button"
              onClick={onRetrySearch}
              className="mc-btn-green px-4 py-2 text-xs flex items-center gap-1.5"
            >
              <McRefreshIcon className="w-3.5 h-3.5" />
              <span>Retry Search</span>
            </button>
          )}
          <button
            type="button"
            onClick={onResetFilter}
            className="mc-btn px-4 py-2 text-xs"
          >
            Reset Filters
          </button>
        </div>
      </div>
    );
  }

  if (mods.length === 0 && !isLoading) {
    return (
      <div className="mc-panel flex flex-col items-center justify-center p-10 text-center my-6 select-none">
        <div className="w-12 h-12 mc-slot flex items-center justify-center mb-4">
          <McSearchIcon className="w-6 h-6" />
        </div>
        <h3 className="text-base font-bold mc-panel-text">No matching mods found</h3>
        <p className="text-sm font-mono mc-panel-muted max-w-sm mt-1 leading-relaxed">
          Try adjusting your search query, or change the selected Minecraft version or mod loader.
        </p>
        <button
          type="button"
          onClick={onResetFilter}
          className="mc-btn-green mt-4 px-4 py-2 text-xs"
        >
          Reset All Filters
        </button>
      </div>
    );
  }

  return (
    <div className="mc-panel p-4 sm:p-5 space-y-4 select-none">
      {/* Catalog Status & Layout Switcher Ribbon */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-black/35 pb-3 text-xs">
        <div className="flex items-center space-x-3 tabular-nums">
          <span className="font-bold mc-panel-text">
            Showing {mods.length} of {totalModsCount ? totalModsCount.toLocaleString() : '2,400+'}{' '}
            {contentType === 'shader'
              ? 'shaderpacks'
              : contentType === 'resourcepack'
              ? 'resource packs'
              : contentType === 'modpack'
              ? 'modpacks'
              : 'compatible mods'}
          </span>
          <span className="mc-panel-muted hidden sm:inline font-mono">/</span>
          <span className="mc-panel-muted text-xs hidden sm:inline font-mono">
            Modrinth v2
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden md:inline-flex items-center gap-1.5 px-2 py-0.5 bg-[#193b14] text-[#55ff55] border border-[#3d7a31] text-xs font-mono">
            <span className="w-2 h-2 bg-[#55ff55]" />
            Auto-streaming
          </span>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Grid catalog view"
              onClick={() => setViewMode('grid')}
              className={`px-2.5 py-1 text-xs font-mono flex items-center gap-1 ${
                viewMode === 'grid' ? 'mc-btn-green' : 'mc-btn'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Grid</span>
            </button>
            <button
              type="button"
              aria-label="List catalog view"
              onClick={() => setViewMode('list')}
              className={`px-2.5 py-1 text-xs font-mono flex items-center gap-1 ${
                viewMode === 'list' ? 'mc-btn-green' : 'mc-btn'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">List</span>
            </button>
          </div>
        </div>
      </div>

      {/* Recessed Inventory Catalog Well */}
      {viewMode === 'grid' ? (
        <div className="mc-well p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {mods.map((mod) => {
            const installedMatch = findInstalledMatch(mod);
            const isInstalled =
              Boolean(installedMatch) ||
              (Boolean(mod.slug) && installedModSlugs.has(mod.slug.toLowerCase())) ||
              installedModSlugs.has(mod.project_id.toLowerCase());
            const downloadProgress = downloadItems.get(mod.project_id);

            return (
              <ModCard
                key={mod.project_id}
                mod={mod}
                contentType={contentType}
                hardwareProfile={hardwareProfile}
                isInstalled={isInstalled}
                installedModEntry={installedMatch}
                downloadProgress={downloadProgress}
                onInstall={onInstallMod}
                onUninstall={onUninstallMod}
                onToggleEnabled={onToggleInstalledMod}
                onSelect={onSelectMod}
              />
            );
          })}

          {isLoading &&
            Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={`loading-skeleton-${idx}`}
                className="mc-slot overflow-hidden flex flex-col justify-between shimmer-mask"
              >
                <div>
                  <div className="relative w-full h-36 bg-black/60 border-b-2 border-black" />
                  <div className="p-4 space-y-2.5">
                    <div className="w-28 h-4 bg-obsidian-750" />
                    <div className="w-full h-2.5 bg-obsidian-800" />
                    <div className="w-4/5 h-2.5 bg-obsidian-800" />
                  </div>
                </div>
                <div className="p-4 pt-0">
                  <div className="w-full h-8 bg-obsidian-800" />
                </div>
              </div>
            ))}
        </div>
      ) : (
        <div className="mc-well p-3 space-y-2">
          {mods.map((mod) => {
            const installedMatch = findInstalledMatch(mod);
            const isInstalled =
              Boolean(installedMatch) ||
              (Boolean(mod.slug) && installedModSlugs.has(mod.slug.toLowerCase())) ||
              installedModSlugs.has(mod.project_id.toLowerCase());
            const downloadProgress = downloadItems.get(mod.project_id);
            const isDownloading =
              downloadProgress &&
              (downloadProgress.status === 'downloading' ||
                downloadProgress.status === 'verifying' ||
                downloadProgress.status === 'installing');
            const isEnabled = installedMatch ? installedMatch.enabled !== false : true;
            const modpackFit =
              contentType === 'modpack' && hardwareProfile
                ? scoreModpackFit(hardwareProfile, {
                    title: mod.title,
                    description: mod.description,
                    categories: mod.categories,
                  })
                : null;

            return (
              <div
                key={mod.project_id}
                className="mc-slot flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 hover:ring-2 hover:ring-[#ffffa0] transition-all"
              >
                <button
                  type="button"
                  onClick={() => onSelectMod(mod)}
                  className="flex items-center gap-3.5 min-w-0 flex-1 text-left group"
                >
                  <div className="w-10 h-10 bg-black/70 border border-obsidian-750 p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
                    {mod.icon_url ? (
                      <img src={mod.icon_url} alt="" loading="lazy" className="w-full h-full object-contain" />
                    ) : (
                      <McEmeraldIcon className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-white group-hover:text-[#ffffa0] transition-colors truncate">
                        {mod.title}
                      </span>
                      {modpackFit && (
                        <span
                          title={modpackFit.reasons.join(' ')}
                          className={`px-1.5 py-0.5 text-[10px] font-mono border shrink-0 ${getFitBadgeClasses(
                            modpackFit.fitBadge
                          )}`}
                        >
                          {modpackFit.fitLabel}
                        </span>
                      )}
                      <span className="text-xs font-mono text-slate-400 shrink-0">
                        by {mod.author}
                      </span>
                    </div>
                    <p className="text-xs font-mono text-slate-300 truncate mt-0.5">{mod.description}</p>
                  </div>
                </button>

                <div className="flex items-center justify-end gap-3 shrink-0 tabular-nums">
                  <span className="text-xs font-mono text-slate-300">
                    {formatNumber(mod.downloads)} DLs
                  </span>
                  {isInstalled ? (
                    <div className="flex items-center gap-1.5">
                      {installedMatch && onToggleInstalledMod ? (
                        <button
                          type="button"
                          onClick={() => onToggleInstalledMod(installedMatch)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs ${
                            isEnabled ? 'mc-btn-green' : 'mc-btn text-[#ffffa0]'
                          }`}
                        >
                          <McCheckIcon className={`w-3.5 h-3.5 ${isEnabled ? '' : 'opacity-40'}`} aria-hidden="true" />
                          <span>{isEnabled ? 'Enabled' : 'Disabled'}</span>
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#193b14] text-[#55ff55] text-xs font-mono border border-[#3d7a31]">
                          <McCheckIcon className="w-3.5 h-3.5" aria-hidden="true" />
                          Installed
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onUninstallMod(mod)}
                        aria-label={`Uninstall ${mod.title}`}
                        className="mc-btn-danger p-1.5"
                      >
                        <McTrashIcon className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : isDownloading ? (
                    <span className="text-xs font-mono text-[#55ff55]">
                      {downloadProgress?.progressPercentage || 0}%
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onInstallMod(mod)}
                      className="mc-btn-green px-3 py-1.5 text-xs inline-flex items-center gap-1"
                    >
                      <McPlusIcon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Install</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {isLoading &&
            Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={`list-loading-skeleton-${idx}`}
                className="mc-slot p-3 flex items-center justify-between gap-3 shimmer-mask"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-black/60 border border-obsidian-800" />
                  <div className="space-y-1.5">
                    <div className="w-36 h-3 bg-obsidian-750" />
                    <div className="w-56 h-2.5 bg-obsidian-800" />
                  </div>
                </div>
                <div className="w-20 h-7 bg-obsidian-800" />
              </div>
            ))}
        </div>
      )}

      {/* Sentinel & Pagination Indicator */}
      <div ref={sentinelRef} className="pt-3 pb-4 flex flex-col items-center justify-center space-y-2">
        {searchError ? (
          <button
            type="button"
            onClick={onRetrySearch || onLoadMore}
            className="mc-btn-danger px-4 py-2 text-xs flex items-center gap-2"
          >
            <McRefreshIcon className="w-3.5 h-3.5" />
            <span>Retry loading more mods</span>
          </button>
        ) : hasMore ? (
          <div className="flex flex-col items-center space-y-2">
            <button
              type="button"
              onClick={onLoadMore}
              disabled={isLoading}
              className="mc-btn px-5 py-2 text-xs flex items-center space-x-2 disabled:opacity-50"
            >
              {isLoading ? (
                <>
                  <McRefreshIcon className="w-3.5 h-3.5 animate-spin" />
                  <span>Loading more mods...</span>
                </>
              ) : (
                <>
                  <span>Load more mods</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </>
              )}
            </button>
            <p className="text-xs font-mono mc-panel-muted">Auto-streams as you scroll down</p>
          </div>
        ) : (
          <div className="py-2 text-center">
            <p className="text-xs font-mono mc-panel-muted">
              All {mods.length.toLocaleString()} compatible mods loaded
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
