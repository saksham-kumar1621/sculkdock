# SculkDock — Phase 2 Real-World Verification Report

- **Date:** `2026-12-25`
- **Version:** `1.2.3` (unchanged — no commit, push, publish, or version bump performed)
- **Production Binary:** `C:\sd-target\release\sculkdock.exe` (`6.50 MB`)
- **Windows Release Candidate Installer:** `C:\sd-target\release\bundle\nsis\SculkDock_1.2.3_x64-setup.exe` (`3.21 MiB`)

> Only these classifications are used: `[VERIFIED LIVE]`, `[UNIT TESTED]`, `[IMPLEMENTED BUT UNTESTED]`, `[FAILED]`, `[BLOCKED]`, `[NOT IMPLEMENTED]`.

---

## 1. Feature & Verification Matrix

| Subsystem / Journey | Classification | Evidence |
| --- | --- | --- |
| Release desktop app launches & renders Home without Microsoft auth | `[VERIFIED LIVE]` | Launched `C:\sd-target\release\sculkdock.exe` (`2670 ms` cold start to window title); captured `docs/phase2/screenshots/01-home-live.jpg`. |
| Official Luanti `5.18.1` download, SHA-256 verify & extract | `[VERIFIED LIVE]` | Downloaded `17,822,232` B in `5.16s` (`3.29 MB/s`), SHA-256 matched `f83e985f3cad0ea69bc121086a15f2fdb726f282ff5e429fe998df91fa33d2fc`, extracted in `2.53s`, `luanti.exe --version` confirmed `Luanti 5.18.1 (Windows), LuaJIT 2.1, Clang 23.1`. |
| ContentDB `Mineclonia` install & dependency check | `[VERIFIED LIVE]` | `ryvnf/mineclonia` rel `40325`, `hardDeps=0`, `27.78 MB` zip (`9.34s` dl, `37.39s` total), `game.conf=True`, `56.2 MB` on disk. Detected as installed in live app (`► PLAY`). |
| ContentDB `VoxeLibre` (`mineclone2`) install & dependency check | `[VERIFIED LIVE]` | `Wuzzy/mineclone2` rel `39534`, `hardDeps=0`, `80.32 MB` zip (`20.22s` dl, `34.47s` total), `game.conf=True`, `99.5 MB` on disk. Detected as installed in live app (`► PLAY`). |
| `Mineclonia` real single-player gameplay entry & world save | `[VERIFIED LIVE]` | Launched graphical client (`--go --gameid mineclonia --world ...`); `singleplayer [127.0.0.1] joins game` in `11.41s` (`754.1 MB` RAM), `map.sqlite=True`, `deprecation_warn=False`, clean shutdown. |
| `VoxeLibre` real single-player gameplay entry & world save | `[VERIFIED LIVE]` | Server booted in `4.98s` (`253.7 MB` RAM). Graphical client entered world in `21.06s` (`685.6 MB` RAM), `map.sqlite=True`, wrote `doc.mt`, `deprecation_warn=False`, clean shutdown. |
| Real local dedicated server + 2-client multiplayer + world sync | `[VERIFIED LIVE]` | `mineclonia` server ready in `4.13s` on UDP `30013` (`Get-NetUDPEndpoint` confirmed `:::30013`). Both `E2EPlayer1` and `E2EPlayer2` joined in `6.2s`; Client 1 logged `CHAT: *** E2EPlayer2 joined the game.` |
| Disconnect, server restart, world persistence & reconnect | `[VERIFIED LIVE]` | `map.sqlite = 2,097,152 B` + `world.mt` + `auth.sqlite` preserved. Restart ready in `3.31s`; `E2EPlayer1` rejoined in `3.1s`; **`0` orphaned `luanti` processes** after shutdown. |
| Direct Luanti UDP peer-hello ping probe (`0x4f457403`) | `[VERIFIED LIVE]` | Exact packet from `src-tauri/src/luanti.rs` received 14-byte peer reply `4f 45 74 03 00 01 00 03 ff dc 00 01 47 3b` from live `127.0.0.1:30013`. |
| `FreeGamesView` ContentDB live catalog & thumbnails | `[VERIFIED LIVE]` | Initial live screenshot caught broken thumbnails caused by Tauri CSP `img-src`. Fixed in `src-tauri/tauri.conf.json` + `onError` fallback, rebuilt, and confirmed all thumbnails render crisp (`04-free-games-thumbnails-fixed.jpg`). |
| `CrashDoctorModal` live rendering & real log detection | `[VERIFIED LIVE]` | Captured `03-crash-doctor-classic.jpg` flagging real `fabric-api` mixin conflict and OpenGL log lines inside Classic Stone theme. |
| Persistent download queue (recovery, priority, disk check, HTTP Range resume, SHA-256) | `[UNIT TESTED]` | Real loopback HTTP `206 Partial Content` Range-resume test + persistence/recovery/priority/disk-space checks passed (`verifies_persistent_download_queue_recovery_priority_disk_and_range_resume`). |
| Download queue bandwidth throttling & UI modal controls | `[IMPLEMENTED BUT UNTESTED]` | Token-bucket KB/s throttling in `download_queue.rs` and Pause/Resume/Priority/Cap controls in `DownloadManagerModal.tsx` compiled cleanly; not yet exercised with a live multi-MB UI download. |
| Luanti Crash Doctor log parser (port, deps, Lua, OpenGL, missing game) | `[UNIT TESTED]` | `diagnoses_luanti_logs_and_validates_crash_doctor_output` passed (5/5 failure categories). |
| Luanti saved favorite servers & game update checker | `[IMPLEMENTED BUT UNTESTED]` | Rust commands (`luanti_list_favorites`, `luanti_add_favorite`, `luanti_remove_favorite`, `luanti_check_game_updates`) and UI controls wired & compiled; not clicked interactively inside GUI. |
| Microsoft Auth helpers (XSTS `XErr`, OAuth poll errors, entitlement, expiry, redaction, cancel) | `[UNIT TESTED]` | `tests_microsoft_auth_helpers_and_redaction` passed cleanly; `AccountModal.tsx` hides Azure Client ID inside collapsed `Advanced Developer Settings` and replaces `window.location.reload()` with reactive `onAccountsUpdated`. |
| Live Microsoft OAuth 2.0 sign-in & authenticated Minecraft multiplayer | `[BLOCKED]` | Requires user-registered Azure / Microsoft Entra ID App Client ID (`consumers`, `XboxLive.signin` + `offline_access`). No third-party launcher Client ID is embedded. |
| `FreeGamesView` interactive button clicks (Install & Play, Favorites, Host tab) | `[IMPLEMENTED BUT UNTESTED]` | Backend flows verified live via direct engine/ContentDB execution; in-app button clicks beyond switching into `Free Games` and `Crash Doctor` remain pending manual click-through. |
| Cold-start clean-machine installer test (install, upgrade, uninstall) | `[NOT IMPLEMENTED]` | NSIS installer built (`3.21 MiB`), not executed on a clean secondary Windows machine. |

