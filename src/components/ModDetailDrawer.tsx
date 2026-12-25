import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { marked } from 'marked';
import { AnimatePresence, motion } from 'framer-motion';
import {
  X,
  ArrowLeft,
  ExternalLink,
  Share2,
  Scale,
  FileCode,
  AlertCircle,
} from 'lucide-react';
import { McCheckIcon, McEmeraldIcon, McPlusIcon, McRefreshIcon, McSwordIcon, McAnvilIcon } from './McIcons';
import { ModSearchResult, ModVersion, ModLoader, ContentType } from '../types';
import { sanitizeHtml, isSafeHttpUrl } from '../utils/sanitize';
import { formatNumber } from '../utils/format';
import { useDialogA11y } from '../hooks/useDialogA11y';

interface ModDetailDrawerProps {
  mod: ModSearchResult | null;
  isOpen: boolean;
  onClose: () => void;
  isInstalled: boolean;
  onInstall: (mod: ModSearchResult, selectedVersion?: ModVersion) => void;
  activeLoader: ModLoader;
  activeVersion: string;
  contentType?: ContentType;
}

export const ModDetailDrawer: React.FC<ModDetailDrawerProps> = ({
  mod,
  isOpen,
  onClose,
  isInstalled,
  onInstall,
  activeLoader,
  activeVersion,
  contentType,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'gallery' | 'versions'>('overview');
  const [versions, setVersions] = useState<ModVersion[]>([]);
  const [projectData, setProjectData] = useState<any>(null);
  const [isLoadingVersions, setIsLoadingVersions] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [selectedVersion, setSelectedVersion] = useState<ModVersion | null>(null);
  const [bannerError, setBannerError] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  useDialogA11y(isOpen, onClose, dialogRef);

  const loadDetails = useCallback(() => {
    if (!mod || !isOpen) return;

    setActiveTab('overview');
    setProjectData(null);
    setVersions([]);
    setSelectedVersion(null);
    setFetchError(null);
    setBannerError(false);
    setIsLoadingVersions(true);

    let cancelled = false;

    window.api.modrinth
      .getProject(mod.slug || mod.project_id)
      .then((data) => {
        if (!cancelled) setProjectData(data);
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('Failed fetching project details:', err);
          setFetchError('Could not load full description from Modrinth.');
        }
      });

    const resolvedType = (mod.project_type || contentType || 'mod') as ContentType;
    const isPackType = resolvedType === 'shader' || resolvedType === 'resourcepack';
    const loaderQuery = isPackType ? undefined : activeLoader !== 'all' ? [activeLoader] : undefined;
    const versionQuery = activeVersion && activeVersion !== 'all' ? [activeVersion] : undefined;
    window.api.modrinth
      .getVersions(mod.project_id, loaderQuery, versionQuery)
      .then((verList) => {
        if (!cancelled) {
          setVersions(verList);
          if (verList.length > 0) {
            setSelectedVersion(verList[0]);
          }
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('Failed fetching versions:', err);
          setFetchError('Could not load compatible releases from Modrinth.');
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingVersions(false);
      });

    return () => {
      cancelled = true;
    };
  }, [mod, isOpen, activeLoader, activeVersion, contentType]);

  useEffect(() => {
    const cleanup = loadDetails();
    return cleanup;
  }, [loadDetails]);

  const renderedMarkdown = useMemo(() => {
    const raw = projectData?.body || mod?.description || '';
    if (!raw) return '';
    try {
      const html = marked.parse(raw, { gfm: true, breaks: true }) as string;
      return sanitizeHtml(html);
    } catch (e) {
      console.error('Failed parsing mod markdown:', e);
      return sanitizeHtml(`<p>${raw.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`);
    }
  }, [projectData?.body, mod?.description]);

  // Resolve authentic in-game screenshot vs unique generative banner
  const projectGallery = projectData?.gallery || [];
  const featuredItem = projectGallery.find((g: any) => g.featured) || projectGallery[0];
  const projectScreenshot = featuredItem?.raw_url || featuredItem?.url;
  const modSearchResultScreenshot =
    mod?.featured_gallery || (mod?.gallery && mod.gallery.length > 0 ? mod.gallery[0] : null);

  const realScreenshot = !bannerError ? projectScreenshot || modSearchResultScreenshot : null;
  const hexColor = mod?.color ? `#${mod.color.toString(16).padStart(6, '0')}` : '#00dc82';

  const requiredDepsCount = selectedVersion?.dependencies?.filter(
    (d) => d.dependency_type === 'required'
  ).length;

  const safeSourceUrl = isSafeHttpUrl(projectData?.source_url) ? projectData.source_url : null;
  const safeDiscordUrl = isSafeHttpUrl(projectData?.discord_url) ? projectData.discord_url : null;
  const modrinthUrl = `https://modrinth.com/mod/${encodeURIComponent(mod?.slug || mod?.project_id || '')}`;

  const licenseName =
    projectData?.license?.name || projectData?.license?.id || mod?.license || 'Open License';

  return (
    <AnimatePresence>
      {isOpen && mod && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="mod-drawer-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-6 bg-black/75 backdrop-blur-sm select-none"
        >
          <motion.div
            ref={dialogRef}
            initial={{ opacity: 0, transform: 'scale(0.97) translateY(8px)' }}
            animate={{ opacity: 1, transform: 'scale(1) translateY(0px)' }}
            exit={{ opacity: 0, transform: 'scale(0.97) translateY(8px)' }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-5xl h-[92vh] mc-panel flex flex-col overflow-hidden"
          >
            {/* Top Floating Navigation Strip */}
            <div className="px-4 sm:px-5 py-3 border-b-2 border-black/40 flex items-center justify-between z-20 shrink-0">
              <div className="flex items-center space-x-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="mc-btn inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Discovery</span>
                </button>
                <span className="mc-panel-muted hidden sm:inline">|</span>
                <span className="hidden sm:inline-flex items-center space-x-1.5 px-2.5 py-0.5 mc-slot text-[#55ff55] text-xs font-mono">
                  <span className="w-1.5 h-1.5 bg-[#55ff55]" />
                  <span>Modrinth API v2</span>
                </span>
              </div>

              <button
                type="button"
                aria-label="Close mod details"
                onClick={onClose}
                className="mc-btn p-1.5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Container */}
            <div className="flex-1 overflow-y-auto overflow-x-hidden">
              {/* Panoramic Hero Section */}
              <div
                className="relative w-full min-h-[240px] sm:min-h-[270px] p-5 sm:p-6 flex flex-col justify-end border-b border-obsidian-800 overflow-hidden shrink-0"
                style={{
                  background: realScreenshot
                    ? '#0b0f10'
                    : `radial-gradient(circle at 30% 60%, ${hexColor}22 0%, #0b0f10 80%)`,
                }}
              >
                {realScreenshot ? (
                  <>
                    <img
                      src={realScreenshot}
                      alt={mod.title}
                      className="absolute inset-0 w-full h-full object-cover"
                      onError={() => setBannerError(true)}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-obsidian-950 via-obsidian-950/75 to-transparent pointer-events-none" />
                    <div className="absolute inset-0 bg-gradient-to-r from-obsidian-950/90 via-obsidian-950/40 to-transparent pointer-events-none" />
                  </>
                ) : (
                  <>
                    {mod.icon_url && (
                      <div
                        className="absolute inset-0 bg-cover bg-center filter blur-3xl opacity-20 scale-150 pointer-events-none mix-blend-screen"
                        style={{ backgroundImage: `url(${mod.icon_url})` }}
                      />
                    )}
                    <div className="absolute inset-0 bg-[radial-gradient(#262b2d_1px,transparent_1px)] [background-size:20px_20px] opacity-40 pointer-events-none" />
                    <div className="absolute inset-0 bg-gradient-to-t from-obsidian-950 via-obsidian-950/50 to-transparent pointer-events-none" />
                  </>
                )}

                <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
                  {/* Left: Emblem + Title + Badges */}
                  <div className="flex items-start sm:items-end space-x-4">
                    <div className="w-16 h-16 sm:w-20 sm:h-20 mc-slot flex items-center justify-center overflow-hidden flex-shrink-0">
                      {mod.icon_url ? (
                        <img
                          src={mod.icon_url}
                          alt={mod.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <McEmeraldIcon className="w-8 h-8" />
                      )}
                    </div>

                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center space-x-2.5 flex-wrap gap-y-1">
                        <h1
                          id="mod-drawer-title"
                          className="text-xl sm:text-2xl font-bold text-white tracking-tight"
                        >
                          {mod.title}
                        </h1>
                        <span className="px-2 py-0.5 mc-slot text-[#55ff55] text-[10px] font-mono font-semibold">
                          {mod.categories?.[0]?.toUpperCase() || 'MOD'}
                        </span>
                        <span className="px-2 py-0.5 bg-black/70 text-slate-200 text-xs font-mono border border-obsidian-750">
                          {selectedVersion?.version_number || mod.latest_version || 'Release'}
                        </span>
                      </div>
                      <p className="text-sm font-mono text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span>
                          By <strong className="text-white">{mod.author}</strong>
                        </span>
                        <span aria-hidden="true">|</span>
                        <span className="text-[#55ff55] font-mono flex items-center gap-1.5">
                          <McSwordIcon className="w-3.5 h-3.5" />
                          {(() => {
                            const rType = mod.project_type || projectData?.project_type || contentType || 'mod';
                            if (rType === 'shader') return `Shaderpack · MC ${activeVersion}`;
                            if (rType === 'resourcepack') return `Resource Pack · MC ${activeVersion}`;
                            if (rType === 'modpack') return `Modpack (.mrpack) · ${activeLoader.toUpperCase()} ${activeVersion}`;
                            return `Target: ${activeLoader.toUpperCase()} ${activeVersion}`;
                          })()}
                        </span>
                      </p>
                    </div>
                  </div>

                  {/* Right: Actions */}
                  <div className="flex items-center gap-2.5 shrink-0">
                    {isInstalled ? (
                      <button
                        type="button"
                        disabled
                        className="mc-btn px-5 py-2.5 text-xs flex items-center space-x-2 cursor-default"
                      >
                        <McCheckIcon className="w-4 h-4" />
                        <span>Installed in Instance</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onInstall(mod, selectedVersion || undefined)}
                        className="mc-btn-green px-6 py-2.5 text-xs flex items-center space-x-2"
                      >
                        <McPlusIcon className="w-4 h-4" />
                        <span>
                          {(() => {
                            const rType = mod.project_type || projectData?.project_type || contentType || 'mod';
                            if (rType === 'modpack') return 'Preview & Import .mrpack';
                            if (selectedVersion) return `Install ${selectedVersion.version_number}`;
                            if (rType === 'shader') return 'Install Shaderpack';
                            if (rType === 'resourcepack') return 'Install Resource Pack';
                            return `Install for ${activeLoader.toUpperCase()}`;
                          })()}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {fetchError && (
                <div className="mx-6 mt-4 p-3 mc-slot border-red-900/50 flex items-center justify-between gap-3 text-xs text-[#ff7b7b]">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span className="font-mono">{fetchError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={loadDetails}
                    className="mc-btn-danger inline-flex items-center gap-1.5 px-3 py-1 text-xs"
                  >
                    <McRefreshIcon className="w-3.5 h-3.5" />
                    <span>Retry</span>
                  </button>
                </div>
              )}

              {/* Main Multi-Pane Content Grid inside recessed Minecraft well */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 p-4 sm:p-5 m-4 mc-well">
                {/* Left Column: Technical Metadata & Quick Inspector */}
                <div className="lg:col-span-4 space-y-4">
                  {/* Engine Metrics HUD Card */}
                  <div className="mc-slot p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-white">Modrinth Telemetry</span>
                      <span className="text-[10px] text-[#55ff55] px-2 py-0.5 bg-black/60 border border-[#3d7a31] font-mono">
                        LIVE API
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="bg-black/50 p-2.5 border border-obsidian-800">
                        <span className="text-xs font-mono text-slate-400 block">Downloads</span>
                        <span className="text-base font-bold text-white tabular-nums">
                          {formatNumber(mod.downloads)}
                        </span>
                      </div>
                      <div className="bg-black/50 p-2.5 border border-obsidian-800">
                        <span className="text-xs font-mono text-slate-400 block">Followers</span>
                        <span className="text-base font-bold text-[#55ff55] tabular-nums">
                          {formatNumber(mod.follows)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Supported Versions Matrix */}
                  <div className="mc-slot p-4 space-y-2.5">
                    <h3 className="text-xs font-bold text-white">Supported Versions</h3>
                    <div className="flex flex-wrap gap-1.5">
                      {(mod.versions || [activeVersion]).slice(0, 10).map((ver) => {
                        const isTarget = ver === activeVersion;
                        return (
                          <span
                            key={ver}
                            className={`px-2 py-0.5 text-xs font-mono ${
                              isTarget
                                ? 'bg-[#193b14] text-[#55ff55] border border-[#3d7a31] font-bold'
                                : 'bg-black/60 text-slate-300 border border-obsidian-750'
                            }`}
                          >
                            {ver}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  {/* External Resource Links */}
                  <div className="mc-slot p-4 space-y-2 text-xs">
                    <h3 className="text-xs font-bold text-white mb-1">Resources</h3>
                    <div className="space-y-2">
                      {safeSourceUrl && (
                        <a
                          href={safeSourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mc-btn flex items-center justify-between p-2 text-xs"
                        >
                          <span className="flex items-center space-x-2">
                            <FileCode className="w-3.5 h-3.5" />
                            <span>Source Repo</span>
                          </span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      {safeDiscordUrl && (
                        <a
                          href={safeDiscordUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mc-btn flex items-center justify-between p-2 text-xs"
                        >
                          <span className="flex items-center space-x-2">
                            <Share2 className="w-3.5 h-3.5" />
                            <span>Discord Community</span>
                          </span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <a
                        href={modrinthUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mc-btn flex items-center justify-between p-2 text-xs"
                      >
                        <span className="flex items-center space-x-2">
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Modrinth Project</span>
                        </span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                </div>

                {/* Right Column: Main Documentation, Gallery & Versions */}
                <div className="lg:col-span-8 space-y-4">
                  {/* Tab Bar */}
                  <div
                    role="tablist"
                    aria-label="Mod details tabs"
                    className="flex flex-wrap items-center gap-2"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === 'overview'}
                      onClick={() => setActiveTab('overview')}
                      className={`px-4 py-1.5 text-xs ${
                        activeTab === 'overview' ? 'mc-btn-green' : 'mc-btn'
                      }`}
                    >
                      Overview
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === 'versions'}
                      onClick={() => setActiveTab('versions')}
                      className={`px-4 py-1.5 text-xs tabular-nums ${
                        activeTab === 'versions' ? 'mc-btn-green' : 'mc-btn'
                      }`}
                    >
                      Releases ({versions.length})
                    </button>
                    {mod.gallery && mod.gallery.length > 0 && (
                      <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'gallery'}
                        onClick={() => setActiveTab('gallery')}
                        className={`px-4 py-1.5 text-xs tabular-nums ${
                          activeTab === 'gallery' ? 'mc-btn-green' : 'mc-btn'
                        }`}
                      >
                        Gallery ({mod.gallery.length})
                      </button>
                    )}
                  </div>

                  {/* Tab: Overview */}
                  {activeTab === 'overview' && (
                    <div className="space-y-4">
                      {/* About Section */}
                      <div className="mc-slot p-5 space-y-3">
                        <h2 className="text-sm font-bold text-white">About This Mod</h2>
                        <div
                          className="mod-markdown-body text-sm font-mono text-slate-300 leading-relaxed overflow-x-hidden max-h-[460px] overflow-y-auto pr-2"
                          dangerouslySetInnerHTML={{ __html: renderedMarkdown }}
                          onClick={(e) => {
                            const target = e.target as HTMLElement;
                            const anchor = target.closest('a');
                            if (anchor) {
                              e.preventDefault();
                              const href = anchor.getAttribute('href') || '';
                              if (isSafeHttpUrl(href)) {
                                if (window.api?.system?.openExternal) {
                                  window.api.system.openExternal(anchor.href);
                                } else {
                                  window.open(anchor.href, '_blank', 'noopener,noreferrer');
                                }
                              }
                            }
                          }}
                        />
                      </div>

                      {/* Real Metadata Strip */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="mc-slot p-3.5 space-y-1">
                          <Scale className="w-4 h-4 text-[#55ff55]" aria-hidden="true" />
                          <h4 className="text-xs font-bold text-white">License</h4>
                          <p className="text-xs text-slate-300 font-mono truncate">{licenseName}</p>
                        </div>
                        <div className="mc-slot p-3.5 space-y-1">
                          <McSwordIcon className="w-4 h-4" aria-hidden="true" />
                          <h4 className="text-xs font-bold text-white">File Integrity</h4>
                          <p className="text-xs font-mono text-slate-300">
                            Checked against official hashes on download.
                          </p>
                        </div>
                        <div className="mc-slot p-3.5 space-y-1">
                          <McAnvilIcon className="w-4 h-4" aria-hidden="true" />
                          <h4 className="text-xs font-bold text-white">Required Mods</h4>
                          <p className="text-xs text-slate-300 font-mono">
                            {isLoadingVersions
                              ? 'Checking...'
                              : requiredDepsCount !== undefined
                              ? requiredDepsCount === 0
                                ? 'No extra mods needed'
                                : `Needs ${requiredDepsCount} other mod${requiredDepsCount === 1 ? '' : 's'} (auto-installed)`
                              : 'Installed automatically if needed'}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Tab: Release Versions */}
                  {activeTab === 'versions' && (
                    <div className="mc-slot p-4 space-y-2">
                      <h3 className="text-xs font-bold text-white mb-2">Available Releases</h3>
                      {isLoadingVersions ? (
                        <div className="p-8 text-center text-slate-400 font-mono text-sm">
                          Loading compatible versions from Modrinth API...
                        </div>
                      ) : versions.length === 0 ? (
                        <div className="p-8 text-center text-slate-400 font-mono text-sm">
                          No matching versions found for {activeLoader.toUpperCase()} {activeVersion}.
                        </div>
                      ) : (
                        <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                          {versions.map((ver) => {
                            const isSelected = selectedVersion?.id === ver.id;
                            return (
                              <div
                                key={ver.id}
                                role="button"
                                tabIndex={0}
                                onClick={() => setSelectedVersion(ver)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    setSelectedVersion(ver);
                                  }
                                }}
                                className={`p-3 cursor-pointer flex items-center justify-between gap-3 text-xs bg-black/50 border ${
                                  isSelected
                                    ? 'border-[#55ff55] text-white'
                                    : 'border-obsidian-800 text-slate-300 hover:border-obsidian-700'
                                }`}
                              >
                                <div className="space-y-0.5 min-w-0">
                                  <div className="flex items-center space-x-2">
                                    <span className="font-bold truncate">
                                      {ver.name || ver.version_number}
                                    </span>
                                    <span className="px-1.5 py-0.5 text-[10px] font-mono bg-[#193b14] text-[#55ff55] border border-[#3d7a31]">
                                      {ver.version_type?.toUpperCase()}
                                    </span>
                                  </div>
                                  <p className="text-xs text-slate-400 font-mono truncate">
                                    MC {ver.game_versions?.join(', ')} · {ver.loaders?.join(', ')}
                                  </p>
                                </div>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onInstall(mod, ver);
                                  }}
                                  className="mc-btn-green px-3 py-1.5 text-xs shrink-0"
                                >
                                  Install
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Tab: Gallery */}
                  {activeTab === 'gallery' && mod.gallery && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mc-slot p-4">
                      {mod.gallery.map((imgUrl, i) => (
                        <div
                          key={i}
                          className="overflow-hidden border-2 border-black aspect-video bg-black"
                        >
                          <img
                            src={imgUrl}
                            alt={`${mod.title} preview ${i + 1}`}
                            loading="lazy"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
