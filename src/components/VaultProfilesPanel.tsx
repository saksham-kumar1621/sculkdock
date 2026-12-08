import React, { useState } from 'react';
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
                <h3 className="text-xs font-bold text-white">Isolated Vault Profiles</h3>
                <p className="text-xs font-mono text-slate-400">
                  Swap full mod sets cleanly via SHA-256 deduplicated storage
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
                <span>Create Profile</span>
              </button>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-mono text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={cloneActiveMods}
                onChange={(e) => setCloneActiveMods(e.target.checked)}
                className="accent-[#55ff55]"
              />
              <span>Clone currently active mods into new profile (unchecked = clean empty sandbox)</span>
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
                <h3 className="text-xs font-bold text-white">Recovery Snapshots</h3>
                <p className="text-xs font-mono text-slate-400">
                  1-click rollback before fixes, switches &amp; imports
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
              <span>Save Point</span>
            </button>
          </form>

          <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
            {snapshots.length === 0 ? (
              <p className="text-xs font-mono text-slate-400 py-6 text-center">
                No snapshots created yet. Auto-snapshots capture automatically before profile switches, fixes, and modpack imports.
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
    </div>
  );
};
