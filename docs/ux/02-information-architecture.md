# 02 — Information Architecture (SculkDock)

## Navigation Structure
Internal `NavTab` IDs remain unchanged (`dashboard`, `explore`, `installed`, `presets`, `skins`, `coop`, `settings`) to preserve 100% routing compatibility while presenting goal-oriented, beginner-friendly labels:

| NavTab ID | Old Label | New Label | User Goal | Primary Actions |
|---|---|---|---|---|
| `dashboard` | Overview | **Home** | Play & see what needs attention | Play Minecraft, Host/Join Friends, Browse Mods, Health & Backups |
| `explore` | Discover Mods | **Mods** | Find & install compatible mods | Search, filter by version/loader, install with required mods |
| `installed` | Installed Library | **My Mods & Backups** | Manage installed mods, shaders, packs, setups & backups | Toggle ON/OFF, fix duplicates, update, manage Setups & Backups |
| `presets` | Modpacks & Fit | **Modpacks** | Install complete modpack setups matched to PC | Pick playstyle, install pack, tune memory |
| `coop` | Co-Op Hub | **Play Together** | Host worlds, join friends, sync mods | Host a World, Share Invite, Friends Squad, Mod Sync Check |
| `skins` | Skin Library | **Customize** | Skins, visual appearance | 3D Skin preview, upload/apply skin |
| `settings` | Preferences | **Settings** | Game memory, FPS presets, updates & advanced options | Basic recommended controls + expandable Advanced Options |

## Mobile Bottom Navigation
Consistent short labels matching desktop:
`Home` · `Mods` · `My Mods` · `Modpacks` · `Skins` · `Friends` · `Settings`

## Progressive Disclosure Rules
1. **Basic View (Default):** Plain-English labels, recommended values marked clearly, one obvious green action per decision area, safety warnings always visible.
2. **Advanced Options (1-Click Expandable `McAdvancedSection`):** Raw `-Xmx` / GC flags, `server.properties` details, local ports, custom `mods/` paths, Cloudflare relay URLs, raw crash logs, file verification details.
3. **Never Hidden:** Blocking errors, offline-mode identity-verification warnings, duplicate-mod crash risks, and destructive confirmation dialogs.

## Persistent Setup Access
The active Minecraft setup remains visible in both the **Sidebar** (desktop), **Home** hero, and **Bottom Play Bar**, with 1-click **Change Setup** access from anywhere.
