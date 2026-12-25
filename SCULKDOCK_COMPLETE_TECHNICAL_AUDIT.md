# SculkDock — Complete Technical Audit

> **Audit Mode:** READ-ONLY investigation. No source files were modified, no dependencies installed, and no credentials or personal account secrets are exposed.  
> **Audit Date:** 2026-12-25  
> **Repository Root:** `SculkDock` (`com.saksham.sculkdock`)  
> **Audited Version:** `1.2.3` (`package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`)  
> **Evidence Tags:** `[VERIFIED]` directly confirmed in source/disk/command output · `[INFERRED]` logically deduced from inspected code · `[UNTESTED]` code exists but not executed end-to-end during this audit · `[MISSING]` absent in active backend · `[UNKNOWN]` cannot be verified from public/local sources

---

## Executive Summary (TL;DR for Another AI Engineer)

**SculkDock has a DUAL-BACKEND architecture** that directly explains why Microsoft authentication and online multiplayer fail in the active **Tauri 2 + Rust** desktop app:

1. **The game files SculkDock downloads are 100% original official Mojang files** `[VERIFIED]` (from `piston-meta.mojang.com`, `resources.download.minecraft.net`, `libraries.minecraft.net`, etc.). Local `server-26.3.jar` SHA-1 matches Mojang's official manifest byte-for-byte.
2. **Primary Active Backend (`Tauri 2 + Rust`, `src-tauri/src/`):**
   - `src-tauri/src/accounts.rs` implements **ONLY offline accounts** `[MISSING]`. There is zero Microsoft OAuth, Xbox Live, XSTS, Minecraft Services login, or token refresh in Rust.
   - `src/services/tauriBridge.ts` omits `accounts.signInMicrosoft()`, so clicking **"Sign in with Microsoft"** in the Tauri app falls back to `src/services/browserFallback.ts:1134`, which throws `"Microsoft OAuth popup requires the SculkDock desktop app."` `[VERIFIED]`.
   - `src-tauri/src/game_launcher.rs:703–712` (`resolve_active_account`) **hardcodes `access_token = "0"`** even when `user_type == "msa"` `[VERIFIED]`.
   - **CRITICAL UUID BUG:** `src-tauri/src/accounts.rs:14–25` and `src-tauri/src/game_launcher.rs:714–721` compute offline UUIDs using **SHA-1**, whereas Minecraft / Mojang / Bukkit standard offline UUIDs (`OfflinePlayer:<username>`) use **MD5** (Version-3 UUID) `[VERIFIED]`. This causes UUID mismatch against standard servers and `whitelist.json` expectations.
3. **Legacy / Parallel Backend (`Electron + TypeScript`, `electron/`):**
   - `electron/services/accountService.ts` **DOES** contain a complete Microsoft OAuth → XBL → XSTS → Minecraft Services → `/minecraft/profile` ownership check → `safeStorage` DPAPI encryption → token refresh pipeline `[VERIFIED]` (not executed live here → `[UNTESTED]`).
   - `electron/services/accountService.ts:34–39` **correctly uses MD5** for offline UUIDs `[VERIFIED]`.
   - `electron/services/gameLauncherService.ts` passes real `creds.accessToken` into `buildLaunchCliArguments()` and enforces a strict `TRUSTED_DOWNLOAD_HOSTS` allowlist `[VERIFIED]`.
4. **Therefore:** **Online/authenticated multiplayer cannot work from the Tauri/Rust build** because no valid Microsoft session token exists or is passed (`--accessToken 0`). **Offline/LAN/Co-Op multiplayer** only works on servers configured with `online-mode=false`, and requires matching Minecraft version + compatible mod loader/mods.

---

## 01. Project Overview

| Attribute | Value | Evidence |
|---|---|---|
| Product Name | `SculkDock` (`com.saksham.sculkdock`) | `[VERIFIED]` `src-tauri/tauri.conf.json:3–5` |
| Version | `1.2.3` | `[VERIFIED]` `package.json:3`, `src-tauri/Cargo.toml:3`, `src-tauri/tauri.conf.json:4` |
| Frontend | React + TypeScript + Vite 6.4.5 + Tailwind CSS + Framer Motion + Lucide + `skinview3d` | `[VERIFIED]` `package.json`, `vite.config.ts` |
| Active Desktop Backend | **Tauri v2 + Rust (Edition 2021)** — 23 modules in `src-tauri/src/` | `[VERIFIED]` `src-tauri/Cargo.toml`, `src-tauri/src/main.rs` |
| Parallel / Legacy Backend | **Electron + TypeScript** — `electron/main.ts` (1,653 lines), `electron/preload.ts` (605 lines), 22 services in `electron/services/` | `[VERIFIED]` `package.json:5,12` (`main: dist-electron/main.js`, `build:win`) |
| Fallback Runtime | `src/services/browserFallback.ts` (1,555 lines) — used in web preview AND supplies unimplemented methods in `tauriBridge.ts` | `[VERIFIED]` `src/services/tauriBridge.ts:38–40` |
| Rust Release Profile | `opt-level = "z"`, `lto = true`, `codegen-units = 1`, `panic = "abort"`, `strip = true` | `[VERIFIED]` `src-tauri/Cargo.toml:29–34` |
| Default Dev Scripts | `npm run tauri:dev` (Tauri/Rust), `npm run build` (`tsc && vite build`), `npm run start` (`electron .`), `npm run build:win` (`electron-builder`) | `[VERIFIED]` `package.json:22–31` |
| Automated Test Status | Rust `cargo test`: `17 passed; 0 failed` · `npm run build`: PASS · Electron typecheck: PASS | `[VERIFIED]` prior session run |

### Key Rust Dependencies (`src-tauri/Cargo.toml`)
- `tauri = "2"`, `serde = "1"`, `serde_json = "1"`
- `reqwest = "0.12"` (`json`, `rustls-tls`, `stream`, `default-features = false`)
- `tokio = "1"` (`fs`, `io-util`, `process`, `sync`, `time`, `net`)
- `sha1 = "0.10"`, `sha2 = "0.10"`, `base64 = "0.22"`, `hex = "0.4"`
- `ed25519-dalek = "2"` (`pkcs8`, `rand_core`), `rand_core = "0.6"` (`getrandom`)
- `sysinfo = "0.33"`, `futures-util = "0.3"`, `open = "5"`, `walkdir = "2"`
- `zip = "2"` (`deflate`, `default-features = false`)
- **Notable Absence:** No `md-5` crate (causing the SHA-1 offline UUID bug), no OS keyring crate (`keyring` / Windows DPAPI wrapper) `[VERIFIED]`.

