import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { McCheckIcon, McRedstoneIcon, McBookIcon } from './McIcons';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="false"
      className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-50 flex flex-col gap-2.5 max-w-sm w-[calc(100%-2rem)] sm:w-full pointer-events-none select-none"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const Icon =
            toast.type === 'success'
              ? McCheckIcon
              : toast.type === 'error'
                ? McRedstoneIcon
                : McBookIcon;

          return (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, transform: 'translateX(20px) scale(0.97)' }}
              animate={{ opacity: 1, transform: 'translateX(0px) scale(1)' }}
              exit={{ opacity: 0, transform: 'translateX(24px) scale(0.97)' }}
              transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
              className="pointer-events-auto mc-panel p-3.5 flex items-start gap-3"
            >
              <div className="mc-slot p-1.5 flex-shrink-0">
                <Icon className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold mc-panel-text">{toast.title}</p>
                {toast.description && (
                  <p className="text-xs font-mono mc-panel-muted mt-0.5 leading-snug break-words">
                    {toast.description}
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label={`Dismiss notification: ${toast.title}`}
                onClick={() => onDismiss(toast.id)}
                className="mc-btn p-1 flex-shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
