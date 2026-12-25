# 05 — Usability & Verification Testing

> **Note:** The comprehension walkthrough below is a **simulated code-level review**, NOT real human user research. No fabricated user testing results are claimed.

## Automated Build & Test Results (Executed 2026-12-25)
| Check | Command | Result |
|---|---|---|
| Frontend TypeScript + Vite Build | `npm run build` | **PASS** (`5.46s`, 0 errors; `dist/`, `dist-electron/main.js`, `dist-electron/preload.js`) |
| Electron Typecheck | `npx tsc --noEmit --target es2022 --module esnext --moduleResolution bundler --esModuleInterop --skipLibCheck electron/main.ts electron/preload.ts` | **PASS** (0 errors) |
| Rust Unit & Integration Tests | `$env:CARGO_TARGET_DIR = "C:/sd-target"; cargo test --manifest-path "src-tauri/Cargo.toml"` | **PASS** (`17 passed; 0 failed; 0 ignored` in `0.63s`) |

### Rust Tests Verified
- `evaluates_mojang_windows_rules`
- `parses_pinggy_and_bore_addresses`
- `detects_known_incompatible_mod_pairs`
- `converts_maven_coords_to_paths`
- `extracts_modern_and_classic_mc_versions`
- `generates_deterministic_offline_uuids`
- `parses_neoforge_and_forge_metadata`
- `patches_options_preserving_keybinds_and_parses_curseforge_manifest`
- `validates_allowed_download_hosts`
- `validates_java_and_update_security_helpers`
- `enforces_secure_multiplayer_hosting_sanitization`
- `roundtrips_sd1_share_code`
- `prevents_and_auto_fixes_duplicate_iris_versions`
- `verifies_ed25519_friends_relay_identity_and_signing`
- `diagnoses_crashes_bisects_mods_filters_client_mods_and_diffs_friend_packs`
- `isolates_profile_layers_and_backs_up_worlds_roundtrip`
- `detects_real_local_instances_and_hardware`

## Simulated 10-Second Comprehension Review (Code Review)
1. **Can a beginner find Play immediately?** Yes — `Home` now places a large green **`PLAY MINECRAFT`** button directly in the primary panel with clear setup info (`Minecraft version`, `loader`, `active setup`, `enabled mod count`).
2. **Can a beginner understand Play With Friends?** Yes — Sidebar says **`Play Together`**, Home has `Host a World` / `Join a Friend`, and `CoopHostView` clearly splits `Share LAN World`, `Host a World`, and `Friends & Mod Sync`.
3. **Can a beginner install mods & understand duplicates?** Yes — Sidebar says **`Mods`** and **`My Mods`**, empty states explain what to click next, and duplicate warnings explain *"Two copies of the same mod are turned on. Keep one to prevent problems."*
4. **Can a beginner tell Setups from Backups (and Worlds)?** Yes — `VaultProfilesPanel` clearly labels **Minecraft Setups**, **Mod & Config Backups (does not include worlds)**, and **World Backups & Safe Restore**.
5. **Can a beginner find fixes for a crash without scary jargon?** Yes — `CrashDoctorModal` shows honest status before scanning, uses `What Needs Fixing`, `Recent Crash Causes`, `Find Crashing Mods (Step-by-Step)`, and keeps raw logs under `Show Technical Details`.
6. **Can experienced players still access technical controls?** Yes — `McAdvancedSection` exposes `-Xmx`, folder path, `.exe` linking, port/loopback/RCON details, and raw crash excerpts in 1 click.

## Live Headless Chrome Visual & Responsive Audit (Executed 2026-12-25)
Captured 15 PNG screenshots in `docs/ux/screenshots/` using headless Google Chrome CDP against the built `dist/` bundle (`browserFallback.ts` runtime):
- **Viewports checked (`overflowX: 0`, `bodyOverflowX: 0`, `mainOverflowX: 0`, `playVisible: true` across all 6):**
  `1024×720`, `1280×720`, `1366×768`, `1440×900`, `1600×900`, `1920×1080`
- **All screens clicked & verified (`0` console errors, `0` page errors):**
  `Onboarding Step 1`, `Home` (collapsed & `Advanced Options` expanded), `Crash Doctor`, `Mods`, `My Mods`, `Setups & Backups`, `Modpacks`, `Play Together` (`Share LAN World`, `Host a World`, `Friends Squad`), `Customize`, `Settings`.
- **Real Bugs Caught & Fixed During Visual Inspection:**
  1. `BottomPlayBar.tsx`: Fixed dropdown-vs-center-telemetry overlap at `1024×720` and `1366×768` by moving the center `8 GB RAM` strip to `hidden 2xl:flex` (always visible while preparing/error) and making the version/stack dropdowns flexible (`flex-1`). Re-verified visually in fresh screenshots.
  2. `OnboardingModal.tsx`: Made the active goal tile unmistakable with `border-2 border-[#55ff55]` + subtle tint + `✓` indicator (not relying on `ring-2` alone).
  3. `LauncherSettings.tsx`: Shortened wrapping labels (`Game & RAM`, `Downloads`, `Folders`) and added `whitespace-nowrap` so every Settings tab sits cleanly on one line.
  4. `CoopHostView.tsx`: Added `whitespace-nowrap shrink-0` to `Scan Ports` so it no longer stacks across 3 lines.
  5. `LocalServerView.tsx`: Tightened `Create & Share World` button copy.
  6. `CrashDoctorModal.tsx`: Replaced leftover `"broken dependencies"` line with `"missing required mods"`.
  7. Remaining copy pass completed on `QuickPresets.tsx`, `ModDetailDrawer.tsx`, `ModCard.tsx`, and `RuntimeSetupPanel.tsx`.

## Still Untested / Optional Next Steps
- Real Windows DPI scaling (`125%` / `150%`) inside the native Tauri/WebView2 desktop window (not emulated by headless Chrome `deviceScaleFactor: 1`).
- Live human testing with real beginners (13yo player, first-time modder, budget laptop user).
- Full Tauri production installer rebuild (`SculkDock-Setup-1.2.3.exe`) — awaiting user approval to bump version / build release.
