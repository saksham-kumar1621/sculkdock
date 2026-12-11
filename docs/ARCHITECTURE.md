# System Architecture

SculkDock is built as a **context-isolated Electron 34 desktop application** (`TypeScript` + `React 19` + `Vite 6`) paired with an optional zero-server-storage **Cloudflare Workers Durable Object** relay (`relay/worker.ts`) for Co-Op Friends Squad synchronization.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/architecture-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/architecture-light.svg">
  <img alt="SculkDock System Architecture Diagram" src="./assets/architecture-dark.svg">
</picture>

---

## Process Boundaries & IPC Security

1. **Sandboxed Renderer (`src/`)**:
   - Loaded with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`, and `allowRunningInsecureContent: false` (`electron/main.ts`).
   - React UI cannot touch Node `fs`, `child_process`, or OS secrets directly.
   - Web preview compatibility is isolated in `src/services/browserFallback.ts` and only activates when `window.api` is absent outside Electron.
2. **Preload Bridge (`electron/preload.ts`)**:
   - Exposes a strongly typed `window.api` object via `contextBridge.exposeInMainWorld`, grouping IPC methods into namespaces (`instances`, `settings`, `modrinth`, `mods`, `installer`, `diagnostics`, `profiles`, `content`, `modpacks`, `runtime`, `updates`, `hardware`, `skins`, `appUpdate`, `coop`, `accounts`, `launcher`, `friends`, `externalLauncher`, `window`, `system`).
3. **Main Process Gatekeeper (`electron/main.ts`)**:
   - Every `ipcMain.handle` calls `assertValidSender(event)` to verify the message originates from the active SculkDock `mainWindow` frame.
   - Filesystem writes and reads validate targets via `registerAuthorizedInstancePaths()`, `isPathWithinAuthorizedRoots()`, and `resolveSafeChildPath()` (`electron/services/pathSafety.ts`).

---

## Backend Services (`electron/services/`)

| Domain | Service Modules | Responsibilities |
| :--- | :--- | :--- |
| **Instance & Launcher Discovery** | `launcherDetector.ts`, `externalLauncherService.ts`, `settingsManager.ts` | Scans 12+ Minecraft launchers, live running game directories, external launcher `.exe` shortcuts, and persisted JSON settings |
| **Modrinth Catalog & Installing** | `modrinthClient.ts`, `modInstaller.ts`, `modManager.ts`, `contentManager.ts` | Queries Modrinth v2, resolves dependency graphs recursively, verifies SHA-1/SHA-512 hashes, toggles `.jar.disabled`, and manages shaders/resource packs |
| **Health, Profiles & Migration** | `crashDoctor.ts`, `vaultProfiles.ts`, `updaterMigrator.ts`, `hardwareProfiler.ts` | Parses mod JAR manifests (`fabric.mod.json`, `mods.toml`), catches incompatibilities, snapshots profiles, migrates MC versions, and scores PC hardware tiers |
| **Play Engine & Java Runtimes** | `gameLauncherService.ts`, `launcherCore.ts`, `runtimeService.ts`, `accountService.ts` | Merges vanilla/loader version JSONs, reuses shared Legacy/`.minecraft` cache, streams 5,000+ asset checks asynchronously (`setImmediate` + `createReadStream`), installs Temurin JRE & loaders, and encrypts optional Microsoft tokens via Windows DPAPI |
| **Co-Op & Friends Squad** | `coopService.ts`, `friendsService.ts` | Auto-detects live Java LAN/server ports (`tasklist` + `netstat` + `latest.log`), opens encrypted Pinggy TCP tunnels (native Windows `ssh.exe` primary + pure-JS `ssh2` / `bore.exe` fallback), pings servers via Minecraft binary SLP (`0x00`/`0x01`), and exchanges Ed25519 signed `SD-FR1:` Friend Cards |
| **Skins & App Updates** | `skinService.ts`, `appUpdateService.ts`, `pathSafety.ts` | Fetches Mojang/MineSkin textures, packs offline skin resource packs, checks GitHub Releases API, and enforces strict root containment |

---

## Non-Blocking Asset Pipeline (`GameLauncherService`)

Launching a Minecraft profile often verifies **5,000+ asset objects** and dozens of library JARs:

1. `GameLauncherService` checks local destinations first, then shared launcher roots (`.tlauncher/legacy/Minecraft`, `.minecraft`, `ModrinthApp/meta`).
2. `fileMatchesSha1Async()` checks `fs.promises.stat` file size first (rejecting mismatches instantly) and streams SHA-1 hashes in 64 KB chunks (`fs.createReadStream`) inside `libuv`.
3. `runPool()` yields periodically (`setImmediate`) and throttles IPC progress events (`>= 90ms`), keeping the Electron UI responsive (`~5ms` max event-loop lag across 5,149 verified files in local benchmarks) and `CANCEL` responsive at any stage.

---

## Safe-GPU Legacy PC Startup (`electron/main.ts`)

1. Applies `ignore-gpu-blocklist`, `disable-gpu-sandbox`, and `enable-unsafe-swiftshader` before `app.whenReady()`.
2. Listens for `child-process-gone` (`type === 'GPU'`); on unexpected driver crashes, writes `%APPDATA%\SculkDock\gpu-fallback.flag` and cleanly relaunches once with `--safe-gpu --retried-safe-gpu`.
3. When Safe-GPU is active, calls `app.disableHardwareAcceleration()`, appends `--disable-gpu` and `--disable-gpu-compositing`, and sets `data-safe-gpu="true"` so heavy panorama blur animations and `backdrop-blur` filters are bypassed in `src/index.css`.
4. Uses a `2500ms` window-reveal fallback if `ready-to-show` stalls and logs startup/fatal diagnostics to `%APPDATA%\SculkDock\logs\main.log`.