### Repository Structure
```text
Minecraft Mod Installer/
├── src/                        # React 18 + TS Renderer UI
│   ├── App.tsx                 # Main shell, state, modal/launch orchestration (2,730+ lines)
│   ├── components/             # 36 UI views/modals + ui/ primitives
│   ├── services/
│   │   ├── tauriBridge.ts      # Maps window.api -> Tauri invoke()/listen() (556 lines)
│   │   └── browserFallback.ts  # Web mock + Modrinth HTTP client (1,555 lines)
│   ├── types/index.ts
│   └── utils/                  # coopHelpers, format, gameFlavors, hardwareAdvisor, skinCatalog, sanitize
├── src-tauri/                  # ACTIVE Desktop Backend (Tauri 2 + Rust)
│   ├── Cargo.toml
│   ├── tauri.conf.json
│   └── src/                    # 23 modules (accounts, app_update, content_manager, coop_tunnel,
│                               #   crash_doctor, curseforge, dialogs, fps_optimizer, friends,
│                               #   game_launcher, hardware, instances, local_server, main,
│                               #   mod_installer, modpacks, mods, runtime, settings, skins,
│                               #   system, vault_profiles, world_backups)
├── electron/                   # PARALLEL / LEGACY Backend (Electron + TS)
│   ├── main.ts                 # 1,653 lines — Chromium tuning, GPU fallback, IPC handlers
│   ├── preload.ts              # 605 lines — contextBridge exposing window.api
│   └── services/               # 22 TS services (incl. full Microsoft OAuth in accountService.ts)
├── website/ & landing/         # Marketing site (Vite multi-page build)
├── docs/                       # Roadmap + docs/ux/ UX overhaul reports & screenshots
└── package.json
```

### Architecture Diagram
```mermaid
flowchart TB
    UI["React + TS Renderer (src/App.tsx + components/)"]
    API["window.api Contract"]
    TB["src/services/tauriBridge.ts (Tauri Mode)"]
    BF["src/services/browserFallback.ts (Web Fallback + Modrinth HTTP)"]
    EP["electron/preload.ts (Electron Mode)"]

    subgraph Rust["Active Backend: Tauri 2 + Rust (src-tauri/src/)"]
        GLR["game_launcher.rs (Vanilla + Fabric JSON + JVM spawn)"]
        ACCR["accounts.rs (OFFLINE ONLY · SHA-1 UUID bug)"]
        RUNR["runtime.rs (Java scan, Temurin JRE, Fabric/Quilt/Forge/NeoForge)"]
        LSR["local_server.rs (Vanilla / Fabric / Paper server.jar)"]
        COOPR["coop_tunnel.rs (Pinggy / Bore TCP + SLP ping)"]
        MODR["mod_installer.rs / modpacks.rs / curseforge.rs"]
    end

    subgraph Elec["Parallel Backend: Electron + TS (electron/services/)"]
        GLE["gameLauncherService.ts + launcherCore.ts"]
        ACCE["accountService.ts (Full MS OAuth -> XBL -> XSTS -> MC + DPAPI)"]
        RUNE["runtimeService.ts"]
        LSE["localServerService.ts"]
    end

    EXT["Official APIs: Mojang Piston, Minecraft Services, Fabric, Quilt, Forge, NeoForge, PaperMC, Adoptium, Modrinth"]

    UI --> API
    API -->|Tauri runtime| TB
    API -->|Electron runtime| EP
    API -->|Browser preview| BF
    TB -->|unimplemented methods fall back!| BF
    TB --> Rust
    EP --> Elec
    Rust --> EXT
    Elec --> EXT
    BF -->|"Modrinth HTTP / Web"| EXT
```

### Feature Completeness Summary
- **Implemented in Rust (`src-tauri/src/`):** Instance scanning, Mojang manifest discovery, client/library/asset downloading with SHA-1 verification, `inheritsFrom` JSON merging, native DLL extraction, JVM launch/stop/log streaming, Modrinth mod & dependency installer (SHA-512/SHA-1), `.mrpack` & `SD1:` share codes, CurseForge `.zip` manifest/overrides, Vault Profile isolation, World ZIP backups, Crash Doctor + Mod Bisector, FPS Optimizer, Portable Temurin Java 8/17/21 installer, Fabric/Quilt/Forge/NeoForge installers, Co-Op TCP tunnels (Pinggy/Bore), Local Server (Vanilla/Fabric/Paper), Ed25519 Friends Squad + Mod Sync Diff, GitHub auto-updater, Skin Library & resource-pack applier. `[VERIFIED]`
- **Missing / Incomplete in Active Rust Backend:**
  - **Microsoft OAuth / Xbox Live / XSTS / Minecraft Services login:** `[MISSING]`
  - **Real `accessToken` passed to Minecraft process:** `[MISSING]` (hardcoded `"0"`)
  - **OS credential encryption (DPAPI/keyring):** `[MISSING]` in Rust (present only in Electron)
  - **Standard MD5 offline UUID:** `[MISSING]` in Rust (uses SHA-1; present correctly in Electron)
  - **Flavor auto-mod installation (`fabric-sodium`/`fabric-iris`/`forge-oculus`) on Play:** Partial in Rust (`game_launcher.rs:770–836` only prepares Fabric profile JSON, does not auto-install mods, unlike Electron `gameLauncherService.ts:510–596`). `[VERIFIED]`
  - **`TRUSTED_DOWNLOAD_HOSTS` allowlist in Rust `game_launcher.rs`:** `[MISSING]` (only checks `https://`, unlike Electron `gameLauncherService.ts:30–45`). `[VERIFIED]`
- **Mock / Placeholder Implementations:**
  - `src/services/browserFallback.ts`: Simulated launcher progress, fake demo offline account (`SteveLocal`), and throwing `signInMicrosoft` stub (which leaks into Tauri mode because `tauriBridge.ts` omits `accounts.signInMicrosoft`!). `[VERIFIED]`

---

## 02. Minecraft Download Engine

### Complete External Endpoint Matrix

