# 01 — Existing UX Audit (SculkDock v1.2.3)

## Audit Scope
Inspected all active screens, navigation chrome, and core modals:
- Navigation & Chrome: `Sidebar.tsx`, `Header.tsx`, `BottomPlayBar.tsx`, `Logo.tsx`
- Primary Screens: `DashboardView.tsx`, `FeaturedHero.tsx`, `ModGrid.tsx`, `ModCard.tsx`, `InstalledModsView.tsx`, `QuickPresets.tsx`, `SkinLibraryView.tsx`, `CoopHostView.tsx`, `LocalServerView.tsx`, `FriendsSquadSection.tsx`, `LauncherSettings.tsx`
- Core Modals & Panels: `OnboardingModal.tsx`, `CrashDoctorModal.tsx`, `VaultProfilesPanel.tsx`, `ModpackModal.tsx`, `AppUpdateModal.tsx`

## Key Beginner Usability Findings

### 1. Confusing Terminology & Technical Jargon
| Existing Copy | Problem for Beginners | Planned Plain-English Copy |
|---|---|---|
| `Overview`, `Installed Library`, `Preferences`, `Bound Instance` | Reads like a dev tool, not a Minecraft launcher | `Home`, `My Mods`, `Settings`, `Minecraft Setup` |
| `JVM Heap Target 8 GB (-Xmx8192M)` | Intimidating JVM flag right on Home | `Game Memory: 8 GB` (move `-Xmx` into Advanced Options) |
| `SHA-512 Ready` / `Dependency Pipeline` | Users don't know what SHA-512 or a pipeline is | `File Integrity Verified` / `Auto-Install Required Mods` |
| `SD1 Share Code` / `SD1:...` | Internal format name exposed first | `Modpack Invite Code` (still supports `SD1:`/`MV1:`) |
| `Vault Profiles` / `Snapshots` | Ambiguous difference between profiles & world backups | `Minecraft Setups` vs `Backups` (explicitly stating what is backed up) |
| `Automatic Mod Bisector` | "Bisector" is CS jargon | `Find Crashing Mods` |
| `online-mode=false` | Raw `server.properties` key | `Allow Offline Players` (+ visible identity-spoofing warning) |
| `TCP Tunnel Hub` / `TCP Relay` | Networking jargon | `Play Together` / `Multiplayer Connection` |
| `v1.0` badge in `Sidebar.tsx` & `Logo.tsx` | Stale hardcoded version (actual app is `v1.2.3`) | Dynamic `currentAppVersion` |

### 2. Misleading Readiness / Safety Messaging
- **`DashboardView.tsx`:** Displays `"Crash Doctor: Instance Verified Healthy"` even when `healthReport === null` (before a real scan has run!). Must show `"Health Check Pending"` until a real scan completes.
- **`DashboardView.tsx`:** `"Pre-install compatibility guard & automatic snapshot rollback active."` is good, but should clearly distinguish mod backups vs world backups.
- **`CrashDoctorModal.tsx`:** Says `"All Systems Healthy — Zero Conflicts Detected"` when `report` is null and not scanning. Must show `"Run a scan to check this setup"` when `report === null`.
- **`VaultProfilesPanel.tsx`:** Profiles and Snapshots are clearly separated from World Backups, which is great — we should make the labels even clearer (`Minecraft Setups`, `Mod & Config Backups`, `World Backups`) so users never assume a mod snapshot backs up their worlds.

### 3. Competing Actions & Missing Progressive Disclosure
- **`DashboardView.tsx`:** Lacks a clear dominant **Play Minecraft** entry card inside Home (Play lives only in the bottom bar) and mixes telemetry pipeline cards with mod suggestions.
- **`LocalServerView.tsx`:** Exposes `127.0.0.1`, port numbers, view/simulation distance, MOTD, `initial-enabled-packs`, and `sourceModsDir` all on equal footing with basic choices (World Name, Game Mode, Difficulty). Needs a clean **`Advanced Options`** collapsible panel while keeping offline identity warnings visible.
- **`CoopHostView.tsx`:** Good 2-step flow, but heavy jargon (`OpenSSH + JS fallback`, `bore.exe`, `TCP endpoint`, `Relays 0`). Needs calm numbered steps and plain English.
- **`FriendsSquadSection.tsx`:** Exposes `ED25519 VERIFIED`, `SD-FR1:...`, `Cloudflare Worker — relay/worker.ts` prominently. Move relay URL/technical proof into expandable `Advanced Options` while keeping verified status clear.
- **`LauncherSettings.tsx`:** Mixes `FPS Optimizer`, `App Updates`, `Network`, and `JVM` flags together with jargon like `Orchestration & JVM Heap`, `Sandbox & Cryptographic Enforcement`, `Userland Safe`. Needs cleaner labels, recommended defaults, and clear save feedback.

### 4. Onboarding Clarity
- **`OnboardingModal.tsx`:** Starts with technical description (`desktop engine for installing, toggling, and resolving... without manual JAR dragging`). Beginners benefit from a calm 3-step goal-first flow: *"What would you like to do?"* → *"Check My PC"* → *"Ready to Play"*.

### 5. Visual Identity Strengths (Strictly Preserved)
- Authentic Minecraft bevel styling (`mc-panel`, `mc-well`, `mc-slot`, `mc-btn`, `mc-btn-green`, `mc-btn-danger`).
- Pixel-art `McIcons`, Dark Deepslate & Classic Stone themes, biome panorama backdrop, official `Logo`, and boot-ready `StartupSplash`.
