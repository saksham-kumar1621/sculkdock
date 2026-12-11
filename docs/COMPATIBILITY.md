# Compatibility Matrix

This matrix reflects exact implementations verified in `electron/services/launcherDetector.ts`, `electron/services/gameLauncherService.ts`, `electron/services/runtimeService.ts`, and `package.json`.

---

## Operating Systems

| Platform | Architecture | Status | Notes |
| :--- | :--- | :--- | :--- |
| **Windows 11** | `x64` (`64-bit`) | Supported | Primary target (`nsis` x64 installer, DPAPI `safeStorage`, native `ssh.exe` Co-Op). |
| **Windows 10** | `x64` (`64-bit`) | Supported | Fully supported, including legacy iGPUs via automatic `--safe-gpu` fallback. |
| **Windows 7 / 8 / 8.1** | Any | Not Supported | Electron 34 (Chromium 132) dropped Windows 7/8/8.1 runtime support. |
| **32-bit Windows** | `x86` | Not Supported | Distributed binaries target `x64` only. |
| **macOS / Linux** | Any | Source-Only / Experimental | No prebuilt installers; Windows-specific helpers (`ssh.exe` / `.exe` launcher scan) target Windows. |

---

## Detected Minecraft Launchers

`LauncherDetector` dynamically scans standard user directories plus running Java game processes:

| Launcher | Typical Discovered Path | Detection Method |
| :--- | :--- | :--- |
| **Legacy Launcher (TL Legacy)** | `%APPDATA%\.tlauncher\legacy\Minecraft\game` | Dedicated parser + shared cache reuse |
| **TLauncher** | `%APPDATA%\.minecraft` | Launcher manifest inspection |
| **Official Mojang / MS Store** | `%APPDATA%\.minecraft` / MS Store UWP package path | Official profile & UWP path scan |
| **Modrinth App** | `%APPDATA%\ModrinthApp\profiles` (and legacy `com.modrinth.theseus`) | Profile directory scan |
| **Prism Launcher** | `%APPDATA%\PrismLauncher\instances` | Instance config parser |
| **MultiMC** | `%APPDATA%\MultiMC\instances` | Instance config parser |
| **CurseForge App** | `%USERPROFILE%\curseforge\minecraft\Instances` | Instance folder scan |
| **ATLauncher** | `%APPDATA%\ATLauncher\instances` | Instance directory scan |
| **Feather / Lunar / Badlion** | `%APPDATA%\.feather`, `%USERPROFILE%\.lunarclient\offline\multiver`, `%APPDATA%\Badlion Client` | Native path checks |
| **GDLauncher / SKLauncher** | `%APPDATA%\gdlauncher_next\instances`, `%APPDATA%\.minecraft\sklauncher` | Directory checks |
| **Custom Folder / Live Java** | Any user folder on `C:`, `D:`, `E:` or running Java process | Folder picker & process cmdline scan |

---

## Mod Loaders & Content Types

| Category | Supported Options | Verification Source |
| :--- | :--- | :--- |
| **Mod Loaders** | `Fabric`, `NeoForge`, `Forge`, `Quilt` | `ModLoader` type, `RuntimeService`, `ModrinthClient` |
| **Content Types** | Mods (`.jar`), Shaders (`.zip`), Resource Packs (`.zip`), Modpacks (`.mrpack`), Skins (`.png` / resource pack) | `ModInstaller`, `ContentManagerService`, `ModpackService`, `SkinService` |
| **Minecraft Releases** | Integrated Launch Catalog from `1.7.2` through `26.x` (plus local installed profiles) | `GameLauncherService` + Mojang `version_manifest_v2.json` |

---

## Optimization Stacks (Built-In Play Bar Presets)

Defined in `src/utils/gameFlavors.ts`:

| Preset | Loader | Bundled Mods / Purpose |
| :--- | :--- | :--- |
| **Installed Profile** | Auto | Launches the selected existing local/modded profile untouched |
| **Vanilla** | None | Unmodded Mojang Minecraft release |
| **Fabric + Iris + Sodium** | Fabric | `fabric-api`, `sodium`, `iris`, `ferrite-core` (FPS + Shaders) |
| **Fabric + Sodium** | Fabric | `fabric-api`, `sodium`, `lithium`, `ferrite-core` (Maximum FPS) |
| **NeoForge + Iris + Sodium** | NeoForge | `sodium`, `iris`, `ferrite-core` (Modern MC `1.20.4+`) |
| **NeoForge + Sodium** | NeoForge | `sodium`, `ferrite-core` |
| **Forge + Embeddium + Oculus** | Forge | `embeddium`, `oculus`, `ferritecore` (`1.16.5–1.20.1`) |
| **Forge + Embeddium** | Forge | `embeddium`, `ferritecore` |
| **Vivecraft VR** | Fabric | `fabric-api`, `vivecraft`, `sodium` |

---

## Java Runtime Auto-Selection

`GameLauncherService` resolves compatible 64-bit Java automatically (or installs portable Eclipse Temurin JRE via `RuntimeService`):

- **Minecraft `1.16.x`** → Java `8` (or manifest `javaVersion.majorVersion`)
- **Minecraft `1.17` – `1.20.1`** → Java `17`
- **Minecraft `1.20.5+` & `26.x`** → Java `21` (or manifest `javaVersion.majorVersion`)