| Source / Endpoint (Exact or Sanitized Template) | Purpose | File : Function : Line | Type | Status |
|---|---|---|---|---|
| `https://piston-meta.mojang.com/mc/game/version_manifest_v2.json` | All MC versions (releases, snapshots, betas, alphas) | `game_launcher.rs:17` (`MOJANG_MANIFEST_URL`), `instances.rs:429`, `local_server.rs:232,526`, `gameLauncherService.ts:28`, `Header.tsx` | Official Mojang | `[VERIFIED]` |
| `{version_entry.url}` (from manifest JSON) | Per-version metadata JSON (client.jar, libraries, assets, javaVersion, args) | `game_launcher.rs:444–459` (`load_version_json`), `gameLauncherService.ts:448` | Official Mojang | `[VERIFIED]` |
| `{merged.downloads.client.url}` | Original `client.jar` | `game_launcher.rs:1049–1063`, `gameLauncherService.ts:640–649` | Official Mojang | `[VERIFIED]` |
| `{meta.downloads.server.url}` (`piston-data.mojang.com`) | Original Vanilla `server.jar` | `local_server.rs:536–556` (`resolve_server_jar_download`) | Official Mojang | `[VERIFIED]` (SHA-1 matched 26.3!) |
| `{merged.assetIndex.url}` | Asset index JSON (`assets/indexes/<id>.json`) | `game_launcher.rs:1196–1211`, `gameLauncherService.ts:734–746` | Official Mojang | `[VERIFIED]` |
| `https://resources.download.minecraft.net/{hash[0..2]}/{hash}` | Asset objects (sounds, lang, textures) | `game_launcher.rs:1232`, `gameLauncherService.ts:753` | Official Mojang | `[VERIFIED]` |
| `{lib.downloads.artifact.url}` / `{lib.downloads.classifiers[winKey].url}` | Maven libraries & Windows native DLL jars | `game_launcher.rs:1066–1160`, `gameLauncherService.ts:652–695` | Official Mojang / Maven | `[VERIFIED]` |
| `https://meta.fabricmc.net/v2/versions/loader/{mcVer}` | List Fabric loader builds | `game_launcher.rs:793`, `runtime.rs:414`, `local_server.rs:482`, `runtimeService.ts:634` | Official Third-Party (Fabric) | `[VERIFIED]` |
| `https://meta.fabricmc.net/v2/versions/loader/{mcVer}/{loaderVer}/profile/json` | Fabric profile JSON | `game_launcher.rs:805`, `runtime.rs:540`, `runtimeService.ts:754` | Official Third-Party (Fabric) | `[VERIFIED]` |
| `https://meta.fabricmc.net/v2/versions/installer` & `/.../server/jar` | Fabric server launcher JAR | `local_server.rs:499,514` | Official Third-Party (Fabric) | `[UNTESTED]` |
| `https://meta.quiltmc.org/v3/versions/loader/{mcVer}` & `/profile/json` | Quilt loader builds & profile JSON | `runtime.rs:437,535`, `runtimeService.ts:645,757` | Official Third-Party (Quilt) | `[UNTESTED]` |
| `https://maven.neoforged.net/releases/net/neoforged/neoforge/maven-metadata.xml` & `.../neoforge-{ver}-installer.jar` | NeoForge discovery & installer | `runtime.rs:459,632`, `runtimeService.ts:656,823` | Official Third-Party (NeoForge) | `[VERIFIED]` (XML parser unit-tested) |
| `https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json` & `maven.minecraftforge.net/...-installer.jar` | Forge discovery & installer | `runtime.rs:472,638`, `runtimeService.ts:679,826` | Official Third-Party (Forge) | `[VERIFIED]` (JSON parser unit-tested) |
| `https://fill.papermc.io/v3/projects/paper/versions/{mcVer}/builds` (`fill-data.papermc.io`) | PaperMC Fill v3 server JAR (SHA-256) | `local_server.rs:442,469` | Official Third-Party (PaperMC) | `[VERIFIED]` |
| `https://api.adoptium.net/v3/assets/latest/{8\|17\|21}/hotspot?os=windows&architecture=x64&image_type=jre` | Primary portable Java JRE | `runtime.rs:854`, `runtimeService.ts:550` | Official Third-Party (Adoptium) | `[VERIFIED]` (returned HTTP 403 in prior test; fallback used!) |
| `https://api.github.com/repos/adoptium/temurin{8\|17\|21}-binaries/releases/latest` | Fallback portable Java JRE (+ SHA-256 digest) | `runtime.rs:880` | Official Third-Party (Adoptium GitHub) | `[VERIFIED]` |
| `https://api.modrinth.com/v2/...` & `cdn.modrinth.com` | Mods, dependencies, shaders, resource packs, `.mrpack` | `crash_doctor.rs:674`, `mod_installer.rs:15–20`, `modrinthClient.ts:4` | Official Third-Party (Modrinth) | `[VERIFIED]` |
| `https://api.curseforge.com/v1/mods/{pid}/files/{fid}` | Optional CurseForge direct download (user-supplied API key) | `curseforge.rs:260` | Official Third-Party (CurseForge) | `[UNTESTED]` |
| `https://api.mojang.com/users/profiles/minecraft/{username}` & `https://sessionserver.mojang.com/session/minecraft/profile/{uuid}` | Skin lookup by Java username | `skins.rs:67,83`, `skinService.ts:122,130` | Official Mojang | `[VERIFIED]` |
| `https://minotar.net/helm/{name}/64.png`, `https://crafatar.com/avatars/...`, `https://mc-heads.net/skin/...`, `https://api.mineskin.org/get/list/{page}` | Player avatars & community skins | `accounts.rs:74`, `accountService.ts:174,203`, `skinService.ts:118,181` | Third-Party | `[VERIFIED]` |
| `https://api.github.com/repos/saksham-kumar1621/sculkdock/releases/latest` | App auto-updater & SHA-256 check | `app_update.rs:123`, `appUpdateService.ts:5` | Project GitHub | `[VERIFIED]` |
| `https://sculkdock-friends-relay.sakshamkumar1621.workers.dev` | Optional Friends Squad live presence relay (Ed25519 signed) | `friends.rs:18`, `friendsService.ts:43` | Project Cloudflare Worker | `[VERIFIED]` |
| `free.pinggy.io:443` / `bore.pub` | Optional Co-Op TCP tunnels | `coop_tunnel.rs`, `CoopHostView.tsx` | Third-Party | `[VERIFIED]` |
| `https://login.live.com/oauth20_authorize.srf`, `.../oauth20_token.srf`, `https://user.auth.xboxlive.com/user/authenticate`, `https://xsts.auth.xboxlive.com/xsts/authorize`, `https://api.minecraftservices.com/authentication/login_with_xbox`, `.../minecraft/profile` | Microsoft → Xbox Live → XSTS → Minecraft Auth | `electron/services/accountService.ts:8–13,294–403` (**Electron ONLY**) | Official Microsoft / Mojang | `[UNTESTED]` (NOT wired in Rust!) |

### Are Downloaded Minecraft Files Original?
**YES `[VERIFIED]`.** SculkDock downloads unmodified `client.jar`, `server.jar`, asset indexes, asset objects, and libraries directly from Mojang/official loader metadata URLs. It does **not** patch `client.jar`, bypass Mojang DRM, inject authlib-injector, or redistribute pirated game jars.

