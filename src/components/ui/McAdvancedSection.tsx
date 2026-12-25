import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

interface McAdvancedSectionProps {
  title?: string;
  description?: string;
  defaultOpen?: boolean;
  badge?: string;
  testId?: string;
  children: React.ReactNode;
}

/**
 * Reusable Minecraft-styled progressive disclosure panel.
 * Keeps Basic View calm for beginners while keeping all technical controls 1 click away.
 */
export const McAdvancedSection: React.FC<McAdvancedSectionProps> = ({
  title = 'Advanced Options',
  description = 'Technical settings for experienced players',
  defaultOpen = false,
  badge,
  testId,
  children,
}) => {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="mc-slot border border-black/80 overflow-hidden" data-testid={testId}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-white/5 transition-colors focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#55ffff]"
      >
        <div className="flex items-center gap-2 min-w-0">
          {open ? (
            <ChevronDown className="w-4 h-4 text-[#55ffff] shrink-0" aria-hidden="true" />
          ) : (
            <ChevronRight className="w-4 h-4 text-[#55ffff] shrink-0" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <span className="text-xs font-bold text-white block truncate">{title}</span>
            {description && (
              <span className="text-[11px] font-mono text-slate-400 block truncate">
                {description}
              </span>
            )}
          </div>
        </div>
        {badge && (
          <span className="px-1.5 py-0.5 text-[10px] font-mono bg-black/60 text-[#ffffa0] border border-black shrink-0">
            {badge}
          </span>
        )}
      </button>

      {open && (
        <div className="px-3.5 pb-3.5 pt-2.5 border-t border-black/60 bg-black/20 space-y-3">
          {children}
        </div>
      )}
    </div>
  );
};
