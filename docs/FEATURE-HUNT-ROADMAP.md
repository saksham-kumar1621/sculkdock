# SculkDock — Feature Hunt & Product Brainstorming Brief (`v1.2.3`)

> **Purpose:** Use this document with ChatGPT (or any product strategist / dev collaborator) to brainstorm, challenge, prioritize, and discover high-impact features for **SculkDock** without repeating what is already built.

---

## 1. Product Identity (Where SculkDock Stands Today)

- **Name:** SculkDock (Open-Source, MIT License, Windows 10/11 x64)
- **Core Stack:** React 19 + TypeScript + Tailwind + **Tauri v2 / Rust** native engine (ultra-low RAM, zero Overwolf bloat, zero ads)
- **Footprint Advantage:**
  - Installer: **`3.04 MB`** (`SculkDock-Setup-1.2.3.exe`) — ~30× smaller than Electron launchers
  - Portable: **`3.44 MB`** zip (`SculkDock.exe` + `WebView2Loader.dll`)
  - Runtime RAM: **~12 MB** Rust backend (`~37–61 MB` startup WS, auto `--potato` software-GPU mode on `<= 4.5 GB` RAM PCs)
- **Positioning:** *"Break blocks. Not your Minecraft installation."* — built especially for everyday gamers, friends playing Co-Op together, and **low-end / potato PC** players who are tired of bloated launchers, broken mods, and confusing multiplayer setup.

---

## 2. Features Already Built (Do NOT Re-Suggest These)

| Area | Already Implemented in SculkDock `v1.2.3` |
|---|---|
| **Minecraft Launcher** | Native Rust game launcher with 936 official Mojang versions (newest → oldest, REL/ALL toggle), asset/library SHA-1 verification, Windows native DLL extraction, live game console (`GameConsoleModal`), shared `.tlauncher/legacy` / `.minecraft` / `ModrinthApp` file reuse |
| **Mod Loaders** | Fabric, Quilt, **Forge**, and **NeoForge** version listing + auto-install (`--installClient` for Forge/NeoForge) |
| **Java Runtime** | Portable **Eclipse Temurin JRE 8 / 17 / 21** 1-click installer (Adoptium API + GitHub Releases fallback, SHA-256 verify, safe zip extract, auto-bind) + system JDK/JAVA_HOME detector |
| **Mod Management** | Modrinth discovery & search, **recursive BFS auto-dependencies** (depth/cycle guards), SHA-512 verification, **real cancel download**, enable/disable/uninstall, pre-install compatibility gate (`doctor.checkCompatibility`) + known pair conflict checks (`optifine↔sodium`, `optifine↔iris`, `sodium↔rubidium`, `sodium↔embeddium`) |
| **Modpacks & Sharing** | `.mrpack` export/import, `SD1:` share codes, **Modrinth modpack version inspector** (`modpacks.inspectModrinthVersion`, SHA-512 verify, override count, unsafe path blocking, compatibility warnings) |
| **Packs & Skins** | Shaders & Resource Packs manager (toggle, reorder, active shader), **3D Skin Studio** (username lookup, local PNG import, presets, Classic/Slim, animations, PNG export, offline resource-pack skin applier) |
| **Crash Doctor & Vault** | Health scanner + fix actions, Vault Profiles & SHA-256 mod snapshots (create/switch/restore/prune) |
| **Multiplayer & Co-Op** | **Built-in Local Server Host** (vanilla `server.jar`, `online-mode=false`, `spawn-protection=0`, auto `/op`, world creation UI), **Co-Op TCP Relay** (Pinggy native OpenSSH + Bore + LAN port detector + SLP pinger), **Friends Squad** (Ed25519 signed Friend Cards + live Cloudflare Workers Durable Object Relay with mutual consent) |
| **Hardware & System** | Native Rust `sysinfo` hardware profiler, RAM trimmer, safe-GPU `--potato` mode, external launcher linking (Legacy, Modrinth, Prism, Official, custom `.exe`) |
| **Updates & Accounts** | GitHub release checker + **in-app 1-click auto-updater** (SHA-256 verify, PE check, progress bar, auto-launch), instant offline accounts (Microsoft OAuth intentionally deferred) |

