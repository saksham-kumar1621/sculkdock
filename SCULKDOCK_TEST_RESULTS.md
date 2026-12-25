# SculkDock — Test & Verification Results

- **Executed:** `2026-12-25`
- **Environment:** Windows, PowerShell (`pwsh`), `CARGO_TARGET_DIR=C:/sd-target`, Node/npm + Rust Cargo

## 1. Automated Commands Executed (All Passed)

### A. Frontend Production Build (`npm run build` → `tsc && vite build`)
- **Result:** `PASS` (exit code `0`)
- **Output Summary:** `2072 modules transformed`, built in `8.44s`.
- **New/Notable Chunks:**
  - `dist/assets/FreeGamesView-CnMACJnE.js` — `18.04 kB` (`gzip: 4.83 kB`)
  - `dist/assets/index-Dg_7aHn7.js` — `465.66 kB` (`gzip: 131.22 kB`)
  - `dist/assets/index-Csx1Cmkh.css` — `66.81 kB` (`gzip: 13.16 kB`)
  - `dist/assets/SkinLibraryView-Dy0xxfnE.js` — `532.58 kB` (`gzip: 134.62 kB`) *(existing chunk >500 kB Vite info notice)*
  - `dist-electron/main.js` — `251.97 kB` (`gzip: 77.89 kB`)
  - `dist-electron/preload.js` — `10.27 kB` (`gzip: 2.26 kB`)

### B. Electron TypeScript Check
- **Command:** `npx tsc --noEmit --target es2022 --module esnext --moduleResolution bundler --esModuleInterop --skipLibCheck electron/main.ts electron/preload.ts`
- **Result:** `PASS` (exit code `0`, 0 errors)

### C. Rust Type/Borrow Check
- **Command:** `cargo check --manifest-path "src-tauri/Cargo.toml"`
- **Result:** `PASS` (exit code `0`, **0 errors, 0 warnings** after removing unused `std::os::windows::process::CommandExt` import from `src-tauri/src/luanti.rs`).

### D. Rust Unit Test Suite
- **Command:** `cargo test --manifest-path "src-tauri/Cargo.toml"`
- **Result:** `PASS` (`18 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.34s`)
- **Individual Tests Passed:**
  1. `tests::detects_known_incompatible_mod_pairs`
  2. `tests::converts_maven_coords_to_paths`
  3. `tests::extracts_modern_and_classic_mc_versions`
  4. `tests::generates_deterministic_offline_uuids` *(verifies MD5 v3 UUID fix)*
  5. `tests::enforces_secure_multiplayer_hosting_sanitization`
  6. `tests::patches_options_preserving_keybinds_and_parses_curseforge_manifest`
  7. `tests::parses_pinggy_and_bore_addresses`
  8. `tests::parses_neoforge_and_forge_metadata`
  9. `tests::evaluates_mojang_windows_rules`
  10. `tests::validates_allowed_download_hosts`
  11. `tests::roundtrips_sd1_share_code`
  12. `tests::validates_java_and_update_security_helpers`
  13. `tests::validates_trusted_launcher_and_luanti_urls` *(new)*
  14. `tests::prevents_and_auto_fixes_duplicate_iris_versions`
  15. `tests::verifies_ed25519_friends_relay_identity_and_signing`
  16. `tests::diagnoses_crashes_bisects_mods_filters_client_mods_and_diffs_friend_packs`
  17. `tests::isolates_profile_layers_and_backs_up_worlds_roundtrip`
  18. `tests::detects_real_local_instances_and_hardware`

## 2. Live External API Checks Executed (Phase 00)

| Endpoint | Result | Observed Details |
| --- | --- | --- |
| `https://api.github.com/repos/luanti-org/luanti/releases/latest` | `PASS` (HTTP 200) | `5.18.1`, `luanti-5.18.1-win64.zip` (`17,822,232` bytes), SHA-256 present |
| `https://content.luanti.org/api/packages/?type=game&sort=score&order=desc&limit=5` | `PASS` (HTTP 200) | Returned `mineclonia`, `mineclone2` (VoxeLibre), `minetest_game`, `backroomtest`, `repixture` |
| `https://servers.luanti.org/list` | `PASS` (HTTP 200) | `422` live servers, `228` clients |
| Earlier Technical Audit: Mojang `server-26.3.jar` SHA-1 | `PASS` (verified) | Matches official Mojang metadata (`33680f5f2ac32864d6d7cf5e56a705fdb3e05f4c`) |

## 3. Tests NOT Executed / Pending Manual Verification

- `cargo clippy` (not executed in this session).
- Live interactive GUI click-through of `FreeGamesView`, `OnboardingModal` 3-goal flow, and `AccountModal` Device-Code UI inside `npm run tauri:dev`.
- Live Luanti `5.18.1` zip download, SHA-256 verification, extraction, ContentDB game install, single-player launch, and local dedicated server join test.
- Live Microsoft OAuth 2.0 Device-Code sign-in, Xbox/XSTS exchange, entitlement check, token refresh, and authenticated Minecraft multiplayer join *(requires user-registered Azure App Client ID + owning Microsoft account)*.
- Cold-start portable Temurin JRE auto-install on a PC without Java.
- Local Minecraft server preflight port-conflict UI warning with a real occupied TCP port.
- Windows installer (`npm run tauri:build`) build, clean install, upgrade, and uninstall preservation tests.
