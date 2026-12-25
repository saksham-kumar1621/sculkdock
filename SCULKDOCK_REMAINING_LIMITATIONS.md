# SculkDock — Remaining Limitations & Known Gaps

- **Date:** `2026-12-25`

## 1. External Blockers

1. **Microsoft Live Sign-In Requires Your Own Azure App Client ID (`[BLOCKED]`):**
   - SculkDock strictly refuses to embed another launcher's Client ID.
   - To enable real Microsoft OAuth 2.0 sign-in, register an app in Microsoft Entra ID / Azure Portal:
     - Supported account types: **Personal Microsoft accounts only** (`consumers`).
     - Platform: **Mobile and desktop applications** (public client flow enabled).
     - API permissions: `XboxLive.signin` and `offline_access` (note: Minecraft Services API access may also require Mojang/Microsoft app review for public distribution).
   - Provide the Client ID via the `SCULKDOCK_MS_CLIENT_ID` environment variable or inside the `AccountModal` configuration box (`config.json` `microsoftClientId`).
   - Until configured, offline/local launcher profiles continue to work for offline/LAN testing, and Microsoft sign-in cannot run live.

2. **Third-Party Demo Entitlement Restrictions:**
   - Official Minecraft Demo gameplay rules and playtime limits are controlled by Mojang/Microsoft; SculkDock provides an official info & launcher handoff rather than modifying or simulating trial restrictions.

## 2. Implemented But Not Yet Live-Tested

- **Luanti End-to-End Flow:** Engine download/extraction (`5.18.1`), ContentDB package installs (`mineclonia`, `mineclone2`/VoxeLibre, `minetest_game`), game launch, and local dedicated server hosting have been implemented, compiled cleanly, and verified against live metadata APIs, but have **not yet been executed end-to-end inside the running Tauri window**.
- **AccountModal Polling & Reload:** When Microsoft Device-Code auth succeeds, `AccountModal.tsx` currently triggers `window.location.reload()` to refresh global account state. While safe and clean (and polling timers are now cleared via `useRef` on close/unmount), replacing the full reload with an in-place account state refresh callback would be smoother UX.
- **Portable Java Auto-Install & Local Server Port Check:** Compiled inside `game_launcher.rs` and `local_server.rs`, not yet exercised on a fresh Java-less machine or with a busy port.
- **Responsive Check for New UI:** Earlier UX overhaul verified 6 viewports (`1024×720` to `1920×1080`). The newly added `FreeGamesView` tab and 8-column mobile bottom bar (`grid-cols-8`) have compiled cleanly but have not yet been visually inspected via screenshots.

## 3. Not Implemented in This Session

- **Persistent Cross-Restart Download Queue:** Pause/resume queue persistence across restarts and user-configurable bandwidth throttling were not added.
- **Luanti Saved/Favorite Servers & Direct Ping:** The server browser fetches the live `servers.luanti.org/list` directory with search/filtering, but does not yet persist favorites or measure client-side UDP ping.
- **Luanti Integration in Crash Doctor:** Crash Doctor diagnoses Minecraft Java crashes, mods, and Java runtimes; Luanti exit logs are currently surfaced only inside the `FreeGamesView` Host/Status UI.
- **Single-Chunk Optimization:** `SkinLibraryView-Dy0xxfnE.js` remains `532.58 kB` (`134.62 kB` gzip) — an existing Vite warning unrelated to this task.
- **`cargo clippy` & Release Installer Build:** Neither `cargo clippy` nor `npm run tauri:build` was executed yet.

## 4. Dual-Backend Maintenance Note

- Legacy `electron/main.ts` and `electron/preload.ts` still exist in the repo and pass `tsc --noEmit`, though Tauri 2 + Rust (`src-tauri/`) is the active production backend. New Luanti and Windows Credential Manager features were implemented exclusively in the active Tauri/Rust backend.
