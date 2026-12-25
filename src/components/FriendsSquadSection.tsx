import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  UserPlus,
  Copy,
  Check,
  RefreshCw,
  Eye,
  EyeOff,
  Server,
  Play,
  Trash2,
  Activity,
  Users,
  ShieldCheck,
} from 'lucide-react';
import { FriendsState, ModLoader } from '../types';
import { parseHostPort } from '../utils/coopHelpers';
import { McAnvilIcon } from './McIcons';

interface FriendsSquadSectionProps {
  activeTunnelAddress: string | null;
  activeLoader: ModLoader;
  activeVersion: string;
  instanceRoot?: string;
  onImportShareCode: (shareCode: string) => Promise<void>;
  onLaunchJoinServer?: (host: string, port: number) => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', title: string, desc?: string) => void;
  onSquadCountChange?: (hostingCount: number, requestsCount: number) => void;
}

export const FriendsSquadSection: React.FC<FriendsSquadSectionProps> = ({
  activeTunnelAddress,
  activeLoader,
  activeVersion,
  instanceRoot,
  onImportShareCode,
  onLaunchJoinServer,
  onToast,
  onSquadCountChange,
}) => {
  const [friendsState, setFriendsState] = useState<FriendsState | null>(null);
  const [addInput, setAddInput] = useState('');
  const [relayInput, setRelayInput] = useState('');
  const [showRelayConfig, setShowRelayConfig] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [copiedCard, setCopiedCard] = useState(false);
  const [pingingCode, setPingingCode] = useState<string | null>(null);
  const [diffCodeInput, setDiffCodeInput] = useState('');
  const [diffResult, setDiffResult] = useState<{
    packName: string;
    mcVersion: string;
    matchingCount: number;
    missing: Array<{ fileName: string }>;
    extra: string[];
    inSync: boolean;
  } | null>(null);
  const [disableExtrasOnSync, setDisableExtrasOnSync] = useState(false);
  const [diffBusy, setDiffBusy] = useState(false);
  const onSquadCountChangeRef = useRef(onSquadCountChange);
  useEffect(() => {
    onSquadCountChangeRef.current = onSquadCountChange;
  }, [onSquadCountChange]);

  const refreshState = useCallback(async () => {
    try {
      let s = await window.api.friends.getState();
      setFriendsState(s);
      setRelayInput(s.identity.relayUrl || '');
      if (s.identity.relayUrl) {
        s = await window.api.friends.syncRelay().catch(() => s);
        setFriendsState(s);
      }
      const hostingCount = s.friends.filter((f) => f.status === 'hosting').length;
      onSquadCountChangeRef.current?.(hostingCount, s.incomingRequests.length);
    } catch (err) {
      console.error('Failed loading friends state:', err);
    }
  }, []);

  useEffect(() => {
    refreshState();
  }, [refreshState]);

  useEffect(() => {
    if (!friendsState) return;
    const hostingCount = friendsState.friends.filter((f) => f.status === 'hosting').length;
    onSquadCountChangeRef.current?.(hostingCount, friendsState.incomingRequests.length);
  }, [friendsState]);

  // Background 15s presence poll ONLY when user configured a Relay server AND window is visible
  useEffect(() => {
    if (!friendsState?.identity.relayUrl) return;
    const id = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      window.api.friends
        .syncRelay()
        .then((next) => {
          setFriendsState(next);
          const hostingCount = next.friends.filter((f) => f.status === 'hosting').length;
          onSquadCountChangeRef.current?.(hostingCount, next.incomingRequests.length);
        })
        .catch(() => {});
    }, 15000);
    return () => clearInterval(id);
  }, [friendsState?.identity.relayUrl]);

  const handleToggleVisibility = async () => {
    if (!friendsState) return;
    setIsBusy(true);
    try {
      const next = await window.api.friends.updateProfile({
        sharePresence: !friendsState.identity.sharePresence,
      });
      setFriendsState(next);
      onToast(
        'info',
        next.identity.sharePresence ? 'Visible to Friends' : 'Invisible / Solo Mode',
        next.identity.sharePresence
          ? 'Your Co-Op sessions can appear on approved friends lists.'
          : 'Live status paused — friends see you as Offline.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleCopyMyCard = async () => {
    setIsBusy(true);
    try {
      const card = await window.api.friends.exportMyCard(
        activeTunnelAddress
          ? {
              liveAddress: activeTunnelAddress,
              mcVersion: activeVersion,
              loader: activeLoader,
            }
          : undefined
      );
      await navigator.clipboard.writeText(card);
      setCopiedCard(true);
      setTimeout(() => setCopiedCard(false), 1800);
      onToast(
        'success',
        'Friend Card Copied!',
        activeTunnelAddress
          ? 'Signed card includes your live Co-Op tunnel address!'
          : 'Send this SD-FR1 card to a friend so they can add you cleanly.'
      );
    } catch (err: any) {
      onToast('error', 'Copy Card Failed', err?.message || 'Could not export Friend Card.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = addInput.trim();
    if (!raw) return;
    setIsBusy(true);
    try {
      const isPlainFriendCode = /^[A-Za-z0-9_]{3,16}#[A-Za-z0-9]{4}$/.test(raw);
      if (isPlainFriendCode) {
        const next = await window.api.friends.sendRelayRequest(raw);
        setFriendsState(next);
        setAddInput('');
        onToast('success', 'Friend Request Sent', `Waiting for ${raw} to accept.`);
      } else {
        const res = await window.api.friends.addFromInput(raw);
        setFriendsState(res.state);
        setAddInput('');
        onToast(
          'success',
          res.mode === 'card' ? 'Verified Friend Added!' : 'Squad Friend Added!',
          'You can now ping or join them in 1 click.'
        );
      }
    } catch (err: any) {
      onToast('error', 'Could Not Add Friend', err?.message || 'Check the Friend Card or Code.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSaveRelay = async () => {
    setIsBusy(true);
    try {
      const updated = await window.api.friends.configureRelay(relayInput.trim());
      if (updated.identity.relayUrl) {
        const synced = await window.api.friends.syncRelay();
        setFriendsState(synced);
        onToast(
          synced.relayConnected ? 'success' : 'info',
          synced.relayConnected ? 'Relay Connected' : 'Relay Saved',
          synced.lastSyncError || `Connected to ${synced.identity.relayUrl}`
        );
      } else {
        setFriendsState(updated);
        onToast('info', 'Zero-Server Card Mode Active', 'Relay disconnected — works locally via Friend Cards.');
      }
    } catch (err: any) {
      onToast('error', 'Invalid Relay URL', err?.message || 'Relay must use HTTPS.');
    } finally {
      setIsBusy(false);
    }
  };

  const handlePingFriend = async (friendCode: string) => {
    setPingingCode(friendCode);
    try {
      const next = await window.api.friends.pingFriend(friendCode);
      setFriendsState(next);
    } finally {
      setPingingCode(null);
    }
  };

  const handleAcceptRequest = async (fromCode: string) => {
    setIsBusy(true);
    try {
      const next = await window.api.friends.acceptRelayRequest(fromCode);
      setFriendsState(next);
      onToast('success', 'Friend Accepted!', `${fromCode} added to your Squad.`);
    } catch (err: any) {
      onToast('error', 'Accept Failed', err?.message || 'Could not accept friend request.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleRemoveFriend = async (friendCode: string) => {
    const next = await window.api.friends.removeFriend(friendCode, false);
    setFriendsState(next);
    onToast('info', 'Friend Removed', `${friendCode} removed from your list.`);
  };

  const handleJoinFriend = async (liveAddress?: string) => {
    if (!liveAddress || !onLaunchJoinServer) return;
    try {
      const parsed = parseHostPort(liveAddress);
      await onLaunchJoinServer(parsed.host, parsed.port);
    } catch (err: any) {
      onToast('error', 'Invalid Friend Address', err?.message || 'Cannot parse server host:port.');
    }
  };

  if (!friendsState) {
    return <div className="mc-panel p-6 h-48 shimmer-mask" />;
  }

  return (
    <div className="space-y-5" data-testid="friends-squad-section">
      {/* Identity & Copy My Friend Card */}
      <section className="mc-panel p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
            <img
              src={`https://minotar.net/helm/${encodeURIComponent(friendsState.identity.displayName)}/64.png`}
              alt={friendsState.identity.displayName}
              className="w-11 h-11 bg-[#121614] border-2 border-black shrink-0"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  data-testid="friends-my-code"
                  className="font-mc text-base font-bold mc-panel-text truncate"
                >
                  {friendsState.identity.friendCode}
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 bg-[#193b14] text-[#86efac] border border-black flex items-center gap-1">
                  <ShieldCheck size={11} /> VERIFIED ID
                </span>
              </div>
              <p className="text-xs mc-panel-muted mt-0.5">
                {friendsState.identity.relayUrl
                  ? 'Live friend status enabled.'
                  : 'No account needed: exchange Friend Cards with friends to play together.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 xl:shrink-0">
            <button
              type="button"
              disabled={isBusy}
              onClick={handleToggleVisibility}
              data-testid="friends-visibility-btn"
              className={`px-3 py-2 text-xs font-bold border-2 border-black flex items-center gap-1.5 ${
                friendsState.identity.sharePresence
                  ? 'bg-[#193b14] text-[#86efac]'
                  : 'bg-[#1f2422] text-[#cbd5e1]'
              }`}
            >
              {friendsState.identity.sharePresence ? <Eye size={13} /> : <EyeOff size={13} />}
              {friendsState.identity.sharePresence ? 'Visible to Squad' : 'Invisible'}
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={handleCopyMyCard}
              data-testid="friends-copy-card-btn"
              className="mc-btn-sculk px-3 py-2 text-xs font-bold flex items-center gap-1.5"
            >
              {copiedCard ? <Check size={13} /> : <Copy size={13} />}
              {copiedCard ? 'Card Copied!' : 'Copy My Friend Card'}
            </button>

            <button
              type="button"
              onClick={() => setShowRelayConfig((v) => !v)}
              data-testid="friends-relay-toggle-btn"
              className="mc-btn px-3 py-2 text-xs font-bold flex items-center gap-1.5"
            >
              <Server size={13} />
              Relay Setup
            </button>
          </div>
        </div>

        {/* Collapsible Cloudflare Relay Setup */}
        {showRelayConfig && (
          <div className="bg-[#121614] border-2 border-black p-4 space-y-2.5 text-white">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mc text-xs font-bold text-[#56f2e2]">
                Optional Live Relay URL (Cloudflare Worker — relay/worker.ts)
              </span>
              <span
                className={`text-[10px] font-mono px-2 py-0.5 border border-black ${
                  friendsState.relayConnected
                    ? 'bg-[#193b14] text-[#86efac]'
                    : 'bg-[#1e2623] text-[#9ec4bb]'
                }`}
              >
                {friendsState.relayConnected ? 'SYNCED' : 'LOCAL CARD MODE'}
              </span>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={relayInput}
                onChange={(e) => setRelayInput(e.target.value)}
                placeholder="https://sculkdock-friends-relay.<you>.workers.dev (leave blank for serverless)"
                className="mc-well flex-1 px-3 py-2 font-mono text-xs text-[#f8fafc] placeholder:text-[#7c948d]"
              />
              <button
                type="button"
                disabled={isBusy}
                onClick={handleSaveRelay}
                className="mc-btn-green px-4 py-2 text-xs font-bold shrink-0"
              >
                Save &amp; Sync
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Add Friend + Squad Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Add Friend & Pending Requests */}
        <section className="lg:col-span-5 mc-panel p-5 space-y-4">
          <div className="flex items-center gap-2.5 border-b-2 border-black/20 pb-3">
            <div className="w-8 h-8 bg-[#121614] border-2 border-black flex items-center justify-center text-[#56f2e2]">
              <UserPlus size={16} />
            </div>
            <div>
              <h3 className="font-mc text-base font-bold mc-panel-text">Add Friend to Squad</h3>
              <p className="text-xs mc-panel-muted">
                Paste a Friend Card (SD-FR1:...), Co-Op IP, or Name#XXXX code
              </p>
            </div>
          </div>

          <form onSubmit={handleAddFriend} className="space-y-2.5">
            <input
              type="text"
              value={addInput}
              onChange={(e) => setAddInput(e.target.value)}
              data-testid="friends-add-input"
              placeholder="Paste SD-FR1:... Card OR Name#XXXX OR IP:Port"
              className="mc-well w-full px-3 py-2.5 font-mono text-xs text-[#f8fafc] placeholder:text-[#7c948d]"
            />
            <button
              type="submit"
              disabled={isBusy || !addInput.trim()}
              data-testid="friends-add-submit-btn"
              className="mc-btn-green w-full px-4 py-2.5 text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-45"
            >
              <UserPlus size={14} />
              Add Friend / Send Request
            </button>
          </form>

          {/* Incoming Requests */}
          {friendsState.incomingRequests.length > 0 && (
            <div className="space-y-2 pt-2 border-t-2 border-black/20">
              <div className="font-mc text-xs font-bold uppercase tracking-wider mc-panel-text">
                Incoming Requests ({friendsState.incomingRequests.length})
              </div>
              {friendsState.incomingRequests.map((req) => (
                <div
                  key={req.friendCode}
                  data-testid={`friend-request-${req.friendCode}`}
                  className="bg-[#121614] border-2 border-black p-3 flex items-center justify-between gap-2 text-white"
                >
                  <div className="min-w-0">
                    <div className="font-mc text-sm font-bold text-[#e2e8f0] truncate">
                      {req.displayName}
                    </div>
                    <div className="text-[10px] font-mono text-[#9ec4bb]">{req.friendCode}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleAcceptRequest(req.friendCode)}
                      data-testid={`friend-accept-${req.friendCode}`}
                      className="mc-btn-green px-2.5 py-1 text-xs font-bold"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRemoveFriend(req.friendCode)}
                      className="mc-btn-danger px-2 py-1 text-xs font-bold"
                    >
                      Ignore
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Right: Mutual Friends & Live Hosting List */}
        <section className="lg:col-span-7 mc-panel p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b-2 border-black/20 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 bg-[#121614] border-2 border-black flex items-center justify-center text-[#86efac]">
                <Users size={16} />
              </div>
              <div>
                <h3 className="font-mc text-base font-bold mc-panel-text">
                  Co-Op Squad ({friendsState.friends.length})
                </h3>
                <p className="text-xs mc-panel-muted">
                  Check who&apos;s hosting &amp; jump directly into their world
                </p>
              </div>
            </div>

            {friendsState.identity.relayUrl && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  window.api.friends.syncRelay().then((s) => setFriendsState(s))
                }
                className="mc-btn px-2.5 py-1.5 text-xs font-bold flex items-center gap-1.5"
              >
                <RefreshCw size={12} />
                Sync
              </button>
            )}
          </div>

          {friendsState.friends.length === 0 ? (
            <div className="mc-well p-6 text-center text-xs font-mono text-[#9ec4bb] space-y-2">
              <p className="text-white font-bold">No friends added yet.</p>
              <p className="text-[#94a3b8]">
                Click &quot;Copy My Friend Card&quot; and swap cards with a friend to start playing together.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {friendsState.friends.map((friend) => {
                const isHosting = friend.status === 'hosting' && Boolean(friend.liveAddress);
                return (
                  <div
                    key={friend.friendCode}
                    data-testid={`friend-card-${friend.friendCode}`}
                    className="bg-[#121614] border-2 border-black p-3.5 text-white space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={`https://minotar.net/helm/${encodeURIComponent(friend.displayName)}/64.png`}
                          alt={friend.displayName}
                          className="w-10 h-10 bg-[#1e2623] border border-black shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mc text-sm font-bold text-white truncate">
                              {friend.displayName}
                            </span>
                            <span className="text-[10px] font-mono text-[#9ec4bb]">
                              {friend.friendCode}
                            </span>
                            <span
                              className={`text-[10px] font-mono px-1.5 py-0.5 border border-black font-bold ${
                                isHosting
                                  ? 'bg-[#193b14] text-[#86efac]'
                                  : friend.status === 'playing'
                                    ? 'bg-[#0d2229] text-[#56f2e2]'
                                    : 'bg-[#1e2623] text-[#94a3b8]'
                              }`}
                            >
                              {isHosting ? 'HOSTING CO-OP' : friend.status.toUpperCase()}
                            </span>
                          </div>

                          <div className="text-[11px] font-mono text-[#9ec4bb] truncate mt-0.5">
                            {friend.liveAddress
                              ? `${friend.liveAddress}${friend.mcVersion ? ` · MC ${friend.mcVersion}` : ''}${typeof friend.latencyMs === 'number' ? ` · ${friend.latencyMs} ms` : ''}`
                              : friend.mcVersion
                                ? `MC ${friend.mcVersion}`
                                : 'Saved friend'}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {friend.liveAddress && (
                          <button
                            type="button"
                            disabled={pingingCode === friend.friendCode}
                            onClick={() => handlePingFriend(friend.friendCode)}
                            className="mc-btn px-2.5 py-1.5 text-xs font-bold flex items-center gap-1"
                            title="Check live server ping"
                          >
                            <Activity size={12} />
                            {pingingCode === friend.friendCode ? '...' : 'Ping'}
                          </button>
                        )}

                        {friend.syncCode && (
                          <button
                            type="button"
                            onClick={() => onImportShareCode(friend.syncCode!)}
                            className="mc-btn-sculk px-2.5 py-1.5 text-xs font-bold flex items-center gap-1"
                          >
                            <McAnvilIcon className="w-3.5 h-3.5" />
                            Sync Mods
                          </button>
                        )}

                        {isHosting && onLaunchJoinServer && (
                          <button
                            type="button"
                            onClick={() => handleJoinFriend(friend.liveAddress)}
                            data-testid={`friend-join-${friend.friendCode}`}
                            className="mc-btn-green px-3 py-1.5 text-xs font-bold flex items-center gap-1.5"
                          >
                            <Play size={12} className="fill-current" />
                            Join World
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleRemoveFriend(friend.friendCode)}
                          aria-label={`Remove ${friend.displayName}`}
                          className="mc-btn-danger p-1.5"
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

        {/* Friends Mod Sync Diff Checker */}
        <section className="lg:col-span-12 mc-panel p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-black/20 pb-3">
            <div>
              <h3 className="font-mc text-sm font-bold mc-panel-text flex items-center gap-1.5">
                <ShieldCheck size={15} className="text-[#55ff55]" />
                Compare Mods With a Friend
              </h3>
              <p className="text-xs font-mono mc-panel-muted">
                Paste a friend&apos;s Modpack Invite Code (SD1:) to find missing or extra mods and match in 1 click.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={diffCodeInput}
              onChange={(e) => setDiffCodeInput(e.target.value)}
              placeholder="Paste friend's Modpack Invite Code (SD1:...)"
              className="flex-1 bg-black/60 border border-obsidian-750 px-3 py-1.5 text-xs font-mono text-white outline-none"
            />
            <button
              type="button"
              disabled={diffBusy || !diffCodeInput.trim()}
              onClick={async () => {
                if (!instanceRoot) {
                  await onImportShareCode(diffCodeInput.trim());
                  return;
                }
                setDiffBusy(true);
                try {
                  const res = await window.api.friends.diffModpack(instanceRoot, diffCodeInput.trim());
                  setDiffResult(res);
                } catch (err: any) {
                  onToast('error', 'Diff Failed', err?.message || 'Invalid SD1: code.');
                } finally {
                  setDiffBusy(false);
                }
              }}
              className="mc-btn px-3 py-1.5 text-xs font-bold shrink-0 disabled:opacity-50"
            >
              {diffBusy ? 'Comparing...' : 'Compare Mods'}
            </button>
          </div>

          {diffResult && (
            <div className="mc-slot p-3 space-y-2.5 text-xs font-mono">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-white font-bold">
                  {diffResult.packName} {diffResult.mcVersion ? `(MC ${diffResult.mcVersion})` : ''}
                </span>
                <span className={diffResult.inSync ? 'text-[#55ff55]' : 'text-[#fde68a]'}>
                  {diffResult.inSync
                    ? '100% IN SYNC'
                    : `${diffResult.matchingCount} match · ${diffResult.missing.length} missing · ${diffResult.extra.length} extra`}
                </span>
              </div>

              {!diffResult.inSync && instanceRoot && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-obsidian-800">
                  <label className="inline-flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={disableExtrasOnSync}
                      onChange={(e) => setDisableExtrasOnSync(e.target.checked)}
                      className="accent-[#55ff55]"
                    />
                    <span>Also disable {diffResult.extra.length} extra local mod(s)</span>
                  </label>
                  <button
                    type="button"
                    disabled={diffBusy}
                    onClick={async () => {
                      setDiffBusy(true);
                      try {
                        const synced = await window.api.friends.syncModsFromCode(
                          instanceRoot,
                          diffCodeInput.trim(),
                          disableExtrasOnSync
                        );
                        onToast(
                          'success',
                          'Mods Synced!',
                          `Installed ${synced.installedCount} missing, disabled ${synced.disabledCount} extra.`
                        );
                        setDiffResult(
                          await window.api.friends.diffModpack(instanceRoot, diffCodeInput.trim())
                        );
                      } catch (err: any) {
                        onToast('error', 'Sync Failed', err?.message || 'Could not sync mods.');
                      } finally {
                        setDiffBusy(false);
                      }
                    }}
                    className="mc-btn-green px-3 py-1.5 text-xs font-bold disabled:opacity-50"
                  >
                    Sync Missing Mods
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
