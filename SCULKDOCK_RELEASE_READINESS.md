# SculkDock — Windows Release Readiness (`v1.2.3`)

- **Date:** `2026-12-25`
- **Overall Release Verdict:** **`READY FOR INTERNAL TESTING — NOT YET READY FOR PUBLIC RELEASE`**

## 1. Readiness Checklist

| Category | Status | Notes |
| --- | --- | --- |
| Frontend Build (`tsc && vite build`) | `PASS` | Clean build in `8.44s`; `FreeGamesView` lazy-loaded (`18.04 kB`). |
| Electron Typecheck (`tsc --noEmit`) | `PASS` | 0 errors. |
| Rust Compilation (`cargo check`) | `PASS` | 0 errors, **0 warnings**. |
| Rust Unit Tests (`cargo test`) | `PASS` | `18 passed; 0 failed; 0 ignored` (`0.34s`). |
| Security & Auth Hygiene | `PASS (local)` | Trusted download allowlist, safe zip extraction, Windows Credential Manager (`keyring`), no embedded third-party MS Client ID, no plaintext token storage, no JAR modifications. |
| User Data Safety | `PASS (design)` | Luanti isolated under `%LOCALAPPDATA%\SculkDock\`; uninstalling Luanti engine preserves worlds & games; existing Minecraft data untouched. |
| Live Microsoft Auth Sign-In | `BLOCKED` | Needs registered Azure App Client ID + Microsoft Services API approval for public users. |
| Live GUI & Luanti End-to-End Test | `PENDING` | Needs interactive walkthrough in `npm run tauri:dev` (including 1280×720 / 1366×768 visual check of `FreeGamesView` and 8-item mobile bar). |
| Third-Party License Notices | `PENDING` | Before bundling/distributing, include attribution notices for Luanti (`LGPL-2.1+`) and note ContentDB packages carry their own upstream licenses (displayed in UI where provided). |
| Windows Production Installer (`npm run tauri:build`) | `PENDING` | Not built in this session; clean-install, upgrade, and uninstall tests required before release. |
| Git State | `DIRTY (uncommitted)` | Intentional per instructions — no commit, push, publish, or version bump performed. |

## 2. Release Notes Guardrails

When eventually shipping publicly:
1. Do **not** bundle proprietary Minecraft files.
2. Do **not** advertise Free Games (Luanti / Mineclonia / VoxeLibre / Minetest Game) as official Minecraft.
3. Do **not** claim malware-free guarantees from hashes or encrypted/private multiplayer guarantees unless actually enforced.
4. Keep Microsoft authentication clearly marked with the app's own registered Azure Client ID once approved.
5. Verify disk space, antivirus false-positive behavior, and clean uninstall preservation on a secondary Windows machine.

## 3. Recommended Pre-Release Verification Sequence

1. Run `$env:CARGO_TARGET_DIR="C:/sd-target"; npm run tauri:dev` and test:
   - First-launch `OnboardingModal` 3-goal flow
   - `FreeGamesView` → check Luanti `5.18.1` → install engine → install `Mineclonia` or `Minetest Game` → launch single-player → host local world → browse servers
   - `AccountModal` → verify Demo info, Azure Client ID configuration UI, and offline profile creation
2. Run `$env:CARGO_TARGET_DIR="C:/sd-target"; cargo clippy --manifest-path "src-tauri/Cargo.toml"`.
3. Only after user approval, run `$env:CARGO_TARGET_DIR="C:/sd-target"; npm run tauri:build` to produce the Windows release candidate installer (`SculkDock-Setup-1.2.3.exe`) and test clean install/upgrade/uninstall.
