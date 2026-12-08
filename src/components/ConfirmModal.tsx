import React, { useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { McRedstoneIcon, McTrashIcon } from './McIcons';
import { useDialogA11y } from '../hooks/useDialogA11y';

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  isDestructive?: boolean;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  onConfirm,
  onCancel,
  isDestructive = true,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(isOpen, onCancel, dialogRef);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-modal-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
          onClick={onCancel}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm select-none"
        >
          <motion.div
            ref={dialogRef}
            initial={{ opacity: 0, transform: 'scale(0.96)' }}
            animate={{ opacity: 1, transform: 'scale(1)' }}
            exit={{ opacity: 0, transform: 'scale(0.96)' }}
            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md mc-panel p-6 space-y-5"
          >
            <div className="flex items-start gap-3.5">
              <div className="mc-slot p-2.5 flex-shrink-0">
                {isDestructive ? (
                  <McRedstoneIcon className="w-6 h-6" />
                ) : (
                  <McTrashIcon className="w-6 h-6" />
                )}
              </div>

              <div className="space-y-1.5 flex-1">
                <h3 id="confirm-modal-title" className="font-bold text-sm mc-panel-text">
                  {title}
                </h3>
                <p className="text-sm font-mono mc-panel-muted leading-snug">{message}</p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onCancel}
                className="mc-btn px-4 py-2 text-xs"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                onClick={onConfirm}
                className={`px-4 py-2 text-xs font-bold ${
                  isDestructive ? 'mc-btn-danger' : 'mc-btn-green'
                }`}
              >
                {confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