### Integrity, Caching, Parallelism & Repair
- **Hashing:**
  - `game_launcher.rs:133–160` (`sha1_matches`): checks file existence, `expected_size`, and SHA-1 before skipping download; writes to `.sd_tmp`, verifies SHA-1 on stream, then renames atomically (`game_launcher.rs:302–323`).
  - `mod_installer.rs:103–122` (`file_matches_hash`): checks **SHA-512** (preferred) or **SHA-1** for mods/packs.
  - `runtime.rs:943–950`: checks **SHA-256** for Eclipse Temurin JRE archives.
  - `local_server.rs:682–695`: checks **SHA-1** for Vanilla `server.jar` and **SHA-256** for PaperMC `server.jar` (note: Fabric server jar from `meta.fabricmc.net` has no checksum check in `local_server.rs:518`).
- **Shared Cache Reuse:** `shared_resource_roots()` (`game_launcher.rs:219–245`) scans `instance_root`, its parent, `%APPDATA%\.tlauncher\legacy\Minecraft`, `...\game`, `%APPDATA%\.minecraft`, and `%APPDATA%\ModrinthApp\meta`, copying any file whose SHA-1 matches (`try_reuse_cached`).
- **Parallelism:** `run_download_pool()` uses a Tokio `Semaphore` with concurrency **8** (`game_launcher.rs:1168,1254`).
- **Missing / Gaps:**
  - No automatic HTTP retry/backoff on transient failures (a single failed asset aborts the entire launch pipeline). `[VERIFIED]`
  - No `TRUSTED_DOWNLOAD_HOSTS` allowlist in Rust `game_launcher.rs:288` (unlike Electron `gameLauncherService.ts:30–45`). `[VERIFIED]`
  - No download timeout configured on `reqwest::Client` in `game_launcher.rs:967–970`. `[VERIFIED]`
  - Logging config (`log4j2` XML inside version JSON `/logging/client/file`) is **not** downloaded or passed (`-Dlog4j.configurationFile=...`). `[MISSING]`

---

## 03. Version Management

| Version Type | Rust (`src-tauri/`) | Electron (`electron/`) | Notes |
|---|---|---|---|
| Vanilla (1.7–26.x) | `[VERIFIED]` Implemented | `[VERIFIED]` Implemented | Full Mojang manifest sorted newest→oldest by `releaseTime` (`instances.rs:429–445`) |
| Fabric | `[VERIFIED]` Implemented | `[VERIFIED]` Implemented | Fetches `meta.fabricmc.net` profile JSON; auto-prepares on launch for `fabric-sodium`/`fabric-iris` |
| Quilt | `[UNTESTED]` Implemented | `[UNTESTED]` Implemented | Fetches `meta.quiltmc.org` profile JSON (`runtime.rs:535`) |
| Forge | `[UNTESTED]` Implemented | `[UNTESTED]` Implemented | Downloads `-installer.jar` & runs `java -jar ... --installClient` (`runtime.rs:638–693`) |
| NeoForge | `[UNTESTED]` Implemented | `[UNTESTED]` Implemented | Parses `maven-metadata.xml` & runs `--installClient` (`runtime.rs:632–693`) |
| OptiFine | `[MISSING]` | `[MISSING]` | Not installable (Crash Doctor flags `optifine` ↔ `sodium`/`iris` conflicts) |
| Snapshots / Beta / Alpha | `[VERIFIED]` Listed in Rust | `[VERIFIED]` Listed (UI `REL`/`ALL` toggle) | Rust returns ALL Mojang manifest entries (`instances.rs:436–456`) |
| Custom `versions/<id>/` | `[VERIFIED]` Scanned | `[VERIFIED]` Scanned | Reads `<id>.json` and honors `inheritsFrom` and `jar` |
| Modpacks (`.mrpack`, `SD1:`, CurseForge `.zip`) | `[VERIFIED]` Implemented | `[VERIFIED]` `.mrpack`/`SD1:` | `curseforge.rs` handles zero-key `manifest.json` + safe `overrides/` (+ optional API key) |

### Version Inheritance & JSON Merging
- `game_launcher.rs:995–1021` walks `inheritsFrom` leaf → root with cycle detection (`visited: HashSet`), reverses to root-first, and calls `merge_version_chain()` (`game_launcher.rs:463–554`).
- Child libraries take priority over parent libraries; deduplicated by `group:artifact[:classifier]` after evaluating Windows x64 rules (`is_mojang_rule_allowed`, `game_launcher.rs:182–216`).
- **Subtle Bug `[INFERRED]`:** `is_mojang_rule_allowed` skips any rule with `rule.get("features").is_some()` (line 206), so demo/custom-resolution/quickplay rule-gated arguments from Mojang JSON are dropped. Also `merge_version_chain` concatenates `game` and `jvm` arrays without deduplicating duplicate flags (`-Djava.library.path`, `-cp` are guarded later, others are not).
- **Instance Isolation:** Vault Profiles (`vault_profiles.rs`) swap `mods/`, `config/`, `resourcepacks/`, `shaderpacks/`, `options.txt`, and `servers.dat` inside an instance root while keeping `saves/` untouched. `assets/` and `libraries/` are shared per instance root (and copied from other detected launcher roots when SHA-1 matches).

---

## 04. Authentication and Account System

### Side-by-Side Comparison: Rust (Active) vs Electron (Legacy)

| Feature | Active Rust Backend (`src-tauri/src/`) | Legacy Electron Backend (`electron/services/`) |
|---|---|---|
| Microsoft OAuth 2.0 Popup | `[MISSING]` — falls through to `browserFallback.ts:1134` (throws error!) | `[VERIFIED]` code exists (`accountService.ts:218–280`, client ID `00000000402b5328`, `login.live.com/oauth20_authorize.srf`) |
| Token Exchange & Refresh | `[MISSING]` | `[VERIFIED]` code exists (`accountService.ts:285–325`) |
| Xbox Live Auth (`user.auth.xboxlive.com`) | `[MISSING]` | `[VERIFIED]` code exists (`accountService.ts:331–352`) |
| XSTS Auth (`xsts.auth.xboxlive.com`) | `[MISSING]` | `[VERIFIED]` code exists (`accountService.ts:355–381`, handles `XErr` `2148916233`/`2148916238`) |
| MC Services Login (`login_with_xbox`) | `[MISSING]` | `[VERIFIED]` code exists (`accountService.ts:384–400`) |
| Ownership Check (`/minecraft/profile`) | `[MISSING]` | `[VERIFIED]` code exists (`accountService.ts:402–422`, handles HTTP 404 non-owner) |
| Encrypted Token Storage | `[MISSING]` (no DPAPI/keyring crate) | `[VERIFIED]` `safeStorage.encryptString` (`accountService.ts:75–85`) |
| Offline Local Profiles | `[VERIFIED]` `accounts.rs:51–86` | `[VERIFIED]` `accountService.ts:147–184` |
| Offline UUID Algorithm | **`[VERIFIED]` BUG: uses SHA-1** (`accounts.rs:14–25`, `game_launcher.rs:714–721`) | `[VERIFIED]` Correct **MD5** (`OfflinePlayer:<name>`, `accountService.ts:34–39`) |
| `accessToken` Passed to MC | **`[VERIFIED]` BUG: ALWAYS hardcoded `"0"`** (`game_launcher.rs:703–712`) | `[VERIFIED]` Real `mcAccessToken` for `msa`, `"0"` for `offline` (`accountService.ts:450–500`) |
| `userType` Passed to MC | `"msa"` if `type=="microsoft"`, else `"legacy"` (but token is still `"0"`!) | `"msa"` for Microsoft, `"legacy"` for offline |
| Account File Location | `%APPDATA%\SculkDock\sculkdock-accounts.json` | `app.getPath('userData')/sculkdock-accounts.json` |
| Timestamp Hardcode Bug | `addedAt: "2026-12-23T00:00:00.000Z"` hardcoded (`accounts.rs:75`) | Uses real `new Date().toISOString()` |