### Known Gaps Still Open
- **Microsoft / Xbox OAuth sign-in** (intentionally postponed — needed later for online-only servers like Hypixel)
- **Full Rust parity for Version Migrator** (`updater.execute` / `updater.plan` are Electron-side right now)
- **CurseForge ecosystem** (currently Modrinth-only)
- **Signed binaries / SmartScreen reputation** (currently unsigned open-source `.exe`)

---

## 3. Market & Competitor Pain Points (2025–2026 Signal)

What real Minecraft players on `r/feedthebeast`, `r/ModdedMinecraft`, and `r/PrismLauncher` complain about most:

1. **CurseForge / Overwolf Bloat & Ads:** Users hate heavy RAM usage, background Overwolf services, and intrusive ads.
2. **Ecosystem Walls:** Modrinth App users wish CurseForge mods worked in the same app; CurseForge users hate launcher tunneling and missing Modrinth exclusives.
3. **Multiplayer Modpack Sync Hell ("Works on My Machine"):** One player updates a mod, joins fail with cryptic registry/packet mismatches. Manually zipping mods over Discord/Drive breaks constantly.
4. **Low-End PC Struggles:** Modern packs hit `OutOfMemoryError` or GC stutter spikes on 8 GB / 16 GB laptops; bad default JVM flags make playable PCs feel broken.
5. **Cryptic Java Crash Logs:** Mixin crashes, `NullPointerException`, and version mismatches dump 300+ lines of scary text — regular players don't know which mod caused it and end up guessing or pasting logs into ChatGPT manually.
6. **World Corruption Fear:** Players hesitate to update MC versions or add mods because one bad mod can ruin months of survival progress.

---

## 4. Feature Hunt — 30+ Concrete Ideas Across 6 Tracks

### Track A — Trust, Safety & Crash Intelligence *(Biggest Differentiation)*
1. **Post-Crash Auto-Diagnosis (Live Crash Watcher)**
   - When Minecraft exits with non-zero code, auto-read newest `crash-reports/*.txt` and tail of `logs/latest.log`.
   - Extract offending mod (e.g., `memoryleakfix.mixins.json`, duplicate mod ID, missing dep, Java mismatch, `OutOfMemoryError`, GPU driver crash) and show **1-click actions:** *Disable Culprit Mod*, *Increase RAM*, *Switch Java*, or *Re-launch*.
2. **1-Click "Find the Broken Mod" (Automated Binary Search / Bisect Mode)**
   - Automates the classic half-and-half divide-and-conquer method: disables half of active mods → launches MC → asks user *"Did it crash?"* → narrows down to the exact single bad mod in ~6 clicks even for 100+ mods, then restores all others cleanly.
3. **World Save Auto-Backup & Restore (Separate from Mod Snapshots)**
   - Auto-snapshot `saves/` (with zstd/deflate compression & retention limit) before MC version upgrades, modpack installs, or risky bulk mod updates.
   - Show world icon, name, last played, size on disk, and 1-click *Restore* / *Duplicate World*.
4. **Bulk "Update All Mods" + Automatic Rollback Point**
   - Check all installed jars via Modrinth SHA-1 batch endpoint, show changelog highlights + breaking-version warnings, take an automatic Vault snapshot first, update all safely, and offer 1-click *Undo Last Update Batch*.
5. **Redacted Crash Report Share Link / "Copy for Discord or AI"**
   - One button strips Windows username, local paths, tokens, and IP addresses from crash logs, formats a clean summary block (MC version + loader + Java + RAM + suspect lines), ready to paste into Discord or ChatGPT.
6. **Suspicious / Malware Mod Scanner (Static JAR Check)**
   - Basic offline heuristics on dropped/unknown `.jar` files (flag known malicious patterns, suspicious embedded executables, Discord webhook URLs, unverified non-Modrinth/non-CurseForge hashes). Great trust feature for TL/offline users!

