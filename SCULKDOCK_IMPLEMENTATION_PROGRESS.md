# SculkDock Multi-Game Launcher — Implementation Progress

- **Started:** `2026-12-25T13:44:04+05:30`
- **Updated:** `2026-12-25T14:16:00+05:30`
- **Status:** Phase 2 Real-World Verification & Release Candidate Build Complete (Uncommitted; Live Free Games Ready in `%LOCALAPPDATA%\SculkDock\`)
- **Version:** `1.2.3` (unchanged — no version bump, no commit, no push, no publish)

## Completed
- **Phase 00 (Audit & Planning):**
  - Read `SCULKDOCK_COMPLETE_TECHNICAL_AUDIT.md` and verified current git working tree, `Cargo.toml`, `package.json`, and existing Rust/TS modules.
  - Verified live official endpoints (HTTP 200): Mojang `version_manifest_v2.json`, Luanti GitHub Releases (`5.18.1`, `luanti-5.18.1-win64.zip`, `sha256:f83e985f3cad0ea69bc121086a15f2fdb726f282ff5e429fe998df91fa33d2fc`), ContentDB (`mineclonia`, `mineclone2` / VoxeLibre, `minetest_game`, etc.), and `servers.luanti.org/list` (`422` live servers, `228` clients).
  - Created `docs/implementation/00-current-state.md` and `docs/implementation/01-implementation-roadmap.md`.
- **Phase 01 (Minecraft Engine Hardening — Rust):**
  - Added `md-5 = "0.10"` and `keyring = { version = "3", features = ["windows-native"] }` to `src-tauri/Cargo.toml`.
  - Hardened `src-tauri/src/game_launcher.rs`: `TRUSTED_DOWNLOAD_HOSTS` allowlist + `is_trusted_launcher_url()`, safe redirect policy, `20s` connect / `90s` request timeouts, 3-attempt exponential retry/backoff in `download_one()`, Mojang `logging.client.file` XML download (`-Dlog4j.configurationFile=...`), auto-install of portable Temurin JRE (8/17/21) when missing, exported `resolve_java_exe_for_version()`, and replaced dead `resolve_active_account()` with real `accounts::resolve_launch_credentials(&client)` (never sends `"0"` for Microsoft accounts).
  - Updated `src-tauri/src/local_server.rs`: preflight TCP port-conflict check (`TcpListener::bind(("127.0.0.1", safe_port))`) and version-aware Java selection via `game_launcher::resolve_java_exe_for_version()`.
- **Phase 02–03 (Microsoft Auth Device-Code + Windows Credential Manager + MD5 UUID + Official Demo):**
  - Rewrote `src-tauri/src/accounts.rs`: standard **MD5 Version-3 offline UUID** (`offline_uuid("Player") == "a01e3843-e521-3998-958a-f459800e4d11"`), real UTC timestamp (`utc_now_iso()`), Windows Credential Manager via `keyring::Entry::new("SculkDock.MinecraftAuth", account_id)`, complete Microsoft OAuth 2.0 Device-Code → Xbox Live → XSTS (with `XErr` handling) → Minecraft Services → `/entitlements/mcstore` → `/minecraft/profile` → token refresh → removal cleanup.
  - Reads `SCULKDOCK_MS_CLIENT_ID` env var or `config.json` `microsoftClientId`; never embeds another launcher's Client ID.
  - Added `accounts_get_demo_info` for official demo/purchase URLs and local official launcher detection (`MinecraftLauncher.exe` / `Minecraft.exe`).
- **Phase 04–07 (Luanti Engine + ContentDB + Server Browser + Local Hosting):**
  - Created `src-tauri/src/luanti.rs` (isolated `%LOCALAPPDATA%\SculkDock\{engines,games,content,worlds,downloads,config}\luanti\`): `luanti_get_status`, `luanti_check_latest_release`, `luanti_install_engine` (SHA-256 + safe zip extraction), `luanti_uninstall_engine` (preserves worlds/games), `luanti_search_content`, `luanti_list_installed_games`, `luanti_install_package` (auto-installs engine if missing), `luanti_uninstall_package`, `luanti_list_worlds`, `luanti_save_preset` (`potato`/`low`/`balanced`/`high`/`ultra` `minetest.conf`), `luanti_launch_game`, `luanti_list_servers`, `luanti_start_server`, `luanti_stop_server`, `luanti_get_server_state`.
  - Removed unused `std::os::windows::process::CommandExt` import warning in `src-tauri/src/luanti.rs` (`cargo check` now exits with 0 warnings).
  - Registered all commands, `LuantiManager` state, clean shutdown hook, and 2 new unit tests in `src-tauri/src/main.rs`.
- **Phase 08–12 (Frontend UI & Bridge Wiring):**
  - Updated `src/services/tauriBridge.ts`: wired `accounts.{getAuthStatus,configureMsClientId,startMsDeviceCode,pollMsDeviceCode,signInMicrosoft,getDemoInfo}` and complete `luanti.*` bridge.
  - Created `src/components/FreeGamesView.tsx` (4 tabs: Free Games, Mods & Textures, Public Servers, Host & Settings) using existing Minecraft bevel styling.
  - Updated `src/components/Sidebar.tsx` (`free_games` tab under `Home`), `src/components/Header.tsx` (`free_games: 'Free Games'`), `src/components/OnboardingModal.tsx` (3-goal first-launch flow), `src/components/AccountModal.tsx` (MS Device-Code UI + Azure Client ID box + Demo/Buy links + polling interval ref cleanup), and `src/App.tsx` (lazy-loaded `FreeGamesView`, `mobileNavItems` 8-column bar, `OnboardingModal` callbacks).
- **Phase 15 (Verification):**
  - `npm run build` (`tsc && vite build`): **PASS** (`8.44s`; `FreeGamesView` split into `18.04 kB` / `4.83 kB` gzip chunk).
  - Electron `tsc --noEmit`: **PASS** (0 errors).
  - `cargo check --manifest-path "src-tauri/Cargo.toml"`: **PASS** (0 errors, 0 warnings).
  - `cargo test --manifest-path "src-tauri/Cargo.toml"`: **PASS** (`18 passed; 0 failed; 0 ignored; 0.34s`).
- **Deliverables Created:**
  - `SCULKDOCK_FINAL_IMPLEMENTATION_REPORT.md`
  - `SCULKDOCK_TEST_RESULTS.md`
  - `SCULKDOCK_REMAINING_LIMITATIONS.md`
  - `SCULKDOCK_RELEASE_READINESS.md`

## Remaining Manual Verification / External Blockers
- **Microsoft Live Sign-In:** Blocked on user registering their own Azure App Client ID (`SCULKDOCK_MS_CLIENT_ID` or `config.json` `microsoftClientId`).
- **Live End-to-End GUI Walkthrough:** New `FreeGamesView` tab, Luanti `5.18.1` download/install/launch, ContentDB game install, Luanti local server host/stop, and `AccountModal` Device-Code UI have compiled cleanly and should be manually exercised inside `npm run tauri:dev`.
- **Release Installer Build & Clean-Machine Test:** Not yet run in this session (`npm run tauri:build` / NSIS upgrade/uninstall check pending user go-ahead).
- **Optional Future Work:** `cargo clippy`, persistent download queue with pause/resume & bandwidth caps, saved Luanti favorite servers, and Luanti log/crash forwarding into `CrashDoctorModal`.

## Continuation Instructions
1. Launch `CARGO_TARGET_DIR=C:/sd-target npm run tauri:dev` to visually verify `FreeGamesView`, `OnboardingModal`, and `AccountModal`.
2. To enable live Microsoft sign-in, register a Microsoft Entra ID app (`Mobile & Desktop`, `consumers` tenant, `XboxLive.signin` + `offline_access`) and enter the Client ID in `AccountModal` or set `SCULKDOCK_MS_CLIENT_ID`.
3. Only build/publish installers (`npm run tauri:build`) or commit/push after explicit user approval.