> **Security Note:** On the audited machine, `%APPDATA%\SculkDock\sculkdock-accounts.json` contains only an `offline` account (no Microsoft tokens present). No secrets were read or printed.

---

## 05. Minecraft Launch Engine

### Execution Sequence (Active Tauri / Rust Backend)

```mermaid
sequenceDiagram
    participant U as User (PLAY Button)
    participant UI as App.tsx (handleLaunchMinecraft)
    participant TB as tauriBridge.ts
    participant RS as game_launcher.rs (launcher_launch)
    participant ACC as accounts.rs
    participant MOJ as Mojang / Fabric APIs
    participant JVM as java.exe (Minecraft)

    U->>UI: Click PLAY
    UI->>TB: window.api.launcher.launch(request)
    TB->>RS: invoke('launcher_launch', { request })
    RS->>ACC: resolve_active_account()
    Note over RS,ACC: BUG: Always returns access_token = "0"!
    RS->>MOJ: ensure_fabric_profile_if_needed() (optional)
    RS->>MOJ: load_version_json() + walk inheritsFrom chain
    RS->>RS: merge_version_chain()
    RS->>MOJ: run_download_pool() (client.jar, libs, natives, x8)
    RS->>RS: extract_native_dlls() (.dll only)
    RS->>MOJ: Download assetIndex + objects (x8)
    RS->>RS: resolve_java_exe() (NO auto-install in Rust launcher!)
    RS->>JVM: spawn(java.exe, args, cwd=instance_root, CREATE_NO_WINDOW)
    JVM-->>RS: stdout/stderr streamed -> event 'launcher:log'
    RS-->>UI: event 'launcher:progress' (running / exit code)
```

### Step-by-Step Source Trace (Tauri / Rust)
1. **UI Handler:** `src/App.tsx:819–845` (`handleLaunchMinecraft`) calls `window.api.launcher.launch({ instanceRoot, versionId, flavor, ramAllocationMB, quickPlayServer })`.
2. **Bridge:** `src/services/tauriBridge.ts:413–414` invokes `launcher_launch`.
3. **Spawn Task:** `src-tauri/src/game_launcher.rs:883–949` checks single active child, resets cancel flag & logs, spawns `run_launch_pipeline()`.
4. **Account Resolution:** `game_launcher.rs:697–722` (`resolve_active_account`) → returns `(username, uuid, "0", user_type)`.
5. **Fabric Profile Prep:** `game_launcher.rs:770–836` (`ensure_fabric_profile_if_needed`) — only handles `fabric-sodium`/`fabric-iris` profile JSON (does **not** install optimization mods).
6. **Version Merge:** `game_launcher.rs:995–1021` + `merge_version_chain` (`463–554`).
7. **Downloads:** `client.jar` + libraries (`1049–1177`), asset index + objects (`1196–1265`), concurrency `8`.
8. **Natives Extraction:** `extract_native_dlls` (`668–695`) extracts only `.dll` files into `versions/<merged_id>/natives/`.
9. **Java Selection:** `resolve_java_exe` (`578–646`) scans `.modvault/runtimes`, `launcher_profiles.json` `javaDir`, `%ProgramFiles%\<vendors>`, and `PATH`. Maps `26.x`/`25.x`→Java `25`, `1.16/1.12/1.8/1.7`→`8`, `1.17–1.20.4`→`17`, else `21`. Unlike Electron, **does NOT auto-install portable Java if missing**.
10. **Arguments & Spawn:** `game_launcher.rs:1299–1499` spawns `java.exe` with `CREATE_NO_WINDOW` (note: stdout/stderr are piped and streamed to `launcher:log`, capped at 400 lines), then polls `try_wait()` every 800 ms for exit code.

### Sanitized Example Launch Command (Generated by `game_launcher.rs`)
```text
"<JAVA_EXE_PATH>"
  -Xmx8192M -Xms256M
  -XX:+UnlockExperimentalVMOptions -XX:+UseG1GC
  -XX:G1NewSizePercent=20 -XX:G1ReservePercent=15
  -XX:MaxGCPauseMillis=50 -XX:G1HeapRegionSize=16M -XX:+CompactStrings
  -Djava.library.path="<INSTANCE_ROOT>\versions\<VERSION_ID>\natives"
  -cp "<LIB_1>;<LIB_2>;...;<INSTANCE_ROOT>\versions\<JAR_ID>\<JAR_ID>.jar"
  net.fabricmc.loader.impl.launch.knot.KnotClient
  --username <PLAYER_NAME>
  --version <VERSION_ID>
  --gameDir "<INSTANCE_ROOT>"
  --assetsDir "<INSTANCE_ROOT>\assets"
  --assetIndex <ASSET_INDEX_ID>
  --uuid <OFFLINE_OR_MSA_UUID>
  --accessToken 0
  --userType legacy
  --versionType release
  [--quickPlayMultiplayer <HOST>:<PORT>]   # or --server <HOST> --port <PORT> for <= 1.19
```
*(Note: `--accessToken 0` is literally what Rust currently passes for EVERY account!)*

---

## 06. Multiplayer Compatibility Audit (HIGHEST PRIORITY)

### Verdict Matrix by Root-Cause Category