---

## 2. Bugs Discovered & Fixed in Phase 2

1. **Tauri CSP Blocked All Free Games Thumbnails (`[VERIFIED LIVE]` fix):**
   - *Symptom:* Every ContentDB game card inside `Free Games` rendered a broken image icon (`02-free-games-live.jpg`).
   - *Root Cause:* `src-tauri/tauri.conf.json` `security.csp` `img-src` omitted `https://content.luanti.org`, `https://*.luanti.org`, and `https://content.minetest.net`.
   - *Fix:* Added those exact HTTPS origins to `img-src` and added an `onError` hide fallback in `src/components/FreeGamesView.tsx`. Rebuilt `npm run tauri:build` and re-verified live (`04-free-games-thumbnails-fixed.jpg`).
2. **Luanti `5.18.1` Deprecated Environment Variable (`[VERIFIED LIVE]` fix):**
   - *Symptom:* Real server log printed `WARNING[Main]: MINETEST_GAME_PATH is deprecated, use LUANTI_GAME_PATH instead.`
   - *Fix:* Switched `src-tauri/src/luanti.rs` to `LUANTI_GAME_PATH` and `LUANTI_MOD_PATH`. Verified `deprecation_warn=False` in subsequent Mineclonia and VoxeLibre client logs.
3. **Entitlement Check Fallback Logic (`[UNIT TESTED]` fix):**
   - *Root Cause:* `src-tauri/src/accounts.rs` had `owns_game || true`.
   - *Fix:* Extracted `has_minecraft_entitlement(&Value) -> bool` and changed return value to `owns_game.unwrap_or(true)` so a successful `/entitlements/mcstore` response is always honored accurately.
4. **Full Page Reload After Auth (`[IMPLEMENTED BUT UNTESTED]` fix):**
   - *Fix:* Replaced `window.location.reload()` in `AccountModal.tsx` with reactive `onAccountsUpdated(nextState)` callback in `App.tsx`, added `Cancel` button for Device-Code polling, and hid Azure Client ID setup inside collapsed `Advanced Developer Settings`.
5. **Dead-Code Compiler Warnings (`[UNIT TESTED]` fix):**
   - *Fix:* Removed duplicate recovery loop in `DownloadQueueManager::new()` so it delegates to `Self::recover_interrupted(&mut loaded)` (`cargo check` now produces **0 warnings**).

---

## 3. Real Performance Measurements

