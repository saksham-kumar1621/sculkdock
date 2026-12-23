import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Bookmark,
  Check,
  Download,
  ExternalLink,
  FolderUp,
  RefreshCw,
  RotateCw,
  Search,
  Sparkles,
  Trash2,
  UserSearch,
} from 'lucide-react';
import {
  SkinViewer,
  WalkingAnimation,
  RunningAnimation,
  IdleAnimation,
} from 'skinview3d';
import {
  MinecraftInstance,
  SkinCategory,
  SkinEntry,
  SkinModelVariant,
} from '../types';
import { CURATED_SKIN_CATALOG, SKIN_CATEGORIES } from '../utils/skinCatalog';
import { McSkinIcon } from './McIcons';

interface SkinLibraryViewProps {
  activeInstance: MinecraftInstance | null;
  onToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
  onOpenInstanceModal: () => void;
}

const SAVED_SKINS_KEY = 'sculkdock-saved-skins-v1';

/** Render a crisp 48x48 pixel head icon (cropping the 8x8 face + hat layer from raw 64x64 sheets) */
const SkinHeadBadge: React.FC<{
  dataUrl?: string;
  fallbackUrl: string;
  alt: string;
  cropRawHead?: boolean;
}> = ({ dataUrl, fallbackUrl, alt, cropRawHead = false }) => {
  const src = dataUrl || fallbackUrl;
  const [croppedUrl, setCroppedUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!cropRawHead || !src) {
      setCroppedUrl(null);
      return;
    }
    let cancelled = false;
    const img = new Image();
    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      if (cancelled) return;
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 48;
        canvas.height = 48;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, 8, 8, 8, 8, 0, 0, 48, 48);
        if (img.height >= 64) {
          ctx.drawImage(img, 40, 8, 8, 8, 0, 0, 48, 48);
        }
        setCroppedUrl(canvas.toDataURL('image/png'));
      } catch {
        setCroppedUrl(null);
      }
    };
    img.src = src;
    return () => {
      cancelled = true;
    };
  }, [src, cropRawHead]);

  return (
    <div className="w-12 h-12 mc-well p-1 flex items-center justify-center shrink-0 overflow-hidden bg-black/70">
      <img
        src={croppedUrl || src}
        alt={alt}
        loading="lazy"
        className="w-full h-full object-contain"
        style={{ imageRendering: 'pixelated' }}
      />
    </div>
  );
};