---

### Track B — Multiplayer & Co-Op Killer Features *(Viral Growth Engine)*
7. **Modded Local Server Host (Fabric / Paper / Forge / NeoForge)**
   - Upgrade current vanilla `server.jar` host so users can host:
     - **Paper** (low-RAM plugins like ViaVersion, SkinRestorer, EssentialsX, Simple Voice Chat)
     - **Fabric / NeoForge / Forge** mirroring the host's exact `mods/` folder
   - **Auto Client-Only Filter:** Automatically skip client-only mods (Sodium, Iris, EntityCulling, ReplayMod, etc.) when copying mods into the server so it never crashes on startup!
8. **"Exact Mod Sync" Diff Checker Between Friends**
   - Compare your mod list against a friend's `SD1:` code or active server manifest.
   - Highlight: *Missing on your PC* (1-click install), *Wrong version* (1-click align), *Extra mods to disable* — kills *"mismatch / rejected"* errors forever.
9. **1-Click Invite Deep Links (`sculkdock://join?...`)**
   - Register custom Windows URI protocol so clicking a link in Discord/WhatsApp opens SculkDock, checks/syncs required mods, confirms, and launches directly into the friend's world (`--quickPlayMultiplayer`).
10. **Built-In Server Admin & World Tools**
    - Player manager UI inside Local Server tab: online players list, 1-click `OP`, `Kick`, `Ban`, `Whitelist`, `TP to Host`, `Keep Inventory` toggle, live `TPS` / RAM meter, and scheduled auto-save backups.
11. **LAN / Co-Op Latency & Tunnel Health Fallback**
    - Automatically benchmark Pinggy vs Bore (and optional Tailscale / WireGuard / Playit.gg detection), reconnect automatically if free tunnel drops, and show clear error translation (e.g., *"Port mismatch"*, *"Server still starting"*, *"Mod mismatch"*).
12. **Auto-Bundled "Friends Modpack Starter"**
    - Generate a ready-to-share pack from your running instance (`SD1:` code + optional lightweight `.mrpack`) and push it straight to Friends Squad presence so friends see a *"Sync & Join"* button.

---

### Track C — Low-End / Potato PC Domination *(Unfair Advantage)*
13. **Hardware-Aware JVM GC & Argument Tuner**
    - Using detected `sysinfo` RAM + CPU cores, generate optimal JVM flags (balanced `G1GC`, low-RAM `SerialGC`/tight `G1HeapRegionSize`, or `Aikar's` for local server) with plain-English explanation — never blindly over-allocate RAM on 8 GB PCs.
14. **Smart `options.txt` FPS Optimizer (Safe Presets)**
    - Presets: *Potato (Intel HD)*, *Balanced Laptop*, *Competitive PvP*, *High Quality*.
    - Adjusts render/simulation distance, entity distance, clouds, particles, mipmaps, biome blend, VSync, and graphics mode with automatic `options.txt.bak` restore.
15. **1-Click Performance Mod Stacks (Loader-Aware)**
    - Instant verified bundles tailored to MC version & loader:
      - Fabric: Sodium + Lithium + FerriteCore + ImmediatelyFast + EntityCulling (+ Iris optional)
      - Forge/NeoForge: Embeddium + ModernFix + FerriteCore + Canary/Saturn + ImmediatelyFast
16. **Instance Disk Space Analyzer & Safe Cleaner**
    - Show exact GB used by `assets/`, `libraries/`, old `versions/`, `.modvault/temp-packs/`, `crash-reports/`, `logs/`, and unused cached installers. One-click safe cleanup (never touches worlds or active mods).
17. **Ultra-Minimal "Focus / Potato UI" Mode**
    - Option to disable all animations, blur, 3D skin canvas autoplay, and background polling for ultra-old dual-core / 4 GB RAM machines.

---

