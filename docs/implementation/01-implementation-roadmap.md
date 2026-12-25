# 01 — Implementation Roadmap (Multi-Game Launcher & Multiplayer Ecosystem)

1. **Phase 01 — Repair Minecraft Engine (`game_launcher.rs`, `local_server.rs`):**
   - `TRUSTED_DOWNLOAD_HOSTS` allowlist, HTTP timeouts (60s), 3-attempt exponential retry/backoff, atomic temp rename, disk-space preflight check.
   - Logging config download (`logging.client.file`) + `-Dlog4j.configurationFile=...`.
   - Auto-install portable Eclipse Temurin JRE (8/17/21) when missing inside `game_launcher.rs`.
   - Version-aware Java resolution + TCP port-conflict check in `local_server.rs`.
2. **Phase 02 — Complete Microsoft Auth Architecture (`accounts.rs`, `tauriBridge.ts`, `main.rs`):**
   - Fix `offline_uuid()` from SHA-1 → standard MD5 Version-3 UUID (`md-5` crate).
   - Replace hardcoded `addedAt` with real UTC ISO-8601 timestamp.
   - Implement real Microsoft OAuth 2.0 **Device-Code flow** (no embedded browser secret risk, works cleanly with Tauri 2!) → Xbox Live → XSTS → Minecraft Services (`login_with_xbox`) → `/entitlements/mcstore` + `/minecraft/profile` → token refresh → sign-out → **Windows Credential Manager** (`keyring` crate).
   - Respect compliance rule: **never embed another launcher's Client ID**; read `SCULKDOCK_MS_CLIENT_ID` env var or user-configured Azure App Registration Client ID in app config, and provide a crystal-clear setup guide + UI error when unconfigured.
   - Fix `resolve_active_account()` to pass real decrypted `access_token` (refusing `"0"` for `microsoft` accounts).
3. **Phase 03 — Official Minecraft Demo (`accounts.rs`, `AccountModal.tsx`, `OnboardingModal.tsx`):**
   - Honest `accounts_get_demo_info` command: official demo URL, purchase URL, official launcher detection, trial limitations notice — zero ownership spoofing.
4. **Phase 04 & 05 — Luanti Engine & Free Games (`src-tauri/src/luanti.rs`):**
   - Real GitHub Releases discovery (`luanti-org/luanti`), Windows arch detection, SHA-256 verification, safe ZIP extraction, install/update/repair/uninstall (preserving worlds!), launch monitoring, graphics/FPS config (`minetest.conf`).
   - Real ContentDB integration (`content.luanti.org/api/packages/`) for **games, mods, texture packs** with attribution, licenses, sizes, compatibility checks, 1-click install (auto-installs Luanti engine if missing!), play, update, uninstall.
5. **Phase 06 & 07 — Luanti Multiplayer & One-Click World Hosting (`luanti.rs`, `FreeGamesView.tsx`):**
   - Real public Server List (`servers.luanti.org/list`) with search, game filter, player count, version, direct join (`luanti.exe --go --address ... --port ... --name ...`).
   - Local dedicated server hosting (`luanti.exe --server --world ... --gameid ... --port ...`), explicit user start, clean shutdown, port conflict check.
6. **Phase 08–12 — UI Integration & Crash Doctor (`FreeGamesView.tsx`, `Sidebar.tsx`, `OnboardingModal.tsx`, `AccountModal.tsx`, `CrashDoctorModal.tsx`, `App.tsx`):**
   - Preserve authentic Minecraft UI (`mc-panel`, `mc-well`, `mc-slot`, `mc-btn`, `mc-btn-green`, `mc-btn-danger`, `McIcons`).
   - First-launch 3 clear choices: **Play Free Games**, **Sign in with Microsoft**, **Try Minecraft Demo**.
   - Add **Free Games** nav item (clean, instant access without account).
   - Extend `CrashDoctor` with auth/Luanti/port diagnostics.
7. **Phase 15–16 — Verification, Release Prep & Final Reports:**
   - `npm run build`, Electron typecheck, `cargo test`, `cargo clippy` (summary), live API sanity checks.
   - Generate all 5 final markdown deliverables honestly distinguishing tested vs implemented-untested vs blocked-by-external-registration.
