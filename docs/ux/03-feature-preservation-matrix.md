# 03 — Feature Preservation Matrix

Every existing SculkDock capability is preserved without removing functionality or modifying Rust/Tauri API contracts.

| Capability | Backend / Source | Old Location | New UX Location | Status |
|---|---|---|---|---|
| Minecraft launching (all versions + loaders) | `BottomPlayBar`, Rust launcher | Bottom bar | Bottom bar + **Home** primary Play card | Preserved |
| Profile / Setup selector & custom `.exe` linking | `InstanceModal`, `runtime.rs` | Sidebar, Header, Home | Persistent Sidebar + **Home** (`Change Setup`) | Preserved |
| Modrinth search, filters & infinite scroll | `Header`, `ModGrid`, `ModCard` | Discover Mods | **Mods** (plain-English filters & compatibility) | Preserved |
| Recursive auto-dependency installation | `mod_installer.rs` | Discover Mods | **Mods** + clear Required Mods explanation | Preserved |
| Duplicate mod & wrong MC version detection + 1-click fix | `InstalledModsView`, `mods.rs` | Installed Library | **My Mods** (plain-English warning + Auto-Fix) | Preserved |
| Shaders & Resource Packs manager | `PacksManagerView` | Installed Library sub-tab | **My Mods** → Shaders / Resource Packs | Preserved |
| Isolated Minecraft Setups (Vault Profiles) | `vault_profiles.rs`, `VaultProfilesPanel` | Installed Library → Profiles | **My Mods** → Setups & Backups (clearly explained) | Preserved |
| World Backups & Safe Restore (`.zip`) | `world_backups.rs`, `VaultProfilesPanel` | VaultProfilesPanel | **My Mods** → Setups & Backups → World Backups | Preserved |
| Crash Doctor + Log Diagnosis + Copy Report | `crash_doctor.rs`, `CrashDoctorModal` | Home, Library | **Home** (Health & Backups) + **My Mods** + Modal | Preserved |
| Automatic Mod Bisector (Find Crashing Mods) | `crash_doctor.rs`, `CrashDoctorModal` | CrashDoctorModal | Crash Doctor → **Find Crashing Mods** (guided) | Preserved |
| `.mrpack`, `SD1:` Invite Code & CurseForge `.zip` import/export | `modpacks.rs`, `curseforge.rs`, `ModpackModal` | Library / Modpacks | **Modpacks** & **My Mods** (`Modpack Invite Code`) | Preserved |
| Hardware Fit Advisor & Modpack Presets | `QuickPresets.tsx`, `hardwareAdvisor.ts` | Modpacks & Fit | **Modpacks** | Preserved |
| Co-Op Tunnel (Pinggy + Bore CLI) | `CoopHostView.tsx`, Rust tunnel | Co-Op Hub | **Play Together** → Share a World | Preserved |
| Built-In Local Server (Vanilla / Fabric / Paper) | `LocalServerView.tsx`, `local_server.rs` | Co-Op Hub → Local Server | **Play Together** → Host a World (Basic + Advanced) | Preserved |
| Offline-mode warning, Whitelist & Player Controls | `local_server.rs`, `LocalServerView` | Server tab | **Play Together** (warnings ALWAYS visible) | Preserved |
| Friends Squad (Ed25519 cards + Relay + Mod Sync Diff) | `friends.rs`, `FriendsSquadSection` | Co-Op Hub → Friends Squad | **Play Together** → Friends & Mod Sync | Preserved |
| 3D Skin Library | `SkinLibraryView.tsx` | Skin Library | **Customize** (Skins) | Preserved |
| FPS Optimizer (`options.txt` presets + JVM GC tuner) | `fps_optimizer.rs`, `LauncherSettings` | Settings → Downloads | **Settings** → Performance (and General shortcut) | Preserved |
| Portable Java 8/17/21 Installer | `runtime.rs`, `RuntimeSetupPanel` | Settings → JVM | **Settings** → Minecraft & Memory | Preserved |
| Ultra-Low RAM (Potato) Mode & Free RAM button | `LauncherSettings` | Settings → General | **Settings** → General / Performance | Preserved |
| Startup Animation toggle | `StartupSplash`, `settings.rs` | Settings → General | **Settings** → General | Preserved |
| App Auto-Updater (GitHub Releases + SHA-256) | `app_update.rs`, `AppUpdateModal` | Sidebar, Header, Settings | Sidebar, Header, **Settings** → About & Updates | Preserved |
| 7-Step Interactive Tutorial & First-Launch Onboarding | `TutorialModal`, `OnboardingModal` | Sidebar, Header, First Launch | Sidebar, Header, First Launch (**3-step goal-first**) | Preserved |
| Dark Deepslate & Classic Stone Minecraft themes | CSS variables, `Sidebar`, `Header` | Sidebar, Header, Settings | Preserved 100% | Preserved |