### Track D — Unified Ecosystem & Power-User Library
18. **CurseForge `.zip` Modpack Import + Dual Modrinth/CurseForge Search**
    - #1 Reddit complaint against Modrinth App is missing CurseForge exclusives. Supporting `.zip` (`manifest.json`) import first, then optional dual-source browsing (with graceful handling of author-restricted downloads), puts SculkDock in Prism Launcher territory with a far cleaner UI.
19. **Full Rust Version Migration Wizard (`updater.plan` / `updater.execute`)**
    - Bring Electron's version migrator to Rust: preview which installed mods exist for the target MC version (e.g., `1.20.1 → 1.21.4`), warn on abandoned mods, auto-snapshot old setup, create new profile, and install updated equivalents.
20. **True Per-Profile Isolation**
    - Toggle isolated `mods/`, `config/`, `saves/`, `resourcepacks/`, `shaderpacks/`, and `options.txt` per profile so `1.12.2 Forge` and `26.x Fabric` never collide or wipe keybinds.
21. **Keybinds, Video Settings & Server List Sync**
    - Checkbox when creating a new profile/version: *"Copy my keybinds, mouse sensitivity, and saved servers list (`servers.dat`)."* Huge quality-of-life delight.
22. **Drag-and-Drop Universal Importer**
    - Drag any `.jar` (mod), `.zip` (resource/shader/CurseForge pack), `.mrpack`, or `.png` (skin) anywhere onto the SculkDock window — auto-detect file type, validate, scan conflicts, and route to the right folder.
23. **In-App Screenshot Gallery & Quick Share**
    - Browse `screenshots/` as a clean grid with date grouping, fullscreen lightbox, 1-click *Copy Image*, *Reveal in Explorer*, *Delete*, and optional basic crop/caption.
24. **Installed Mod Notes, Tags & "Lock Version" Pin**
    - Let users pin a specific mod version (skip during Bulk Update), add personal tags/notes (*"FPS"*, *"Required by SMP"*, *"Test later"*), and filter by *Client / Server / Library / Outdated / Disabled*.

---

### Track E — Visuals, Engagement & Community Delight
25. **Playtime Tracker & World Journal**
    - Local-only playtime counter per instance/profile/world (no telemetry!), last played timestamp, session history, and optional notes per world.
26. **Optional Discord Rich Presence**
    - *"Playing Fabric 1.21.4 · 42 mods · Hosting Co-Op"* with toggle OFF by default for privacy purists.
27. **Skin Studio Pro Upgrades**
    - Cape / Elytra preview, custom pose presets, background toggle (transparent PNG capture for YouTube thumbnails!), undo/redo layer toggle (outer hat/jacket/sleeves), and 1-click *Head/Avatar PNG Export* for Discord PFP.
28. **Command Palette (`Ctrl+K`)**
    - Keyboard-first launcher power action menu: jump to any view, switch instance/profile, search mods, toggle shaders, launch game, run Crash Doctor, or open folders in <1 second.
29. **Custom Accent Themes & Local Background Wallpapers**
    - Keep SculkDock's obsidian/cyan default, plus lightweight themes (Deep Dark Cyan, Nether Crimson, End Void, Classic Emerald, AMOLED Black) and custom local background image picker.
30. **Offline First-Run Interactive Setup Check**
    - Detect missing Java, low RAM, outdated GPU driver hints, or firewall warnings on first run with plain-language 1-click fixes — zero intimidating jargon.

---

### Track F — Distribution, Security & Ecosystem Polish
31. **Winget / Scoop Package Manifests** — Let power users install via `winget install SculkDock` / `scoop install sculkdock` (instant dev credibility).
32. **Deterministic / Reproducible Build CI + Checksum Releases** — GitHub Actions workflow auto-building installer + portable `.zip` + `SHA256SUMS.txt` on every tag (saves manual work & boosts user trust).
33. **Custom Server Icon & MOTD Designer** — Live preview of how your local Co-Op server looks in friends' Minecraft multiplayer list (drag image → auto-resize `64×64 server-icon.png`, color-code MOTD builder).
34. **Scheduled / Safe `Keep Alive` for Local Server** — Optional system tray mode when minimizing SculkDock while hosting a Co-Op world, plus graceful auto-save on Windows shutdown/close so worlds never corrupt.

