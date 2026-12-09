import React from 'react';

interface IconProps {
  className?: string;
}

/**
 * Hand-crafted 16x16 crisp-edge pixel SVG icons faithful to Minecraft item/UI art.
 */

export const McGrassBlockIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={className} aria-hidden="true">
    <rect x="2" y="2" width="12" height="4" fill="#52a535" />
    <rect x="2" y="2" width="12" height="1" fill="#72c759" />
    <rect x="2" y="5" width="3" height="2" fill="#52a535" />
    <rect x="7" y="5" width="4" height="2" fill="#52a535" />
    <rect x="12" y="5" width="2" height="2" fill="#3c8527" />
    <rect x="2" y="6" width="12" height="8" fill="#866043" />
    <rect x="5" y="6" width="2" height="2" fill="#6b4a33" />
    <rect x="11" y="7" width="3" height="7" fill="#6b4a33" />
    <rect x="4" y="10" width="2" height="2" fill="#593d29" />
    <rect x="8" y="11" width="2" height="2" fill="#6b4a33" />
    <rect x="1" y="1" width="14" height="1" fill="#0d0e11" />
    <rect x="1" y="14" width="14" height="1" fill="#0d0e11" />
    <rect x="1" y="2" width="1" height="12" fill="#0d0e11" />
    <rect x="14" y="2" width="1" height="12" fill="#0d0e11" />
  </svg>
);

export const McCompassIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={className} aria-hidden="true">
    <path d="M5 2h6v1h2v2h1v6h-1v2h-2v1H5v-1H3v-2H2V5h1V3h2V2z" fill="#3c4454" />
    <path d="M5 3h6v1h2v6h-2v2H5v-2H3V4h2V3z" fill="#8d99ae" />
    <rect x="4" y="5" width="8" height="6" fill="#232833" />
    <rect x="5" y="4" width="6" height="8" fill="#232833" />
    <rect x="7" y="4" width="2" height="4" fill="#ef4444" />
    <rect x="8" y="5" width="1" height="2" fill="#fca5a5" />
    <rect x="7" y="8" width="2" height="4" fill="#cbd5e1" />
    <rect x="7" y="7" width="2" height="2" fill="#f8fafc" />
  </svg>
);

export const McChestIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={className} aria-hidden="true">
    <rect x="2" y="2" width="12" height="12" fill="#9c6a32" />
    <rect x="2" y="2" width="12" height="2" fill="#c78b47" />
    <rect x="2" y="6" width="12" height="2" fill="#2b2116" />
    <rect x="2" y="13" width="12" height="1" fill="#5e3d19" />
    <rect x="7" y="5" width="2" height="4" fill="#d4d4d8" />
    <rect x="7" y="5" width="2" height="1" fill="#ffffff" />
    <rect x="1" y="1" width="14" height="1" fill="#0d0e11" />
    <rect x="1" y="14" width="14" height="1" fill="#0d0e11" />
    <rect x="1" y="2" width="1" height="12" fill="#0d0e11" />
    <rect x="14" y="2" width="1" height="12" fill="#0d0e11" />
  </svg>
);

export const McAnvilIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={className} aria-hidden="true">
    <rect x="2" y="3" width="12" height="3" fill="#4f545e" />
    <rect x="2" y="3" width="12" height="1" fill="#7c8291" />
    <rect x="4" y="6" width="8" height="2" fill="#3a3e47" />
    <rect x="6" y="8" width="4" height="3" fill="#4a4f59" />
    <rect x="3" y="11" width="10" height="3" fill="#363942" />
    <rect x="3" y="13" width="10" height="1" fill="#1e2026" />
  </svg>
);

export const McRedstoneIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={className} aria-hidden="true">
    <rect x="6" y="3" width="4" height="2" fill="#ef4444" />
    <rect x="4" y="5" width="8" height="5" fill="#dc2626" />
    <rect x="5" y="4" width="3" height="2" fill="#f87171" />
    <rect x="6" y="7" width="3" height="2" fill="#fca5a5" />
    <rect x="5" y="10" width="6" height="2" fill="#991b1b" />
    <rect x="7" y="12" width="2" height="2" fill="#7f1d1d" />
  </svg>
);

export const McEmeraldIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={className} aria-hidden="true">
    <rect x="5" y="2" width="6" height="12" fill="#00dc82" />
    <rect x="3" y="4" width="10" height="8" fill="#00dc82" />
    <rect x="5" y="3" width="4" height="2" fill="#a7f3d0" />
    <rect x="4" y="5" width="2" height="4" fill="#6ee7b7" />
    <rect x="9" y="5" width="3" height="6" fill="#059669" />
    <rect x="6" y="11" width="4" height="2" fill="#047857" />
    <rect x="6" y="6" width="3" height="4" fill="#34d399" />
  </svg>
);

export const McSwordIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={className} aria-hidden="true">
    <rect x="11" y="2" width="3" height="3" fill="#22d3ee" />
    <rect x="10" y="3" width="2" height="2" fill="#67e8f9" />
    <rect x="9" y="4" width="3" height="3" fill="#06b6d4" />
    <rect x="7" y="6" width="3" height="3" fill="#22d3ee" />
    <rect x="5" y="8" width="3" height="3" fill="#0891b2" />
    <rect x="3" y="8" width="2" height="2" fill="#78350f" />
    <rect x="6" y="11" width="2" height="2" fill="#78350f" />
    <rect x="4" y="10" width="3" height="2" fill="#b45309" />
    <rect x="2" y="12" width="2" height="2" fill="#92400e" />
  </svg>
);

