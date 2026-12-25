# Changelog

All notable changes to the SculkDock desktop engine and ecosystem will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [1.2.3] - 2026-12-24

### Rust Backend Feature Parity & Portable WebView2 Packaging Fix

#### Fixed
- **Pre-Install Compatibility Gate in Rust (`src-tauri/src/crash_doctor.rs`)**: Added `doctor_check_compatibility` verifying loader/MC version compatibility, known incompatible mod pairs (`optifine↔sodium`, `optifine↔iris`, `sodium↔rubidium`, `sodium↔embeddium`), and suggesting compatible Modrinth `alternativeVersion` builds.
- **Recursive Auto-Dependencies (`src-tauri/src/mod_installer.rs`)**: Replaced 1-level dependency resolution with BFS multi-level resolution (`MAX_DEP_DEPTH = 4`, `MAX_TOTAL_DEPS = 20`, cycle guard, pinned `version_id` lookup + fallback), HTTPS allowlist, and SHA-512 verification (SHA-1 fallback).
- **Real Download Cancellation (`src-tauri/src/mod_installer.rs`)**: Added `DownloadCancelManager` + `installer_cancel_download` to abort active streams immediately, remove `.tmp` files, and emit `status: "cancelled"`.
- **Forge & NeoForge Loader Support (`src-tauri/src/runtime.rs`)**: Added Maven XML (NeoForge) and `promotions_slim.json` (Forge) listing plus real `--installClient` CLI execution via detected Java, profile upsert for Fabric/Quilt, and `installedLoaderProfiles` discovery.
- **Live Friends Squad Cloudflare Relay (`src-tauri/src/friends.rs`)**: Implemented Ed25519 keypair identity (`ed25519-dalek` + `rand_core`), SPKI SHA-256 Friend Code binding, `X-Sculk-Signature` signing, live `/api/presence/sync`, `friends_send_relay_request`, and `friends_accept_relay_request`.
- **Portable `WebView2Loader.dll` Fix**: Switched portable distribution from a bare `.exe` to `SculkDock-Portable-1.2.3.zip` bundling both `SculkDock.exe` and `WebView2Loader.dll` so it launches out-of-the-box without DLL errors.

#### Binary Metadata
- **Installer**: `SculkDock-Setup-1.2.3.exe`
  - **Size**: 3,186,933 bytes (3.04 MB)
  - **SHA-256**: `D287C83BE0CC0DCD767C8ACE3F9DD1099B8B7C5AA9813C07D28584E694992170`
- **Portable Archive**: `SculkDock-Portable-1.2.3.zip` (`SculkDock.exe` + `WebView2Loader.dll`)
  - **Size**: 3,611,881 bytes (3.44 MB)
  - **SHA-256**: `5DC33A975EB63F02AFE272E59E68B48BD052BFD09C24F5BDB8E73C23A26BD28F`
- **Target OS**: Windows 10 & Windows 11 (64-bit / x64)

---

## [1.1.3] - 2026-12-11

### Zero-Freeze Async Asset Verifier & Play Bar Progress Layout Fix

#### Fixed
- **Eliminated Windows `(Not Responding)` UI Freeze (`electron/services/gameLauncherService.ts`)**: Replaced synchronous `fs.readFileSync` + `fs.copyFileSync` + blocking SHA-1 hashing during 5,000+ asset & library verification (`runPool`) with non-blocking `fs.promises.stat` size pre-checks, streaming `fs.createReadStream` SHA-1 hashing, periodic `setImmediate` event-loop yields (`MAX_EVENT_LOOP_LAG_MS=5ms` across 5,149 verified files), throttled progress emits (`>= 90ms`), async native DLL extraction, and clean `CANCEL` abort handling.
- **Fixed `BottomPlayBar` Progress Bar Overlap (`src/components/BottomPlayBar.tsx`)**: Changed footer layout from `lg:flex-row` to `flex-col` so the `<xl` preparing progress bar renders cleanly underneath the controls instead of overlapping the `CANCEL` button.

#### Binary Metadata
- **File**: `SculkDock-Setup-1.1.3.exe`
- **Size**: 94,685,290 bytes (90.30 MB)
- **SHA-256**: `DF77ECAE68CB24D23EC45165707560B013A90C6AB8096D1A3EC28FCC4632FDC1`
- **Target OS**: Windows 10 & Windows 11 (64-bit / x64)

---

## [1.1.2] - 2026-12-11

### Co-Op Pinggy Native OpenSSH Engine & Live Java Port Detection

