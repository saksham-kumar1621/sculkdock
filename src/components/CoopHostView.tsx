import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  Copy,
  RefreshCw,
  Radio,
  Play,
  Square,
  Globe,
  Wifi,
  Terminal,
  Package,
  Search,
  Check,
  AlertTriangle,
  ClipboardPaste,
  Activity,
  Users,
  Server,
} from 'lucide-react';
import { FriendsSquadSection } from './FriendsSquadSection';
import { LocalServerView } from './LocalServerView';
import {
  CoopSystemToolsStatus,
  CoopTunnelProvider,
  CoopTunnelState,
  LanPortCandidate,
  MinecraftInstance,
  MinecraftServerPing,
  ModLoader,
} from '../types';
import {
  formatCoopInviteMessage,
  parseCoopInviteText,
  parseHostPort,
} from '../utils/coopHelpers';
import { McLanIcon, McChestIcon, McAnvilIcon } from './McIcons';

interface CoopHostViewProps {
  activeInstance: MinecraftInstance | null;
  activeLoader: ModLoader;
  activeVersion: string;
  installedModsCount: number;
  onOpenInstanceModal: () => void;
  onImportShareCode: (shareCode: string) => Promise<void>;
  onBrowseCoopMods: (searchQuery: string) => void;
  onLaunchJoinServer?: (host: string, port: number) => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', title: string, desc?: string) => void;
}

const DEFAULT_TUNNEL_STATE: CoopTunnelState = {
  status: 'idle',
  provider: 'pinggy',
  localPort: 25565,
  publicAddress: null,
  startedAt: null,
  expiresInMinutes: null,
  activeConnections: 0,
  totalConnections: 0,
  logs: [],
  error: null,
};

