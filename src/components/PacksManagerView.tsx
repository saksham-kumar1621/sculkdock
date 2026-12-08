import React, { useState } from 'react';
import { GripVertical, ArrowUp, ArrowDown } from 'lucide-react';
import { InstalledPackItem, ShaderConfigStatus } from '../types';
import { formatBytes } from '../utils/format';
import {
  McCheckIcon,
  McTrashIcon,
  McAnvilIcon,
  McFolderIcon,
  McEmeraldIcon,
  McRedstoneIcon,
} from './McIcons';

interface PacksManagerViewProps {
  mode: 'shader' | 'resourcepack';
  packs: InstalledPackItem[];
  shaderStatus?: ShaderConfigStatus | null;
  onActivateShader?: (shaderFileName: string | null) => Promise<void>;
  onInstallShaderLoader?: () => Promise<void>;
  onReorderResourcePacks?: (orderedFilenames: string[]) => Promise<void>;
  onTogglePack: (pack: InstalledPackItem) => Promise<void>;
  onDeletePack: (pack: InstalledPackItem) => void;
  onBrowsePacks: () => void;
  onOpenFolder?: () => void;
}

export const PacksManagerView: React.FC<PacksManagerViewProps> = ({
  mode,
  packs,
  shaderStatus,
  onActivateShader,
  onInstallShaderLoader,
  onReorderResourcePacks,
  onTogglePack,
  onDeletePack,
  onBrowsePacks,
  onOpenFolder,
}) => {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [busyPath, setBusyPath] = useState<string | null>(null);

  const hasShaderLoader = Boolean(
    shaderStatus?.hasIris || shaderStatus?.hasOculus || shaderStatus?.hasOptifine
  );

  const handleMove = async (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= packs.length || !onReorderResourcePacks) return;
    const next = [...packs];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    const orderedNames = next
      .filter((p) => p.enabled)
      .map((p) => p.fileName.replace(/\.disabled$/i, ''));
    await onReorderResourcePacks(orderedNames);
  };

  return (
    <div className="mc-well p-4 space-y-4 select-none">
      {/* Top Status & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-obsidian-800 pb-3">
        <div>
          <h3 className="text-xs font-bold text-white">
            {mode === 'shader' ? 'Installed Shader Packs (shaderpacks/)' : 'Resource Pack Stack (resourcepacks/)'}
          </h3>
          <p className="text-xs font-mono text-slate-400">
            {mode === 'shader'
              ? 'Activate shaders directly in config/iris.properties or optionsshaders.txt with automatic backups.'
              : 'Top packs override lower ones in options.txt. Drag rows or use arrows to reorder priority.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onOpenFolder && (
            <button type="button" onClick={onOpenFolder} className="mc-btn px-3 py-1.5 text-xs flex items-center gap-1.5">
              <McFolderIcon className="w-3.5 h-3.5" />
              <span>Open Folder</span>
            </button>
          )}
          <button type="button" onClick={onBrowsePacks} className="mc-btn-green px-3 py-1.5 text-xs flex items-center gap-1.5">
            <McEmeraldIcon className="w-3.5 h-3.5" />
            <span>{mode === 'shader' ? 'Browse Shaders' : 'Browse Resource Packs'}</span>
          </button>
        </div>
      </div>

      {/* Shader Loader Compatibility Banner */}
      {mode === 'shader' && shaderStatus && (
        <div
          className={`mc-slot p-3.5 flex flex-wrap items-center justify-between gap-3 border-l-4 ${
            shaderStatus.isGameRunning
              ? 'border-l-[#ffff55]'
              : hasShaderLoader
              ? 'border-l-[#55ff55]'
              : 'border-l-[#e53935]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {hasShaderLoader ? <McCheckIcon className="w-4 h-4 shrink-0" /> : <McRedstoneIcon className="w-4 h-4 shrink-0" />}
            <div>
              <p className="text-xs font-bold text-white">
                {hasShaderLoader
                  ? `Shader Loader Ready: ${
                      shaderStatus.hasIris
                        ? 'Iris Shaders'
                        : shaderStatus.hasOculus
                        ? 'Oculus'
                        : 'OptiFine'
                    }`
                  : 'No Shader Loader Found (Iris / Oculus Missing)'}
              </p>
              <p className="text-xs font-mono text-slate-300">
                {shaderStatus.isGameRunning
                  ? 'Game is running: close Minecraft before activating or editing shaders.'
                  : shaderStatus.activeShaderName
                  ? `Currently Active Shader: ${shaderStatus.activeShaderName}`
                  : 'No active shader selected in Iris/OptiFine config.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {shaderStatus.activeShaderName && onActivateShader && (
              <button
                type="button"
                disabled={shaderStatus.isGameRunning}
                onClick={() => onActivateShader(null)}
                className="mc-btn px-3 py-1 text-xs disabled:opacity-50"
              >
                Disable Active Shader
              </button>
            )}
            {!hasShaderLoader && onInstallShaderLoader && (
              <button
                type="button"
                onClick={onInstallShaderLoader}
                className="mc-btn-green px-3 py-1.5 text-xs flex items-center gap-1.5"
              >
                <McAnvilIcon className="w-3.5 h-3.5" />
                <span>Install Iris + Sodium</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Pack Entries List */}
      {packs.length === 0 ? (
        <div className="text-center py-12 space-y-2">
          <p className="text-sm font-bold text-white">
            No {mode === 'shader' ? 'shader packs' : 'resource packs'} found
          </p>
          <p className="text-xs font-mono text-slate-400">
            Install verified .zip packs from Discover or drop local archives into your instance folder.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {packs.map((pack, idx) => (
            <div
              key={pack.filePath}
              draggable={mode === 'resourcepack'}
              onDragStart={() => setDragIndex(idx)}
              onDragOver={(e) => {
                if (mode === 'resourcepack') e.preventDefault();
              }}
              onDrop={async () => {
                if (mode === 'resourcepack' && dragIndex !== null && dragIndex !== idx) {
                  await handleMove(dragIndex, idx);
                }
                setDragIndex(null);
              }}
              className={`mc-slot p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                pack.isActive ? 'ring-2 ring-[#55ff55]' : ''
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                {mode === 'resourcepack' && (
                  <div className="flex items-center gap-1 text-slate-400 shrink-0 cursor-grab">
                    <GripVertical className="w-4 h-4" />
                    <span className="text-[11px] font-mono text-[#ffffa0] w-5">#{idx + 1}</span>
                  </div>
                )}

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`text-xs font-bold truncate ${pack.enabled ? 'text-white' : 'text-slate-400 line-through'}`}>
                      {pack.name}
                    </span>
                    {pack.isActive && (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 bg-[#193b14] text-[#55ff55] border border-[#3d7a31]">
                        ACTIVE
                      </span>
                    )}
                    {pack.isDirectory && (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 bg-black/60 text-slate-300 border border-obsidian-750">
                        FOLDER
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-mono text-slate-400 truncate">
                    {pack.fileName} · {formatBytes(pack.fileSize)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {mode === 'resourcepack' && (
                  <>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMove(idx, idx - 1)}
                      aria-label={`Move ${pack.name} up`}
                      className="mc-btn p-1.5 disabled:opacity-35"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === packs.length - 1}
                      onClick={() => handleMove(idx, idx + 1)}
                      aria-label={`Move ${pack.name} down`}
                      className="mc-btn p-1.5 disabled:opacity-35"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}

                {mode === 'shader' && onActivateShader && pack.enabled && (
                  <button
                    type="button"
                    disabled={Boolean(shaderStatus?.isGameRunning)}
                    onClick={() => onActivateShader(pack.isActive ? null : pack.fileName)}
                    className={`px-3 py-1 text-xs disabled:opacity-50 ${
                      pack.isActive ? 'mc-btn' : 'mc-btn-green'
                    }`}
                  >
                    {pack.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                )}

                {!pack.isDirectory && (
                  <button
                    type="button"
                    disabled={busyPath === pack.filePath}
                    onClick={async () => {
                      setBusyPath(pack.filePath);
                      try {
                        await onTogglePack(pack);
                      } finally {
                        setBusyPath(null);
                      }
                    }}
                    className={`px-2.5 py-1 text-xs font-mono ${
                      pack.enabled ? 'mc-btn-green' : 'mc-btn'
                    }`}
                  >
                    {pack.enabled ? 'ON' : 'OFF'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onDeletePack(pack)}
                  aria-label={`Delete ${pack.name}`}
                  className="mc-btn-danger p-1.5"
                >
                  <McTrashIcon className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