#### Fixed
- **Native Windows OpenSSH (`ssh.exe`) Pinggy Transport + JS `ssh2` Auto-Fallback (`electron/services/coopService.ts`)**: Upgraded `Co-Op Hub` Pinggy tunnels to use Windows built-in `ssh.exe` (`-R 0:127.0.0.1:<port> qr+tcp@free.pinggy.io:443`) with automatic `SSH_ASKPASS` handling (zero `.ssh\id_ed25519` passphrase prompt blocking) and clean fallback to hardened `ssh2` (`free.pinggy.io`, `local.setNoDelay(true)`, explicit local port error logs) for rock-solid Minecraft multiplayer streaming.
- **Automatic Live Java Port Discovery (`detectLocalGamePorts`)**: Now scans live listening `java.exe` / `javaw.exe` TCP ports via `tasklist` + `netstat` plus shared Legacy/`.minecraft` `logs/latest.log` files so custom `Open to LAN` ports (like `1212`) are detected automatically with green status badges.
- **Custom Port Preservation (`src/components/CoopHostView.tsx`)**: Prevents background port scans from overwriting a manually entered custom port unless an active online Minecraft server port is detected.

#### Binary Metadata
- **File**: `SculkDock-Setup-1.1.2.exe`
- **Size**: 94,602,065 bytes (90.22 MB)
- **SHA-256**: `F9A38F5C73319A93C7A38B191020822F2F9AF32621B1C356468A7E753B0C40EE`
- **Target OS**: Windows 10 & Windows 11 (64-bit / x64)

---

## [1.1.1] - 2026-12-09

### Legacy PC & Intel HD Graphics Compatibility + Safe-GPU Auto-Fallback

