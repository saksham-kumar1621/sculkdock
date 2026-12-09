import React, { useState, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, UserPlus, ShieldCheck, Trash2, Check, LogIn, User } from 'lucide-react';
import { AccountsState } from '../types';
import { useDialogA11y } from '../hooks/useDialogA11y';

interface AccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  accountsState: AccountsState;
  onAddOffline: (username: string) => Promise<void>;
  onSignInMicrosoft: () => Promise<void>;
  onSelectAccount: (accountId: string) => Promise<void>;
  onRemoveAccount: (accountId: string) => Promise<void>;
}

export const AccountModal: React.FC<AccountModalProps> = ({
  isOpen,
  onClose,
  accountsState,
  onAddOffline,
  onSignInMicrosoft,
  onSelectAccount,
  onRemoveAccount,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(isOpen, onClose, dialogRef);

  const [offlineUsername, setOfflineUsername] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const handleCreateOffline = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = offlineUsername.trim();
    if (!trimmed) return;
    setIsBusy(true);
    try {
      await onAddOffline(trimmed);
      setOfflineUsername('');
    } finally {
      setIsBusy(false);
    }
  };

  const handleMicrosoftLogin = async () => {
    setIsBusy(true);
    try {
      await onSignInMicrosoft();
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="account-modal-title"
        >
          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.16 }}
            className="mc-panel w-full max-w-lg p-5 space-y-5 outline-none max-h-[90vh] overflow-y-auto"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 border-b-2 border-black/20 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 bg-[#121614] border-2 border-black flex items-center justify-center text-[#56f2e2]">
                  <User size={16} />
                </div>
                <div>
                  <h2 id="account-modal-title" className="font-mc text-base font-bold mc-panel-text">
                    Minecraft Accounts &amp; Profiles
                  </h2>
                  <p className="text-[11px] mc-panel-muted">
                    Legacy-style switcher for Microsoft &amp; Local Offline play
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Account Manager"
                className="mc-btn p-1.5"
              >
                <X size={15} />
              </button>
            </div>

            {/* Microsoft Official OAuth Card */}
            <div className="bg-[#121614] border-2 border-black p-4 space-y-3 text-white">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mc text-sm font-bold text-[#86efac]">
                      Official Microsoft Account
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 bg-[#193b14] text-[#86efac] border border-black flex items-center gap-1">
                      <ShieldCheck size={11} /> DPAPI ENCRYPTED
                    </span>
                  </div>
                  <p className="text-[11px] text-[#9ec4bb] mt-1">
                    Sign in securely via Microsoft Live &amp; Xbox Live to play on licensed online servers and Realms.
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={isBusy}
                onClick={handleMicrosoftLogin}
                data-testid="account-ms-signin-btn"
                className="mc-btn-green w-full px-4 py-2.5 text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <LogIn size={14} />
                Sign in with Microsoft
              </button>
            </div>

            {/* Offline / Local Username Profile */}
            <form onSubmit={handleCreateOffline} className="space-y-2">
              <label
                htmlFor="offline-username-input"
                className="font-mc text-xs font-bold uppercase tracking-wider mc-panel-text block"
              >
                Add Offline / Local LAN Player
              </label>
              <div className="flex gap-2">
                <input
                  id="offline-username-input"
                  type="text"
                  maxLength={16}
                  value={offlineUsername}
                  onChange={(e) => setOfflineUsername(e.target.value)}
                  data-testid="account-offline-input"
                  placeholder="Player username (3-16 chars)"
                  className="mc-well flex-1 px-3 py-2 font-mono text-xs text-[#f8fafc] placeholder:text-[#7c948d]"
                />
                <button
                  type="submit"
                  disabled={isBusy || offlineUsername.trim().length < 3}
                  data-testid="account-add-offline-btn"
                  className="mc-btn-sculk px-3.5 py-2 text-xs font-bold flex items-center gap-1.5 disabled:opacity-45 shrink-0"
                >
                  <UserPlus size={14} />
                  Add Local
                </button>
              </div>
              <p className="text-[11px] mc-panel-muted">
                Ideal for singleplayer, LAN worlds, and private SculkDock Co-Op servers.
              </p>
            </form>

            {/* Saved Accounts List */}
            <div className="space-y-2">
              <div className="font-mc text-xs font-bold uppercase tracking-wider mc-panel-text">
                Saved Players ({accountsState.accounts.length})
              </div>

              {accountsState.accounts.length === 0 ? (
                <div className="mc-well p-4 text-center text-xs font-mono text-[#9ec4bb]">
                  No players saved yet. Add a local username or sign in with Microsoft above.
                </div>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {accountsState.accounts.map((acc) => {
                    const isActive = acc.id === accountsState.activeAccountId;
                    return (
                      <div
                        key={acc.id}
                        data-testid={`account-row-${acc.username}`}
                        className={`bg-[#141917] border-2 border-black p-2.5 flex items-center justify-between gap-3 text-white ${
                          isActive ? 'ring-2 ring-[#55ff55]/70' : ''
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 bg-[#090c0b] border border-black shrink-0 overflow-hidden flex items-center justify-center">
                            {acc.avatarUrl ? (
                              <img
                                src={acc.avatarUrl}
                                alt={acc.username}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <User size={16} className="text-[#9ec4bb]" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mc text-sm font-bold truncate text-white">
                                {acc.username}
                              </span>
                              <span
                                className={`text-[10px] font-mono px-1.5 py-0.5 border border-black ${
                                  acc.type === 'microsoft'
                                    ? 'bg-[#193b14] text-[#86efac]'
                                    : 'bg-[#0d2229] text-[#56f2e2]'
                                }`}
                              >
                                {acc.type === 'microsoft' ? 'MICROSOFT' : 'LOCAL'}
                              </span>
                            </div>
                            <div className="text-[10px] font-mono text-[#9ec4bb] truncate">
                              UUID: {acc.uuid}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {isActive ? (
                            <span className="px-2 py-1 text-[10px] font-mono font-bold bg-[#193b14] text-[#86efac] border border-black flex items-center gap-1">
                              <Check size={11} /> ACTIVE
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => onSelectAccount(acc.id)}
                              className="mc-btn px-2.5 py-1 text-xs font-bold"
                            >
                              Select
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onRemoveAccount(acc.id)}
                            aria-label={`Remove ${acc.username}`}
                            className="mc-btn-danger p-1.5"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