function formatUptime(startedAt: string | null, nowMs: number): string {
  if (!startedAt) return '00:00';
  const elapsedSec = Math.max(0, Math.floor((nowMs - new Date(startedAt).getTime()) / 1000));
  const hrs = Math.floor(elapsedSec / 3600);
  const mins = Math.floor((elapsedSec % 3600) / 60);
  const secs = elapsedSec % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const CoopHostView: React.FC<CoopHostViewProps> = ({
  activeInstance,
  activeLoader,
  activeVersion,
  installedModsCount,
  onOpenInstanceModal,
  onImportShareCode,
  onBrowseCoopMods,
  onLaunchJoinServer,
  onToast,
}) => {
  const [toolsStatus, setToolsStatus] = useState<CoopSystemToolsStatus | null>(null);
  const [tunnelState, setTunnelState] = useState<CoopTunnelState>(DEFAULT_TUNNEL_STATE);
  const [lanPorts, setLanPorts] = useState<LanPortCandidate[]>([]);
  const [isScanningPorts, setIsScanningPorts] = useState(false);

  const [provider, setProvider] = useState<CoopTunnelProvider>('pinggy');
  const [localPortInput, setLocalPortInput] = useState<string>('25565');
  const [hasCustomPortInput, setHasCustomPortInput] = useState(false);
  const [pinggyToken, setPinggyToken] = useState<string>('');
  const [showAdvancedToken, setShowAdvancedToken] = useState(false);

  const [copiedIp, setCopiedIp] = useState(false);
  const [isCopyingInvite, setIsCopyingInvite] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Join / Live Pinger State
  const [joinInput, setJoinInput] = useState('');
  const [isPinging, setIsPinging] = useState(false);
  const [pingResult, setPingResult] = useState<MinecraftServerPing | null>(null);
  const [isImportingShareCode, setIsImportingShareCode] = useState(false);

  const [coopSubTab, setCoopSubTab] = useState<'tunnel' | 'server' | 'squad'>('tunnel');
  const [squadCounts, setSquadCounts] = useState<{ hosting: number; requests: number }>({
    hosting: 0,
    requests: 0,
  });

  useEffect(() => {
    window.api.friends
      .getState()
      .then((s) => {
        setSquadCounts({
          hosting: s.friends.filter((f) => f.status === 'hosting').length,
          requests: s.incomingRequests.length,
        });
      })
      .catch(() => {});
  }, []);

  const parsedInvite = useMemo(() => parseCoopInviteText(joinInput), [joinInput]);

  const scanLanPorts = useCallback(
    async (silent = false) => {
      setIsScanningPorts(true);
      try {
        const candidates = await window.api.coop.detectLanPorts(activeInstance?.rootPath);
        setLanPorts(candidates);
        const preferred = candidates.find((c) => c.online) || candidates[0];
        if (preferred && tunnelState.status === 'idle' && (preferred.online || !hasCustomPortInput)) {
          setLocalPortInput(String(preferred.port));
        }
        if (!silent) {
          onToast(
            candidates.length > 0 ? 'success' : 'info',
            candidates.length > 0 ? 'LAN Ports Detected' : 'No Active LAN Port Found',
            candidates.length > 0
              ? `Found ${candidates.length} candidate port${candidates.length > 1 ? 's' : ''} (primary: ${preferred?.port}).`
              : 'Open your world -> Pause -> Open to LAN first, or enter 25565 manually.'
          );
        }
      } catch (err: any) {
        if (!silent) {
          onToast('error', 'Port Scan Failed', err?.message || 'Unable to scan local Minecraft ports.');
        }
      } finally {
        setIsScanningPorts(false);
      }
    },
    [activeInstance?.rootPath, tunnelState.status, hasCustomPortInput, onToast]
  );

  // Hydrate tools, tunnel state, live events & initial LAN port scan
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [tools, currentState] = await Promise.all([
          window.api.coop.getToolsStatus(),
          window.api.coop.getTunnelState(),
        ]);
        if (!mounted) return;
        setToolsStatus(tools);
        setTunnelState(currentState);
        if (currentState.localPort) {
          setLocalPortInput(String(currentState.localPort));
        }
        setProvider(currentState.provider || 'pinggy');
      } catch (err) {
        console.error('Co-Op init failed:', err);
      }
    })();

    const unsub = window.api.coop.onTunnelStateChange((nextState) => {
      setTunnelState(nextState);
    });

    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    scanLanPorts(true);
  }, [activeInstance?.rootPath]);

  // Uptime timer while tunnel is online (paused when window is hidden)
  useEffect(() => {
    if (tunnelState.status !== 'online' || !tunnelState.startedAt) return;
    setNowMs(Date.now());
    const id = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, [tunnelState.status, tunnelState.startedAt]);

  const handleStartTunnel = async () => {
    const portNum = Number.parseInt(localPortInput.trim(), 10);
    if (!Number.isInteger(portNum) || portNum < 1024 || portNum > 65535) {
      onToast('error', 'Invalid Port', 'Enter a valid local port between 1024 and 65535.');
      return;
    }

    if (provider === 'bore' && toolsStatus && !toolsStatus.boreInstalled) {
      onToast(
        'error',
        'Bore CLI Not Installed',
        'Switch to Built-in Pinggy Free TCP, or install bore.exe on your PATH.'
      );
      return;
    }

    try {
      const next = await window.api.coop.startTunnel(
        provider,
        portNum,
        provider === 'pinggy' ? pinggyToken.trim() || undefined : undefined
      );
      setTunnelState(next);
      if (next.status === 'online' && next.publicAddress) {
        onToast('success', 'Co-Op Tunnel Online', `Public Address: ${next.publicAddress}`);
      } else if (next.error) {
        onToast('error', 'Tunnel Start Failed', next.error);
      }
    } catch (err: any) {
      onToast('error', 'Tunnel Start Failed', err?.message || 'Unable to open TCP relay.');
    }
  };

  const handleStopTunnel = async () => {
    try {
      const next = await window.api.coop.stopTunnel();
      setTunnelState(next);
      onToast('info', 'Tunnel Closed', 'Public Co-Op relay disconnected.');
    } catch (err: any) {
      onToast('error', 'Stop Tunnel Failed', err?.message || 'Could not stop relay cleanly.');
    }
  };

  const handleCopyPublicIp = async () => {
    if (!tunnelState.publicAddress) return;
    try {
      await navigator.clipboard.writeText(tunnelState.publicAddress);
      setCopiedIp(true);
      setTimeout(() => setCopiedIp(false), 1800);
      onToast('success', 'Address Copied', tunnelState.publicAddress);
    } catch {
      onToast('error', 'Clipboard Blocked', 'Copy address manually: ' + tunnelState.publicAddress);
    }
  };

  const handleCopyInvite = async () => {
    if (!tunnelState.publicAddress) {
      onToast('info', 'Start Tunnel First', 'Start a public TCP tunnel before generating a friend invite.');
      return;
    }
    setIsCopyingInvite(true);
    try {
      let shareCode: string | null = null;
      if (activeInstance && installedModsCount > 0) {
        try {
          const exported = await window.api.modpacks.exportShareCode(
            activeInstance.rootPath,
            {
              name: `${activeInstance.name} Co-Op Pack`,
              versionId: '1.0.0',
              summary: 'Generated via SculkDock Co-Op Hub',
              includeShadersAndResourcePacks: false,
              includeSafeConfigs: false,
            },
            activeLoader,
            activeVersion
          );
          shareCode = exported.shareCode || null;
        } catch {
          shareCode = null;
        }
      }

      const message = formatCoopInviteMessage({
        address: tunnelState.publicAddress,
        loader: activeLoader,
        mcVersion: activeVersion,
        syncCode: shareCode,
      });

      await navigator.clipboard.writeText(message);
      onToast(
        'success',
        shareCode ? 'Full Co-Op Invite Copied!' : 'Co-Op IP Invite Copied',
        shareCode
          ? 'Includes live IP + SD1 Modpack Sync Code for your friends.'
          : 'Live server address copied. Friends can paste it in Minecraft Multiplayer.'
      );
    } catch (err: any) {
      onToast('error', 'Copy Invite Failed', err?.message || 'Clipboard write failed.');
    } finally {
      setIsCopyingInvite(false);
    }
  };

  const handlePingAddress = async (targetAddress?: string) => {
    const raw = (targetAddress ?? parsedInvite?.address ?? joinInput).trim();
    let parsed: { host: string; port: number };
    try {
      parsed = parseHostPort(raw);
    } catch (err: any) {
      onToast('error', 'Invalid Server Address', err?.message || 'Enter host:port (e.g. abc.run.pinggy-free.link:12345).');
      return;
    }

    setIsPinging(true);
    try {
      const result = await window.api.coop.pingServer(parsed.host, parsed.port);
      setPingResult(result);
      if (targetAddress) {
        setJoinInput(targetAddress);
      }
      if (!result.online && result.error) {
        onToast('info', 'Server Unreachable', result.error);
      }
    } catch (err: any) {
      setPingResult({
        online: false,
        host: parsed.host,
        port: parsed.port,
        latencyMs: null,
        error: err?.message || 'Ping failed',
      });
    } finally {
      setIsPinging(false);
    }
  };

  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        onToast('info', 'Clipboard Empty', 'Copy a SculkDock invite or server IP first.');
        return;
      }
      setJoinInput(text);
      const parsed = parseCoopInviteText(text);
      if (parsed?.address) {
        await handlePingAddress(parsed.address);
      }
    } catch {
      onToast('error', 'Clipboard Read Blocked', 'Paste the invite text directly into the box below.');
    }
  };

  const handleImportDetectedShareCode = async () => {
    if (!parsedInvite?.syncCode) return;
    if (!activeInstance) {
      onToast('info', 'Select Instance First', 'Choose a target Minecraft instance before syncing mods.');
      onOpenInstanceModal();
      return;
    }
    setIsImportingShareCode(true);
    try {
      await onImportShareCode(parsedInvite.syncCode);
    } finally {
      setIsImportingShareCode(false);
    }
  };

  const isRunning = tunnelState.status === 'online';
  const isConnecting = tunnelState.status === 'connecting';

  return (
    <div className="space-y-5 pb-10">
      {/* Hero Banner */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="mc-panel p-5"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 shrink-0 bg-[#121614] border-2 border-black flex items-center justify-center shadow-inner">
              <McLanIcon className="w-7 h-7" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="font-mc text-xl font-bold tracking-wide mc-panel-text">
                  Play Together
                </h2>
                <span
                  data-testid="coop-status-badge"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-bold font-mono border-2 border-black ${
                    isRunning
                      ? 'bg-[#193b14] text-[#86efac]'
                      : isConnecting
                        ? 'bg-[#3b2f0f] text-[#fde047]'
                        : tunnelState.status === 'error'
                          ? 'bg-[#451212] text-[#fca5a5]'
                          : 'bg-[#121614] text-[#9ec4bb]'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isRunning
                        ? 'bg-[#55ff55] animate-pulse'
                        : isConnecting
                          ? 'bg-[#fde047] animate-pulse'
                          : tunnelState.status === 'error'
                            ? 'bg-[#ef4444]'
                            : 'bg-[#64748b]'
                    }`}
                  />
                  {isRunning
                    ? 'WORLD ONLINE'
                    : isConnecting
                      ? 'CONNECTING...'
                      : tunnelState.status === 'error'
                        ? 'CONNECTION ERROR'
                        : 'READY TO HOST'}
                </span>
              </div>
              <p className="text-xs mc-panel-muted mt-1 max-w-2xl">
                Share your Minecraft <strong className="mc-panel-text">Open to LAN</strong> world or host a world from this PC — no router settings needed. Share a Modpack Invite Code so friends match your mods.
              </p>
            </div>
          </div>

          {/* Active Instance Pill */}
          <div className="flex items-center gap-2 shrink-0">
            {activeInstance ? (
              <div className="bg-[#121614] border-2 border-black px-3 py-2 text-xs font-mono text-[#d8efe9]">
                <div className="text-[10px] uppercase tracking-wider text-[#56f2e2]">Active World Instance</div>
                <div className="font-bold truncate max-w-[200px]">
                  {activeInstance.name} ({activeLoader} {activeVersion})
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenInstanceModal}
                className="mc-btn px-3 py-2 text-xs font-bold"
              >
                Select Instance
              </button>
            )}
          </div>
        </div>

        {/* Sub-Tabs: Host & Join Tunnel | Friends Squad */}
        <div className="flex flex-wrap items-center gap-2 pt-4 mt-4 border-t-2 border-black/20">
          <button
            type="button"
            onClick={() => setCoopSubTab('tunnel')}
            data-testid="coop-tab-tunnel"
            className={`px-4 py-2 text-xs font-mc font-bold flex items-center gap-2 ${
              coopSubTab === 'tunnel' ? 'mc-btn-green' : 'mc-btn'
            }`}
          >
            <Radio size={14} />
            Share LAN World
          </button>

          <button
            type="button"
            onClick={() => setCoopSubTab('server')}
            data-testid="coop-tab-server"
            className={`px-4 py-2 text-xs font-mc font-bold flex items-center gap-2 ${
              coopSubTab === 'server' ? 'mc-btn-green' : 'mc-btn'
            }`}
          >
            <Server size={14} />
            Host a World
            <span className="px-1.5 py-0.5 text-[10px] font-mono bg-[#121614] text-[#56f2e2] border border-black">
              EASY
            </span>
          </button>

          <button
            type="button"
            onClick={() => setCoopSubTab('squad')}
            data-testid="coop-tab-squad"
            className={`px-4 py-2 text-xs font-mc font-bold flex items-center gap-2 ${
              coopSubTab === 'squad' ? 'mc-btn-green' : 'mc-btn'
            }`}
          >
            <Users size={14} />
            Friends &amp; Mod Sync
            {(squadCounts.hosting > 0 || squadCounts.requests > 0) && (
              <span className="px-1.5 py-0.5 text-[10px] font-mono bg-[#121614] text-[#86efac] border border-black">
                {squadCounts.hosting > 0 ? `${squadCounts.hosting} Live` : ''}
                {squadCounts.hosting > 0 && squadCounts.requests > 0 ? ' · ' : ''}
                {squadCounts.requests > 0 ? `${squadCounts.requests} Req` : ''}
              </span>
            )}
          </button>
        </div>
      </motion.section>

      {coopSubTab === 'squad' ? (
        <FriendsSquadSection
          activeTunnelAddress={tunnelState.status === 'online' ? tunnelState.publicAddress : null}
          activeLoader={activeLoader}
          activeVersion={activeVersion}
          instanceRoot={activeInstance?.rootPath}
          onImportShareCode={onImportShareCode}
          onLaunchJoinServer={onLaunchJoinServer}
          onToast={onToast}
          onSquadCountChange={(hosting, requests) =>
            setSquadCounts((prev) =>
              prev.hosting === hosting && prev.requests === requests
                ? prev
                : { hosting, requests }
            )
          }
        />
      ) : coopSubTab === 'server' ? (
        <LocalServerView
          activeVersion={activeVersion}
          tunnelState={tunnelState}
          onTunnelStateUpdate={(next) => setTunnelState(next)}
          onToast={onToast}
        />
      ) : (
      /* Main 2-Column Co-Op Workspace */
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT: HOST WORLD & TCP TUNNEL */}
        <section className="lg:col-span-7 mc-panel p-5 space-y-5">
          <div className="flex items-center justify-between gap-3 border-b-2 border-black/20 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 bg-[#121614] border-2 border-black flex items-center justify-center text-[#56f2e2]">
                <Radio size={16} />
              </div>
              <div>
                <h3 className="font-mc text-base font-bold mc-panel-text">Share Your Open World</h3>
                <p className="text-xs mc-panel-muted">
                  1. Open your world to LAN · 2. Pick a connection · 3. Share the address with friends
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => scanLanPorts(false)}
              disabled={isScanningPorts}
              data-testid="coop-scan-ports-btn"
              className="mc-btn px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <RefreshCw size={13} className={isScanningPorts ? 'animate-spin' : ''} />
              {isScanningPorts ? 'Scanning...' : 'Scan Ports'}
            </button>
          </div>

          {/* Step 1: Local Port Selection */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="coop-local-port-input"
                className="font-mc text-xs font-bold uppercase tracking-wider mc-panel-text"
              >
                1. Local Minecraft Port
              </label>
              <button
                type="button"
                onClick={() => {
                  setHasCustomPortInput(true);
                  setLocalPortInput('25565');
                }}
                disabled={isRunning || isConnecting}
                className="text-[11px] font-mono px-2 py-0.5 bg-[#121614] text-[#56f2e2] border border-black hover:bg-[#19333a] disabled:opacity-50"
              >
                Use Default 25565
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                id="coop-local-port-input"
                type="number"
                min={1024}
                max={65535}
                value={localPortInput}
                disabled={isRunning || isConnecting}
                onChange={(e) => {
                  setHasCustomPortInput(true);
                  setLocalPortInput(e.target.value);
                }}
                placeholder="25565"
                className="mc-well w-full sm:w-40 px-3 py-2 font-mono text-sm font-bold text-[#f8fafc] placeholder:text-[#7c948d] disabled:opacity-60"
              />

              <div className="flex-1 flex flex-wrap items-center gap-1.5">
                {lanPorts.length === 0 ? (
                  <span className="text-xs mc-panel-muted">
                    No active LAN port found in <code className="font-mono">logs/latest.log</code> yet. Click <strong className="mc-panel-text">Open to LAN</strong> in Minecraft, then hit Scan.
                  </span>
                ) : (
                  lanPorts.map((cand) => {
                    const selected = localPortInput === String(cand.port);
                    return (
                      <button
                        key={`${cand.source}-${cand.port}`}
                        type="button"
                        disabled={isRunning || isConnecting}
                        onClick={() => {
                          setHasCustomPortInput(true);
                          setLocalPortInput(String(cand.port));
                        }}
                        data-testid={`lan-port-chip-${cand.port}`}
                        className={`px-2.5 py-1 text-xs font-mono border-2 border-black transition-colors flex items-center gap-1.5 ${
                          selected
                            ? 'bg-[#0d2229] text-[#56f2e2] font-bold'
                            : 'bg-[#181d1b] text-[#cbd5e1] hover:bg-[#232b28]'
                        } disabled:opacity-60`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            cand.online ? 'bg-[#55ff55]' : 'bg-[#fbbf24]'
                          }`}
                        />
                        <span>:{cand.port}</span>
                        <span className="text-[10px] opacity-80">
                          {cand.source === 'latest_log' ? 'LAN Log' : cand.label}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Step 2: Multiplayer Connection */}
          <div className="space-y-2.5">
            <div className="font-mc text-xs font-bold uppercase tracking-wider mc-panel-text">
              2. Multiplayer Connection
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Pinggy Built-in */}
              <button
                type="button"
                disabled={isRunning || isConnecting}
                onClick={() => setProvider('pinggy')}
                data-testid="provider-pinggy"
                className={`text-left p-3 border-2 border-black transition-all ${
                  provider === 'pinggy'
                    ? 'bg-[#0d2229] text-white ring-2 ring-[#56f2e2]/60'
                    : 'bg-[#181d1b] text-[#cbd5e1] hover:bg-[#202724]'
                } disabled:opacity-60`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mc text-sm font-bold text-[#56f2e2]">
                    Pinggy Free TCP
                  </span>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 bg-[#193b14] text-[#86efac] border border-black">
                    BUILT-IN
                  </span>
                </div>
                <p className="text-[11px] text-[#b8d4cd] mt-1">
                  Native OpenSSH + JS fallback via <code className="font-mono">free.pinggy.io:443</code>. Zero extra installs.
                </p>
              </button>

              {/* Bore CLI */}
              <button
                type="button"
                disabled={isRunning || isConnecting}
                onClick={() => setProvider('bore')}
                data-testid="provider-bore"
                className={`text-left p-3 border-2 border-black transition-all ${
                  provider === 'bore'
                    ? 'bg-[#0d2229] text-white ring-2 ring-[#56f2e2]/60'
                    : 'bg-[#181d1b] text-[#cbd5e1] hover:bg-[#202724]'
                } disabled:opacity-60`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mc text-sm font-bold text-[#e2e8f0]">
                    Bore CLI (bore.pub)
                  </span>
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.5 border border-black ${
                      toolsStatus?.boreInstalled
                        ? 'bg-[#193b14] text-[#86efac]'
                        : 'bg-[#2a1f16] text-[#fdba74]'
                    }`}
                  >
                    {toolsStatus?.boreInstalled ? 'INSTALLED' : 'CLI OPTIONAL'}
                  </span>
                </div>
                <p className="text-[11px] text-[#b8d4cd] mt-1">
                  Ultra-low latency Rust relay via local <code className="font-mono">bore.exe</code> if installed on PATH.
                </p>
              </button>
            </div>

            {provider === 'pinggy' && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowAdvancedToken((v) => !v)}
                  className="text-xs font-mono mc-panel-muted underline hover:opacity-100"
                >
                  {showAdvancedToken ? 'Hide Pinggy Pro Token' : '+ Have a Pinggy Pro persistent token? (Optional)'}
                </button>
                {showAdvancedToken && (
                  <input
                    type="password"
                    value={pinggyToken}
                    disabled={isRunning || isConnecting}
                    onChange={(e) => setPinggyToken(e.target.value)}
                    placeholder="Optional Pinggy Pro token (for custom persistent subdomain)"
                    className="mc-well w-full mt-2 px-3 py-2 font-mono text-xs text-[#f8fafc] placeholder:text-[#7c948d]"
                  />
                )}
              </div>
            )}
          </div>

          {/* Start / Stop Control */}
          <div className="pt-1 flex flex-col sm:flex-row gap-3">
            {!isRunning && !isConnecting ? (
              <button
                type="button"
                onClick={handleStartTunnel}
                data-testid="coop-start-tunnel-btn"
                className="mc-btn-green flex-1 px-4 py-3 font-mc text-sm font-bold flex items-center justify-center gap-2"
              >
                <Play size={16} />
                Start Sharing World
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStopTunnel}
                data-testid="coop-stop-tunnel-btn"
                className="mc-btn-danger flex-1 px-4 py-3 font-mc text-sm font-bold flex items-center justify-center gap-2"
              >
                <Square size={16} />
                {isConnecting ? 'Cancel Connection' : 'Stop Sharing World'}
              </button>
            )}
          </div>

          {tunnelState.error && (
            <div className="bg-[#451212] border-2 border-black px-3.5 py-2.5 text-xs text-[#fecaca] flex items-start gap-2">
              <AlertTriangle size={15} className="shrink-0 mt-0.5 text-[#f87171]" />
              <div>
                <div className="font-bold">Tunnel Notice</div>
                <div className="font-mono mt-0.5">{tunnelState.error}</div>
              </div>
            </div>
          )}

          {/* Live Endpoint & Invite Box */}
          <div className="bg-[#121614] border-2 border-black p-4 space-y-3.5 text-white">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#56f2e2]">
                Public Server Address
              </span>
              {isRunning && (
                <div className="flex items-center gap-3 text-[11px] font-mono text-[#9ec4bb]">
                  <span>Port :{tunnelState.localPort}</span>
                  <span>Uptime {formatUptime(tunnelState.startedAt, nowMs)}</span>
                  <span>Relays {tunnelState.activeConnections}</span>
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div
                data-testid="coop-public-address"
                className="flex-1 bg-[#090c0b] border-2 border-black px-3 py-2.5 font-mono text-sm font-bold select-all truncate text-[#86efac]"
              >
                {tunnelState.publicAddress ||
                  (isConnecting
                    ? 'Negotiating public TCP endpoint...'
                    : 'Start tunnel above to generate a live address')}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={!tunnelState.publicAddress}
                  onClick={handleCopyPublicIp}
                  data-testid="coop-copy-ip-btn"
                  className="mc-btn px-3 py-2 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
                >
                  {copiedIp ? <Check size={14} /> : <Copy size={14} />}
                  {copiedIp ? 'Copied' : 'Copy IP'}
                </button>
                <button
                  type="button"
                  disabled={!tunnelState.publicAddress || isPinging}
                  onClick={() => handlePingAddress(tunnelState.publicAddress || undefined)}
                  className="mc-btn px-3 py-2 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
                >
                  <Activity size={14} />
                  Ping
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={!tunnelState.publicAddress || isCopyingInvite}
              onClick={handleCopyInvite}
              data-testid="coop-copy-invite-btn"
              className="mc-btn-sculk w-full px-4 py-2.5 text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-40"
            >
              <Package size={15} />
              {isCopyingInvite
                ? 'Bundling Co-Op Invite + Modpack Code...'
                : 'Copy Full Co-Op Friend Invite (IP + SD1 Mod Sync)'}
            </button>
          </div>

          {/* Offline / Invalid Session Quick Fix */}
          <div className="bg-[#1b1a14] border-2 border-black px-3.5 py-3 text-xs text-[#fde68a] space-y-2">
            <div className="flex items-start gap-2">
              <AlertTriangle size={14} className="shrink-0 mt-0.5 text-[#fbbf24]" />
              <div>
                <div className="font-bold text-[#fef3c7]">
                  Friend seeing &ldquo;Failed to log in: Invalid session&rdquo;?
                </div>
                <p className="text-[11px] text-[#e7e5e4] mt-0.5 leading-relaxed">
                  That means the tunnel worked, but Minecraft&apos;s default <strong className="text-white">Open to LAN</strong> enforces Microsoft login verification. For official accounts, restart both launchers. For offline/legacy launchers, either host a local <code className="font-mono text-[#86efac]">server.jar</code> with <code className="font-mono text-[#86efac]">online-mode=false</code>, or install a host-only LAN toggle mod and set <strong className="text-white">Online Mode: OFF</strong>.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 pl-5">
              <button
                type="button"
                onClick={() => onBrowseCoopMods('Custom LAN')}
                className="mc-btn px-2.5 py-1 text-[11px] font-bold flex items-center gap-1"
              >
                <Search size={11} />
                Custom LAN (Fabric/Quilt)
              </button>
              <button
                type="button"
                onClick={() => onBrowseCoopMods('LAN Server Properties')}
                className="mc-btn px-2.5 py-1 text-[11px] font-bold flex items-center gap-1"
              >
                <Search size={11} />
                LAN Server Properties (Forge/NeoForge)
              </button>
            </div>
          </div>

          {/* Relay Log Console */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono mc-panel-muted">
              <span className="flex items-center gap-1.5 font-bold">
                <Terminal size={13} />
                Relay Session Log
              </span>
              <span>{tunnelState.logs.length} lines</span>
            </div>
            <div className="bg-[#090c0b] border-2 border-black p-3 font-mono text-[11px] text-[#a7f3d0] max-h-36 overflow-y-auto space-y-1">
              {tunnelState.logs.length === 0 ? (
                <div className="text-[#64748b]">Waiting for tunnel launch...</div>
              ) : (
                tunnelState.logs.map((line, i) => (
                  <div key={`${i}-${line.slice(0, 12)}`} className="break-all leading-relaxed">
                    {line}
                  </div>
                ))
              )}
            </div>
          </div>
        </section>

        {/* RIGHT: JOIN FRIEND / PINGER & IN-GAME MODS */}
        <div className="lg:col-span-5 space-y-5">
          {/* Join Friend & Live Server Pinger */}
          <section className="mc-panel p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b-2 border-black/20 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 bg-[#121614] border-2 border-black flex items-center justify-center text-[#86efac]">
                  <Globe size={16} />
                </div>
                <div>
                  <h3 className="font-mc text-base font-bold mc-panel-text">Join &amp; Live Server Pinger</h3>
                  <p className="text-xs mc-panel-muted">
                    Paste a friend&apos;s invite or test any server IP
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handlePasteFromClipboard}
                className="mc-btn px-2.5 py-1.5 text-xs font-bold flex items-center gap-1.5"
              >
                <ClipboardPaste size={13} />
                Paste
              </button>
            </div>

            <div className="space-y-2.5">
              <textarea
                rows={3}
                value={joinInput}
                onChange={(e) => setJoinInput(e.target.value)}
                data-testid="coop-join-input"
                placeholder="Paste Co-Op Invite message OR server address (e.g. abc-123.run.pinggy-free.link:33441)"
                className="mc-well w-full px-3 py-2 font-mono text-xs text-[#f8fafc] placeholder:text-[#7c948d] resize-none"
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isPinging || !parsedInvite?.address}
                  onClick={() => handlePingAddress()}
                  data-testid="coop-ping-btn"
                  className="mc-btn-green flex-1 px-3 py-2 text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-45"
                >
                  <Wifi size={14} />
                  {isPinging ? 'Pinging...' : 'Ping Server Status'}
                </button>

                {parsedInvite?.syncCode && (
                  <button
                    type="button"
                    disabled={isImportingShareCode}
                    onClick={handleImportDetectedShareCode}
                    data-testid="coop-sync-mods-btn"
                    className="mc-btn-sculk flex-1 px-3 py-2 text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <McAnvilIcon className="w-3.5 h-3.5" />
                    {isImportingShareCode ? 'Inspecting...' : 'Sync Friend Mods'}
                  </button>
                )}

                {parsedInvite?.address && onLaunchJoinServer && (
                  <button
                    type="button"
                    onClick={() => onLaunchJoinServer(parsedInvite.host, parsedInvite.port)}
                    data-testid="coop-launch-join-btn"
                    className="mc-btn-green w-full px-3 py-2 text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <Play size={14} className="fill-current" />
                    Launch Minecraft &amp; Join ({parsedInvite.address})
                  </button>
                )}
              </div>

              {(parsedInvite?.address || parsedInvite?.syncCode) && (
                <div className="flex flex-wrap gap-1.5 text-[11px] font-mono">
                  {parsedInvite?.address && (
                    <span className="bg-[#121614] text-[#56f2e2] border border-black px-2 py-0.5">
                      IP: {parsedInvite.address}
                    </span>
                  )}
                  {parsedInvite?.syncCode && (
                    <span className="bg-[#193b14] text-[#86efac] border border-black px-2 py-0.5">
                      SD1 Sync Code Detected
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Live Ping Card */}
            {pingResult && (
              <div
                data-testid="coop-ping-result"
                className="bg-[#121614] border-2 border-black p-3.5 text-white space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 bg-[#1e2623] border border-black flex items-center justify-center shrink-0">
                      <McChestIcon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-mono text-xs font-bold truncate text-[#e2e8f0]">
                        {pingResult.host}:{pingResult.port}
                      </div>
                      <div className="text-xs text-[#9ec4bb] truncate">
                        {pingResult.motd || (pingResult.online ? 'A Minecraft Server' : 'Server unreachable')}
                      </div>
                    </div>
                  </div>

                  <span
                    className={`shrink-0 px-2 py-0.5 text-[11px] font-mono font-bold border border-black ${
                      pingResult.online
                        ? 'bg-[#193b14] text-[#86efac]'
                        : 'bg-[#451212] text-[#fca5a5]'
                    }`}
                  >
                    {pingResult.online ? `${pingResult.latencyMs ?? '--'} ms` : 'OFFLINE'}
                  </span>
                </div>

                {pingResult.online ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#cbd5e1] border-t border-white/10 pt-2">
                    <span>
                      Players: <strong>{pingResult.playersOnline ?? 0}/{pingResult.playersMax ?? 20}</strong>
                    </span>
                    <span>Version: {pingResult.versionName || 'Unknown'}</span>
                  </div>
                ) : (
                  <div className="text-[11px] font-mono text-[#fca5a5] border-t border-white/10 pt-2">
                    {pingResult.error || 'Verify Minecraft is Open to LAN and the tunnel is active.'}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* In-Game Co-Op Companion Mods */}
          <section className="mc-panel p-5 space-y-3">
            <div>
              <h3 className="font-mc text-base font-bold mc-panel-text">
                Co-Op Companion Mods
              </h3>
              <p className="text-xs mc-panel-muted mt-0.5">
                Prefer in-game P2P relays or proximity voice? Browse these top Modrinth Co-Op mods directly:
              </p>
            </div>

            <div className="space-y-2">
              {[
                {
                  name: 'Custom LAN',
                  badge: 'Offline LAN Fix (Fabric)',
                  desc: 'Adds Online Mode OFF, custom port, and whitelist controls inside Open to LAN.',
                },
                {
                  name: 'LAN Server Properties',
                  badge: 'Offline LAN Fix (Forge)',
                  desc: 'Lets Forge/NeoForge hosts disable Microsoft session checks on Open to LAN worlds.',
                },
                {
                  name: 'e4mc',
                  badge: 'Zero-Config LAN Mod',
                  desc: 'Opens singleplayer LAN worlds to a public domain directly from Minecraft chat.',
                },
                {
                  name: 'Simple Voice Chat',
                  badge: 'Proximity Voice',
                  desc: 'Crystal-clear in-game spatial voice chat with friends inside Co-Op worlds.',
                },
                {
                  name: 'SkinRestorer',
                  badge: 'LAN Skin Fix',
                  desc: 'Keeps custom skins visible for everyone on offline/LAN co-op worlds.',
                },
              ].map((item) => (
                <div
                  key={item.name}
                  className="bg-[#181d1b] border-2 border-black p-3 flex items-center justify-between gap-3 text-white"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mc text-sm font-bold text-[#e2e8f0]">{item.name}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 bg-[#0d2229] text-[#56f2e2] border border-black">
                        {item.badge}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#9ec4bb] mt-0.5">{item.desc}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onBrowseCoopMods(item.name)}
                    className="mc-btn px-2.5 py-1.5 text-xs font-bold shrink-0 flex items-center gap-1"
                  >
                    <Search size={12} />
                    Browse
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
      )}
    </div>
  );
};