#### Fixed
- **Legacy Intel iGPU & Old Driver Startup Resilience (`electron/main.ts`)**: Added `ignore-gpu-blocklist`, `disable-gpu-sandbox`, and `enable-unsafe-swiftshader` Chromium switches plus automatic `child-process-gone` (`GPU`) crash recovery that saves `gpu-fallback.flag` to `%APPDATA%\SculkDock\` and automatically relaunches in software-rendered `--safe-gpu` mode (protected by `--retried-safe-gpu` loop guard).
- **Invisible Window Safeguard & Crash Diagnostics**: Added a `2500ms` fallback window-reveal timer if `ready-to-show` stalls on older WDDM drivers, structured persistent startup/error logging (`%APPDATA%\SculkDock\logs\main.log`), and user-visible `dialog.showErrorBox` alerts for `uncaughtException`, `did-fail-load`, and `render-process-gone`.
- **Safe-GPU Lightweight CSS Mode (`src/index.css`)**: Automatically sets `data-safe-gpu="true"` in Safe-GPU mode to disable continuous panorama blur drift animations and heavy modal `backdrop-blur` filters for smooth CPU/SwiftShader rendering.
- **Installer Cleanup (`package.json`)**: Excluded unused `node_modules/ssh2/util/*.exe` (`pagent.exe`) from the NSIS package to reduce Windows Defender false-positive warnings.

#### Binary Metadata
- **File**: `SculkDock-Setup-1.1.1.exe`
- **Size**: 94,600,926 bytes (90.22 MB)
- **SHA-256**: `A01898C38FD1F3F0AF9398C0A9FC64604AA194C4279AA26C7BCBBC65E216BDDA`
- **Target OS**: Windows 10 & Windows 11 (64-bit / x64)

---

## [1.1.0] - 2026-12-09

### Legacy-Style Play Engine, Game Optimization Stacks, External Launcher Link & Live Friends Squad

#### Added
- **Legacy-Style Bottom Play Bar (`BottomPlayBar`) & Zero-Login Inline Player (`AccountService`)**: Instant offline player switching right on the Play Bar with optional Windows DPAPI (`safeStorage`) encrypted Microsoft Live / Xbox Live / Minecraft authentication.
- **1-Click Ready-to-Play Game Stacks (`gameFlavors.ts` & `GameLauncherService`)**: Full Minecraft Release catalog (`1.7.2` through latest `26.x`) paired with automatic loader & mod installation on PLAY (`Vanilla`, `Fabric + Iris + Sodium`, `Fabric + Sodium`, `NeoForge + Iris`, `NeoForge + Sodium`, `Forge + Embeddium + Oculus`, `Forge + Embeddium`, and `Vivecraft VR`) + SHA-1 verified library/asset downloading and Windows native DLL extraction.
- **Shared Legacy / Modrinth File Reuse & External Launcher Link (`ExternalLauncherService`)**: Automatically detects & reuses existing `versions/`, `libraries/`, and `assets/` from `.tlauncher/legacy/Minecraft`, `.minecraft`, and `ModrinthApp/meta`, plus adds 1-click **Open Legacy / Link `.exe`** buttons in Dashboard & Play Bar.
- **Live Co-Op Friends Squad (`FriendsService`, `FriendsSquadSection`, & `relay/worker.ts`)**: Cryptographically signed Ed25519 `SD-FR1:` Friend Cards (DPAPI protected) + pre-configured free-tier **Cloudflare Workers Durable Object Relay** (`https://sculkdock-friends-relay.sakshamkumar1621.workers.dev`) with mutual-consent presence sync, live Pinggy Co-Op `[Join World]` quick-play (`--quickPlayMultiplayer`), and Invisible/Solo toggle.
- **Live Minecraft Game Console (`GameConsoleModal`)**: Streaming stdout/stderr log viewer with Stop Game, Copy, Clear, and direct Crash Doctor jump on non-zero exits.

#### Fixed
- Responsive layout polish verified cleanly across `360px`, `480px`, `768px`, `1024px`, and `1440px` viewports (two-row mobile `BottomPlayBar`, non-clipping `Header` wrap, `xl:flex-row` Friends Squad identity banner).

#### Binary Metadata
- **File**: `SculkDock-Setup-1.1.0.exe`
- **Size**: 94,645,927 bytes (90.26 MB)
- **SHA-256**: `1E5B994079474D10E081625B1DE41A1B766CCE1C8DCBADE1CF598420DC6CF121`
- **Target OS**: Windows 10 & Windows 11 (64-bit / x64)

---

## [1.0.4] - 2026-12-09

### Co-Op Multiplayer & TCP Tunnel Hub (`Pinggy`, `Bore`, Native SLP Pinger, Friend Mod Sync)

#### Added
- **Built-In Pure-JS TCP Tunnel Engine (`electron/services/coopService.ts`)**: Streams Minecraft `Open to LAN` or local server ports (`25565`) publicly through `a.pinggy.io:443` via pure JavaScript `ssh2` (zero external EXE downloads, optional Pinggy Pro token support, plus `bore.exe` CLI provider support and automatic tunnel teardown on app quit).
- **Auto LAN Port Detector**: Scans active instances' `logs/latest.log` (`Started serving on ...`, `Local game hosted on port ...`) and probes `25565` live.
- **Native Minecraft Java Server List Pinger (SLP `0x00` + `0x01`)**: Directly pings any `host:port` over Node `net.Socket` to verify online status, latency ms, player counts, Minecraft version, and MOTD.
- **Co-Op Hub View & 1-Click Mod Sync Invite (`CoopHostView` & `coopHelpers.ts`)**: Bundles live Server IP + `SD1:` modpack share code into a copyable Discord invite, auto-parses friend invites back into ping + modpack sync (`ModpackModal`), and adds quick Modrinth links for `e4mc`, `Simple Voice Chat`, and `SkinRestorer`.

#### Fixed & Hardened
- Added `"npmRebuild": false` in `package.json` build config so Windows packaging skips unused `ssh2` optional `cpu-features` native C++ builds on paths with spaces.
- Polished Classic Stone (`.mc-panel-text`, `.mc-well`, `.mc-btn-sculk`) contrast and `360px` responsive mobile navigation bar.

#### Binary Metadata
- **File**: `SculkDock-Setup-1.0.4.exe`
- **Size**: 94,595,365 bytes (90.21 MB)
- **SHA-256**: `06551CCC1EDE46D9DF6073E61495E90735C6F1FB0F30F46F6182E1340D9AFA9E`
- **Target OS**: Windows 10 & Windows 11 (64-bit / x64)

---

## [1.0.3] - 2026-12-08

### Automatic In-App Release Update Notifier

#### Added
- **AppUpdateService (`electron/services/appUpdateService.ts`)**: Checks official GitHub Releases (`/releases/latest`) against the running SemVer cleanly with strict URL validation and zero silent execution.
- **In-App Notification UI (`AppUpdateBanner` & `AppUpdateModal`)**: Shows startup toast + non-intrusive workspace update banner (`NEW UPDATE · vX.Y.Z`), Header & Sidebar badges, manual **Preferences -> Check Updates** trigger, formatted release changelog, and copyable SHA-256 checksum.

#### Binary Metadata
- **File**: `SculkDock-Setup-1.0.3.exe`
- **Size**: 94,234,063 bytes (89.87 MB)
- **SHA-256**: `39F919A0BA9CC034A4645373A1A9B18B9BB75C1F15E3E8775F8BB171DDE54770`
- **Target OS**: Windows 10 & Windows 11 (64-bit / x64)

---

## [1.0.2] - 2026-12-08

### Free 3D Skin Library & Offline Resource Pack Applier

#### Added
- **3D Skin Library (`SkinLibraryView`)**: Interactive Three.js `skinview3d` stage with Walk/Run/Idle poses, Auto-Rotate, and `Classic (Steve 4px)` vs `Slim (Alex 3px)` model switching.
- **Multi-Source Free Catalog (`SkinService`)**: Curated themed collections (`Legends`, `PvP`, `SMP & Fantasy`, `Tech`, `Mojang & Mobs`), live `MineSkin` community feed (`api.mineskin.org`), Java username lookup (Mojang API + MC-Heads/Minotar), local `.png` import, and crisp zoomed `8×8` pixel head face cropping on cards.
- **1-Click Offline Skin Pack (`SculkDock-Active-Skin.zip`)**: Generates and activates a compatible Resource Pack across MC 1.8–1.21.5+ (`options.txt` auto-backed up) plus `.png` export and `minecraft.net` shortcut.

#### Binary Metadata
- **File**: `SculkDock-Setup-1.0.2.exe`
- **Size**: 94,230,512 bytes (89.87 MB)
- **SHA-256**: `3A9B9E9021E5D7009280F3B34521CAF30AE23E7BDBA6353D6DD9564E7BB09943`
- **Target OS**: Windows 10 & Windows 11 (64-bit / x64)

---

## [1.0.1] - 2026-12-08

### Tutorial, Supply-Chain Hygiene & Release Polish

#### Added
- **In-App Interactive 7-Step Tutorial (`TutorialModal`)**: Built-in walkthrough accessible from Header (`Tutorial`), Sidebar (`App Tutorial`), Overview (`Workspace Shortcuts`), Onboarding Step 3, and `F1`, with real screenshots, Dark/Classic theme support, and 1-click live jump actions to every core screen.
- **Illustrated Web Tutorial (`/tutorial`)**: Step-by-step live walkthrough at `https://sculkdock.vercel.app/tutorial` with `HowTo` Schema.org structured data and Google Search Console verification.
- **Official MIT `LICENSE`**: Added root `LICENSE` file for GitHub license detection.

#### Changed
- **Repository Hygiene Cleanup**: Removed legacy `.bat` helper scripts in favor of native `npm run dev` and `npm run build:win` scripts.
- **UI & Version Polish**: Updated status bar & landing release links to `v1.0.1`.

#### Binary Metadata
- **File**: `SculkDock-Setup-1.0.1.exe`
- **Size**: 92,698,364 bytes (88.40 MB)
- **SHA-256**: `98774310253467D0AA9A152465141127E158D5CE5ED89AD88C352B6B4E97AE14`
- **Target OS**: Windows 10 & Windows 11 (64-bit / x64)

---

## [1.0.0] - 2026-10-30

### Initial Production Release

#### Added
- **Universal Launcher Auto-Detection**: Zero-hardcoding filesystem scanner detecting:
  - TL Legacy (`%APPDATA%\.tlauncher\legacy\Minecraft\game`)
  - Standard TLauncher (`%APPDATA%\.minecraft`)
  - Prism Launcher (`%APPDATA%\PrismLauncher\instances`)
  - Modrinth App (`%APPDATA%\com.modrinth.theseus\profiles`)
  - CurseForge Client (`%USERPROFILE%\curseforge\minecraft\Instances`)
  - Official Mojang Vanilla Launcher (`%APPDATA%\.minecraft`)
  - Custom user directory selection across any local drive.
- **Recursive Dependency Resolver**: Modrinth v2 API integration automatically traversing dependency graphs to download required secondary libraries (Fabric API, Cloth Config, Indium) in the matching loader and game version build.
- **Curated 1-Click Packs**:
  - *Low-End PC FPS Booster*: Sodium, Lithium, FerriteCore, Entity Culling, ImmediatelyFast.
  - *Shaders Ready Pack*: Iris Shaders, Sodium, Indium, Cloth Config pre-tuned for BSL and Complementary.
  - *Essential QoL Pack*: AppleSkin, Mod Menu, Continuity, Mouse Tweaks.
- **Safe Sandboxing**: Non-destructive mod management via clean `.jar.disabled` toggle states without file deletion.
- **Electron 34 Desktop Shell**: Strict context isolation (`contextIsolation: true`), zero remote Node integration in renderer, and native Windows NSIS x64 packaging.
- **Production Marketing & SEO Landing Suite**:
  - Live landing page with Golden Ratio (phi = 1.618) design system.
  - Dedicated TLauncher Optimization Guide (`/tlauncher-mod-installer`).
  - Dedicated FPS Booster Guide (`/fps-booster-minecraft`).
  - Real-time GitHub Release API download counter and Vercel Analytics event tracking.
- **Security Verification**: Independent audit pass on ScanRepo with Low Risk verdict (14/100, zero malware, zero credential stealers).

#### Binary Metadata
- **File**: `SculkDock-Setup-1.0.0.exe`
- **Size**: 92,229,944 bytes (87.96 MB)
- **SHA-256**: `195E4F4DBA8F974EF84C1381A58AE939D1C02569599D5E24CE128414DDAB0407`
- **Target OS**: Windows 10 & Windows 11 (64-bit / x64)
