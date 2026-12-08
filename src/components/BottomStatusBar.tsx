import React from 'react';
import { HardDrive, Download } from 'lucide-react';
import { DownloadStatus } from '../types';

interface BottomStatusBarProps {
  targetModsPath: string;
  onEditPath: () => void;
  engineState: DownloadStatus | 'idle' | 'searching';
  installedCount: number;
  totalSizeMB: string;
  ramAllocationMB?: number;
  activeDownloadsCount: number;
  onOpenDownloadManager: () => void;
}

export const BottomStatusBar: React.FC<BottomStatusBarProps> = ({
  targetModsPath,
  onEditPath,
  engineState,
  installedCount,
  totalSizeMB,
  ramAllocationMB = 8192,
  activeDownloadsCount,
  onOpenDownloadManager,
}) => {
  const isWorking = engineState !== 'idle';

  return (
    <footer className="h-8 bg-obsidian-950 border-t border-obsidian-800 px-4 hidden md:flex items-center justify-between text-[11px] font-mono text-slate-400 select-none z-40 shrink-0">
      {/* Left: Real Engine Status & Config Telemetry */}
      <div className="flex items-center space-x-3 overflow-x-auto whitespace-nowrap scrollbar-none tabular-nums">
        <span className="flex items-center text-primary font-semibold">
          <span
            className={`w-1.5 h-1.5 rounded-full bg-primary mr-1.5 ${isWorking ? 'animate-ping' : ''
              }`}
          />
          {engineState === 'searching'
            ? 'Querying Modrinth...'
            : isWorking
              ? 'Resolving & Installing...'
              : 'Engine Ready'}
        </span>
        <span className="text-obsidian-750">|</span>
        <span className="text-slate-300">{installedCount} mods in instance</span>
        <span className="text-obsidian-750 hidden sm:inline">|</span>
        <span className="hidden sm:inline text-slate-300">
          JVM Heap Target: {(ramAllocationMB / 1024).toFixed(1)} GB
        </span>
      </div>

      {/* Right: Target Folder & Active Streams */}
      <div className="flex items-center space-x-3 shrink-0 tabular-nums">
        <button
          type="button"
          onClick={onEditPath}
          className="flex items-center space-x-1.5 text-slate-300 hover:text-white transition-colors truncate max-w-[200px]"
          title={targetModsPath || 'Target mods directory'}
        >
          <HardDrive className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
          <span className="truncate">{totalSizeMB} MB</span>
        </button>

        {activeDownloadsCount > 0 && (
          <button
            type="button"
            onClick={onOpenDownloadManager}
            className="flex items-center space-x-1 text-primary hover:underline font-medium"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {activeDownloadsCount} active stream{activeDownloadsCount === 1 ? '' : 's'}
            </span>
          </button>
        )}

        <span className="text-obsidian-750">|</span>
        <span className="text-slate-400 font-mono text-[10px]">SculkDock v1.0.2</span>
      </div>
    </footer>
  );
};
