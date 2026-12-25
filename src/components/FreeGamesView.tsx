import React, { useState, useEffect, useCallback } from 'react';
import { Play, Square, Search, Download, Trash2, RefreshCw, Globe, Server, Sliders, Package, Star, Activity, AlertTriangle } from 'lucide-react';
import { McEmeraldIcon, McFolderIcon, McLanIcon, McAnvilIcon, McCheckIcon } from './McIcons';

interface FreeGamesViewProps {
  onToast: (type: 'success' | 'error' | 'info', title: string, desc?: string) => void;
}

type SubTab = 'games' | 'content' | 'servers' | 'host';

const luantiApi = () => (window.api as any)?.luanti;

export const FreeGamesView: React.FC<FreeGamesViewProps> = ({ onToast }) => {
  const [subTab, setSubTab] = useState<SubTab>('games');
  const [status, setStatus] = useState<any>(null);
  const [latestRelease, setLatestRelease] = useState<any>(null);
  const [installedGames, setInstalledGames] = useState<any[]>([]);
  const [catalog, setCatalog] = useState<any[]>([]);
  const [contentType, setContentType] = useState<'mod' | 'txp'>('mod');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Multiplayer server browser
  const [serverData, setServerData] = useState<{ totalServers: number; totalClients: number; servers: any[] }>({
    totalServers: 0,
    totalClients: 0,
    servers: [],
  });
  const [serverQuery, setServerQuery] = useState('');
  const [joinName, setJoinName] = useState('SculkPlayer');
  const [favorites, setFavorites] = useState<any[]>([]);
  const [pingMap, setPingMap] = useState<Record<string, string>>({});
  const [gameUpdates, setGameUpdates] = useState<any[]>([]);
  const [diagnosis, setDiagnosis] = useState<any>(null);

  // Local Luanti server hosting
  const [worlds, setWorlds] = useState<any[]>([]);
  const [hostGameId, setHostGameId] = useState('');
  const [hostWorldName, setHostWorldName] = useState('sculk-free-world');
  const [hostPort, setHostPort] = useState(30000);
  const [serverState, setServerState] = useState<any>({ status: 'idle', logs: [] });

  const hasApi = Boolean(luantiApi());

  const refreshStatus = useCallback(async () => {
    const api = luantiApi();
    if (!api) return;
    try {
      const [st, games, w, srvSt, favs, diag] = await Promise.all([
        api.getStatus(),
        api.listInstalledGames(),
        api.listWorlds(),
        api.getServerState(),
        api.listFavorites?.().catch(() => []) ?? Promise.resolve([]),
        api.getCrashDiagnosis?.().catch(() => null) ?? Promise.resolve(null),
      ]);
      setStatus(st);
      setInstalledGames(games || []);
      setWorlds(w || []);
      setServerState(srvSt || { status: 'idle', logs: [] });
      setFavorites(Array.isArray(favs) ? favs : []);
      setDiagnosis(diag);
      if ((games || []).length > 0 && !hostGameId) {
        setHostGameId(games[0].id);
      }
      if ((games || []).length > 0 && api.checkGameUpdates) {
        api.checkGameUpdates().then((upd: any[]) => setGameUpdates(Array.isArray(upd) ? upd : [])).catch(() => {});
      }
    } catch (err: any) {
      onToast('error', 'Luanti Status Error', err?.message || 'Could not inspect Luanti directory.');
    }
  }, [hostGameId, onToast]);

  const loadContent = useCallback(
    async (type: 'game' | 'mod' | 'txp', q = '') => {
      const api = luantiApi();
      if (!api) return;
      setIsLoading(true);
      try {
        const items = await api.searchContent(type, q, 24);
        setCatalog(Array.isArray(items) ? items : []);
      } catch (err: any) {
        onToast('error', 'ContentDB Error', err?.message || 'Could not reach content.luanti.org.');
      } finally {
        setIsLoading(false);
      }
    },
    [onToast]
  );

  const loadServers = useCallback(
    async (q = '') => {
      const api = luantiApi();
      if (!api) return;
      setIsLoading(true);
      try {
        const res = await api.listServers(q);
        if (res) setServerData(res);
      } catch (err: any) {
        onToast('error', 'Server List Error', err?.message || 'Could not reach servers.luanti.org.');
      } finally {
        setIsLoading(false);
      }
    },
    [onToast]
  );

  useEffect(() => {
    if (!hasApi) return;
    refreshStatus();
    loadContent('game');
    luantiApi()
      .checkLatestRelease()
      .then((rel: any) => setLatestRelease(rel))
      .catch(() => {});
    const unsub = luantiApi().onServerStateChange?.((next: any) => setServerState(next));
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, [hasApi, refreshStatus, loadContent]);

  const handleInstallEngine = async (repair = false) => {
    const api = luantiApi();
    if (!api) return;
    setBusyKey('engine');
    try {
      const st = await api.installEngine(repair);
      setStatus(st);
      onToast(
        'success',
        repair ? 'Luanti Repaired' : 'Luanti Installed',
        `Official Luanti ${st.version || ''} is ready.`
      );
    } catch (err: any) {
      onToast('error', 'Engine Install Failed', err?.message || 'Download or verification failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleUninstallEngine = async () => {
    const api = luantiApi();
    if (!api) return;
    if (!window.confirm('Remove Luanti engine binaries? Your worlds, games, and settings will be preserved.')) {
      return;
    }
    setBusyKey('engine');
    try {
      const st = await api.uninstallEngine();
      setStatus(st);
      onToast('info', 'Luanti Engine Removed', 'Your worlds and installed games were preserved.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleInstallPkg = async (pkg: any, type: 'game' | 'mod' | 'txp') => {
    const api = luantiApi();
    if (!api) return;
    const key = `${type}:${pkg.author}/${pkg.name}`;
    setBusyKey(key);
    try {
      await api.installPackage(type, pkg.author, pkg.name, pkg.title || pkg.name, Number(pkg.release) || 0);
      await refreshStatus();
      onToast(
        'success',
        `${pkg.title || pkg.name} Installed`,
        type === 'game' ? 'Ready to play — no Microsoft account needed!' : 'Added to your Luanti library.'
      );
    } catch (err: any) {
      onToast('error', 'Install Failed', err?.message || 'Could not install ContentDB package.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleInstallAndPlay = async (pkg: any) => {
    const api = luantiApi();
    if (!api) return;
    const key = `game:${pkg.author}/${pkg.name}`;
    setBusyKey(key);
    try {
      await api.installAndPlay(pkg.author, pkg.name, pkg.title || pkg.name, Number(pkg.release) || 0);
      await refreshStatus();
      onToast(
        'success',
        `Launching ${pkg.title || pkg.name}`,
        'Engine & game installed automatically — no Microsoft account needed!'
      );
    } catch (err: any) {
      onToast('error', 'Install & Play Failed', err?.message || 'Could not install or launch game.');
    } finally {
      setBusyKey(null);
    }
  };

  const handlePingServer = async (address: string, port: number) => {
    const key = `${address}:${port}`;
    setPingMap((prev) => ({ ...prev, [key]: '...' }));
    try {
      const res = await luantiApi().pingServer(address, port);
      setPingMap((prev) => ({
        ...prev,
        [key]: res?.reachable ? `${res.latencyMs} ms` : 'No reply',
      }));
    } catch {
      setPingMap((prev) => ({ ...prev, [key]: 'Err' }));
    }
  };

  const handleToggleFavorite = async (srv: any) => {
    const api = luantiApi();
    if (!api) return;
    const port = Number(srv.port) || 30000;
    const exists = favorites.some((f) => f.address === srv.address && Number(f.port) === port);
    try {
      const next = exists
        ? await api.removeFavorite(srv.address, port)
        : await api.addFavorite(srv.name || srv.address, srv.address, port, srv.gameid || '');
      setFavorites(Array.isArray(next) ? next : []);
      onToast('info', exists ? 'Removed Favorite' : 'Saved Favorite', srv.name || srv.address);
    } catch (err: any) {
      onToast('error', 'Favorite Error', err?.message);
    }
  };

  const handlePlayGame = async (gameId: string, title: string) => {
    const api = luantiApi();
    if (!api) return;
    try {
      await api.launchGame({ gameId, worldName: `${gameId}-world` });
      onToast('success', `Starting ${title}`, 'Launching via Luanti open-source engine.');
    } catch (err: any) {
      onToast('error', 'Launch Failed', err?.message || 'Install the Luanti engine first.');
    }
  };

  const handleUninstallGame = async (gameId: string, title: string) => {
    const api = luantiApi();
    if (!api) return;
    if (!window.confirm(`Uninstall ${title}? Worlds are kept separately and stay safe.`)) return;
    try {
      await api.uninstallPackage('game', gameId);
      await refreshStatus();
      onToast('info', `${title} Removed`, 'Worlds were preserved.');
    } catch (err: any) {
      onToast('error', 'Remove Failed', err?.message || 'Could not remove game.');
    }
  };

  if (!hasApi) {
    return (
      <div className="mc-panel p-6 max-w-4xl mx-auto text-center space-y-3">
        <McEmeraldIcon className="w-8 h-8 mx-auto" />
        <h2 className="text-lg font-bold mc-panel-text">Free Games (Luanti Ecosystem)</h2>
        <p className="text-sm font-mono mc-panel-muted">
          Run SculkDock as the desktop Tauri app to install Luanti, browse ContentDB games, and join open-source multiplayer servers.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-7xl mx-auto select-none pb-8">
      {/* Header Banner — Clear Ecosystem Separation */}
      <section className="mc-panel p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
              <span className="px-2 py-0.5 bg-[#193b14] text-[#55ff55] border border-[#3d7a31] font-bold">
                FREE &amp; OPEN-SOURCE
              </span>
              <span className="px-2 py-0.5 bg-black/55 text-[#55ffff] border border-black">
                LUANTI ENGINE {status?.version ? `v${status.version}` : '(Not Installed)'}
              </span>
              <span className="px-2 py-0.5 bg-black/55 text-[#ffffa0] border border-black">
                No Account Required
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold mc-panel-text">
              Free Games — Powered by Luanti
            </h2>
            <p className="text-xs sm:text-sm font-mono mc-panel-muted max-w-3xl">
              Independent open-source voxel games from official ContentDB (Mineclonia, VoxeLibre, Minetest Game &amp; more). Kept completely separate from Minecraft Java Edition.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!status?.installed ? (
              <button
                type="button"
                disabled={busyKey === 'engine'}
                onClick={() => handleInstallEngine(false)}
                className="mc-btn-green px-4 py-2 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                <span>
                  {busyKey === 'engine'
                    ? 'Installing...'
                    : `Install Luanti ${latestRelease?.version || ''}`}
                </span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={busyKey === 'engine'}
                  onClick={() => handleInstallEngine(true)}
                  className="mc-btn px-3 py-2 text-xs flex items-center gap-1.5 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busyKey === 'engine' ? 'animate-spin' : ''}`} />
                  <span>Repair / Update</span>
                </button>
                <button
                  type="button"
                  disabled={busyKey === 'engine'}
                  onClick={handleUninstallEngine}
                  className="mc-btn-danger px-3 py-2 text-xs flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove Engine</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t-2 border-black/30">
          {(
            [
              { id: 'games', label: `Free Games (${installedGames.length} installed)`, icon: McEmeraldIcon },
              { id: 'content', label: 'Mods & Textures', icon: Package },
              { id: 'servers', label: 'Public Servers', icon: Globe },
              { id: 'host', label: 'Host & Settings', icon: Server },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSubTab(t.id);
                  if (t.id === 'games') loadContent('game', searchQuery);
                  if (t.id === 'content') loadContent(contentType, searchQuery);
                  if (t.id === 'servers') loadServers(serverQuery);
                }}
                className={`px-3.5 py-1.5 text-xs flex items-center gap-1.5 ${
                  subTab === t.id ? 'mc-btn-green' : 'mc-btn'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* TAB 1: FREE GAMES */}
      {subTab === 'games' && (
        <div className="space-y-5">
          {installedGames.length > 0 && (
            <section className="mc-panel p-4 space-y-3">
              <h3 className="text-sm font-bold mc-panel-text flex items-center gap-2">
                <McCheckIcon className="w-4 h-4" />
                <span>Installed Games ({installedGames.length})</span>
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {installedGames.map((g) => {
                  const upd = gameUpdates.find((u) => u.id === g.id);
                  return (
                  <div key={g.id} className="mc-slot p-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-bold text-white truncate">{g.title}</p>
                        {upd && (
                          <span className="text-[9px] font-mono px-1.5 py-0.5 bg-[#2b200a] text-[#fde68a] border border-[#f59e0b]/60 shrink-0">
                            UPDATE
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-mono text-slate-400 truncate">by {g.author}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {upd && (
                        <button
                          type="button"
                          onClick={() => handleInstallPkg({ author: upd.author, name: upd.id, title: upd.title, release: upd.latestRelease }, 'game')}
                          className="mc-btn px-2 py-1.5 text-[10px]"
                        >
                          Update
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handlePlayGame(g.id, g.title)}
                        className="mc-btn-green px-3 py-1.5 text-xs flex items-center gap-1"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Play</span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Uninstall ${g.title}`}
                        onClick={() => handleUninstallGame(g.id, g.title)}
                        className="mc-btn-danger p-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
                })}
              </div>
            </section>
          )}

          <section className="mc-panel p-4 space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadContent('game', searchQuery);
              }}
              className="flex flex-wrap gap-2"
            >
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search ContentDB free games (Mineclonia, VoxeLibre, Minetest Game)..."
                  className="w-full mc-well pl-9 pr-3 py-2 text-xs font-mono text-white"
                />
              </div>
              <button type="submit" className="mc-btn-green px-4 py-2 text-xs">
                Search
              </button>
            </form>

            {isLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="h-36 mc-slot shimmer-mask" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {catalog.map((pkg) => {
                  const key = `game:${pkg.author}/${pkg.name}`;
                  const isInstalled = installedGames.some((g) => g.id === pkg.name);
                  return (
                    <div key={`${pkg.author}/${pkg.name}`} className="mc-slot p-4 flex flex-col justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h4 className="text-sm font-bold text-white truncate">{pkg.title || pkg.name}</h4>
                            <p className="text-[11px] font-mono text-slate-400 truncate">
                              by {pkg.author} · {pkg.license || 'Open Source'}
                            </p>
                          </div>
                          {pkg.thumbnail && (
                            <img
                              src={pkg.thumbnail}
                              alt=""
                              loading="lazy"
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).style.display = 'none';
                              }}
                              className="w-12 h-12 object-cover border border-black shrink-0"
                            />
                          )}
                        </div>
                        <p className="text-xs font-mono text-slate-300 line-clamp-2">
                          {pkg.short_description}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-black/40">
                        <span className="text-[10px] font-mono text-[#55ffff]">
                          Singleplayer &amp; Multiplayer
                        </span>
                        {isInstalled ? (
                          <button
                            type="button"
                            onClick={() => handlePlayGame(pkg.name, pkg.title || pkg.name)}
                            className="mc-btn-green px-3 py-1.5 text-xs flex items-center gap-1"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Play</span>
                          </button>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyKey === key}
                              onClick={() => handleInstallPkg(pkg, 'game')}
                              className="mc-btn px-2.5 py-1.5 text-[11px] flex items-center gap-1 disabled:opacity-50"
                            >
                              <Download className="w-3 h-3" />
                              <span>{busyKey === key ? '...' : 'Install'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyKey === key}
                              onClick={() => handleInstallAndPlay(pkg)}
                              className="mc-btn-green px-2.5 py-1.5 text-[11px] flex items-center gap-1 disabled:opacity-50"
                            >
                              <Play className="w-3 h-3 fill-current" />
                              <span>{busyKey === key ? 'Starting...' : 'Install & Play'}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: MODS & TEXTURE PACKS */}
      {subTab === 'content' && (
        <section className="mc-panel p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setContentType('mod');
                  loadContent('mod', searchQuery);
                }}
                className={`px-3 py-1.5 text-xs ${contentType === 'mod' ? 'mc-btn-green' : 'mc-btn'}`}
              >
                Luanti Mods
              </button>
              <button
                type="button"
                onClick={() => {
                  setContentType('txp');
                  loadContent('txp', searchQuery);
                }}
                className={`px-3 py-1.5 text-xs ${contentType === 'txp' ? 'mc-btn-green' : 'mc-btn'}`}
              >
                Texture Packs
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadContent(contentType, searchQuery);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ContentDB..."
                className="mc-well px-3 py-1.5 text-xs font-mono text-white"
              />
              <button type="submit" className="mc-btn-green px-3 py-1.5 text-xs">
                Search
              </button>
            </form>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {catalog.map((pkg) => {
              const key = `${contentType}:${pkg.author}/${pkg.name}`;
              return (
                <div key={key} className="mc-slot p-3.5 flex flex-col justify-between gap-2.5">
                  <div>
                    <h4 className="text-xs font-bold text-white truncate">{pkg.title || pkg.name}</h4>
                    <p className="text-[10px] font-mono text-slate-400">by {pkg.author}</p>
                    <p className="text-xs font-mono text-slate-300 line-clamp-2 mt-1">
                      {pkg.short_description}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyKey === key}
                    onClick={() => handleInstallPkg(pkg, contentType)}
                    className="mc-btn-green px-3 py-1.5 text-xs w-full disabled:opacity-50"
                  >
                    {busyKey === key ? 'Installing...' : `Install ${contentType === 'mod' ? 'Mod' : 'Pack'}`}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 3: PUBLIC MULTIPLAYER SERVERS */}
      {subTab === 'servers' && (
        <section className="mc-panel p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold mc-panel-text flex items-center gap-2">
                <McLanIcon className="w-4 h-4" />
                <span>Live Luanti Servers ({serverData.totalServers} online · {serverData.totalClients} players)</span>
              </h3>
              <p className="text-xs font-mono mc-panel-muted">
                Source: official servers.luanti.org — completely separate from Minecraft servers.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={joinName}
                maxLength={20}
                onChange={(e) => setJoinName(e.target.value)}
                placeholder="Player name"
                className="mc-well px-2.5 py-1.5 text-xs font-mono text-white w-36"
              />
              <input
                type="text"
                value={serverQuery}
                onChange={(e) => setServerQuery(e.target.value)}
                placeholder="Search servers..."
                className="mc-well px-3 py-1.5 text-xs font-mono text-white"
              />
              <button
                type="button"
                onClick={() => loadServers(serverQuery)}
                className="mc-btn-green px-3 py-1.5 text-xs"
              >
                Refresh
              </button>
            </div>
          </div>

          {favorites.length > 0 && (
            <div className="space-y-2 pb-3 border-b border-black/30">
              <div className="text-xs font-bold mc-panel-text flex items-center gap-1.5">
                <Star className="w-3.5 h-3.5 text-[#ffffa0] fill-current" />
                <span>Saved Favorites ({favorites.length})</span>
              </div>
              {favorites.map((fav) => {
                const pkey = `${fav.address}:${fav.port}`;
                return (
                  <div key={pkey} className="mc-slot p-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-white truncate">{fav.name}</span>
                      <span className="ml-2 text-[10px] font-mono text-slate-400">{pkey}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button type="button" onClick={() => handlePingServer(fav.address, Number(fav.port) || 30000)} className="mc-btn px-2 py-1 text-[10px]">
                        {pingMap[pkey] || 'Ping'}
                      </button>
                      <button
                        type="button"
                        onClick={() => luantiApi().launchGame({ serverAddress: fav.address, serverPort: Number(fav.port) || 30000, playerName: joinName.trim() || 'SculkPlayer' })}
                        className="mc-btn-green px-2.5 py-1 text-[10px]"
                      >
                        Join
                      </button>
                      <button type="button" onClick={() => handleToggleFavorite(fav)} className="mc-btn-danger px-2 py-1 text-[10px]">
                        Remove
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
            {serverData.servers.map((srv, idx) => {
              const pkey = `${srv.address}:${srv.port}`;
              const isFav = favorites.some((f) => f.address === srv.address && Number(f.port) === (Number(srv.port) || 30000));
              return (
              <div key={`${pkey}-${idx}`} className="mc-slot p-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-white truncate">{srv.name}</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 bg-black/60 text-[#55ffff] border border-black">
                      {srv.gameid || 'minetest'}
                    </span>
                    <span className="text-[10px] font-mono text-[#55ff55]">
                      {srv.clients ?? 0}/{srv.clients_max ?? 0} players
                    </span>
                    {pingMap[pkey] && (
                      <span className="text-[10px] font-mono text-[#ffffa0]">
                        {pingMap[pkey]}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                    {pkey} · v{srv.version}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    aria-label="Favorite server"
                    onClick={() => handleToggleFavorite(srv)}
                    className={`mc-btn p-1.5 ${isFav ? 'text-[#ffffa0]' : ''}`}
                  >
                    <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePingServer(srv.address, Number(srv.port) || 30000)}
                    className="mc-btn px-2.5 py-1.5 text-xs flex items-center gap-1"
                  >
                    <Activity className="w-3 h-3" />
                    <span>Ping</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await luantiApi().launchGame({
                          serverAddress: srv.address,
                          serverPort: Number(srv.port) || 30000,
                          playerName: joinName.trim() || 'SculkPlayer',
                        });
                        onToast('success', 'Joining Server', `Connecting to ${srv.name}...`);
                      } catch (err: any) {
                        onToast('error', 'Join Failed', err?.message || 'Install Luanti engine first.');
                      }
                    }}
                    className="mc-btn-green px-3 py-1.5 text-xs shrink-0"
                  >
                    Join
                  </button>
                </div>
              </div>
            );
            })}
          </div>
        </section>
      )}

      {/* TAB 4: LOCAL HOSTING & PERFORMANCE PRESETS */}
      {subTab === 'host' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="mc-panel p-4 space-y-3">
            <h3 className="text-sm font-bold mc-panel-text flex items-center gap-2">
              <Server className="w-4 h-4 text-[#55ff55]" />
              <span>Host a Local Luanti World</span>
            </h3>
            <p className="text-xs font-mono mc-panel-muted">
              Runs locally on your PC (UDP port). Never exposes your PC to the public internet automatically.
            </p>
            <div className="space-y-2.5 text-xs font-mono">
              <select
                value={hostGameId}
                onChange={(e) => setHostGameId(e.target.value)}
                className="w-full mc-well px-3 py-2 text-white"
              >
                {installedGames.length === 0 && <option value="">Install a free game first</option>}
                {installedGames.map((g) => (
                  <option key={g.id} value={g.id}>{g.title} ({g.id})</option>
                ))}
              </select>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={hostWorldName}
                  onChange={(e) => setHostWorldName(e.target.value)}
                  placeholder="World name (letters/numbers/-/_)"
                  className="flex-1 mc-well px-3 py-2 text-white"
                />
                <input
                  type="number"
                  min={1024}
                  max={65535}
                  value={hostPort}
                  onChange={(e) => setHostPort(Number(e.target.value) || 30000)}
                  className="w-28 mc-well px-3 py-2 text-white"
                />
              </div>
              {serverState.status === 'online' ? (
                <button
                  type="button"
                  onClick={() => luantiApi().stopServer()}
                  className="mc-btn-danger w-full py-2 text-xs flex items-center justify-center gap-2"
                >
                  <Square className="w-4 h-4" />
                  <span>Stop Server (UDP {serverState.port})</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!hostGameId || !status?.installed}
                  onClick={async () => {
                    try {
                      await luantiApi().startServer(hostGameId, hostWorldName.trim(), hostPort);
                      onToast('success', 'Luanti Server Online', `Local UDP port ${hostPort}`);
                    } catch (err: any) {
                      onToast('error', 'Server Error', err?.message || 'Could not start Luanti server.');
                    }
                  }}
                  className="mc-btn-green w-full py-2 text-xs flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Start Local Server</span>
                </button>
              )}
              {worlds.length > 0 && (
                <div className="mc-slot p-2.5 text-[11px] text-slate-300">
                  Saved worlds: {worlds.map((w) => w.name).join(', ')}
                </div>
              )}
            </div>
          </section>

          <section className="mc-panel p-4 space-y-3">
            <h3 className="text-sm font-bold mc-panel-text flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#55ffff]" />
              <span>Luanti Performance Presets</span>
            </h3>
            <p className="text-xs font-mono mc-panel-muted">
              Reversible settings saved to isolated minetest.conf (never touches Minecraft).
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(
                [
                  ['potato', 'Potato PC', '45 FPS · 60 view'],
                  ['low', 'Low', '60 FPS · 80 view'],
                  ['balanced', 'Balanced', '60 FPS · 120 view'],
                  ['high', 'High', '120 FPS · 160 view'],
                  ['ultra', 'Ultra', '165 FPS · 240 view'],
                ] as const
              ).map(([id, label, hint]) => (
                <button
                  key={id}
                  type="button"
                  onClick={async () => {
                    try {
                      await luantiApi().savePreset(id);
                      onToast('success', `Preset Applied: ${label}`, hint);
                    } catch (err: any) {
                      onToast('error', 'Preset Error', err?.message);
                    }
                  }}
                  className="mc-btn p-2.5 text-left"
                >
                  <div className="text-xs font-bold text-white">{label}</div>
                  <div className="text-[10px] font-mono text-slate-400">{hint}</div>
                </button>
              ))}
            </div>
            <div className="mc-slot p-2.5 text-[11px] font-mono text-slate-400 flex items-center gap-2">
              <McFolderIcon className="w-4 h-4 shrink-0" />
              <span className="truncate">{status?.worldsDir || 'Isolated Luanti worlds folder'}</span>
            </div>
            <div className="mc-slot p-2.5 text-[11px] font-mono text-slate-400 flex items-center gap-2">
              <McAnvilIcon className="w-4 h-4 shrink-0" />
              <span>Games &amp; worlds remain safe when updating or removing the engine.</span>
            </div>
            {diagnosis && (
              <div className="mc-slot p-3 space-y-2 text-[11px] font-mono">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-white flex items-center gap-1.5">
                    <AlertTriangle className={`w-3.5 h-3.5 ${diagnosis.findings?.length ? 'text-[#ffffa0]' : 'text-[#55ff55]'}`} />
                    Luanti Health &amp; Crash Doctor
                  </span>
                  <button type="button" onClick={refreshStatus} className="mc-btn px-2 py-0.5 text-[10px]">
                    Re-check
                  </button>
                </div>
                <p className="text-slate-300">
                  Engine files: {diagnosis.engineIntegrity?.healthy ? 'Healthy' : `Missing (${(diagnosis.engineIntegrity?.missing || []).join(', ')})`}
                </p>
                {(diagnosis.findings || []).length > 0 ? (
                  <div className="space-y-1.5">
                    {diagnosis.findings.map((f: any) => (
                      <div key={f.id} className="bg-[#2b200a] border border-[#f59e0b]/50 p-2 text-[#fde68a]">
                        <div className="font-bold">{f.title}</div>
                        <div className="text-[10px] text-slate-200">{f.suggestedAction}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[#55ff55]">No Luanti crashes or log errors detected.</p>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
