import React, { useCallback, useEffect, useState } from 'react';
import { VaultProfileState, ModLoader } from '../types';
import { formatBytes } from '../utils/format';
import {
  McChestIcon,
  McPlusIcon,
  McCheckIcon,
  McRefreshIcon,
  McTrashIcon,
  McClockIcon,
  McAnvilIcon,
} from './McIcons';

interface VaultProfilesPanelProps {
  profileState: VaultProfileState | null;
  instanceRoot?: string;
  activeLoader: ModLoader;
  activeVersion: string;
  isBusy: boolean;
  onCreateProfile: (name: string, cloneActive: boolean) => Promise<void>;
  onSwitchProfile: (profileId: string) => Promise<void>;
  onDeleteProfile: (profileId: string) => Promise<void>;
  onCreateSnapshot: (label: string) => Promise<void>;
  onRestoreSnapshot: (snapshotId: string, label: string) => void;
  onDeleteSnapshot: (snapshotId: string) => Promise<void>;
  onPruneSnapshots: () => Promise<void>;
}

export const VaultProfilesPanel: React.FC<VaultProfilesPanelProps> = ({
  profileState,
  instanceRoot,
  activeLoader,
  activeVersion,
  isBusy,
  onCreateProfile,
  onSwitchProfile,
  onDeleteProfile,
  onCreateSnapshot,
  onRestoreSnapshot,
  onDeleteSnapshot,
  onPruneSnapshots,
}) => {
  const [newProfileName, setNewProfileName] = useState('');
  const [cloneActiveMods, setCloneActiveMods] = useState(true);
  const [snapshotLabel, setSnapshotLabel] = useState('');
  const [worlds, setWorlds] = useState<Array<{ id: string; name: string; source: 'instance' | 'local-server'; path: string; sizeBytes: number; backupCount: number }>>([]);
  const [worldBackups, setWorldBackups] = useState<Array<{ id: string; worldName: string; source: string; label: string; reason: string; createdAt: string; sizeBytes: number }>>([]);
  const [worldBusy, setWorldBusy] = useState(false);
  const [worldMsg, setWorldMsg] = useState<string | null>(null);

  const refreshWorlds = useCallback(async () => {
    if (!instanceRoot || !window.api.worlds) return;
    try {
      const [w, b] = await Promise.all([
        window.api.worlds.list(instanceRoot),
        window.api.worlds.listBackups(instanceRoot),
      ]);
      setWorlds(w || []);
      setWorldBackups(b || []);
    } catch {
      // ignore unavailable in web fallback
    }
  }, [instanceRoot]);

  useEffect(() => {
    refreshWorlds();
  }, [refreshWorlds]);

  const handleBackupWorld = async (worldId: string, name: string, source: 'instance' | 'local-server') => {
    if (!instanceRoot) return;
    setWorldBusy(true);
    setWorldMsg(null);
    try {
      await window.api.worlds.backup(instanceRoot, worldId, source, `${name} checkpoint`, 'manual', 10);
      setWorldMsg(`Backed up "${name}" cleanly.`);
      await refreshWorlds();
    } catch (err: any) {
      setWorldMsg(`Backup failed: ${err?.message || 'unknown error'}`);
    } finally {
      setWorldBusy(false);
    }
  };

  const handleRestoreWorld = async (backupId: string, worldName: string) => {
    if (!instanceRoot) return;
    if (!window.confirm(`Restore "${worldName}" from this backup? A safety Pre-Restore backup of the current world will be saved first.`)) return;
    setWorldBusy(true);
    setWorldMsg(null);
    try {
      await window.api.worlds.restore(instanceRoot, backupId);
      setWorldMsg(`Restored "${worldName}" safely (Pre-Restore backup created).`);
      await refreshWorlds();
    } catch (err: any) {
      setWorldMsg(`Restore failed: ${err?.message || 'unknown error'}`);
    } finally {
      setWorldBusy(false);
    }
  };

  const handleDeleteWorldBackup = async (backupId: string) => {
    if (!instanceRoot) return;
    setWorldBusy(true);
    try {
      await window.api.worlds.deleteBackup(instanceRoot, backupId);
      await refreshWorlds();
    } finally {
      setWorldBusy(false);
    }
  };

  const profiles = profileState?.profiles || [];
  const snapshots = profileState?.snapshots || [];
  const storeBytes = profileState?.storeBytes || 0;

  const handleCreateProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProfileName.trim()) return;
    await onCreateProfile(newProfileName.trim(), cloneActiveMods);
    setNewProfileName('');
  };

  const handleSnapshotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onCreateSnapshot(snapshotLabel.trim() || `Manual Checkpoint (${new Date().toLocaleTimeString()})`);
    setSnapshotLabel('');
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 select-none">
      {/* Left 7 Cols: Isolated Vault Profiles */}
      <div className="xl:col-span-7 space-y-4 min-w-0">
        <div className="mc-well p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-obsidian-800 pb-3">
            <div className="flex items-center gap-2">
              <McChestIcon className="w-4 h-4" />
              <div>
                <h3 className="text-xs font-bold text-white">Minecraft Setups</h3>
                <p className="text-xs font-mono text-slate-400">
                  Different ways to play Minecraft. Each setup keeps its own mods and settings — your worlds stay untouched.
                </p>
              </div>
            </div>
            <span className="text-xs font-mono text-[#ffffa0] bg-black/60 px-2 py-0.5 border border-obsidian-750">
              Vault Store: {formatBytes(storeBytes)}
            </span>
          </div>

          {/* Create Profile Form */}
          <form onSubmit={handleCreateProfileSubmit} className="mc-slot p-3 space-y-2.5">
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newProfileName}
                onChange={(e) => setNewProfileName(e.target.value)}
                placeholder="New profile (e.g. Crystal PvP, SMP Builders)..."
                aria-label="New Vault Profile name"
                className="flex-1 bg-black/60 border border-obsidian-750 px-3 py-1.5 text-sm font-mono text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#55ff55]"
              />
              <button
                type="submit"
                disabled={isBusy || !newProfileName.trim()}
                className="mc-btn-green px-3.5 py-1.5 text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <McPlusIcon className="w-3.5 h-3.5" />
                <span>New Setup</span>
              </button>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-mono text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={cloneActiveMods}
                onChange={(e) => setCloneActiveMods(e.target.checked)}
                className="accent-[#55ff55]"
              />
              <span>Copy my current mods into the new setup (unchecked = empty setup)</span>
            </label>
          </form>

          {/* Profiles List */}
          <div className="space-y-2">
            {profiles.map((prof) => {
              const isActive = prof.id === profileState?.activeProfileId;
              return (
                <div
                  key={prof.id}
                  className={`mc-slot p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    isActive ? 'ring-2 ring-[#55ff55]' : ''
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-white truncate">{prof.name}</span>
                      {isActive && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 bg-[#193b14] text-[#55ff55] border border-[#3d7a31]">
                          ACTIVE
                        </span>
                      )}
                      <span className="text-[10px] font-mono px-1.5 py-0.5 bg-black/60 text-slate-300 border border-obsidian-750">
                        {prof.loader?.toUpperCase() || activeLoader.toUpperCase()} {prof.gameVersion || activeVersion}
                      </span>
                    </div>
                    <p className="text-xs font-mono text-slate-400">
                      {prof.entries.length} mod archive{prof.entries.length === 1 ? '' : 's'} · Updated{' '}
                      {new Date(prof.updatedAt).toLocaleDateString()}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!isActive ? (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onSwitchProfile(prof.id)}
                          className="mc-btn-green px-3 py-1.5 text-xs flex items-center gap-1 disabled:opacity-50"
                        >
                          <McCheckIcon className="w-3.5 h-3.5" />
                          <span>Activate</span>
                        </button>
                        {prof.id !== 'default' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onDeleteProfile(prof.id)}
                            aria-label={`Delete profile ${prof.name}`}
                            className="mc-btn-danger p-1.5 disabled:opacity-50"
                          >
                            <McTrashIcon className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </>
                    ) : (
                      <span className="text-xs font-mono text-[#55ff55]">Mounted in mods/</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right 5 Cols: Automatic & Manual Snapshots Timeline */}
      <div className="xl:col-span-5 space-y-4 min-w-0">
        <div className="mc-well p-4 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-obsidian-800 pb-3">
            <div className="flex items-center gap-2">
              <McClockIcon className="w-4 h-4" />
              <div>
                <h3 className="text-xs font-bold text-white">Mod &amp; Config Backups</h3>
                <p className="text-xs font-mono text-slate-400">
                  Saved copies of your mods and configs. Does not include worlds — use World Backups below for saves.
                </p>
              </div>
            </div>
            {snapshots.length > 5 && (
              <button
                type="button"
                disabled={isBusy}
                onClick={onPruneSnapshots}
                className="mc-btn px-2 py-1 text-[10px] font-mono"
              >
                Prune Old
              </button>
            )}
          </div>

          <form onSubmit={handleSnapshotSubmit} className="flex gap-2">
            <input
              type="text"
              value={snapshotLabel}
              onChange={(e) => setSnapshotLabel(e.target.value)}
              placeholder="Checkpoint label..."
              aria-label="Snapshot checkpoint label"
              className="flex-1 bg-black/60 border border-obsidian-750 px-2.5 py-1.5 text-xs font-mono text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#55ff55]"
            />
            <button
              type="submit"
              disabled={isBusy}
              className="mc-btn-green px-3 py-1.5 text-xs shrink-0 flex items-center gap-1"
            >
              <McAnvilIcon className="w-3.5 h-3.5" />
              <span>Save Backup</span>
            </button>
          </form>

          <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
            {snapshots.length === 0 ? (
              <p className="text-xs font-mono text-slate-400 py-6 text-center">
                No mod backups saved yet. Create a backup before making big changes to your setup.
              </p>
            ) : (
              snapshots.map((snap) => (
                <div key={snap.id} className="mc-slot p-3 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">{snap.label}</p>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-400 mt-0.5">
                        <span className="px-1.5 py-0.5 bg-black/60 text-[#ffffa0] border border-obsidian-750 uppercase">
                          {snap.reason}
                        </span>
                        <span>{snap.modsCount} mods</span>
                        <span>{new Date(snap.createdAt).toLocaleTimeString()}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-obsidian-800">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onRestoreSnapshot(snap.id, snap.label)}
                      className="mc-btn-green px-2.5 py-1 text-[11px] flex items-center gap-1"
                    >
                      <McRefreshIcon className="w-3 h-3" />
                      <span>Restore</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onDeleteSnapshot(snap.id)}
                      aria-label={`Delete snapshot ${snap.label}`}
                      className="mc-btn-danger p-1"
                    >
                      <McTrashIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Full-width World Backups & Safe Restore */}
      <div className="xl:col-span-12 mc-well p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-obsidian-800 pb-3">
          <div className="flex items-center gap-2">
            <McChestIcon className="w-4 h-4" />
            <div>
              <h3 className="text-xs font-bold text-white">World Backups &amp; Safe Restore</h3>
              <p className="text-xs font-mono text-slate-400">
                ZIP backups for Singleplayer saves/ &amp; Local Server worlds (auto pre-start &amp; pre-restore safety copies)
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={worldBusy}
            onClick={refreshWorlds}
            className="mc-btn px-2.5 py-1 text-[11px] font-mono flex items-center gap-1 disabled:opacity-50"
          >
            <McRefreshIcon className="w-3 h-3" />
            <span>Refresh</span>
          </button>
        </div>

        {worldMsg && (
          <div className="mc-slot border border-[#3d7a31] bg-[#193b14]/40 px-3 py-2 text-xs font-mono text-[#86efac]">
            {worldMsg}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-2">
            <p className="text-[11px] font-mono uppercase text-slate-400">Detected Worlds ({worlds.length})</p>
            {worlds.length === 0 ? (
              <p className="text-xs font-mono text-slate-400 mc-slot p-4 text-center">
                No worlds with level.dat detected yet in saves/ or Local Server Host.
              </p>
            ) : (
              worlds.map((w) => (
                <div key={`${w.source}:${w.id}`} className="mc-slot p-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-white truncate">{w.name}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 bg-black/60 text-[#55ffff] border border-obsidian-750 uppercase">
                        {w.source === 'local-server' ? 'Server' : 'Singleplayer'}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                      {formatBytes(w.sizeBytes)} · {w.backupCount} backup{w.backupCount === 1 ? '' : 's'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={worldBusy}
                    onClick={() => handleBackupWorld(w.id, w.name, w.source)}
                    className="mc-btn-green px-3 py-1.5 text-[11px] shrink-0 disabled:opacity-50"
                  >
                    Backup Now
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-mono uppercase text-slate-400">Saved Archives ({worldBackups.length})</p>
            {worldBackups.length === 0 ? (
              <p className="text-xs font-mono text-slate-400 mc-slot p-4 text-center">
                No world backups created yet. Local server worlds also auto-backup before every restart.
              </p>
            ) : (
              <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                {worldBackups.map((bk) => (
                  <div key={bk.id} className="mc-slot p-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">{bk.label}</p>
                      <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                        <span className="uppercase text-[#ffffa0] mr-1.5">{bk.reason}</span>
                        {formatBytes(bk.sizeBytes)} · {new Date(bk.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={worldBusy}
                        onClick={() => handleRestoreWorld(bk.id, bk.worldName)}
                        className="mc-btn-green px-2.5 py-1 text-[11px] flex items-center gap-1 disabled:opacity-50"
                      >
                        <McRefreshIcon className="w-3 h-3" />
                        <span>Restore</span>
                      </button>
                      <button
                        type="button"
                        disabled={worldBusy}
                        onClick={() => handleDeleteWorldBackup(bk.id)}
                        aria-label={`Delete backup ${bk.label}`}
                        className="mc-btn-danger p-1 disabled:opacity-50"
                      >
                        <McTrashIcon className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
