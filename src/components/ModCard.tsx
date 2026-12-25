import React, { useState } from 'react';
import {
  McCheckIcon,
  McEmeraldIcon,
  McHeartIcon,
  McPlusIcon,
  McRefreshIcon,
  McTrashIcon,
} from './McIcons';
import { Download } from 'lucide-react';
import {
  ModSearchResult,
  DownloadItem,
  InstalledMod,
  ContentType,
  SystemHardwareProfile,
} from '../types';
import { formatNumber } from '../utils/format';
import { getFitBadgeClasses, scoreModpackFit } from '../utils/hardwareAdvisor';

interface ModCardProps {
  mod: ModSearchResult;
  contentType?: ContentType;
  hardwareProfile?: SystemHardwareProfile | null;
  isInstalled: boolean;
  installedModEntry?: InstalledMod;
  downloadProgress?: DownloadItem;
  onInstall: (mod: ModSearchResult) => void;
  onUninstall: (mod: ModSearchResult) => void;
  onToggleEnabled?: (mod: InstalledMod) => void;
  onSelect: (mod: ModSearchResult) => void;
}

export const ModCard: React.FC<ModCardProps> = ({
  mod,
  contentType = 'mod',
  hardwareProfile = null,
  isInstalled,
  installedModEntry,
  downloadProgress,
  onInstall,
  onUninstall,
  onToggleEnabled,
  onSelect,
}) => {
  const [bannerFailed, setBannerFailed] = useState(false);

  const isDownloading =
    downloadProgress &&
    (downloadProgress.status === 'downloading' ||
      downloadProgress.status === 'verifying' ||
      downloadProgress.status === 'installing');

  const screenshotUrl = mod.featured_gallery || (mod.gallery && mod.gallery[0]);
  const hasScreenshot = Boolean(screenshotUrl) && !bannerFailed;

  const hexColor = mod.color ? `#${mod.color.toString(16).padStart(6, '0')}` : '#55ff55';

  const categoryLabel =
    mod.categories && mod.categories[0]
      ? mod.categories[0].charAt(0).toUpperCase() + mod.categories[0].slice(1)
      : 'Mod';

  const handleCardKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect(mod);
    }
  };

  const isEnabled = installedModEntry ? installedModEntry.enabled !== false : true;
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
      role="button"
      tabIndex={0}
      aria-label={`Inspect ${mod.title} by ${mod.author}`}
      onClick={() => onSelect(mod)}
      onKeyDown={handleCardKeyDown}
      className="group mc-slot overflow-hidden flex flex-col justify-between hover:ring-2 hover:ring-[#ffffa0] cursor-pointer select-none transition-all"
    >
      <div>
        {/* Thumbnail Banner Header */}
        <div className="relative w-full h-36 bg-[#0b0d11] border-b-2 border-black overflow-hidden flex items-center justify-center">
          {hasScreenshot && screenshotUrl ? (
            <>
              <img
                src={screenshotUrl}
                alt={mod.title}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                onError={() => setBannerFailed(true)}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#101218] via-[#101218]/35 to-transparent pointer-events-none" />

              {mod.icon_url && (
                <div className="absolute bottom-2.5 left-3 z-10 w-8 h-8 mc-slot p-1 flex items-center justify-center overflow-hidden">
                  <img src={mod.icon_url} alt="" loading="lazy" className="w-full h-full object-contain" />
                </div>
              )}
            </>
          ) : (
            <div
              className="w-full h-full relative flex items-center justify-center overflow-hidden"
              style={{
                background: `radial-gradient(circle at 50% 45%, ${hexColor}33 0%, rgba(16,18,24,0.98) 72%)`,
              }}
            >
              <div
                className="absolute inset-0 opacity-25 pointer-events-none"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px)',
                  backgroundSize: '16px 16px',
                }}
              />
              <div className="relative z-10 w-14 h-14 mc-slot p-2 flex items-center justify-center overflow-hidden">
                {mod.icon_url ? (
                  <img
                    src={mod.icon_url}
                    alt={mod.title}
                    loading="lazy"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <McEmeraldIcon className="w-7 h-7" />
                )}
              </div>
            </div>
          )}

          {/* Category Tag Top Left */}
          <div className="absolute top-2.5 left-3 flex items-center space-x-1 z-10">
            <span className="px-2 py-0.5 text-[10px] bg-black/80 text-white font-mono border border-obsidian-750">
              {categoryLabel}
            </span>
          </div>

          {/* Follower Count Top Right */}
          <div className="absolute top-2.5 right-3 flex items-center space-x-1 bg-black/80 px-2 py-0.5 text-xs text-slate-200 border border-obsidian-750 z-10 tabular-nums font-mono">
            <McHeartIcon className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{formatNumber(mod.follows)}</span>
          </div>
        </div>

        {/* Card Content Body */}
        <div className="p-4 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white truncate group-hover:text-[#ffffa0] transition-colors">
              {mod.title}
            </h3>
            <span className="text-xs text-[#55ff55] font-mono shrink-0">
              {mod.latest_version || 'Release'}
            </span>
          </div>
          <p className="text-xs font-mono text-slate-300 line-clamp-2 leading-snug text-pretty">
            {mod.description}
          </p>
          {modpackFit && (
            <div className="pt-1 flex items-center gap-1.5 flex-wrap">
              <span
                title={modpackFit.reasons.join(' ')}
                className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono border ${getFitBadgeClasses(
                  modpackFit.fitBadge
                )}`}
              >
                {modpackFit.fitLabel}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Card Footer Metadata & Primary Action */}
      <div className="p-4 pt-0 space-y-3">
        <div className="flex items-center justify-between text-xs text-slate-400 pt-2 border-t border-obsidian-800 font-mono">
          <div className="flex items-center space-x-1.5 tabular-nums">
            <Download className="w-3.5 h-3.5 text-[#55ff55]" aria-hidden="true" />
            <span className="text-slate-200">{formatNumber(mod.downloads)}</span>
          </div>
          <span className="text-slate-400 text-xs truncate max-w-[120px]" title={mod.author}>
            by {mod.author}
          </span>
        </div>

        {/* Action Button */}
        {isInstalled ? (
          <div className="flex items-center gap-2">
            {installedModEntry && onToggleEnabled ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleEnabled(installedModEntry);
                }}
                aria-label={`${isEnabled ? 'Disable' : 'Enable'} ${mod.title}`}
                className={`flex-1 flex items-center justify-center space-x-1.5 py-2 px-3 text-xs font-bold ${
                  isEnabled ? 'mc-btn-green' : 'mc-btn text-[#ffffa0]'
                }`}
              >
                <McCheckIcon className={`w-3.5 h-3.5 ${isEnabled ? '' : 'opacity-40'}`} aria-hidden="true" />
                <span>{isEnabled ? 'Enabled' : 'Disabled'}</span>
              </button>
            ) : (
              <div className="flex-1 flex items-center justify-center space-x-1.5 py-2 px-3 bg-[#193b14] text-[#55ff55] text-xs font-mono border border-[#3d7a31]">
                <McCheckIcon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Installed</span>
              </div>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onUninstall(mod);
              }}
              aria-label={`Uninstall ${mod.title}`}
              className="mc-btn-danger p-2"
              title="Uninstall mod"
            >
              <McTrashIcon className="w-4 h-4" />
            </button>
          </div>
        ) : isDownloading ? (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono text-[#55ff55] tabular-nums">
              <span className="flex items-center space-x-1.5">
                <McRefreshIcon className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                <span>
                  {downloadProgress?.status === 'verifying'
                    ? 'Checking...'
                    : 'Downloading...'}
                </span>
              </span>
              <span>{downloadProgress?.progressPercentage || 0}%</span>
            </div>
            <div className="mc-xp-bar">
              <div
                className="mc-xp-fill"
                style={{ width: `${downloadProgress?.progressPercentage || 0}%` }}
              />
              <div className="mc-xp-notches" />
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onInstall(mod);
            }}
            className="mc-btn-green w-full flex items-center justify-center space-x-1.5 py-2 px-3 text-xs"
          >
            <McPlusIcon className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {contentType === 'modpack'
                ? 'Import .mrpack'
                : contentType === 'shader'
                ? 'Install Shader'
                : contentType === 'resourcepack'
                ? 'Install Pack'
                : 'Install'}
            </span>
          </button>
        )}
      </div>
    </div>
  );
};
