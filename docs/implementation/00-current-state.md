# 00 — Current State & Phase 00 Baseline Audit

- **Date:** `2026-12-25`
- **Active Architecture:** Tauri 2 + Rust (`src-tauri/src/`, 23 modules) + React 18 / TypeScript / Vite 6 (`src/`)
- **Parallel Legacy Architecture:** Electron + TypeScript (`electron/`, 22 services) — preserved untouched, NOT used for new active features
- **Current Version:** `1.2.3` (no version bump, no push/publish)
- **Baseline Checks (Verified Prior to Phase 01):**
  - `npm run build` (`tsc && vite build`): **PASS** (`0` errors)
  - Electron CI typecheck: **PASS** (`0` errors)
  - `cargo test --manifest-path "src-tauri/Cargo.toml"`: **PASS** (`17 passed; 0 failed`)
- **Verified Live External APIs (2026-12-25):**
  - Mojang `version_manifest_v2.json` — **200 OK** (original files verified: `server-26.3.jar` SHA-1 exact match)
  - Luanti GitHub Releases (`luanti-org/luanti`) — **200 OK** (`5.18.1`, `luanti-5.18.1-win64.zip`, `17.8 MB`, includes `sha256` digest)
  - Luanti ContentDB (`content.luanti.org/api/packages/`) — **200 OK** (`mineclonia`, `mineclone2`/VoxeLibre, `minetest_game`, `repixture`, etc.)
  - Luanti Server List (`servers.luanti.org/list`) — **200 OK** (422 servers, 228 online players)
  - Adoptium API (`api.adoptium.net`) returned 403 earlier; GitHub Releases fallback (`adoptium/temurin*-binaries`) works with SHA-256 digests.
- **Verified Critical Bugs to Fix:**
  1. `src-tauri/src/accounts.rs`: Missing Microsoft OAuth / XBL / XSTS / MC Services / Windows Credential Manager storage; `offline_uuid()` uses **SHA-1** instead of **MD5**; hardcoded `addedAt`.
  2. `src-tauri/src/game_launcher.rs`: `resolve_active_account()` hardcodes `access_token = "0"`; no `TRUSTED_DOWNLOAD_HOSTS` allowlist; no HTTP timeouts/retries/backoff; does not download Mojang `logging.client.file` XML; does not auto-install missing portable Java.
  3. `src/services/tauriBridge.ts`: Omits `accounts.signInMicrosoft()`, falling through to `browserFallback.ts` throwing stub.
  4. `src-tauri/src/local_server.rs`: Spawns bare `java` instead of version-appropriate Java binary; lacks TCP port-conflict preflight check.
- **Data Migration Strategy (Non-Destructive):**
  - Keep existing `%APPDATA%\SculkDock\config.json`, `sculkdock-accounts.json`, `sculkdock-friends.json`, and `%LOCALAPPDATA%\SculkDock\servers\` untouched and readable.
  - Isolate all new Luanti assets/engines/games/worlds under `%LOCALAPPDATA%\SculkDock\engines\luanti\`, `games\luanti\`, `worlds\luanti\`, and `downloads\`.
  - Never delete user worlds, instances, or account files on upgrade/uninstall.
  - Never store Microsoft OAuth tokens in plaintext JSON or frontend state; use Windows Credential Manager (`keyring` crate) with clean migration/fallback if unavailable.
