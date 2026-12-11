# Security Policy

## Supported Versions

Only the current stable release line receives security patches and fixes.

| Version | Supported | Status |
| :--- | :--- | :--- |
| **1.1.x** | Yes | Active Production Release |
| **1.0.x** | No | Superseded by 1.1.x |
| < 1.0.0 | No | End of Life |

---

## Security Architecture & Threat Model

SculkDock is designed around minimal privilege, strict Electron process isolation, and transparent local/remote boundaries:

1. **Sandboxed Renderer & Typed IPC Bridge**:
   - `BrowserWindow` runs with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`, and `allowRunningInsecureContent: false` (`electron/main.ts`).
   - Every IPC handler validates the sender frame origin (`assertValidSender(event)`) before executing.
   - `electron/preload.ts` exposes only explicitly typed API methods via `contextBridge.exposeInMainWorld`.
2. **Filesystem Containment (`electron/services/pathSafety.ts`)**:
   - All mod, profile, content, runtime, and migration file operations validate targets against `isPathWithinAuthorizedRoots()` and `resolveSafeChildPath()` to prevent directory traversal (`../`) or arbitrary filesystem writes.
   - Disabling mods renames files to `.jar.disabled`. World save directories (`saves/`) are never modified or read by mod installers.
3. **Credential & Identity Protection**:
   - Optional Microsoft Live / Xbox Live OAuth sessions (`AccountService`) and Ed25519 Friends Squad private keys (`FriendsService`) are encrypted locally using Electron's OS-backed `safeStorage` (Windows DPAPI) with restricted local persistence in `%APPDATA%\SculkDock`.
   - Friend Cards (`SD-FR1:`) are cryptographically signed with Ed25519 to prevent identity spoofing.
4. **Content Security Policy & External Link Allowlisting**:
   - `electron/main.ts` attaches strict `Content-Security-Policy` headers on renderer responses and validates `system:openExternal` URLs (`isSafeExternalUrl`) to allow only safe `https:` / `http:` origins.
5. **Artifact & Download Verification**:
   - Modrinth downloads verify SHA-512/SHA-1 hashes (`ModInstaller`, `ModpackService`).
   - Minecraft client/library/asset downloads verify SHA-1 hashes against Mojang manifests over trusted HTTPS hosts (`GameLauncherService`).
6. **Zero Telemetry**:
   - SculkDock contains no analytics SDKs, advertising beacons, or background telemetry collectors.

---

## Verified Outbound Network Endpoints

All outbound connections triggered by user actions or explicit feature workflows correspond directly to implemented services in `electron/services/`:

| Category | Verified Domains / Relays | Purpose |
| :--- | :--- | :--- |
| **Mods & Packs** | `api.modrinth.com`, `cdn.modrinth.com` | Mod, shader, resource pack, and `.mrpack` discovery, dependency resolution, and verified downloads |
| **Minecraft & Loaders** | `piston-meta.mojang.com`, `piston-data.mojang.com`, `launchermeta.mojang.com`, `launcher.mojang.com`, `libraries.minecraft.net`, `resources.download.minecraft.net`, `meta.fabricmc.net`, `maven.fabricmc.net`, `meta.quiltmc.org`, `maven.quiltmc.org`, `maven.neoforged.net`, `files.minecraftforge.net`, `maven.minecraftforge.net`, `repo1.maven.org` | Official Minecraft manifests/assets and Fabric/Quilt/NeoForge/Forge loader artifacts |
| **Java Runtimes** | `api.adoptium.net` (+ Adoptium GitHub release CDN) | Optional portable Eclipse Temurin JRE 8 / 17 / 21 downloads |
| **Skins** | `api.mineskin.org`, `api.mojang.com`, `sessionserver.mojang.com`, `mc-heads.net`, `minotar.net`, `crafatar.com` | Optional skin lookup and MineSkin community feed when browsing Skin Library |
| **Microsoft OAuth (Optional)** | `login.live.com`, `user.auth.xboxlive.com`, `xsts.auth.xboxlive.com`, `api.minecraftservices.com` | Optional genuine Minecraft account login (`AccountService`) |
| **Co-Op & Friends (Optional)** | `free.pinggy.io`, `a.pinggy.io`, `sculkdock-friends-relay.sakshamkumar1621.workers.dev` (configurable) | Optional TCP tunnel relay (`Pinggy`) and mutual-consent Friends Squad presence |
| **App Updates** | `api.github.com/repos/saksham-kumar1621/sculkdock/releases/latest` | Read-only check for newer SculkDock releases |

---

## Reporting a Vulnerability

Please do **not** open public GitHub issues for security vulnerabilities.

1. Submit a private report via **[GitHub Security Advisories](https://github.com/saksham-kumar1621/sculkdock/security/advisories/new)**, or reach the maintainer through [@OneSaksham](https://github.com/OneSaksham).
2. Include the affected component (`electron/main.ts`, `electron/services/*`, renderer, or `relay/worker.ts`), reproduction steps, and impact assessment.
3. Maintainer targets initial acknowledgment within **48 hours** and severity triage within **72 hours**.