export const SkinLibraryView: React.FC<SkinLibraryViewProps> = ({
  activeInstance,
  onToast,
  onOpenInstanceModal,
}) => {
  const [category, setCategory] = useState<SkinCategory>('all');
  const [searchFilter, setSearchFilter] = useState('');
  const [usernameQuery, setUsernameQuery] = useState('');
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [communitySkins, setCommunitySkins] = useState<SkinEntry[]>([]);
  const [communityPage, setCommunityPage] = useState(1);
  const [isLoadingCommunity, setIsLoadingCommunity] = useState(false);

  const [savedSkins, setSavedSkins] = useState<SkinEntry[]>(() => {
    try {
      const raw = window.localStorage.getItem(SAVED_SKINS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [selectedSkin, setSelectedSkin] = useState<SkinEntry>(CURATED_SKIN_CATALOG[0]);
  const [selectedVariant, setSelectedVariant] = useState<SkinModelVariant>(
    CURATED_SKIN_CATALOG[0].variant
  );
  const [activeDataUrl, setActiveDataUrl] = useState<string | null>(null);
  const [isLoadingTexture, setIsLoadingTexture] = useState(false);
  const [textureCache, setTextureCache] = useState<Record<string, string>>({});

  const [animMode, setAnimMode] = useState<'walk' | 'run' | 'idle'>('walk');
  const [autoRotate, setAutoRotate] = useState(true);
  const [webglFailed, setWebglFailed] = useState(false);

  const [appliedStatus, setAppliedStatus] = useState<{ installed: boolean; active: boolean }>({
    installed: false,
    active: false,
  });
  const [isApplying, setIsApplying] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewerRef = useRef<SkinViewer | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Persist user saved/bookmarked skins
  useEffect(() => {
    try {
      window.localStorage.setItem(SAVED_SKINS_KEY, JSON.stringify(savedSkins));
    } catch {
      // ignore quota failures
    }
  }, [savedSkins]);

  // Refresh applied resource pack status whenever activeInstance changes
  useEffect(() => {
    if (!activeInstance?.rootPath) {
      setAppliedStatus({ installed: false, active: false });
      return;
    }
    window.api.skins
      .getAppliedStatus(activeInstance.rootPath)
      .then(setAppliedStatus)
      .catch(() => setAppliedStatus({ installed: false, active: false }));
  }, [activeInstance?.rootPath]);

  // Resolve selected skin texture cleanly into a CSP/WebGL-safe data URL
  useEffect(() => {
    let cancelled = false;
    setSelectedVariant(selectedSkin.variant);

    const existing =
      selectedSkin.textureUrl.startsWith('data:image/png;base64,')
        ? selectedSkin.textureUrl
        : textureCache[selectedSkin.id];

    if (existing) {
      setActiveDataUrl(existing);
      return;
    }

    setIsLoadingTexture(true);
    window.api.skins
      .fetchTexture(selectedSkin.textureUrl)
      .then((dataUrl) => {
        if (cancelled) return;
        setActiveDataUrl(dataUrl);
        setTextureCache((prev) => {
          const entries = Object.entries({ ...prev, [selectedSkin.id]: dataUrl });
          // Keep at most 8 base64 skin textures in memory
          const trimmed = entries.slice(-8);
          return Object.fromEntries(trimmed);
        });
      })
      .catch((err) => {
        if (cancelled) return;
        console.warn('Skin fetch fallback:', err);
        setActiveDataUrl(selectedSkin.textureUrl);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingTexture(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedSkin]);

  // Initialize Three.js SkinViewer cleanly inside canvas
  useEffect(() => {
    if (!canvasRef.current || webglFailed) return;

    let viewer: SkinViewer | null = null;
    try {
      const isLowRam = document.documentElement.getAttribute('data-low-ram') === 'true';
      viewer = new SkinViewer({
        canvas: canvasRef.current,
        width: 280,
        height: 330,
        pixelRatio: isLowRam ? 1 : Math.min(window.devicePixelRatio || 1, 1.25),
      });
      viewer.fov = 42;
      viewer.zoom = 0.88;
      viewer.autoRotate = !isLowRam && autoRotate;
      viewer.autoRotateSpeed = 0.7;
      viewer.animation = isLowRam ? new IdleAnimation() : new WalkingAnimation();
      viewerRef.current = viewer;

      const onVisibilityChange = () => {
        if (viewer) {
          viewer.renderPaused = document.hidden;
        }
      };
      document.addEventListener('visibilitychange', onVisibilityChange);
      viewer.renderPaused = document.hidden;

      return () => {
        document.removeEventListener('visibilitychange', onVisibilityChange);
        if (viewer) {
          viewer.dispose();
          viewerRef.current = null;
        }
      };
    } catch (err) {
      console.warn('WebGL 3D skin viewer unavailable, showing crisp 2D fallback:', err);
      setWebglFailed(true);
    }

    return () => {
      if (viewer) {
        viewer.dispose();
        viewerRef.current = null;
      }
    };
  }, [webglFailed]);

  // Update active texture + Classic/Slim model inside SkinViewer
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || !activeDataUrl || webglFailed) return;
    viewer
      .loadSkin(activeDataUrl, {
        model: selectedVariant === 'slim' ? 'slim' : 'default',
      })
      .catch((err) => {
        console.warn('3D loadSkin failed:', err);
      });
  }, [activeDataUrl, selectedVariant, webglFailed]);

  // Sync animation & auto-rotate state
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || webglFailed) return;
    viewer.autoRotate = autoRotate;
    if (animMode === 'walk') {
      viewer.animation = new WalkingAnimation();
    } else if (animMode === 'run') {
      viewer.animation = new RunningAnimation();
    } else {
      viewer.animation = new IdleAnimation();
    }
  }, [animMode, autoRotate, webglFailed]);

  const loadMineSkinPage = async (pageNum: number) => {
    setIsLoadingCommunity(true);
    try {
      const list = await window.api.skins.getCommunity(pageNum);
      setCommunitySkins(list);
      setCommunityPage(pageNum);
      if (list.length === 0) {
        onToast('info', 'No Community Skins', 'MineSkin returned an empty page right now.');
      }
    } catch (err: any) {
      onToast('error', 'MineSkin Load Failed', err?.message || 'Could not reach api.mineskin.org.');
    } finally {
      setIsLoadingCommunity(false);
    }
  };

  // Lazy load MineSkin live feed automatically when selecting Community tab first time
  useEffect(() => {
    if (category === 'community' && communitySkins.length === 0 && !isLoadingCommunity) {
      loadMineSkinPage(1);
    }
  }, [category]);

  const handleUsernameLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = usernameQuery.trim();
    if (!trimmed) return;

    setIsLookingUp(true);
    setLookupError(null);
    try {
      const payload = await window.api.skins.lookupUsername(trimmed);
      const fetchedEntry: SkinEntry = {
        id: payload.id,
        name: `${payload.name}'s Skin`,
        author: payload.name,
        category: 'custom',
        variant: payload.variant,
        lookupUsername: payload.name,
        textureUrl: payload.dataUrl,
        tags: ['player', 'mojang', payload.name.toLowerCase()],
        source: 'mojang',
      };

      setTextureCache((prev) => ({ ...prev, [fetchedEntry.id]: payload.dataUrl }));
      setSavedSkins((prev) => [
        fetchedEntry,
        ...prev.filter((item) => item.id !== fetchedEntry.id),
      ]);
      setSelectedSkin(fetchedEntry);
      setSelectedVariant(payload.variant);
      setActiveDataUrl(payload.dataUrl);
      onToast('success', 'Player Skin Loaded', `Fetched ${payload.name}'s skin ready in 3D.`);
    } catch (err: any) {
      const msg = err?.message || 'Could not fetch skin for that username.';
      setLookupError(msg);
      onToast('error', 'Username Lookup Failed', msg);
    } finally {
      setIsLookingUp(false);
    }
  };

  const handleImportLocal = async () => {
    try {
      const imported = await window.api.skins.importLocal();
      if (imported) {
        const entry: SkinEntry = {
          id: imported.id,
          name: imported.name,
          author: 'Local File',
          category: 'custom',
          variant: imported.variant,
          textureUrl: imported.dataUrl,
          tags: ['local', 'custom', imported.name.toLowerCase()],
          source: 'local',
        };
        setTextureCache((prev) => ({ ...prev, [entry.id]: imported.dataUrl }));
        setSavedSkins((prev) => [entry, ...prev]);
        setSelectedSkin(entry);
        setActiveDataUrl(imported.dataUrl);
        onToast('success', 'Custom Skin Imported', `Loaded "${imported.name}" in 3D preview.`);
        return;
      }
      // Browser fallback opens native file picker input
      if (!window.api.windowControls.isElectron) {
        fileInputRef.current?.click();
      }
    } catch (err: any) {
      onToast('error', 'Import Failed', err?.message || 'Could not read selected PNG.');
    }
  };

  const handleBrowserFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const baseName = file.name.replace(/\.png$/i, '').replace(/[-_]/g, ' ').trim() || 'Custom Skin';
      const entry: SkinEntry = {
        id: `local-${Date.now()}`,
        name: baseName,
        author: 'Local File',
        category: 'custom',
        variant: 'classic',
        textureUrl: reader.result,
        tags: ['local', 'custom', baseName.toLowerCase()],
        source: 'local',
      };
      setTextureCache((prev) => ({ ...prev, [entry.id]: reader.result as string }));
      setSavedSkins((prev) => [entry, ...prev]);
      setSelectedSkin(entry);
      setActiveDataUrl(reader.result);
      onToast('success', 'Skin Loaded', `Imported "${baseName}" cleanly.`);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSavePng = async () => {
    const tex = activeDataUrl || selectedSkin.textureUrl;
    try {
      const resolvedData = await window.api.skins.fetchTexture(tex);
      const savedPath = await window.api.skins.savePng(resolvedData, selectedSkin.name);
      if (savedPath) {
        onToast('success', 'PNG Saved', `Exported "${selectedSkin.name}.png".`);
      }
    } catch (err: any) {
      onToast('error', 'Export Failed', err?.message || 'Could not export skin texture.');
    }
  };

  const handleApplyToInstance = async () => {
    if (!activeInstance?.rootPath) {
      onOpenInstanceModal();
      return;
    }
    setIsApplying(true);
    try {
      const tex = await window.api.skins.fetchTexture(activeDataUrl || selectedSkin.textureUrl);
      const res = await window.api.skins.applyResourcePack(
        activeInstance.rootPath,
        tex,
        selectedSkin.name,
        selectedVariant
      );
      setAppliedStatus({ installed: true, active: true });
      onToast('success', 'Skin Applied to Instance', res.message);
    } catch (err: any) {
      onToast('error', 'Apply Failed', err?.message || 'Could not generate Skin Resource Pack.');
    } finally {
      setIsApplying(false);
    }
  };

  const handleRemoveAppliedPack = async () => {
    if (!activeInstance?.rootPath) return;
    setIsApplying(true);
    try {
      await window.api.skins.removeAppliedPack(activeInstance.rootPath);
      setAppliedStatus({ installed: false, active: false });
      onToast('info', 'Skin Pack Removed', 'Restored default Minecraft player textures.');
    } catch (err: any) {
      onToast('error', 'Remove Failed', err?.message || 'Could not remove skin resource pack.');
    } finally {
      setIsApplying(false);
    }
  };

  const isBookmarked = savedSkins.some((s) => s.id === selectedSkin.id);

  const toggleBookmark = (skin: SkinEntry) => {
    const exists = savedSkins.some((s) => s.id === skin.id);
    if (exists) {
      setSavedSkins((prev) => prev.filter((s) => s.id !== skin.id));
      onToast('info', 'Removed from Saved', `${skin.name} removed from My Saved.`);
    } else {
      setSavedSkins((prev) => [skin, ...prev]);
      onToast('success', 'Saved Skin', `${skin.name} added to My Saved.`);
    }
  };

  const visibleSkins = useMemo(() => {
    let pool: SkinEntry[] = [];
    if (category === 'community') {
      pool = communitySkins;
    } else if (category === 'custom') {
      pool = savedSkins;
    } else if (category === 'all') {
      const map = new Map<string, SkinEntry>();
      for (const s of [...savedSkins, ...CURATED_SKIN_CATALOG, ...communitySkins]) {
        if (!map.has(s.id)) map.set(s.id, s);
      }
      pool = Array.from(map.values());
    } else {
      pool = CURATED_SKIN_CATALOG.filter((s) => s.category === category);
    }

    const q = searchFilter.trim().toLowerCase();
    if (!q) return pool;
    return pool.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.author.toLowerCase().includes(q) ||
        s.tags.some((t) => t.includes(q))
    );
  }, [category, communitySkins, savedSkins, searchFilter]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto select-none">
      {/* Hidden browser file fallback */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png"
        className="hidden"
        onChange={handleBrowserFileSelected}
      />

      {/* Hero & Free Username / Import Controls */}
      <section className="mc-panel p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-[#193b14] text-[#55ff55] border border-[#3d7a31] font-bold">
                <McSkinIcon className="w-3.5 h-3.5" />
                <span>100% Free 3D Skin Studio</span>
              </span>
              {appliedStatus.active && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#121614] text-[#55ffff] border border-[#55ffff]/40">
                  <Check className="w-3 h-3" />
                  <span>Active Pack in {activeInstance?.name || 'Instance'}</span>
                </span>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-bold mc-panel-text tracking-tight">
              Browse Skins, Preview in 3D &amp; Equip Instantly
            </h2>
            <p className="text-xs sm:text-sm font-mono mc-panel-muted">
              Explore curated collections, live MineSkin community uploads, or fetch any Java player&apos;s skin by username. Applies cleanly offline via Resource Pack without touching launcher accounts.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleImportLocal}
              className="mc-btn px-3.5 py-2 text-xs flex items-center gap-1.5"
            >
              <FolderUp className="w-3.5 h-3.5 text-[#ffffa0]" />
              <span>Import .PNG</span>
            </button>
            <button
              type="button"
              onClick={() => loadMineSkinPage(communityPage)}
              disabled={isLoadingCommunity}
              className="mc-btn px-3.5 py-2 text-xs flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#55ff55] ${isLoadingCommunity ? 'animate-spin' : ''}`} />
              <span>Sync MineSkin Feed</span>
            </button>
          </div>
        </div>

        {/* Lookup Bar + Local Filter */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <form onSubmit={handleUsernameLookup} className="lg:col-span-7 flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <UserSearch className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={usernameQuery}
                onChange={(e) => setUsernameQuery(e.target.value)}
                placeholder="Enter any Java username (e.g. Dream, Technoblade, MHF_Enderman)..."
                aria-label="Lookup Minecraft skin by username"
                maxLength={16}
                className="w-full mc-slot pl-9 pr-3 py-2 text-xs sm:text-sm font-mono text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#55ff55]"
              />
            </div>
            <button
              type="submit"
              disabled={isLookingUp || !usernameQuery.trim()}
              className="mc-btn-green px-4 py-2 text-xs font-bold shrink-0 disabled:opacity-50"
            >
              {isLookingUp ? 'Fetching...' : 'Fetch Player'}
            </button>
          </form>

          <div className="lg:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Filter library by tag, title, or author..."
              aria-label="Filter skin library"
              className="w-full mc-slot pl-9 pr-3 py-2 text-xs sm:text-sm font-mono text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#55ff55]"
            />
          </div>
        </div>

        {lookupError && (
          <div className="mc-well border border-red-500/40 px-3 py-2 text-xs font-mono text-red-300">
            {lookupError}
          </div>
        )}
      </section>

      {/* Main Split: Left 3D Preview Stage + Right Categorized Catalog */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Interactive 3D Stage */}
        <section className="lg:col-span-5 mc-panel p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <span className="inline-block px-2 py-0.5 mb-1 bg-[#193b14] text-[#55ff55] border border-[#3d7a31] text-[10px] font-mono uppercase tracking-wider font-bold">
                3D Model Stage · {selectedVariant === 'slim' ? 'Slim (Alex 3px)' : 'Classic (Steve 4px)'}
              </span>
              <h3 className="text-base sm:text-lg font-bold mc-panel-text truncate">
                {selectedSkin.name}
              </h3>
              <p className="text-xs font-mono mc-panel-muted truncate">
                by {selectedSkin.author} · {selectedSkin.source.toUpperCase()}
              </p>
            </div>
            <button
              type="button"
              onClick={() => toggleBookmark(selectedSkin)}
              className={`mc-btn px-2.5 py-1.5 text-xs flex items-center gap-1 shrink-0 ${
                isBookmarked ? 'text-[#ffffa0]' : ''
              }`}
              title={isBookmarked ? 'Remove from My Saved' : 'Bookmark to My Saved'}
            >
              <Bookmark className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-[#ffffa0] text-[#ffffa0]' : ''}`} />
              <span>{isBookmarked ? 'Saved' : 'Save'}</span>
            </button>
          </div>

          {/* 3D Canvas Viewport */}
          <div className="mc-well p-3 flex flex-col items-center justify-center relative min-h-[346px]">
            {isLoadingTexture && (
              <div className="absolute top-3 right-3 px-2 py-0.5 bg-black/75 border border-black text-[10px] font-mono text-[#55ff55]">
                Loading Texture...
              </div>
            )}
            {!webglFailed ? (
              <canvas
                ref={canvasRef}
                data-testid="skin-3d-canvas"
                className="cursor-grab active:cursor-grabbing max-w-full"
              />
            ) : (
              <div className="flex flex-col items-center gap-3 py-8 text-center">
                <img
                  src={activeDataUrl || selectedSkin.textureUrl}
                  alt={selectedSkin.name}
                  className="w-36 h-36 object-contain border-2 border-black bg-black/60 p-2"
                  style={{ imageRendering: 'pixelated' }}
                />
                <p className="text-xs font-mono text-slate-300 max-w-xs">
                  2D Pixel Preview active (WebGL unavailable in this graphics context).
                </p>
              </div>
            )}
            <span className="text-[10px] font-mono text-slate-400 mt-1">
              Drag model to rotate 360° · Scroll to zoom
            </span>
          </div>

          {/* Model Variant + Animation Controls */}
          <div className="mc-well p-3 space-y-2.5 text-xs font-mono">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-slate-300">Arm Model:</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedVariant('classic')}
                  className={`px-2.5 py-1 text-[11px] ${
                    selectedVariant === 'classic' ? 'mc-btn-green' : 'mc-btn'
                  }`}
                >
                  Classic (Steve)
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedVariant('slim')}
                  className={`px-2.5 py-1 text-[11px] ${
                    selectedVariant === 'slim' ? 'mc-btn-green' : 'mc-btn'
                  }`}
                >
                  Slim (Alex)
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-slate-300">Pose:</span>
              <div className="flex items-center gap-1.5">
                {(['walk', 'run', 'idle'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setAnimMode(mode)}
                    className={`px-2.5 py-1 text-[11px] capitalize ${
                      animMode === mode ? 'mc-btn-green' : 'mc-btn'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setAutoRotate((v) => !v)}
                  className={`px-2 py-1 text-[11px] flex items-center gap-1 ${
                    autoRotate ? 'mc-btn-green' : 'mc-btn'
                  }`}
                  title="Toggle turntable spin"
                >
                  <RotateCw className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>

          {/* Primary Equip & Export Actions */}
          <div className="space-y-2">
            <button
              type="button"
              onClick={handleApplyToInstance}
              disabled={isApplying}
              data-testid="apply-skin-pack-btn"
              className="mc-btn-green w-full py-2.5 px-4 text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>
                {isApplying
                  ? 'Packaging Skin Resource Pack...'
                  : activeInstance
                    ? `Apply Offline Skin Pack -> ${activeInstance.name}`
                    : 'Bind Instance to Apply Skin Pack'}
              </span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleSavePng}
                className="mc-btn py-2 px-3 text-xs flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-[#55ff55]" />
                <span>Save .PNG</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  window.api.system.openExternal(
                    'https://www.minecraft.net/en-us/msaprofile/mygames/editprofile'
                  )
                }
                className="mc-btn py-2 px-3 text-xs flex items-center justify-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#55ffff]" />
                <span>Official Profile</span>
              </button>
            </div>

            {appliedStatus.installed && (
              <button
                type="button"
                onClick={handleRemoveAppliedPack}
                disabled={isApplying}
                className="mc-btn w-full py-1.5 px-3 text-[11px] text-red-300 flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove Active Skin Pack (Restore Default Steve/Alex)</span>
              </button>
            )}
          </div>
        </section>

        {/* Right: Categorized Skin Libraries Grid */}
        <section className="lg:col-span-7 mc-panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-bold mc-panel-text">
              Skin Collections ({visibleSkins.length})
            </h3>
            {category === 'community' && (
              <div className="flex items-center gap-1.5 text-xs font-mono">
                <button
                  type="button"
                  disabled={communityPage <= 1 || isLoadingCommunity}
                  onClick={() => loadMineSkinPage(communityPage - 1)}
                  className="mc-btn px-2.5 py-1 text-[11px] disabled:opacity-40"
                >
                  &larr; Prev
                </button>
                <span className="px-2 py-0.5 bg-[#121614] text-[#55ff55] border border-black">
                  Page {communityPage}
                </span>
                <button
                  type="button"
                  disabled={isLoadingCommunity}
                  onClick={() => loadMineSkinPage(communityPage + 1)}
                  className="mc-btn px-2.5 py-1 text-[11px] disabled:opacity-40"
                >
                  Next &rarr;
                </button>
              </div>
            )}
          </div>

          {/* Category Filter Pills */}
          <div className="flex flex-wrap gap-1.5">
            {SKIN_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`px-2.5 py-1.5 text-[11px] font-mono ${
                  category === cat.id ? 'mc-btn-green' : 'mc-btn'
                }`}
              >
                {cat.label}
                {cat.id === 'custom' && savedSkins.length > 0 ? ` (${savedSkins.length})` : ''}
              </button>
            ))}
          </div>

          {/* Skin Cards Grid */}
          {visibleSkins.length === 0 ? (
            <div className="mc-well p-8 text-center space-y-3">
              <p className="text-xs sm:text-sm font-mono text-slate-300">
                {category === 'custom'
                  ? 'No saved skins yet. Click "Save" on any skin or fetch a player username above.'
                  : category === 'community' && isLoadingCommunity
                    ? 'Loading live community skins from MineSkin...'
                    : 'No skins match your current filter.'}
              </p>
              {category === 'community' && !isLoadingCommunity && (
                <button
                  type="button"
                  onClick={() => loadMineSkinPage(1)}
                  className="mc-btn-green px-4 py-2 text-xs font-bold"
                >
                  Load Live Community Skins
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[610px] overflow-y-auto pr-1">
              {visibleSkins.map((skin) => {
                const isSelected = selectedSkin.id === skin.id;
                const previewSrc =
                  skin.lookupUsername
                    ? `https://mc-heads.net/avatar/${encodeURIComponent(skin.lookupUsername)}/64`
                    : textureCache[skin.id] || skin.textureUrl;
                return (
                  <button
                    key={skin.id}
                    type="button"
                    onClick={() => setSelectedSkin(skin)}
                    data-testid={`skin-card-${skin.id}`}
                    className={`mc-slot p-3 flex items-center gap-3 text-left transition-none ${
                      isSelected ? 'ring-2 ring-[#55ff55] bg-[#142016]' : 'hover:brightness-110'
                    }`}
                  >
                    <SkinHeadBadge
                      dataUrl={skin.lookupUsername ? undefined : textureCache[skin.id]}
                      fallbackUrl={previewSrc}
                      alt={skin.name}
                      cropRawHead={!skin.lookupUsername}
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <p className="text-xs font-bold text-white truncate">{skin.name}</p>
                        {isSelected && (
                          <span className="text-[9px] font-mono px-1.5 py-0.5 bg-[#193b14] text-[#55ff55] border border-[#3d7a31] shrink-0">
                            ACTIVE 3D
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-mono text-slate-400 truncate">
                        by {skin.author}
                      </p>
                      <div className="flex items-center gap-1.5 text-[10px] font-mono">
                        <span className="px-1.5 py-0.5 bg-black/60 text-[#ffffa0] border border-black">
                          {skin.variant === 'slim' ? 'Alex 3px' : 'Steve 4px'}
                        </span>
                        <span className="px-1.5 py-0.5 bg-black/60 text-slate-300 border border-black uppercase">
                          {skin.source}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
