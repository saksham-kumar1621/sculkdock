import type { GameFlavorId, ModLoader } from '../types';

export interface GameFlavorPreset {
  id: GameFlavorId;
  label: string;
  shortLabel: string;
  description: string;
  loader: Exclude<ModLoader, 'all'> | 'vanilla' | 'auto';
  modSlugs: string[];
  minMinor?: number;
  maxMinor?: number;
}

export const GAME_FLAVOR_PRESETS: GameFlavorPreset[] = [
  {
    id: 'installed_profile',
    label: 'Installed Profile (Use As-Is)',
    shortLabel: 'Installed',
    description: 'Launch the selected pre-installed local version/OptiFine/modded profile untouched.',
    loader: 'auto',
    modSlugs: [],
  },
  {
    id: 'vanilla',
    label: 'Vanilla (Original Minecraft)',
    shortLabel: 'Vanilla',
    description: 'Pure unmodded Mojang Minecraft.',
    loader: 'vanilla',
    modSlugs: [],
  },
  {
    id: 'fabric-iris',
    label: 'Fabric + Iris + Sodium (FPS & Shaders)',
    shortLabel: 'Fabric + Iris + Sodium',
    description: 'Best FPS boost + supports all OptiFine shaderpacks cleanly via Modrinth.',
    loader: 'fabric',
    modSlugs: ['fabric-api', 'sodium', 'iris', 'ferrite-core'],
    minMinor: 16,
  },
  {
    id: 'fabric-sodium',
    label: 'Fabric + Sodium (Maximum FPS)',
    shortLabel: 'Fabric + Sodium',
    description: 'Ultra-lightweight Fabric performance engine (Sodium + Lithium + FerriteCore).',
    loader: 'fabric',
    modSlugs: ['fabric-api', 'sodium', 'lithium', 'ferrite-core'],
    minMinor: 16,
  },
  {
    id: 'neoforge-iris',
    label: 'NeoForge + Iris + Sodium (Modern Shaders)',
    shortLabel: 'NeoForge + Iris',
    description: 'Modern NeoForge mods with Sodium FPS + Iris shader support (MC 1.20.4+).',
    loader: 'neoforge',
    modSlugs: ['sodium', 'iris', 'ferrite-core'],
    minMinor: 20,
  },
  {
    id: 'neoforge-sodium',
    label: 'NeoForge + Sodium (Modern Modded FPS)',
    shortLabel: 'NeoForge + Sodium',
    description: 'Modern NeoForge performance stack without shader overhead (MC 1.20.4+).',
    loader: 'neoforge',
    modSlugs: ['sodium', 'ferrite-core'],
    minMinor: 20,
  },
  {
    id: 'forge-oculus',
    label: 'Forge + Embeddium + Oculus (Mods & Shaders)',
    shortLabel: 'Forge + Embeddium + Oculus',
    description: 'Classic Forge mods + full shader support (OptiFine replacement for 1.16.5–1.20.1).',
    loader: 'forge',
    modSlugs: ['embeddium', 'oculus', 'ferritecore'],
    minMinor: 16,
    maxMinor: 20,
  },
  {
    id: 'forge-embeddium',
    label: 'Forge + Embeddium (Mods & FPS)',
    shortLabel: 'Forge + Embeddium',
    description: 'High-FPS Sodium fork for classic Forge modpacks (1.16.5–1.20.1).',
    loader: 'forge',
    modSlugs: ['embeddium', 'ferritecore'],
    minMinor: 16,
    maxMinor: 20,
  },
  {
    id: 'vivecraft',
    label: 'Vivecraft VR (Virtual Reality)',
    shortLabel: 'Vivecraft VR',
    description: 'Installs Fabric + Fabric API + Vivecraft + Sodium for VR headsets.',
    loader: 'fabric',
    modSlugs: ['fabric-api', 'vivecraft', 'sodium'],
    minMinor: 18,
  },
];

export function getGameFlavorPreset(id?: GameFlavorId | null): GameFlavorPreset {
  return GAME_FLAVOR_PRESETS.find((f) => f.id === id) || GAME_FLAVOR_PRESETS[2]; // default Fabric + Iris + Sodium
}