| Metric | Measured Value |
| --- | --- |
| Release `sculkdock.exe` size | `6.50 MB` |
| NSIS Installer `SculkDock_1.2.3_x64-setup.exe` | `3.21 MiB` |
| Cold startup to window title (`sculkdock.exe`) | `2670 ms` |
| Idle Rust host RAM (release) | `59.1–59.7 MB` |
| Idle WebView2 child RAM (6 procs, pre-trim peak) | `403.6–406.0 MB` (`463.3–465.1 MB` total) |
| Idle Rust CPU delta over 2s | `0.0s` (`0.0%`) |
| Luanti `5.18.1` download (`17.82 MB`) & extract | `5.16s` (`3.29 MB/s`) / `2.53s` |
| Mineclonia download (`27.78 MB`) / total install | `9.34s` / `37.39s` |
| VoxeLibre download (`80.32 MB`) / total install | `20.22s` / `34.47s` |
| Disk usage (Luanti + Mineclonia + VoxeLibre) | `157.0 + 56.2 + 99.5 = 312.7 MB` |
| Mineclonia dedicated server boot (fresh / restart) | `4.13s` / `3.31s` (`496.6 MB` RAM w/ 2 clients) |
| VoxeLibre dedicated server boot (fresh) | `4.98s` (`253.7 MB` RAM) |
| Mineclonia SP client world entry / RAM | `11.41s` / `754.1 MB` |
| VoxeLibre SP client world entry / RAM | `21.06s` / `685.6 MB` |
| 2-client MP join (`E2EPlayer1` + `E2EPlayer2`) / RAM | `6.2s` / `353.2 MB` & `334.9 MB` |
| Orphaned `luanti.exe` processes after shutdown | `0` |

---

## 4. Exact Automated Check Results

- `npm run build` (`tsc && vite build`): **PASS** (`2072 modules`, `8.32s`; `FreeGamesView-CLvG80nF.js` `23.32 kB` / `5.94 kB` gzip)
- `cargo check --manifest-path "src-tauri/Cargo.toml"`: **PASS** (`0` errors, **`0` warnings** prior to config-only CSP update)
- `cargo test --manifest-path "src-tauri/Cargo.toml"`: **PASS** (`21 passed; 0 failed; 0 ignored; 0.47s`)
- `cargo clippy --manifest-path "src-tauri/Cargo.toml" --all-targets`: **EXIT 0** (`0` errors; `17` minor pre-existing style lints in `local_server.rs`, `mod_installer.rs`, `vault_profiles.rs`)
- `npm run tauri:build` (`CARGO_TARGET_DIR=C:/sd-target`): **PASS** (`2m 05s` release compile + NSIS bundle `3.21 MiB`)

---

## 5. Screenshots Captured

- [01-home-live.jpg](file:///c:/Users/Asus/OneDrive/Desktop/Projects/Minecraft%20Mod%20Installer/docs/phase2/screenshots/01-home-live.jpg) — Live production Home (Dark theme)
- [02-free-games-live.jpg](file:///c:/Users/Asus/OneDrive/Desktop/Projects/Minecraft%20Mod%20Installer/docs/phase2/screenshots/02-free-games-live.jpg) — Free Games before CSP fix (defect caught)
- [03-crash-doctor-classic.jpg](file:///c:/Users/Asus/OneDrive/Desktop/Projects/Minecraft%20Mod%20Installer/docs/phase2/screenshots/03-crash-doctor-classic.jpg) — Crash Doctor live (Classic Stone theme)
- [04-free-games-thumbnails-fixed.jpg](file:///c:/Users/Asus/OneDrive/Desktop/Projects/Minecraft%20Mod%20Installer/docs/phase2/screenshots/04-free-games-thumbnails-fixed.jpg) — Free Games after CSP fix (all ContentDB thumbnails loaded)

*(Temporary E2E worlds `sd-e2e-mp`, `sd-e2e-voxelibre`, and `sd-e2e-mineclonia-sp` were removed cleanly; official `Luanti 5.18.1`, `Mineclonia`, and `VoxeLibre` remain installed in `%LOCALAPPDATA%\SculkDock\` so you can press **► PLAY** immediately.)*

---

## 6. Remaining Limitations

1. **Microsoft Live OAuth (`[BLOCKED]`):** Requires registering your own Azure App Client ID (`SCULKDOCK_MS_CLIENT_ID` or `AccountModal` → `Advanced Developer Settings`).
2. **ContentDB List License Metadata:** ContentDB's search list endpoint returned empty `license` strings for `mineclonia`, `mineclone2`, and `minetest_game` (UI falls back honestly to `Open Source`). Reading the per-package detail endpoint `/api/packages/<author>/<name>/` would display exact SPDX licenses.
3. **Interactive UI Click-Through:** `AccountModal` (background click did not trigger reliably via Win32 messages in the maximized Tauri window), `DownloadManagerModal`, and `FreeGamesView`'s `Mods & Textures`, `Public Servers`, and `Host & Settings` tabs still benefit from a quick human click-through in the open app window.
4. **Installer Clean-Machine Validation:** Test `SculkDock_1.2.3_x64-setup.exe` install, upgrade, and uninstall preservation on a secondary PC before public distribution.
5. **Pre-existing Vite Chunk Info:** `SkinLibraryView` bundle remains `532.58 kB` (`134.61 kB` gzip).
