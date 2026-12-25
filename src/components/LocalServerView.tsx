import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Server,
  Plus,
  Play,
  Square,
  FolderOpen,
  Trash2,
  Copy,
  Check,
  Terminal,
  Send,
  ShieldAlert,
  Globe,
  Gamepad2,
  Sliders,
  Package,
  RefreshCw,
  AlertTriangle,
  Sparkles,
} from 'lucide-react';
import {
  CoopTunnelProvider,
  CoopTunnelState,
  LocalServerState,
  LocalServerWorldConfig,
  ServerDifficulty,
  ServerGameMode,
  ServerWorldType,
} from '../types';
import { formatCoopInviteMessage } from '../utils/coopHelpers';
import { McAdvancedSection } from './ui/McAdvancedSection';

interface LocalServerViewProps {
  activeVersion: string;
  tunnelState: CoopTunnelState;
  onTunnelStateUpdate: (next: CoopTunnelState) => void;
  onToast: (type: 'success' | 'error' | 'info', title: string, desc?: string) => void;
}

type CreatorTab = 'game' | 'world' | 'more' | 'server';

const DEFAULT_SERVER_STATE: LocalServerState = {
  status: 'idle',
  activeWorldId: null,
  activeWorldName: null,
  mcVersion: null,
  port: null,
  offlineMode: true,
  playersOnline: 0,
  maxPlayers: 8,
  startedAt: null,
  downloadProgress: null,
  logs: [],
  error: null,
};

const EXPERIMENT_OPTIONS = [
  { id: 'trade_rebalance', label: 'Villager Trade Rebalance' },
  { id: 'minecart_improvements', label: 'Minecart Improvements' },
  { id: 'redstone_experiments', label: 'Redstone Experiments' },
];

const WORLD_TYPE_OPTIONS: { value: ServerWorldType; label: string }[] = [
  { value: 'minecraft:normal', label: 'Default' },
  { value: 'minecraft:flat', label: 'Superflat' },
  { value: 'minecraft:large_biomes', label: 'Large Biomes' },
  { value: 'minecraft:amplified', label: 'Amplified' },
  { value: 'minecraft:single_biome_surface', label: 'Single Biome' },
];

function createDefaultWorld(mcVersion: string, hostUsername = ''): LocalServerWorldConfig {
  return {
    id: '',
    name: 'SculkDock Co-Op World',
    mcVersion: mcVersion || '1.21.4',
    serverType: 'vanilla',
    sourceModsDir: '',
    gameMode: 'survival',
    hardcore: false,
    difficulty: 'normal',
    allowCommands: true,
    hostUsername,
    worldType: 'minecraft:normal',
    seed: '',
    generateStructures: true,
    bonusChest: false,
    gameRules: {
      keepInventory: false,
      doDaylightCycle: true,
      doWeatherCycle: true,
      doMobSpawning: true,
      mobGriefing: true,
      doFireTick: true,
      onePlayerSleep: true,
    },
    experiments: [],
    datapackPaths: [],
    offlineMode: true,
    port: 7979,
    ramGB: 2,
    maxPlayers: 8,
    viewDistance: 10,
    simulationDistance: 8,
    pvp: true,
    whitelistEnabled: false,
    whitelistPlayers: [],
    motd: 'SculkDock Offline Co-Op Server',
    eulaAccepted: false,
    autoStartTunnel: true,
    tunnelProvider: 'pinggy',
    createdAt: new Date().toISOString(),
    lastPlayedAt: null,
    initialized: false,
  };
}