export const McBookIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={className} aria-hidden="true">
    <rect x="3" y="2" width="10" height="12" fill="#7c2d12" />
    <rect x="4" y="3" width="8" height="10" fill="#9a3412" />
    <rect x="5" y="4" width="7" height="8" fill="#fef3c7" />
    <rect x="6" y="5" width="4" height="1" fill="#92400e" />
    <rect x="6" y="7" width="5" height="1" fill="#92400e" />
    <rect x="6" y="9" width="3" height="1" fill="#92400e" />
    <rect x="11" y="2" width="2" height="3" fill="#f8fafc" />
  </svg>
);

export const McFolderIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={className} aria-hidden="true">
    <rect x="2" y="3" width="5" height="2" fill="#d97706" />
    <rect x="2" y="5" width="12" height="8" fill="#f59e0b" />
    <rect x="2" y="5" width="12" height="2" fill="#fbbf24" />
    <rect x="2" y="12" width="12" height="1" fill="#b45309" />
  </svg>
);

export const McHeartIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={className} aria-hidden="true">
    <rect x="2" y="3" width="5" height="5" fill="#ef4444" />
    <rect x="9" y="3" width="5" height="5" fill="#ef4444" />
    <rect x="4" y="5" width="8" height="5" fill="#ef4444" />
    <rect x="6" y="10" width="4" height="2" fill="#dc2626" />
    <rect x="7" y="12" width="2" height="1" fill="#b91c1c" />
    <rect x="3" y="4" width="2" height="2" fill="#fecaca" />
  </svg>
);

export const McClockIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={className} aria-hidden="true">
    <rect x="4" y="2" width="8" height="12" fill="#eab308" />
    <rect x="2" y="4" width="12" height="8" fill="#eab308" />
    <rect x="4" y="4" width="8" height="8" fill="#1e293b" />
    <rect x="5" y="5" width="6" height="4" fill="#38bdf8" />
    <rect x="7" y="5" width="2" height="4" fill="#f8fafc" />
    <rect x="7" y="8" width="4" height="1" fill="#f8fafc" />
  </svg>
);

export const McCheckIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={className} aria-hidden="true">
    <rect x="3" y="8" width="2" height="2" fill="currentColor" />
    <rect x="5" y="10" width="2" height="2" fill="currentColor" />
    <rect x="7" y="8" width="2" height="2" fill="currentColor" />
    <rect x="9" y="6" width="2" height="2" fill="currentColor" />
    <rect x="11" y="4" width="2" height="2" fill="currentColor" />
  </svg>
);

export const McPlusIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={className} aria-hidden="true">
    <rect x="7" y="3" width="2" height="10" fill="currentColor" />
    <rect x="3" y="7" width="10" height="2" fill="currentColor" />
  </svg>
);

export const McTrashIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={className} aria-hidden="true">
    <rect x="5" y="2" width="6" height="2" fill="#94a3b8" />
    <rect x="3" y="4" width="10" height="2" fill="#cbd5e1" />
    <rect x="4" y="6" width="8" height="8" fill="#64748b" />
    <rect x="6" y="7" width="1" height="5" fill="#1e293b" />
    <rect x="9" y="7" width="1" height="5" fill="#1e293b" />
  </svg>
);

export const McRefreshIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={className} aria-hidden="true">
    <rect x="5" y="3" width="6" height="2" fill="currentColor" />
    <rect x="10" y="2" width="3" height="4" fill="currentColor" />
    <rect x="3" y="5" width="2" height="6" fill="currentColor" />
    <rect x="5" y="11" width="6" height="2" fill="currentColor" />
    <rect x="11" y="8" width="2" height="4" fill="currentColor" />
  </svg>
);

export const McSearchIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={className} aria-hidden="true">
    <rect x="4" y="2" width="5" height="2" fill="#cbd5e1" />
    <rect x="2" y="4" width="2" height="5" fill="#cbd5e1" />
    <rect x="9" y="4" width="2" height="5" fill="#cbd5e1" />
    <rect x="4" y="9" width="5" height="2" fill="#cbd5e1" />
    <rect x="4" y="4" width="5" height="5" fill="#38bdf8" fillOpacity="0.45" />
    <rect x="10" y="10" width="2" height="2" fill="#b45309" />
    <rect x="12" y="12" width="2" height="2" fill="#78350f" />
  </svg>
);

export const McSkinIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={className} aria-hidden="true">
    <rect x="2" y="2" width="12" height="12" fill="#3e2723" />
    <rect x="3" y="3" width="10" height="3" fill="#4e342e" />
    <rect x="3" y="6" width="10" height="7" fill="#d7a47c" />
    <rect x="4" y="8" width="2" height="2" fill="#f8fafc" />
    <rect x="5" y="8" width="1" height="2" fill="#2563eb" />
    <rect x="10" y="8" width="2" height="2" fill="#f8fafc" />
    <rect x="10" y="8" width="1" height="2" fill="#2563eb" />
    <rect x="7" y="10" width="2" height="1" fill="#a6724c" />
    <rect x="6" y="11" width="4" height="2" fill="#7c4d3a" />
  </svg>
);

export const McLanIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={className} aria-hidden="true">
    <rect x="2" y="2" width="12" height="12" fill="#1e293b" />
    <rect x="3" y="3" width="10" height="10" fill="#0f172a" />
    <rect x="5" y="10" width="6" height="2" fill="#22c55e" />
    <rect x="6" y="7" width="4" height="2" fill="#38bdf8" />
    <rect x="7" y="4" width="2" height="2" fill="#55ff55" />
    <rect x="4" y="5" width="2" height="2" fill="#38bdf8" />
    <rect x="10" y="5" width="2" height="2" fill="#38bdf8" />
  </svg>
);
