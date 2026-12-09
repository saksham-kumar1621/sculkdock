# Changelog

All notable changes to the SculkDock desktop engine and ecosystem will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
