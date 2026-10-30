# ModVault

ModVault is a modern, high-performance desktop Minecraft Mod Installer and Manager designed specifically for players using TLauncher, the official Minecraft Launcher, Prism Launcher, and custom game installations.

ModVault integrates directly with the Modrinth REST API (v2) to allow one-click mod discovery, automatic dependency resolution, SHA-1 file verification, and direct installation into the local `.minecraft/mods` directory.

---

## Key Capabilities

1. **Auto-Detection of Launchers & Versions**
   - Automatically crawls `%APPDATA%\.minecraft` (used by TLauncher, Legacy launchers, and the Official Launcher).
   - Scans `versions/` and parses JSON manifests to detect installed mod loaders (Fabric, Forge, NeoForge, Quilt) and target game versions (e.g. 1.20.1, 1.20.4, 1.21.1).
   - Locks search filters to compatible mods only, preventing startup crashes.

2. **Modrinth API v2 Integration**
   - Real-time search across thousands of verified mods with zero API keys required.
   - Filtering by game version, mod loader, categories (Performance, Shaders, QoL, PvP, Technology), and sorting.
   - Full mod descriptions, version history, and gallery screenshots.

3. **Automated Recursive Dependency Engine**
   - Automatically detects and pulls required companion mods (such as Fabric API, Cloth Config, or Architectury) alongside the target mod.
   - Prevents incompatible mods from being installed concurrently (e.g., OptiFine with Sodium).

4. **1-Click Pre-Configured Bundles**
   - Low-End PC FPS Booster Pack (Sodium, Lithium, FerriteCore, Entity Culling).
   - Shaders Ready Pack (Iris Shaders, Sodium).
   - Essential Quality of Life (AppleSkin, Mod Menu, Mouse Tweaks).
   - PvP Essentials & Lightweight Vanilla+.

5. **Local Installed Mods Manager**
   - Lists all `.jar` archives located in the active instance's mods folder.
   - Batch hash lookup on Modrinth to display real mod titles and version numbers.
   - In-place enable/disable toggling (`.jar` to `.jar.disabled`) without deleting files.
   - Safe uninstallation with confirmation dialogs.

6. **Persistent 52px Telemetry Bottom Bar**
   - Active target filesystem path display with quick-edit trigger.
   - Live download engine status indicator.
   - Dynamic metrics: total mods installed count and disk usage footprint.

---

## Tech Stack & Architecture

- **Desktop Framework**: Electron 34 with secure `contextBridge` preload.
  - `contextIsolation: true`
  - `nodeIntegration: false`
- **Frontend**: React 19, Vite 6, TypeScript 5, Tailwind CSS, Lucide icons.
- **Backend / Filesystem**: Node.js 24 with native streaming fetch, crypto SHA-1 hashing, and atomic staging in temp before committing to the mods folder.
- **UI Design System**: Styled according to the ModVault dark esports design tokens generated in Stitch (`projects/10556818864153947741`).

---

## Directory Structure

```
Minecraft Mod Installer/
├── electron/
│   ├── main.ts                       # Window manager and IPC registration
│   ├── preload.ts                    # Secure contextBridge API bridge
│   └── services/
│       ├── launcherDetector.ts       # Launcher detection and version manifest parsing
│       ├── modrinthClient.ts         # Modrinth REST API v2 client and dependency graph resolver
│       ├── modInstaller.ts           # Download engine, streaming progress, SHA-1 verification
│       ├── modManager.ts             # Installed mods scanner, enable/disable toggler, uninstall
│       └── settingsManager.ts        # Persistent JSON config in %APPDATA%\ModVault
├── src/
│   ├── types/
│   │   ├── index.ts                  # Shared TypeScript interfaces
│   │   └── window.d.ts               # Window.api typing definition
│   ├── components/
│   │   ├── Sidebar.tsx               # 240px navigation sidebar with launcher telemetry
│   │   ├── Header.tsx                # Instance detection banner and filter toolbar
│   │   ├── FeaturedHero.tsx          # Low-End PC FPS Booster hero banner
│   │   ├── ModGrid.tsx               # 3-column responsive mod cards grid
│   │   ├── ModCard.tsx               # Mod card with multi-state install button
│   │   ├── ModDetailDrawer.tsx       # Slide-over detail panel with dependency alert
│   │   ├── QuickPresets.tsx          # Dedicated 5 pre-configured mod bundles view
│   │   ├── InstalledModsView.tsx     # Local installed mods table with enable/disable
│   │   ├── LauncherSettings.tsx      # Settings, concurrency limits, path management
│   │   ├── BottomStatusBar.tsx       # Fixed 52px bottom telemetry status bar
│   │   ├── InstanceModal.tsx         # Launcher instance switcher dialog
│   │   ├── ConfirmModal.tsx          # Destructive action confirmation dialog
│   │   └── ToastContainer.tsx        # Toast notifications
│   ├── App.tsx                       # Main application state orchestration
│   ├── main.tsx                      # React root entry
│   └── index.css                     # Tailwind directives and custom dark scrollbars
├── index.html                        # Application HTML shell
├── package.json                      # Scripts and dependencies
├── tailwind.config.js                # Design system color and font tokens
├── tsconfig.json                     # TypeScript compilation options
└── vite.config.ts                    # Vite + Electron dual build pipeline
```

---

## Running in Development

To start ModVault in live development mode with hot reload:

```bash
npm run dev
```

This launches the Vite dev server and opens the Electron desktop window.

---

## Building for Production

To compile both the React renderer and the Electron main process:

```bash
npm run build
```

The production output will be generated inside:
- `dist/` (Renderer HTML, CSS, JS assets)
- `dist-electron/` (Electron main.js and preload.js)

To launch the compiled application:

```bash
npm start
```