| Cause Category | Applies? | Severity | Evidence |
|---|---|---|---|
| **A. Downloaded game files** | NO | — | `[VERIFIED]` Original Mojang URLs; `server-26.3.jar` SHA-1 matched official Mojang manifest. |
| **B. Authentication implementation** | **YES — PRIMARY** | **P0** | `[VERIFIED]` Rust `accounts.rs` has **no Microsoft OAuth**; `tauriBridge.ts` omits `signInMicrosoft` (falls back to `browserFallback.ts` throwing error). |
| **C. Account configuration** | **YES** | **P0** | `[VERIFIED]` Only offline profile exists on disk (`%APPDATA%\SculkDock\sculkdock-accounts.json`); no valid Microsoft session. |
| **D. Launch arguments** | **YES — PRIMARY** | **P0** | `[VERIFIED]` `game_launcher.rs:708` hardcodes `access_token = "0"`, and `accounts.rs:14–25` / `game_launcher.rs:714–721` use **SHA-1** instead of **MD5** for offline UUIDs. |
| **E. Session management** | **YES** | **P0** | `[VERIFIED]` No token storage, expiry check, or refresh in Rust backend. |
| **F. Server configuration** | **YES (when hosting)** | **P1** | `[VERIFIED]` Local Server defaults to `online-mode=false`, `server-ip=127.0.0.1`, `enable-rcon=false`, `enable-query=false`, `spawn-protection=0`. Note: offline servers bypass Mojang auth, whereas online servers reject `accessToken=0` with **Invalid Session / Failed to verify username**. |
| **G. Network / Tunnel** | Conditional | P2 | `[INFERRED]` Pinggy free TCP tunnels expire and change addresses; `local_server.rs` binds `127.0.0.1:<port>` so external friends cannot reach it directly without an active tunnel. |
| **H. Version incompatibility** | Conditional | P1 | `[VERIFIED]` Client/server versions must match exactly (e.g., `26.3` vs `1.21.4` causes `"Outdated server"`/`"Incompatible client"`). `local_server.rs:817` also launches bare `java` instead of checking required Java major for that MC version. |
| **I. Missing implementation** | **YES** | **P0** | `[MISSING]` Microsoft auth in Rust, Minecraft Realms support, DPAPI/keyring secret storage in Rust. |

### Specific Multiplayer Scenarios
| Scenario | Works in Current Tauri/Rust Build? | Why |
|---|---|---|
| Multiplayer menu accessible | **YES** `[INFERRED]` | Official vanilla/modded `client.jar` has standard Multiplayer menu (no launch flag disables it). |
| Online licensed servers (Hypixel, etc.) | **NO** `[VERIFIED]` | No Microsoft auth in Rust; `--accessToken 0` fails Mojang session verification (`Invalid Session` / `Failed to verify username` / `Not authenticated with Minecraft.net`). |
| Minecraft Realms | **NO** `[MISSING]` | Requires valid Microsoft session token (`msa`). |
| Local / LAN (`online-mode=false`) | **YES** `[INFERRED]` | Offline servers skip Mojang session verification (though Rust's SHA-1 offline UUID differs from MD5 servers' expected UUIDs — affecting whitelist/inventories/OPs!). |
| Direct Connect via Co-Op Tunnel (`online-mode=false`) | **YES** `[INFERRED]` | When tunnel is online AND client/server MC versions + mods match AND whitelist (if enabled) matches UUIDs/names. |
| Electron Backend (`npm run start` / `build:win`) | **Partial** `[UNTESTED]` | Electron has real MS OAuth + DPAPI + real `accessToken` + MD5 offline UUID, so online multiplayer is architecturally implemented — not live-tested in this read-only audit. |

---

## 07. Existing Game File Inspection (Read-Only, Sanitized)