export const LocalServerView: React.FC<LocalServerViewProps> = ({
  activeVersion,
  tunnelState,
  onTunnelStateUpdate,
  onToast,
}) => {
  const [worlds, setWorlds] = useState<LocalServerWorldConfig[]>([]);
  const [versions, setVersions] = useState<string[]>([activeVersion || '1.21.4']);
  const [draft, setDraft] = useState<LocalServerWorldConfig>(() =>
    createDefaultWorld(activeVersion || '1.21.4')
  );
  const [whitelistText, setWhitelistText] = useState('');
  const [creatorTab, setCreatorTab] = useState<CreatorTab>('game');
  const [serverState, setServerState] = useState<LocalServerState>(DEFAULT_SERVER_STATE);
  const [isLoadingWorlds, setIsLoadingWorlds] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [commandInput, setCommandInput] = useState('');
  const [modPlayerName, setModPlayerName] = useState('');
  const [copiedKey, setCopiedKey] = useState<'local' | 'public' | 'invite' | null>(null);
  const [defaultHostUser, setDefaultHostUser] = useState('');

  const consoleEndRef = useRef<HTMLDivElement | null>(null);

  const loadInitialData = useCallback(async () => {
    setIsLoadingWorlds(true);
    try {
      const [worldList, currentState, acctState] = await Promise.all([
        window.api.localServer.listWorlds(),
        window.api.localServer.getState(),
        window.api.accounts.getState().catch(() => null),
      ]);
      const activeAcct = acctState?.accounts?.find((a) => a.id === acctState.activeAccountId);
      const acctUser = activeAcct?.username || '';
      if (acctUser) setDefaultHostUser(acctUser);

      setWorlds(worldList);
      setServerState(currentState);
      if (worldList.length > 0) {
        const activeMatch =
          worldList.find((w) => w.id === currentState.activeWorldId) || worldList[0];
        setDraft(activeMatch);
        setWhitelistText((activeMatch.whitelistPlayers || []).join(', '));
      } else {
        const fresh = createDefaultWorld(activeVersion || '1.21.4', acctUser);
        setDraft(fresh);
        setWhitelistText('');
      }
    } catch (err) {
      console.error('Failed loading local server data:', err);
    } finally {
      setIsLoadingWorlds(false);
    }

    // Fetch Mojang versions in parallel without blocking world list
    window.api.localServer
      .getVersions()
      .then((list) => {
        if (Array.isArray(list) && list.length > 0) {
          setVersions((prev) => {
            const set = new Set<string>(list);
            if (activeVersion) set.add(activeVersion);
            if (prev[0]) set.add(prev[0]);
            return Array.from(set);
          });
        }
      })
      .catch(() => {});
  }, [activeVersion]);

  useEffect(() => {
    loadInitialData();
    const unsub = window.api.localServer.onStateChange((next) => {
      setServerState(next);
    });
    return () => unsub();
  }, [loadInitialData]);

  useEffect(() => {
    consoleEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [serverState.logs.length]);

  const updateDraft = <K extends keyof LocalServerWorldConfig>(
    key: K,
    value: LocalServerWorldConfig[K]
  ) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const updateGameRule = (
    rule: keyof LocalServerWorldConfig['gameRules'],
    value: boolean
  ) => {
    setDraft((prev) => ({
      ...prev,
      gameRules: {
        ...prev.gameRules,
        [rule]: value,
      },
    }));
  };

  const handleSelectWorld = (world: LocalServerWorldConfig) => {
    setDraft(world);
    setWhitelistText((world.whitelistPlayers || []).join(', '));
  };

  const handleNewWorld = () => {
    const fresh = createDefaultWorld(activeVersion || versions[0] || '1.21.4', defaultHostUser);
    setDraft(fresh);
    setWhitelistText('');
    setCreatorTab('game');
  };

  const buildPayload = (): LocalServerWorldConfig => ({
    ...draft,
    whitelistPlayers: whitelistText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  });

  const handleSaveWorld = async (silent = false): Promise<LocalServerWorldConfig | null> => {
    setIsSaving(true);
    try {
      const saved = await window.api.localServer.saveWorld(buildPayload());
      setDraft(saved);
      setWhitelistText((saved.whitelistPlayers || []).join(', '));
      const updatedList = await window.api.localServer.listWorlds();
      setWorlds(updatedList);
      if (!silent) {
        onToast('success', 'World Saved', `"${saved.name}" config saved.`);
      }
      return saved;
    } catch (err: any) {
      onToast('error', 'Save Failed', err?.message || 'Unable to save world configuration.');
      return null;
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteWorld = async (world: LocalServerWorldConfig) => {
    if (serverState.activeWorldId === world.id && serverState.status !== 'idle') {
      onToast('error', 'Server Running', 'Stop the server before deleting this world.');
      return;
    }
    const ok = window.confirm(
      `Delete local server world "${world.name}"? This removes its server folder permanently.`
    );
    if (!ok) return;
    try {
      await window.api.localServer.deleteWorld(world.id);
      const next = await window.api.localServer.listWorlds();
      setWorlds(next);
      if (draft.id === world.id) {
        if (next.length > 0) handleSelectWorld(next[0]);
        else handleNewWorld();
      }
      onToast('info', 'World Deleted', `"${world.name}" removed.`);
    } catch (err: any) {
      onToast('error', 'Delete Failed', err?.message || 'Could not remove world folder.');
    }
  };

  const handleOpenFolder = async (worldId: string) => {
    if (!worldId) {
      onToast('info', 'Save World First', 'Save this world once to create its folder on disk.');
      return;
    }
    await window.api.localServer.openWorldFolder(worldId).catch(() => {});
  };

  const handlePickDatapacks = async () => {
    try {
      const picked = await window.api.localServer.pickDatapacks();
      if (picked.length === 0) return;
      const merged = Array.from(new Set([...(draft.datapackPaths || []), ...picked]));
      updateDraft('datapackPaths', merged);
      onToast('success', 'Data Packs Added', `Added ${picked.length} .zip pack(s).`);
    } catch (err: any) {
      onToast('error', 'Data Pack Picker Failed', err?.message || 'Could not select .zip packs.');
    }
  };

  const handleStartServer = async () => {
    if (!draft.eulaAccepted) {
      setCreatorTab('server');
      onToast(
        'error',
        'Mojang EULA Required',
        'Check "I accept the Mojang EULA" under the Server tab before starting.'
      );
      return;
    }

    setIsStarting(true);
    try {
      const saved = await handleSaveWorld(true);
      if (!saved) return;
      const result = await window.api.localServer.startWorld(saved);
      setServerState(result.serverState);
      if (result.tunnelState) {
        onTunnelStateUpdate(result.tunnelState);
      }
      if (result.serverState.status === 'online') {
        onToast(
          'success',
          'Local Server Online!',
          result.tunnelState?.publicAddress
            ? `Friends IP: ${result.tunnelState.publicAddress}`
            : `Join locally at 127.0.0.1:${saved.port}`
        );
      } else if (result.serverState.error) {
        onToast('error', 'Server Error', result.serverState.error);
      }
    } catch (err: any) {
      onToast('error', 'Start Server Failed', err?.message || 'Unable to start server.jar.');
    } finally {
      setIsStarting(false);
    }
  };

  const handleStopServer = async () => {
    try {
      const next = await window.api.localServer.stopServer();
      setServerState(next);
      onToast('info', 'Server Stopped', 'World saved cleanly and tunnel closed.');
    } catch (err: any) {
      onToast('error', 'Stop Failed', err?.message || 'Could not stop server cleanly.');
    }
  };

  const handleSendCommand = async (rawCmd?: string) => {
    const cmd = (rawCmd ?? commandInput).trim();
    if (!cmd) return;
    const ok = await window.api.localServer.sendCommand(cmd);
    if (ok) {
      if (!rawCmd) setCommandInput('');
    } else {
      onToast('info', 'Server Offline', 'Start the server before sending console commands.');
    }
  };

  const copyText = async (text: string, key: 'local' | 'public' | 'invite', label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
      onToast('success', `${label} Copied`, text.length > 80 ? 'Ready to paste to friends.' : text);
    } catch {
      onToast('error', 'Clipboard Blocked', text);
    }
  };

  const isBusy =
    isStarting ||
    serverState.status === 'downloading' ||
    serverState.status === 'starting' ||
    serverState.status === 'stopping';
  const isOnline = serverState.status === 'online';
  const localJoinAddr = `127.0.0.1:${serverState.port || draft.port}`;
  const friendPublicAddr = tunnelState.status === 'online' ? tunnelState.publicAddress : null;

  return (
    <div className="space-y-4">
      {/* Intro Callout */}
      <section className="mc-panel p-4 border-2 border-black bg-[#10261e]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 shrink-0 bg-[#121614] border-2 border-black flex items-center justify-center">
              <Server size={20} className="text-[#55ff55]" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-mc text-sm sm:text-base font-bold text-[#e2e8f0]">
                  Host a World From This PC
                </h3>
                <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-[#193b14] text-[#86efac] border border-black">
                  FREE
                </span>
              </div>
              <p className="text-xs text-[#9ec4bb] mt-0.5 max-w-3xl">
                Step 1: Choose your world · Step 2: Choose who can join · Step 3: Start &amp; send the invite. Works for vanilla, Fabric, and Paper worlds without paid hosting.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleNewWorld}
            disabled={isOnline || isBusy}
            className="mc-btn-green px-3 py-2 text-xs font-mc font-bold flex items-center gap-1.5 shrink-0 disabled:opacity-50"
          >
            <Plus size={14} />
            New World
          </button>
        </div>
      </section>

      {/* Saved Worlds Strip */}
      <section className="mc-panel p-4">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <span className="text-[11px] font-mono uppercase tracking-wider text-[#56f2e2]">
            Saved Server Worlds ({worlds.length})
          </span>
          <button
            type="button"
            onClick={() => loadInitialData()}
            className="text-[11px] font-mono text-[#9ec4bb] hover:text-white flex items-center gap-1"
          >
            <RefreshCw size={12} className={isLoadingWorlds ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>

        {worlds.length === 0 ? (
          <div className="bg-[#121614] border-2 border-black p-3 text-xs text-[#9ec4bb]">
            No saved server worlds yet. Configure your new world below and click{' '}
            <strong className="text-[#86efac]">Create &amp; Start Server</strong>.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {worlds.map((w) => {
              const isSelected = draft.id === w.id;
              const isActive = serverState.activeWorldId === w.id && isOnline;
              return (
                <div
                  key={w.id}
                  onClick={() => handleSelectWorld(w)}
                  className={`cursor-pointer border-2 border-black p-3 transition-colors ${
                    isSelected ? 'bg-[#193026]' : 'bg-[#161b19] hover:bg-[#1c2320]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mc text-sm font-bold text-white truncate">
                          {w.name}
                        </span>
                        {isActive && (
                          <span className="w-2 h-2 rounded-full bg-[#55ff55] animate-pulse shrink-0" />
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-[#9ec4bb] mt-0.5">
                        MC {w.mcVersion} · {w.gameMode} · :{w.port}
                      </div>
                      <div className="text-[10px] font-mono text-[#56f2e2] mt-0.5">
                        {w.offlineMode ? 'Offline-Friendly' : 'Online Auth'} ·{' '}
                        {w.initialized ? 'World Ready' : 'Fresh Spawn'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        title="Open World Folder"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenFolder(w.id);
                        }}
                        className="p-1.5 bg-[#121614] border border-black text-[#cbd5e1] hover:text-white"
                      >
                        <FolderOpen size={12} />
                      </button>
                      <button
                        type="button"
                        title="Delete World"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteWorld(w);
                        }}
                        className="p-1.5 bg-[#2a1212] border border-black text-[#fca5a5] hover:text-white"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Main Split: 4-Tab World Configurator (left) | Live Control & Console (right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT: 4-Tab World Creator */}
        <section className="lg:col-span-7 mc-panel p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-black/30 pb-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'game', label: 'Game', icon: Gamepad2 },
                  { id: 'world', label: 'World', icon: Globe },
                  { id: 'more', label: 'More', icon: Sparkles },
                  { id: 'server', label: 'Server', icon: Sliders },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = creatorTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCreatorTab(tab.id)}
                    data-testid={`local-server-tab-${tab.id}`}
                    className={`px-3 py-1.5 text-xs font-mc font-bold flex items-center gap-1.5 ${
                      active ? 'mc-btn-green' : 'mc-btn'
                    }`}
                  >
                    <Icon size={13} />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => handleSaveWorld(false)}
              disabled={isSaving || isOnline}
              className="mc-btn px-3 py-1.5 text-[11px] font-bold disabled:opacity-50"
            >
              {isSaving ? 'Saving...' : 'Save Config'}
            </button>
          </div>

          {draft.initialized && (
            <div className="bg-[#1b2220] border border-[#56f2e2]/40 px-3 py-2 text-[11px] text-[#9ec4bb] font-mono">
              This world already generated <strong className="text-white">level.dat</strong>. World
              type, seed, structures, and bonus chest only apply to fresh worlds; Game Rules,
              Difficulty, Port, and Data Packs update on restart.
            </div>
          )}

          {/* TAB 1: GAME */}
          {creatorTab === 'game' && (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-mono uppercase text-[#9ec4bb] mb-1">
                  World Name
                </label>
                <input
                  type="text"
                  value={draft.name}
                  maxLength={40}
                  onChange={(e) => updateDraft('name', e.target.value)}
                  className="w-full mc-well px-3 py-2 text-sm text-white outline-none"
                  placeholder="New Server World"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-mono uppercase text-[#9ec4bb] mb-1">
                    Game Mode
                  </label>
                  <select
                    value={draft.gameMode}
                    onChange={(e) => updateDraft('gameMode', e.target.value as ServerGameMode)}
                    className="w-full mc-well px-3 py-2 text-sm text-white outline-none"
                  >
                    <option value="survival">Survival</option>
                    <option value="creative">Creative</option>
                    <option value="adventure">Adventure</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-mono uppercase text-[#9ec4bb] mb-1">
                    Difficulty
                  </label>
                  <select
                    value={draft.difficulty}
                    onChange={(e) => updateDraft('difficulty', e.target.value as ServerDifficulty)}
                    className="w-full mc-well px-3 py-2 text-sm text-white outline-none"
                  >
                    <option value="peaceful">Peaceful</option>
                    <option value="easy">Easy</option>
                    <option value="normal">Normal</option>
                    <option value="hard">Hard</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-center justify-between gap-3 bg-[#141917] border-2 border-black px-3 py-2.5 cursor-pointer">
                  <div>
                    <div className="text-xs font-bold text-white">Hardcore Mode</div>
                    <div className="text-[10px] text-[#9ec4bb]">One life, locked Hard</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.hardcore}
                    onChange={(e) => updateDraft('hardcore', e.target.checked)}
                    className="w-4 h-4 accent-[#55ff55]"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 bg-[#141917] border-2 border-black px-3 py-2.5 cursor-pointer">
                  <div>
                    <div className="text-xs font-bold text-white">Allow Commands</div>
                    <div className="text-[10px] text-[#9ec4bb]">Command blocks + auto /op</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.allowCommands}
                    onChange={(e) => updateDraft('allowCommands', e.target.checked)}
                    className="w-4 h-4 accent-[#55ff55]"
                  />
                </label>
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase text-[#9ec4bb] mb-1">
                  Server Engine
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['vanilla', 'Vanilla', 'Zero mods'],
                      ['fabric', 'Fabric', 'Syncs mods/'],
                      ['paper', 'Paper', 'Low-RAM plugins'],
                    ] as const
                  ).map(([val, title, desc]) => {
                    const active = (draft.serverType || 'vanilla') === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => updateDraft('serverType', val)}
                        className={`p-2 border-2 text-left transition-colors ${
                          active
                            ? 'bg-[#193b14] border-[#55ff55] text-white'
                            : 'bg-[#141917] border-black text-slate-300 hover:border-white/30'
                        }`}
                      >
                        <div className="text-xs font-bold">{title}</div>
                        <div className="text-[10px] font-mono text-[#9ec4bb]">{desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {(draft.serverType || 'vanilla') === 'fabric' && (
                <div>
                  <label className="block text-[11px] font-mono uppercase text-[#9ec4bb] mb-1">
                    Source Client mods/ Folder (auto-skips Sodium/Iris/client-only jars)
                  </label>
                  <input
                    type="text"
                    value={draft.sourceModsDir || ''}
                    onChange={(e) => updateDraft('sourceModsDir', e.target.value)}
                    className="w-full mc-well px-3 py-2 text-xs text-white font-mono outline-none"
                    placeholder="Optional: C:\Users\...\mods (copies server-compatible mods)"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-mono uppercase text-[#9ec4bb] mb-1">
                  Host Username (Auto /op on start when Allow Commands is ON)
                </label>
                <input
                  type="text"
                  value={draft.hostUsername}
                  maxLength={16}
                  onChange={(e) => updateDraft('hostUsername', e.target.value)}
                  className="w-full mc-well px-3 py-2 text-sm text-white outline-none font-mono"
                  placeholder="e.g. sheru_ghopghop"
                />
              </div>
            </div>
          )}

          {/* TAB 2: WORLD */}
          {creatorTab === 'world' && (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-mono uppercase text-[#9ec4bb] mb-1">
                  World Type
                </label>
                <select
                  value={draft.worldType}
                  disabled={draft.initialized}
                  onChange={(e) => updateDraft('worldType', e.target.value as ServerWorldType)}
                  className="w-full mc-well px-3 py-2 text-sm text-white outline-none disabled:opacity-60"
                >
                  {WORLD_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase text-[#9ec4bb] mb-1">
                  Seed for World Generator (optional)
                </label>
                <input
                  type="text"
                  value={draft.seed}
                  disabled={draft.initialized}
                  onChange={(e) => updateDraft('seed', e.target.value)}
                  className="w-full mc-well px-3 py-2 text-sm text-white font-mono outline-none disabled:opacity-60"
                  placeholder="Leave blank for a random seed"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-center justify-between gap-3 bg-[#141917] border-2 border-black px-3 py-2.5 cursor-pointer">
                  <div>
                    <div className="text-xs font-bold text-white">Generate Structures</div>
                    <div className="text-[10px] text-[#9ec4bb]">Villages, strongholds, temples</div>
                  </div>
                  <input
                    type="checkbox"
                    disabled={draft.initialized}
                    checked={draft.generateStructures}
                    onChange={(e) => updateDraft('generateStructures', e.target.checked)}
                    className="w-4 h-4 accent-[#55ff55]"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 bg-[#141917] border-2 border-black px-3 py-2.5 cursor-pointer">
                  <div>
                    <div className="text-xs font-bold text-white">Bonus Chest</div>
                    <div className="text-[10px] text-[#9ec4bb]">Starter loot near spawn (first boot)</div>
                  </div>
                  <input
                    type="checkbox"
                    disabled={draft.initialized}
                    checked={draft.bonusChest}
                    onChange={(e) => updateDraft('bonusChest', e.target.checked)}
                    className="w-4 h-4 accent-[#55ff55]"
                  />
                </label>
              </div>
            </div>
          )}

          {/* TAB 3: MORE */}
          {creatorTab === 'more' && (
            <div className="space-y-4">
              <div>
                <div className="text-[11px] font-mono uppercase text-[#56f2e2] mb-2">
                  Game Rules (applied automatically on server ready)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(
                    [
                      ['keepInventory', 'Keep Inventory', 'Keep items after death'],
                      ['onePlayerSleep', 'One-Player Sleep', 'Skip night with 1 player'],
                      ['doDaylightCycle', 'Daylight Cycle', 'Sun & moon move normally'],
                      ['doWeatherCycle', 'Weather Cycle', 'Rain & storms change'],
                      ['doMobSpawning', 'Mob Spawning', 'Natural mob spawns'],
                      ['mobGriefing', 'Mob Griefing', 'Creepers & endermen edit blocks'],
                      ['doFireTick', 'Fire Spread', 'Fire spreads across blocks'],
                    ] as const
                  ).map(([key, label, desc]) => (
                    <label
                      key={key}
                      className="flex items-center justify-between gap-2 bg-[#141917] border-2 border-black px-3 py-2 cursor-pointer"
                    >
                      <div>
                        <div className="text-xs font-bold text-white">{label}</div>
                        <div className="text-[10px] text-[#9ec4bb]">{desc}</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={draft.gameRules[key]}
                        onChange={(e) => updateGameRule(key, e.target.checked)}
                        className="w-4 h-4 accent-[#55ff55]"
                      />
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-mono uppercase text-[#56f2e2] mb-2">
                  Experiments (initial-enabled-packs)
                </div>
                <div className="flex flex-wrap gap-2">
                  {EXPERIMENT_OPTIONS.map((exp) => {
                    const enabled = (draft.experiments || []).includes(exp.id);
                    return (
                      <button
                        key={exp.id}
                        type="button"
                        onClick={() => {
                          const next = enabled
                            ? draft.experiments.filter((e) => e !== exp.id)
                            : [...draft.experiments, exp.id];
                          updateDraft('experiments', next);
                        }}
                        className={`px-3 py-1.5 text-xs font-bold border-2 border-black ${
                          enabled
                            ? 'bg-[#193b14] text-[#86efac]'
                            : 'bg-[#141917] text-[#9ec4bb] hover:text-white'
                        }`}
                      >
                        {enabled ? '✓ ' : '+ '}
                        {exp.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-[11px] font-mono uppercase text-[#56f2e2]">
                    Data Packs (.zip)
                  </span>
                  <button
                    type="button"
                    onClick={handlePickDatapacks}
                    className="mc-btn px-2.5 py-1 text-[11px] font-bold flex items-center gap-1"
                  >
                    <Package size={12} />
                    Add .zip Pack
                  </button>
                </div>
                {draft.datapackPaths.length === 0 ? (
                  <div className="bg-[#141917] border-2 border-black px-3 py-2 text-xs text-[#9ec4bb]">
                    No custom data packs attached.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {draft.datapackPaths.map((p) => {
                      const fileName = p.split(/[\\/]/).pop() || p;
                      return (
                        <div
                          key={p}
                          className="bg-[#141917] border-2 border-black px-3 py-1.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="font-mono text-[#d8efe9] truncate">{fileName}</span>
                          <button
                            type="button"
                            onClick={() =>
                              updateDraft(
                                'datapackPaths',
                                draft.datapackPaths.filter((item) => item !== p)
                              )
                            }
                            className="text-[#fca5a5] hover:text-white shrink-0"
                          >
                            Remove
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: SERVER & CO-OP */}
          {creatorTab === 'server' && (
            <div className="space-y-3">
              {activeVersion && draft.mcVersion !== activeVersion && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[#2b200a] border-2 border-[#f59e0b]/60 p-2.5 text-[11px] text-[#fde68a]">
                  <div className="flex items-start gap-2">
                    <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                    <span>
                      Version mismatch: server is <strong>MC {draft.mcVersion}</strong>, your active
                      instance is <strong>MC {activeVersion}</strong>. This causes{' '}
                      <em>&ldquo;Outdated server!&rdquo;</em>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateDraft('mcVersion', activeVersion)}
                    className="mc-btn px-2.5 py-1 text-[10px] font-bold shrink-0"
                  >
                    Switch to {activeVersion}
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-mono uppercase text-[#9ec4bb] mb-1">
                    Minecraft Version
                  </label>
                  <select
                    value={draft.mcVersion}
                    onChange={(e) => updateDraft('mcVersion', e.target.value)}
                    className="w-full mc-well px-3 py-2 text-sm text-white font-mono outline-none"
                  >
                    {(versions.includes(draft.mcVersion)
                      ? versions
                      : [draft.mcVersion, ...versions]
                    ).map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-mono uppercase text-[#9ec4bb] mb-1">
                    Local Port (127.0.0.1)
                  </label>
                  <input
                    type="number"
                    min={1024}
                    max={65535}
                    value={draft.port}
                    onChange={(e) =>
                      updateDraft('port', Math.max(1024, Math.min(65535, Number(e.target.value) || 7979)))
                    }
                    className="w-full mc-well px-3 py-2 text-sm text-white font-mono outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-mono uppercase text-[#9ec4bb] mb-1">
                    Server RAM (-Xmx)
                  </label>
                  <select
                    value={draft.ramGB}
                    onChange={(e) => updateDraft('ramGB', Number(e.target.value) || 2)}
                    className="w-full mc-well px-3 py-2 text-sm text-white font-mono outline-none"
                  >
                    {[1, 2, 3, 4, 6, 8].map((gb) => (
                      <option key={gb} value={gb}>
                        {gb} GB
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-mono uppercase text-[#9ec4bb] mb-1">
                    Max Players
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={50}
                    value={draft.maxPlayers}
                    onChange={(e) =>
                      updateDraft('maxPlayers', Math.max(2, Math.min(50, Number(e.target.value) || 8)))
                    }
                    className="w-full mc-well px-3 py-2 text-sm text-white font-mono outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono uppercase text-[#9ec4bb] mb-1">
                    View Distance
                  </label>
                  <input
                    type="number"
                    min={4}
                    max={24}
                    value={draft.viewDistance}
                    onChange={(e) =>
                      updateDraft(
                        'viewDistance',
                        Math.max(4, Math.min(24, Number(e.target.value) || 10))
                      )
                    }
                    className="w-full mc-well px-3 py-2 text-sm text-white font-mono outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono uppercase text-[#9ec4bb] mb-1">
                    Simulation Distance
                  </label>
                  <input
                    type="number"
                    min={4}
                    max={16}
                    value={draft.simulationDistance}
                    onChange={(e) =>
                      updateDraft(
                        'simulationDistance',
                        Math.max(4, Math.min(16, Number(e.target.value) || 8))
                      )
                    }
                    className="w-full mc-well px-3 py-2 text-sm text-white font-mono outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase text-[#9ec4bb] mb-1">
                  Server MOTD
                </label>
                <input
                  type="text"
                  value={draft.motd}
                  maxLength={60}
                  onChange={(e) => updateDraft('motd', e.target.value)}
                  className="w-full mc-well px-3 py-2 text-sm text-white outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-center justify-between gap-3 bg-[#141917] border-2 border-black px-3 py-2.5 cursor-pointer">
                  <div>
                    <div className="text-xs font-bold text-white">Allow Offline Players</div>
                    <div className="text-[10px] text-[#9ec4bb]">
                      Lets friends without Microsoft sign-in join
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.offlineMode}
                    onChange={(e) => updateDraft('offlineMode', e.target.checked)}
                    className="w-4 h-4 accent-[#55ff55]"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 bg-[#141917] border-2 border-black px-3 py-2.5 cursor-pointer">
                  <div>
                    <div className="text-xs font-bold text-white">PvP Enabled</div>
                    <div className="text-[10px] text-[#9ec4bb]">Allow player-vs-player damage</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.pvp}
                    onChange={(e) => updateDraft('pvp', e.target.checked)}
                    className="w-4 h-4 accent-[#55ff55]"
                  />
                </label>
              </div>

              {draft.offlineMode && !draft.whitelistEnabled && draft.autoStartTunnel ? (
                <div className="flex flex-wrap items-center justify-between gap-2 bg-[#331414] border-2 border-[#ef4444]/70 p-2.5 text-[11px] text-[#fecaca]">
                  <div className="flex items-start gap-2 flex-1 min-w-0">
                    <ShieldAlert size={15} className="shrink-0 mt-0.5 text-[#f87171]" />
                    <span>
                      <strong>Identity Warning:</strong> Allowing offline players on a shared public link without a Whitelist lets anyone join using another player&apos;s name.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateDraft('whitelistEnabled', true)}
                    className="mc-btn-green px-2.5 py-1 text-[10px] font-bold shrink-0"
                  >
                    Turn On Whitelist
                  </button>
                </div>
              ) : draft.offlineMode ? (
                <div className="flex items-start gap-2 bg-[#2b200a] border-2 border-[#f59e0b]/60 p-2.5 text-[11px] text-[#fde68a]">
                  <ShieldAlert size={15} className="shrink-0 mt-0.5" />
                  <span>
                    Offline players are not verified by Microsoft accounts. Keep <strong>Whitelist</strong> turned on when sharing your link. Remote admin access stays disabled.
                  </span>
                </div>
              ) : null}

              <div className="bg-[#141917] border-2 border-black p-3 space-y-2">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <span className="text-xs font-bold text-white block">Only Invited Friends Can Join (Whitelist)</span>
                    <span className="text-[10px] text-[#9ec4bb]">Recommended when sharing your world online</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.whitelistEnabled}
                    onChange={(e) => updateDraft('whitelistEnabled', e.target.checked)}
                    className="w-4 h-4 accent-[#55ff55]"
                  />
                </label>
                {draft.whitelistEnabled && (
                  <input
                    type="text"
                    value={whitelistText}
                    onChange={(e) => setWhitelistText(e.target.value)}
                    placeholder="Comma-separated usernames (e.g. Player1, Player2)"
                    className="w-full mc-well px-3 py-2 text-xs text-white font-mono outline-none"
                  />
                )}
              </div>

              <McAdvancedSection
                title="Advanced Options"
                description="Custom port, memory, view distance & server message"
                badge={`Port ${draft.port}`}
              >
                <p className="text-[11px] font-mono text-slate-400">
                  Tip: Friends can build near spawn automatically (<code>spawn-protection=0</code>).
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
                  <div className="text-slate-300">
                    Connection target: <strong className="text-[#55ffff]">This Computer (127.0.0.1:{draft.port})</strong>
                  </div>
                  <div className="text-slate-300">
                    Remote admin (RCON/Query): <strong className="text-[#55ff55]">Disabled for safety</strong>
                  </div>
                </div>
              </McAdvancedSection>

              <div className="bg-[#141917] border-2 border-black p-3 grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <div>
                    <div className="text-xs font-bold text-white">Auto-start Public Tunnel</div>
                    <div className="text-[10px] text-[#9ec4bb]">Gives friends a public IP immediately</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.autoStartTunnel}
                    onChange={(e) => updateDraft('autoStartTunnel', e.target.checked)}
                    className="w-4 h-4 accent-[#55ff55]"
                  />
                </label>

                <select
                  value={draft.tunnelProvider}
                  disabled={!draft.autoStartTunnel}
                  onChange={(e) =>
                    updateDraft('tunnelProvider', e.target.value as CoopTunnelProvider)
                  }
                  className="mc-well px-3 py-2 text-xs text-white outline-none disabled:opacity-50"
                >
                  <option value="pinggy">Built-in Pinggy Free TCP</option>
                  <option value="bore">Bore CLI (if installed)</option>
                </select>
              </div>

              {/* Explicit Mojang EULA */}
              <label className="flex items-start gap-3 bg-[#10261e] border-2 border-[#55ff55]/40 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.eulaAccepted}
                  onChange={(e) => updateDraft('eulaAccepted', e.target.checked)}
                  data-testid="local-server-eula"
                  className="w-4 h-4 mt-0.5 accent-[#55ff55]"
                />
                <span className="text-xs text-[#d8efe9]">
                  I accept the{' '}
                  <strong className="text-[#86efac]">Mojang Minecraft EULA</strong> (required to
                  run official <code className="font-mono text-[#56f2e2]">server.jar</code>).
                </span>
              </label>
            </div>
          )}
        </section>

        {/* RIGHT: Live Control, Join Boxes & Console */}
        <section className="lg:col-span-5 mc-panel p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-mono uppercase text-[#56f2e2]">Server Status</div>
              <div className="font-mc text-base font-bold text-white flex items-center gap-2 mt-0.5">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    isOnline
                      ? 'bg-[#55ff55] animate-pulse'
                      : serverState.status === 'error'
                        ? 'bg-[#ef4444]'
                        : isBusy
                          ? 'bg-[#fde047] animate-pulse'
                          : 'bg-[#64748b]'
                  }`}
                />
                {serverState.status === 'downloading'
                  ? `DOWNLOADING ${serverState.downloadProgress ?? 0}%`
                  : serverState.status.toUpperCase()}
              </div>
              {!isOnline && (
                <div className="text-[10px] font-mono text-[#9ec4bb] mt-0.5">
                  Target: MC {draft.mcVersion} · Port {draft.port}
                </div>
              )}
            </div>

            {isOnline ? (
              <div className="text-right font-mono text-[11px] text-[#9ec4bb]">
                <div className="text-[#86efac] font-bold">
                  {serverState.playersOnline}/{serverState.maxPlayers} Players
                </div>
                <div>MC {serverState.mcVersion}</div>
              </div>
            ) : null}
          </div>

          {serverState.status === 'downloading' && (
            <div className="w-full h-2.5 bg-[#121614] border border-black overflow-hidden">
              <div
                className="h-full bg-[#55ff55] transition-all duration-200"
                style={{ width: `${serverState.downloadProgress ?? 0}%` }}
              />
            </div>
          )}

          {serverState.error && (
            <div className="flex items-start gap-2 bg-[#3b1212] border-2 border-[#ef4444]/60 p-2.5 text-xs text-[#fecaca]">
              <AlertTriangle size={15} className="shrink-0 mt-0.5" />
              <span>{serverState.error}</span>
            </div>
          )}

          {/* Start / Stop CTA */}
          {isOnline || serverState.status === 'starting' || serverState.status === 'downloading' ? (
            <button
              type="button"
              onClick={handleStopServer}
              disabled={serverState.status === 'stopping'}
              data-testid="local-server-stop-btn"
              className="w-full px-4 py-3 text-sm font-mc font-bold bg-[#7f1d1d] hover:bg-[#991b1b] text-white border-2 border-black flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Square size={15} />
              {serverState.status === 'stopping' ? 'Stopping & Saving...' : 'Stop Server & Tunnel'}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStartServer}
              disabled={isBusy || !draft.eulaAccepted}
              data-testid="local-server-start-btn"
              className="w-full mc-btn-green px-4 py-3 text-sm font-mc font-bold flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Play size={15} />
              {draft.autoStartTunnel
                ? draft.id
                  ? 'Start & Share World'
                  : 'Create & Share World'
                : draft.id
                  ? 'Start Local World'
                  : 'Create & Start World'}
            </button>
          )}

          {!draft.eulaAccepted && !isOnline && (
            <p className="text-[11px] font-mono text-[#fde68a] text-center">
              Tick the Mojang EULA checkbox in the <strong>Server</strong> tab to enable start.
            </p>
          )}

          {/* Two Clear Join Boxes */}
          <div className="space-y-2.5">
            <div className="bg-[#121614] border-2 border-black p-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] font-mono uppercase text-[#86efac]">
                    YOU (On This Computer)
                  </div>
                  <div className="font-mono text-sm font-bold text-white mt-0.5">
                    {localJoinAddr}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => copyText(localJoinAddr, 'local', 'Local IP')}
                  className="mc-btn px-2.5 py-1.5 text-xs font-bold flex items-center gap-1"
                >
                  {copiedKey === 'local' ? <Check size={12} /> : <Copy size={12} />}
                  Copy
                </button>
              </div>
            </div>

            <div className="bg-[#0d2229] border-2 border-black p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-mono uppercase text-[#56f2e2]">
                    FRIENDS (Public Tunnel IP)
                  </div>
                  <div className="font-mono text-sm font-bold text-white truncate mt-0.5">
                    {friendPublicAddr
                      ? friendPublicAddr
                      : tunnelState.status === 'connecting'
                        ? 'Starting public TCP tunnel...'
                        : tunnelState.status === 'error'
                          ? 'Tunnel failed — click Retry'
                          : 'Start with Auto-Tunnel enabled'}
                  </div>
                  {!friendPublicAddr && tunnelState.error && (
                    <div className="text-[10px] font-mono text-[#fca5a5] mt-1">
                      {tunnelState.error}
                    </div>
                  )}
                </div>
                {friendPublicAddr ? (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => copyText(friendPublicAddr, 'public', 'Friend IP')}
                      className="mc-btn px-2 py-1.5 text-xs font-bold"
                    >
                      {copiedKey === 'public' ? <Check size={12} /> : <Copy size={12} />}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        copyText(
                          formatCoopInviteMessage({
                            address: friendPublicAddr,
                            loader: 'vanilla',
                            mcVersion: serverState.mcVersion || draft.mcVersion,
                            syncCode: null,
                          }),
                          'invite',
                          'Invite'
                        )
                      }
                      className="mc-btn-green px-2.5 py-1.5 text-[11px] font-bold"
                    >
                      Invite
                    </button>
                  </div>
                ) : (
                  isOnline && (
                    <button
                      type="button"
                      disabled={tunnelState.status === 'connecting'}
                      onClick={async () => {
                        try {
                          const next = await window.api.coop.startTunnel(
                            draft.tunnelProvider || 'pinggy',
                            serverState.port || draft.port
                          );
                          onTunnelStateUpdate(next);
                          if (next.publicAddress) {
                            onToast('success', 'Public TCP Link Ready!', next.publicAddress);
                          } else if (next.error) {
                            onToast('error', 'Tunnel Failed', next.error);
                          }
                        } catch (err: any) {
                          onToast('error', 'Tunnel Error', err?.message || 'Could not start tunnel.');
                        }
                      }}
                      className="mc-btn-green px-2.5 py-1.5 text-[11px] font-bold shrink-0 disabled:opacity-50"
                    >
                      {tunnelState.status === 'connecting' ? 'Connecting...' : 'Retry Tunnel'}
                    </button>
                  )
                )}
              </div>
            </div>
          </div>

          {/* Live Server Console */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono uppercase text-[#9ec4bb] flex items-center gap-1.5">
                <Terminal size={12} />
                Live Server Console
              </span>
              {isOnline && (
                <div className="flex flex-wrap gap-1">
                  {draft.hostUsername && (
                    <button
                      type="button"
                      onClick={() => handleSendCommand(`op ${draft.hostUsername}`)}
                      className="px-2 py-0.5 text-[10px] font-mono bg-[#141917] border border-black text-[#86efac] hover:text-white"
                    >
                      /op me
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleSendCommand('time set day')}
                    className="px-2 py-0.5 text-[10px] font-mono bg-[#141917] border border-black text-[#cbd5e1] hover:text-white"
                  >
                    day
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSendCommand('save-all')}
                    className="px-2 py-0.5 text-[10px] font-mono bg-[#141917] border border-black text-[#cbd5e1] hover:text-white"
                  >
                    save-all
                  </button>
                </div>
              )}
            </div>

            <div className="bg-[#0b0e0d] border-2 border-black p-2.5 h-56 overflow-y-auto font-mono text-[11px] text-[#cbd5e1] space-y-0.5">
              {serverState.logs.length === 0 ? (
                <div className="text-[#64748b]">
                  Server output will appear here once started...
                </div>
              ) : (
                serverState.logs.map((line, i) => (
                  <div
                    key={i}
                    className={`break-words ${
                      line.includes('ERROR') || line.includes('Exception')
                        ? 'text-[#fca5a5]'
                        : line.includes('WARN')
                          ? 'text-[#fde68a]'
                          : line.includes('Done (') || line.includes('joined the game')
                            ? 'text-[#86efac]'
                            : ''
                    }`}
                  >
                    {line}
                  </div>
                ))
              )}
              <div ref={consoleEndRef} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendCommand();
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={commandInput}
                disabled={!isOnline}
                onChange={(e) => setCommandInput(e.target.value)}
                placeholder={isOnline ? 'Send command (e.g. list, tp, gamerule)...' : 'Start server to use console'}
                className="flex-1 mc-well px-3 py-2 text-xs text-white font-mono outline-none disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={!isOnline || !commandInput.trim()}
                className="mc-btn px-3 py-2 text-xs font-bold flex items-center gap-1 disabled:opacity-50"
              >
                <Send size={13} />
                Send
              </button>
            </form>

            {isOnline && (
              <div className="bg-[#141917] border-2 border-black p-2.5 space-y-2">
                <div className="text-[10px] font-mono uppercase text-[#9ec4bb] flex items-center gap-1.5">
                  <ShieldAlert size={12} className="text-[#55ff55]" />
                  Quick Player Security Controls
                </div>
                <div className="flex flex-wrap gap-1.5 items-center">
                  <input
                    type="text"
                    value={modPlayerName}
                    maxLength={16}
                    onChange={(e) => setModPlayerName(e.target.value)}
                    placeholder="Player name..."
                    className="flex-1 min-w-[130px] mc-well px-2.5 py-1 text-xs text-white font-mono outline-none"
                  />
                  {(
                    [
                      ['whitelist-add', 'Whitelist +', 'text-[#86efac]'],
                      ['kick', 'Kick', 'text-[#fde68a]'],
                      ['ban', 'Ban', 'text-[#fca5a5]'],
                      ['op', 'OP', 'text-[#67e8f9]'],
                      ['deop', 'De-OP', 'text-[#cbd5e1]'],
                    ] as const
                  ).map(([action, label, colorCls]) => (
                    <button
                      key={action}
                      type="button"
                      disabled={!modPlayerName.trim()}
                      onClick={async () => {
                        try {
                          await window.api.localServer.managePlayer(action, modPlayerName.trim());
                          onToast('success', label, `${label} sent for ${modPlayerName.trim()}`);
                          setModPlayerName('');
                        } catch (err: any) {
                          onToast('error', 'Player Action Failed', err?.message || 'Invalid username.');
                        }
                      }}
                      className={`px-2 py-1 text-[10px] font-mono bg-black/60 border border-black hover:border-white/30 disabled:opacity-40 ${colorCls}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