---

## 5. Strategic Prioritization Matrix

| Bucket | Features | Why |
|---|---|---|
| **Quick Wins (1–2 sessions each, huge daily value)** | #1 Post-Crash Auto-Diagnosis, #5 Copy/Redacted Crash Summary, #13 JVM GC Tuner, #16 Disk Cleaner, #21 Keybinds/Servers Sync, #22 Drag-and-Drop Universal Importer, #28 `Ctrl+K` Command Palette | Fast to build in Rust, zero external API risk, immediately noticeable UX jump |
| **Flagship Differentiators (Makes people switch to SculkDock)** | #2 Automated Binary Search Bisector, #3 World Save Auto-Backup, #4 Bulk Update + Rollback, #7 Modded Local Server Host (Paper/Fabric + Client Filter), #8 Friends Mod Sync Diff Checker, #14 Smart `options.txt` FPS Optimizer | Solves problems Prism/Modrinth/CurseForge still leave painful — amazing for short-form Reels/YouTube demos |
| **Ecosystem Expansion (Bigger work, widens audience)** | #18 CurseForge `.zip` + Dual Search, #19 Rust Version Migrator parity, #20 Full Per-Profile Isolation, Microsoft OAuth | Unlocks hardcore modded & online-server players |
| **Avoid / Anti-Bloat Rules** | Ads, mandatory accounts, background telemetry, heavy Electron-style plugins, fake FPS benchmark numbers, auto-running sketchy unsigned executables | Breaks SculkDock's core identity (3 MB, ~12 MB RAM, privacy-first, honest) |

---

## 6. Viral Video / Reel Hook Potential (Bonus Angle)

Features that are *instant visual demos* for Shorts / Reels / TikTok:
- **Mod Bisector:** *"I had 80 mods crashing — SculkDock found the broken one in 6 clicks."*
- **Modded Local Server Host:** *"Host a Fabric modded server for your friends with 0 port forwarding & auto-removes client mods."*
- **Friends Mod Sync Diff:** *"No more 'mismatched mod list' — 1 code fixes everyone's mods."*
- **3 MB vs 95 MB + Disk Cleaner:** *"My Minecraft launcher cleaned 4.2 GB of junk while using less RAM than Notepad."*
- **MOTD & `64×64` Server Icon Designer** + **Skin Studio Avatar Exporter**.

---

## 7. Ready-to-Paste Prompt for ChatGPT

Copy everything above (plus this prompt) into ChatGPT:

> You are a senior product strategist and experienced Minecraft modded community advisor.
> I've attached the current feature set (`v1.2.3`), competitor gaps, and a 34-idea feature hunt for **SculkDock** — an ultra-low-RAM open-source Rust (Tauri v2) Minecraft launcher & mod manager (`3.04 MB` installer, zero ads, aimed at everyday gamers, Co-Op friend groups, and low-end PC players).
>
> Help me with these 5 things:
> 1. **Challenge the list:** Which ideas above are overrated, too risky, or low-value — and what should I cut or postpone?
> 2. **Hunt 10–15 NEW ideas I missed:** Especially clever, lightweight features that solve real frustrations for **Indian / budget laptop gamers**, **Co-Op friend groups**, and **modpack creators** (without adding bloat).
> 3. **Design the ideal `v1.3.0` → `v1.5.0` roadmap:** Max 3–4 focused features per release, ordered by user delight × technical simplicity.
> 4. **Identify the #1 killer wedge:** If SculkDock can only be famous for *one* thing that Prism Launcher and Modrinth App don't nail, what should it be and why?
> 5. **Suggest 5 viral 30-second demo angles** that show the new features in action without hype or fake numbers.
>
> Keep answers direct, practical, and honest — no generic SaaS fluff.
