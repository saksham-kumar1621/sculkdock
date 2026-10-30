import React from 'react';
import { X, Layers, FolderPlus, CheckCircle2, ChevronRight } from 'lucide-react';
import { MinecraftInstance } from '../types';

interface InstanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  instances: MinecraftInstance[];
  activeInstanceId: string | null;
  onSelectInstance: (instance: MinecraftInstance) => void;
  onAddCustomFolder: () => void;
  onRescan: () => void;
  isScanning: boolean;
}

export const InstanceModal: React.FC<InstanceModalProps> = ({
  isOpen,
  onClose,
  instances,
  activeInstanceId,
  onSelectInstance,
  onAddCustomFolder,
  onRescan,
  isScanning,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md select-none">
      <div className="relative w-full max-w-2xl bg-[#121820] border border-[#2a3646] rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 bg-[#1a222d] border-b border-[#2a3646] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Layers className="w-5 h-5 text-[#10b981]" />
            <h3 className="font-bold text-sm text-[#f8fafc]">Select Minecraft Instance</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg bg-[#242a33] hover:bg-[#2f353e] text-[#94a3b8] hover:text-[#f8fafc] border border-[#2a3646] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Instances List */}
        <div className="p-6 space-y-3 max-h-[60vh] overflow-y-auto">
          <p className="text-xs text-[#94a3b8] mb-2">
            Select which Minecraft launcher profile or custom directory ModVault should install mods into.
          </p>

          {instances.map((inst) => {
            const isSelected = inst.id === activeInstanceId;
            return (
              <div
                key={inst.id}
                onClick={() => {
                  onSelectInstance(inst);
                  onClose();
                }}
                className={`p-4 rounded-xl border flex items-center justify-between gap-4 cursor-pointer transition-all ${
                  isSelected
                    ? 'bg-[#1a222d] border-[#10b981] shadow-[0_0_15px_-3px_rgba(16,185,129,0.2)]'
                    : 'bg-[#161c24] border-[#2a3646] hover:bg-[#1a222d] hover:border-[#3b4d63]'
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-[#f8fafc] truncate">{inst.name}</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded uppercase font-semibold bg-[#242a33] text-[#06b6d4] border border-[#2a3646]">
                      {inst.launcherType}
                    </span>
                    {inst.isDefault && (
                      <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-[#10b981]/20 text-[#10b981] border border-[#10b981]/30">
                        DEFAULT
                      </span>
                    )}
                  </div>

                  <p className="text-xs font-mono text-[#64748b] truncate">{inst.rootPath}</p>

                  <div className="flex items-center gap-2 pt-0.5 text-xs font-mono text-[#94a3b8]">
                    <span>Detected:</span>
                    <span className="text-[#10b981] font-bold">
                      {inst.detectedLoader?.toUpperCase() || 'FABRIC'} {inst.detectedVersion || '1.20.1'}
                    </span>
                  </div>
                </div>

                <div className="flex-shrink-0">
                  {isSelected ? (
                    <CheckCircle2 className="w-5 h-5 text-[#10b981]" />
                  ) : (
                    <ChevronRight className="w-5 h-5 text-[#64748b]" />
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-[#1a222d] border-t border-[#2a3646] flex items-center justify-between">
          <button
            onClick={onRescan}
            disabled={isScanning}
            className="px-3.5 py-2 rounded-xl bg-[#242a33] hover:bg-[#2f353e] text-xs font-semibold text-[#f8fafc] border border-[#2a3646] transition-colors"
          >
            {isScanning ? 'Scanning...' : 'Rescan Launchers'}
          </button>

          <button
            onClick={onAddCustomFolder}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#10b981] hover:bg-[#059669] text-[#0b0f14] text-xs font-bold transition-colors shadow-sm"
          >
            <FolderPlus className="w-4 h-4" />
            <span>Add Custom Minecraft Folder</span>
          </button>
        </div>
      </div>
    </div>
  );
};