| Location | Findings | Evidence |
|---|---|---|
| `%APPDATA%\SculkDock\` | Contains `config.json` (383 B), `gpu-fallback.flag` (40 B), `sculkdock-accounts.json` (443 B, **1 offline account, no MS token**), `sculkdock-friends.json` (524 B), WebView caches, `logs/`. | `[VERIFIED]` |
| `%LOCALAPPDATA%\SculkDock\servers\cache\` | `server-1.10.1.jar` (9,459,770 B), `server-26.3.jar` (62,294,556 B). | `[VERIFIED]` |
| `server-26.3.jar` Checksum | Local SHA-1: `33680f5f2ac32864d6d7cf5e56a705fdb3e05f4c` · Official Mojang 26.3 SHA-1: `33680f5f2ac32864d6d7cf5e56a705fdb3e05f4c` → **EXACT MATCH (`True`)**. | `[VERIFIED]` |
| `%LOCALAPPDATA%\SculkDock\servers\worlds\sculkdock-4b9e9e\server.properties` | `online-mode=false`, `server-ip=127.0.0.1`, `server-port=7979`, `enable-rcon=false`, `enable-query=false`, `white-list=false`, `enforce-whitelist=false`, `spawn-protection=0`, `gamemode=creative`, `difficulty=peaceful`, `max-players=8`. | `[VERIFIED]` |
| `%APPDATA%\.tlauncher\legacy\Minecraft\game` | Does **not** exist on this machine (`exists=False`). | `[VERIFIED]` |
| `%APPDATA%\.minecraft` | Exists, **no `versions/` directory** found. | `[VERIFIED]` |
| `%APPDATA%\PrismLauncher\instances` | Does **not** exist on this machine. | `[VERIFIED]` |
| `%APPDATA%\ModrinthApp\profiles` | Exists (2 folders: `New instance (1)`, `New instance (1) (1)`) — outside SculkDock; not modified or deeply inspected. | `[VERIFIED]` |

---

## 08. Launcher Comparison (Public Sources)

| Aspect | Official MC Launcher | Prism Launcher | MultiMC | Modrinth App | TLauncher | Legacy Launcher | **SculkDock (Tauri/Rust)** |
|---|---|---|---|---|---|---|---|
| Game File Source | Official Mojang (`piston-meta`, `resources.download`) | Official Mojang + meta repo | Official Mojang + meta repo | Official Mojang + Modrinth | Third-party / Mojang `[UNKNOWN exact mirrors]` | Mojang + third-party docs `[UNKNOWN internals]` | **Official Mojang** `[VERIFIED]` |
| Auth (Online MP) | Full Microsoft OAuth | Full Microsoft OAuth (PKCE) | Full Microsoft OAuth | Full Microsoft OAuth | Custom/alt + MS `[UNKNOWN details]` | MS + Ely.by/offline | **Offline only in Rust** (MS OAuth exists in Electron only!) |
| Offline UUID Std | N/A (online only) | MD5 v3 (standard) | MD5 v3 (standard) | N/A (requires MS) | MD5 v3 `[UNKNOWN]` | MD5 v3 `[UNKNOWN]` | **SHA-1 BUG in Rust** (MD5 in Electron) |
| Encrypted Storage | OS Credential Manager | OS Keyring / config | Local file | OS Keyring | `[UNKNOWN]` | `[UNKNOWN]` | **None in Rust** (DPAPI in Electron) |
| Loader Install | Official / manual | Built-in (Fabric/Quilt/Forge/NeoForge) | Built-in | Built-in | Built-in | Built-in | Built-in (`runtime.rs`) |
| Java Auto-Install | Bundled Mojang JRE | Auto-download (Mojang/Adoptium) | Manual/detection | Auto-download | Bundled/auto | Auto-download | Portable Temurin 8/17/21 (button; not auto-invoked by Rust launcher!) |
| Local Co-Op Server | None | None | None | None | None | None | **Built-in** (Vanilla/Fabric/Paper + Pinggy/Bore) |

**Public Reference Sources:**
- Mojang / Official Launcher: https://www.minecraft.net/en-us/download
- Prism Launcher (open-source): https://github.com/PrismLauncher/PrismLauncher · https://prismlauncher.org/
- Modrinth API & Docs: https://docs.modrinth.com/ · https://github.com/modrinth/code
- Legacy Launcher Documentation: https://docs.llaun.ch/
- TLauncher (proprietary; internals marked `[UNKNOWN]`): https://tlauncher.org/
- Rust Microsoft OAuth reference crate: `minecraft-msa-auth` (https://github.com/topics/minecraft-launcher)

---

## 09. Relevant Source Code Map

| File Path | Function / Class | Lines | Responsibility | Status | Identified Problems |
|---|---|---|---|---|---|
| `src-tauri/src/game_launcher.rs` | `download_one`, `run_download_pool` | 272–395 | Parallel SHA-1 download + shared cache copy | `[VERIFIED]` | No host allowlist, no retry/backoff, no timeout |
| `src-tauri/src/game_launcher.rs` | `merge_version_chain` | 463–554 | Merges `inheritsFrom` JSON & libs | `[VERIFIED]` | Drops `features`-gated rules; doesn't dedupe JVM args |
| `src-tauri/src/game_launcher.rs` | `resolve_java_exe` | 578–646 | Scans/picks Java binary | `[VERIFIED]` | Does not auto-install missing portable Java |
| `src-tauri/src/game_launcher.rs` | `resolve_active_account` | 697–722 | Supplies player name, UUID, token, userType | `[VERIFIED]` **BUG** | **Hardcodes `"0"` token**; uses **SHA-1** offline UUID |
| `src-tauri/src/game_launcher.rs` | `ensure_fabric_profile_if_needed` | 770–836 | Prepares Fabric profile JSON | `[VERIFIED]` | Doesn't auto-install flavor mods |
| `src-tauri/src/game_launcher.rs` | `run_launch_pipeline` | 951–1517 | Full download → extract → JVM spawn pipeline | `[VERIFIED]` | Doesn't download logging XML config |
| `src-tauri/src/accounts.rs` | `offline_uuid`, `accounts_*` | 14–117 | Offline account store | `[VERIFIED]` **BUG** | **No Microsoft OAuth**; **SHA-1 UUID bug**; hardcoded `addedAt` |
| `src-tauri/src/runtime.rs` | `runtime_install_loader`, `runtime_install_portable_java` | 485–1016 | Fabric/Quilt/Forge/NeoForge & Temurin JRE | `[VERIFIED]` | Adoptium API returned 403 → GitHub fallback works |
| `src-tauri/src/local_server.rs` | `resolve_server_jar_download`, `local_server_start_world` | 430–865 | Vanilla/Fabric/Paper server host | `[VERIFIED]` | Uses bare `java` (`line 817`); no checksum on Fabric server jar |
| `src-tauri/src/mod_installer.rs` | `is_allowed_download_url`, `file_matches_hash` | 15–122 | Modrinth SHA-512/SHA-1 mod downloader | `[VERIFIED]` | Clean & hardened |
| `src/services/tauriBridge.ts` | `initializeTauriBridge` | 36–556 | Bridges `window.api` → Rust Tauri | `[VERIFIED]` | Omits `accounts.signInMicrosoft` (leaks browser mock!) |
| `src/services/browserFallback.ts` | `accounts.signInMicrosoft` | 1134–1136 | Web fallback mock | `[VERIFIED]` | Throws desktop-required error inside Tauri! |
| `electron/services/accountService.ts` | `AccountService`, `computeOfflineMinecraftUuid` | 34–502 | Full MS OAuth + XBL + XSTS + MC + DPAPI + MD5 UUID | `[UNTESTED]` | Electron-only; unused by Tauri desktop app |
| `electron/services/gameLauncherService.ts` | `GameLauncherService` | 1–945 | Electron launch pipeline + host allowlist | `[UNTESTED]` | Electron-only; parallel duplicate of Rust engine |
| `electron/services/launcherCore.ts` | `buildLaunchCliArguments` | 1–354 | Shared TS arg builder | `[VERIFIED]` | Electron-only |

### Key Sanitized Code Excerpts

**Bug 1 — Hardcoded `"0"` accessToken & SHA-1 UUID (`src-tauri/src/game_launcher.rs:697–721`):**
```rust
fn resolve_active_account() -> (String, String, String, String) {
    // ... finds active account `a` ...
    let is_msa = a.get("type").and_then(|v| v.as_str()) == Some("microsoft");
    let user_type = if is_msa { "msa" } else { "legacy" }.to_string();
    return (username, uuid, "0".into(), user_type); // <-- BUG: NEVER passes real token!
}
// Fallback offline UUID uses SHA-1 instead of MD5:
let mut h = Sha1::new();
h.update(b"OfflinePlayer:Player");
```

**Bug 2 — SHA-1 Offline UUID (`src-tauri/src/accounts.rs:14–25`):**
```rust
pub(crate) fn offline_uuid(username: &str) -> String {
    let mut h = Sha1::new(); // <-- Should be MD5 for Minecraft v3 OfflinePlayer UUID
    h.update(format!("OfflinePlayer:{}", username).as_bytes());
    let b = h.finalize();
    // formats byte slice as UUIDv3 ...
}
```

**Correct Reference in Electron (`electron/services/accountService.ts:34–39`):**
```ts
export function computeOfflineMinecraftUuid(username: string): string {
  const hash = crypto.createHash('md5').update(`OfflinePlayer:${username}`, 'utf8').digest();
  hash[6] = (hash[6] & 0x0f) | 0x30;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  // ... returns standard Mojang/Bukkit offline UUID
}
```

**Bug 3 — Missing `signInMicrosoft` in Tauri Bridge (`src/services/tauriBridge.ts:378–390`):**
```ts
accounts: {
  ...baseApi.accounts, // inherits browserFallback's throwing signInMicrosoft()!
  getState: () => invoke('accounts_get_state'),
  addOffline: (username) => invoke('accounts_add_offline', { username }),
  setQuickOffline: (username) => invoke('accounts_add_offline', { username }),
  select: (accountId) => invoke('accounts_select', { accountId }),
  remove: (accountId) => invoke('accounts_remove', { accountId }),
},
```

---

## 10. Root Cause & Improvement Roadmap

### Direct Answers to the 10 Audit Questions
1. **Where exactly does SculkDock download Minecraft from?**  
   Official Mojang servers: `piston-meta.mojang.com`, `piston-data.mojang.com`, `libraries.minecraft.net`, and `resources.download.minecraft.net`, plus official loader metadata (`meta.fabricmc.net`, `meta.quiltmc.org`, `maven.neoforged.net`, `files.minecraftforge.net`, `fill.papermc.io/v3`). `[VERIFIED]`
2. **Are the downloaded game files original?**  
   **Yes.** Unmodified official Mojang JARs and assets (local `server-26.3.jar` SHA-1 matches Mojang's manifest). `[VERIFIED]`
3. **Does SculkDock modify any game files?**  
   **No.** `client.jar` and `server.jar` are never patched or modified. Only launcher config files (`launcher_profiles.json`, `server.properties`, `whitelist.json`, `eula.txt`, `options.txt` via FPS Optimizer) and user mods are managed. `[VERIFIED]`
4. **Can its current installation support multiplayer?**  
   **Offline/LAN/Co-Op (`online-mode=false`): Yes** (with version/mod matching). **Online authenticated servers & Realms: No** in the Tauri/Rust build. `[VERIFIED]`
5. **Is Microsoft authentication fully implemented?**  
   **In Electron (`electron/services/accountService.ts`): Yes (code complete, `[UNTESTED]` live).** **In active Tauri/Rust (`src-tauri/src/accounts.rs`): No (`[MISSING]`).** `[VERIFIED]`
6. **Is a valid authenticated session passed to Minecraft?**  
   **No** in Tauri/Rust (`game_launcher.rs:708` hardcodes `"0"`). **Yes** in Electron when signed in (`accountService.ts:450–500`). `[VERIFIED]`
7. **What exactly prevents multiplayer from working?**  
   **Primary (Online MP):** Missing Microsoft OAuth in Rust + omitted `signInMicrosoft` in `tauriBridge.ts` + hardcoded `--accessToken 0`.  
   **Secondary (Offline MP):** Rust SHA-1 offline UUID mismatch vs standard MD5 (`OfflinePlayer:<name>`), `local_server.rs` using bare `java` instead of version-matched Java, and version/mod mismatches or tunnel expiration. `[VERIFIED]`
8. **Does the download engine actually require replacement?**  
   **No.** It downloads original Mojang files with SHA-1 verification and 8-way parallelism. It only needs targeted hardening: host allowlist, retries/backoff, timeouts, and logging XML support. `[VERIFIED]`
9. **Which existing components can be reused?**  
   `game_launcher.rs` (download/merge/spawn), `runtime.rs` (Temurin + loaders), `local_server.rs` (Vanilla/Fabric/Paper), `mod_installer.rs`, `vault_profiles.rs`, `world_backups.rs`, `crash_doctor.rs`, `friends.rs`, `coop_tunnel.rs`, and the exact MS OAuth flow design from `electron/services/accountService.ts`. `[VERIFIED]`
10. **What should be implemented next (Priority Order)?**

### Prioritized Remediation Roadmap

| Priority | Tag | Item | Files to Update Later |
|---|---|---|---|
| **P0** | `[MISSING]` | Port full Microsoft OAuth 2.0 (PKCE / device code or Tauri loopback/webview) → XBL → XSTS → Minecraft Services → `/minecraft/profile` + Windows DPAPI / `keyring` token storage + auto-refresh to Rust, and wire `accounts.signInMicrosoft` in `tauriBridge.ts`. | `src-tauri/Cargo.toml`, `src-tauri/src/accounts.rs`, `src-tauri/src/main.rs`, `src/services/tauriBridge.ts` |
| **P0** | `[VERIFIED]` | Pass real decrypted `accessToken` in `resolve_active_account()` (fail cleanly with re-login prompt if an `msa` token is expired/missing instead of passing `"0"`). | `src-tauri/src/game_launcher.rs` |
| **P0** | `[VERIFIED]` | Fix `offline_uuid()` in Rust from **SHA-1 → MD5** (`md-5` crate) so offline UUIDs match Bukkit/Vanilla/Electron `OfflinePlayer:<username>` and `whitelist.json`. | `src-tauri/Cargo.toml`, `src-tauri/src/accounts.rs`, `src-tauri/src/game_launcher.rs` |
| **P1** | `[VERIFIED]` | Use `resolve_java_exe()` / `runtime.rs` in `local_server.rs:817` instead of bare `Command::new("java")`, and auto-invoke portable Temurin install when Java is missing in `game_launcher.rs`. | `src-tauri/src/local_server.rs`, `src-tauri/src/game_launcher.rs` |
| **P1** | `[VERIFIED]` | Add `TRUSTED_DOWNLOAD_HOSTS` allowlist, HTTP timeouts, and 3-attempt exponential retry/backoff to Rust `game_launcher.rs` (matching Electron). | `src-tauri/src/game_launcher.rs` |
| **P2** | `[VERIFIED]` | Replace hardcoded `addedAt: "2026-12-23T00:00:00.000Z"` in `accounts.rs:75` with real UTC ISO-8601 timestamp. | `src-tauri/src/accounts.rs` |
| **P2** | `[VERIFIED]` | Decide single desktop backend (deprecate/archive unused `electron/` or keep explicit parity CI check) to stop feature drift. | `package.json`, `electron/`, docs |
| **P3** | `[MISSING]` | Add Mojang `logging.client.file` download + `-Dlog4j.configurationFile=...`, and add SHA verification if Fabric server meta provides hashes. | `src-tauri/src/game_launcher.rs`, `src-tauri/src/local_server.rs` |

### Suggested Testing Strategy (Post-Fix)
1. **Unit tests (`cargo test`):** Verify MD5 `offline_uuid("Player")` matches known Mojang/Bukkit UUID `8e9c...` and Electron `computeOfflineMinecraftUuid`; test `resolve_active_account` refuses `"0"` when `type == "microsoft"` and token is missing; test download host allowlist rejects untrusted domains.
2. **Offline Co-Op integration test:** Start `local_server` (`online-mode=false`, `whitelistEnabled=true`) and confirm `whitelist.json` UUID matches the launched client's `--uuid` exactly.
3. **Authenticated Multiplayer test (manual, licensed MS account):** Complete OAuth sign-in, inspect sanitized launch log confirming `userType=msa` and non-`"0"` token presence (redacted!), join a standard `online-mode=true` server, test expired token refresh, and verify Realms/profile retrieval.
