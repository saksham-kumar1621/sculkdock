<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/hero-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./docs/assets/hero-light.svg">
  <img alt="SculkDock — Break blocks. Not your Minecraft installation." src="./docs/assets/hero-dark.svg" width="100%">
</picture>

<br>

<h3>Open-source Minecraft mod engine, Crash Doctor, optimization launcher, and Co-Op suite for Windows.</h3>

<p>
  <a href="https://github.com/saksham-kumar1621/sculkdock/releases/latest"><strong>Download v1.2.3 (3.04 MB Rust .exe)</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="https://sculkdock.vercel.app/"><strong>Official Website</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="./docs/INSTALLATION.md"><strong>Documentation</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="https://github.com/saksham-kumar1621/sculkdock/releases"><strong>Releases</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="https://github.com/saksham-kumar1621/sculkdock/issues/new/choose"><strong>Report a Bug</strong></a>
</p>

<p>
  <a href="https://github.com/saksham-kumar1621/sculkdock/releases/tag/v1.2.3"><img src="https://img.shields.io/badge/Release-v1.2.3-00dc82?style=flat-square&labelColor=090e14" alt="Latest Release v1.2.3"></a>
  <a href="https://github.com/saksham-kumar1621/sculkdock/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/saksham-kumar1621/sculkdock/ci.yml?branch=main&style=flat-square&label=CI&labelColor=090e14" alt="CI Build Status"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-06b6d4?style=flat-square&labelColor=090e14" alt="MIT License"></a>
  <img src="https://img.shields.io/badge/Platform-Windows%2010%20%7C%2011%20x64-1e293b?style=flat-square&labelColor=090e14" alt="Windows 10 and 11 x64">
  <a href="https://github.com/saksham-kumar1621/sculkdock/stargazers"><img src="https://img.shields.io/github/stars/saksham-kumar1621/sculkdock?style=flat-square&label=Stars&color=00dc82&labelColor=090e14" alt="GitHub Stars"></a>
</p>

</div>

---

Minecraft crashed again? How unexpected.

Modding Java Edition usually turns into a cycle of manual `.jar` shuffling, hunting missing dependencies like Fabric API or Cloth Config, decoding unreadable Exit Code 1 logs, and wrestling with router settings just to play LAN with a friend.

**SculkDock** replaces the guesswork with a single, context-isolated Windows desktop engine. It automatically locates your existing Minecraft launchers, resolves Modrinth v2 dependency trees with hash verification, isolates risky changes behind rollback snapshots, checks your hardware headroom, and opens encrypted Co-Op TCP tunnels without touching your worlds.

*Dependency hunting was never supposed to be a hobby.*

---

## Interface Showcase

All screenshots below are captured directly from SculkDock `v1.1.3` with sanitized instance paths.

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="./docs/assets/screenshots/overview.png">
        <img src="./docs/assets/screenshots/overview.png" alt="SculkDock Overview Dashboard and Play Bar" width="100%">
      </a>
      <br>
      <strong>Dashboard &amp; Integrated Play Bar</strong><br>
      <sub>Auto-detected launcher status, JVM heap target, Crash Doctor banner, offline/Microsoft profile switcher, and 1-click Play controls.</sub>
    </td>
    <td width="50%" valign="top">
      <a href="./docs/assets/screenshots/discover.png">
        <img src="./docs/assets/screenshots/discover.png" alt="SculkDock Modrinth v2 Catalog Explorer" width="100%">
      </a>
      <br>
      <strong>Modrinth v2 Dependency Explorer</strong><br>
      <sub>Filter Mods, Shaders, Resource Packs, and <code>.mrpack</code> bundles with automatic dependency staging and SHA-512 checks.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="./docs/assets/screenshots/crash-doctor.png">
        <img src="./docs/assets/screenshots/crash-doctor.png" alt="SculkDock Crash Doctor Diagnostics Modal" width="100%">
      </a>
      <br>
      <strong>Crash Doctor &amp; Pre-Flight Check</strong><br>
      <sub>Reads <code>fabric.mod.json</code>, <code>mods.toml</code>, and recent crash logs to flag mismatched loaders or missing APIs before launch.</sub>
    </td>
    <td width="50%" valign="top">
      <a href="./docs/assets/screenshots/modpacks.png">
        <img src="./docs/assets/screenshots/modpacks.png" alt="SculkDock Hardware Profiler and Modpack Fit Advisor" width="100%">
      </a>
      <br>
      <strong>Hardware-Aware Fit Advisor</strong><br>
      <sub>Inspects RAM, CPU threads, and GPU tier to score optimization presets and tune safe <code>-Xmx</code> memory limits.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="./docs/assets/screenshots/coop.png">
        <img src="./docs/assets/screenshots/coop.png" alt="SculkDock Co-Op TCP Tunnel Hub" width="100%">
      </a>
      <br>
      <strong>Co-Op TCP Tunnel &amp; Friends Squad</strong><br>
      <sub>Detects live Java LAN ports automatically and shares encrypted Pinggy endpoints plus signed <code>SD-FR1:</code> Friend Cards.</sub>
    </td>
    <td width="50%" valign="top">
      <a href="./docs/assets/screenshots/skins.png">
        <img src="./docs/assets/screenshots/skins.png" alt="SculkDock 3D Skin Library Studio" width="100%">
      </a>
      <br>
      <strong>3D Skin Studio</strong><br>
      <sub>Preview skins in 3D WebGL (with 2D fallback), query MineSkin feeds, import <code>.png</code> files, and apply cleanly offline via resource pack.</sub>
    </td>
  </tr>
</table>

---

## Core Capabilities

| Capability | What SculkDock Does |
| :--- | :--- |
| **Universal Launcher Discovery** | Automatically scans 12+ launchers including Legacy Launcher (`TL Legacy`), TLauncher, Official/MS Store, Modrinth App, Prism, MultiMC, CurseForge, ATLauncher, Feather, Lunar, Badlion, SKLauncher, and custom folders on any drive. |
| **Modrinth v2 Dependency Graph** | Queries `api.modrinth.com/v2` recursively to pull required libraries (`Fabric API`, `Cloth Config`, `Indium`) matching your exact game version and loader, verified with SHA-512/SHA-1 hashes. |
| **Crash Doctor & Vault Rollback** | Inspects installed mod archives before launch, creates automatic Vault snapshots (`VaultProfileService`), and toggles mods non-destructively using `.jar.disabled`. World `saves/` are never touched. |
| **Ready-to-Play Optimization Stacks** | 1-click launch presets pairing Vanilla, Fabric (`Sodium`, `Lithium`, `Iris`, `FerriteCore`), NeoForge, Forge (`Embeddium`, `Oculus`), and Vivecraft with shared Legacy/`.minecraft` cache reuse. |
| **Co-Op TCP Tunnel & Friends Squad** | Auto-discovers running Java LAN/server ports (`tasklist` + `netstat` + `latest.log`), opens Pinggy tunnels via native Windows `ssh.exe` (with pure-JS `ssh2` and `bore.exe` fallbacks), and syncs signed `SD-FR1:` Friend Cards over a zero-storage Cloudflare Workers relay. |
| **Portable Java & Safe-GPU Fallback** | Downloads portable Eclipse Temurin JRE 8/17/21 without administrator prompts, streams 5,000+ asset checks asynchronously (`setImmediate` + `createReadStream`), and auto-enables `--safe-gpu` software mode on legacy Intel HD iGPUs. |

---

## Co-Op & Multiplayer Flow

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/coop-flow-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./docs/assets/coop-flow-light.svg">
  <img alt="SculkDock Co-Op TCP Tunnel and Friends Squad Pipeline" src="./docs/assets/coop-flow-dark.svg" width="100%">
</picture>

*Less configuring. More playing.*

---

## Compatibility Matrix

| Dimension | Supported Targets | Notes |
| :--- | :--- | :--- |
| **Operating System** | Windows 10 & Windows 11 (`64-bit x64`) | Required by Electron 34 (Chromium 132). Legacy Intel HD 2500/4000 GPUs supported via automatic `--safe-gpu` fallback. |
| **Launchers** | Legacy (`TL Legacy`), TLauncher, Official/MS Store, Modrinth App, Prism, MultiMC, CurseForge, ATLauncher, Feather, Lunar, Badlion, GDLauncher, SKLauncher | Also supports binding any custom directory on `C:`, `D:`, `E:` or live running Java games. |
| **Mod Loaders** | `Fabric`, `NeoForge`, `Forge`, `Quilt` | Managed through `RuntimeService` and `ModrinthClient`. |
| **Content Formats** | `.jar` mods, `.zip` shaders, `.zip` resource packs, `.mrpack` modpacks, `.png` skins | Non-destructive `.jar.disabled` toggle preserves configs and avoids accidental loss. |
| **Java Runtimes** | Eclipse Temurin JRE `8`, `17`, `21` (`x64`) | Auto-selected by Minecraft release version (`1.7.2` through `26.x`). |

Full details: [`docs/COMPATIBILITY.md`](./docs/COMPATIBILITY.md)

---

## Installation & Quick Start

1. **Download** [`SculkDock-Setup-1.2.3.exe`](https://github.com/saksham-kumar1621/sculkdock/releases/download/v1.2.3/SculkDock-Setup-1.2.3.exe) (**`3.04 MB`** Rust / Tauri v2 installer — **30× smaller** than Electron!) or [`SculkDock-Portable-1.2.3.zip`](https://github.com/saksham-kumar1621/sculkdock/releases/download/v1.2.3/SculkDock-Portable-1.2.3.zip) (`3.44 MB` portable archive including `SculkDock.exe` + `WebView2Loader.dll`) from [GitHub Releases](https://github.com/saksham-kumar1621/sculkdock/releases/latest).
2. **Verify Checksum (PowerShell):**
   ```powershell
   Get-FileHash .\SculkDock-Setup-1.2.3.exe -Algorithm SHA256
   ```
   Expected SHA-256 (`SculkDock-Setup-1.2.3.exe`):
   ```text
   D287C83BE0CC0DCD767C8ACE3F9DD1099B8B7C5AA9813C07D28584E694992170
   ```
   Expected SHA-256 (`SculkDock-Portable-1.2.3.zip`):
   ```text
   5DC33A975EB63F02AFE272E59E68B48BD052BFD09C24F5BDB8E73C23A26BD28F
   ```
3. **Ultra-Low-RAM Rust Engine (`v1.2.0`):**
   - Backend process uses **~12 MB Private RAM** (`0%` idle CPU) and auto-enables software rendering (`--potato`) on PCs with `<= 4.5 GB RAM` (**165 MB total Private RAM** vs `825 MB` Electron — **5× less RAM**).
   - Built-in **Offline/Online Local Server Host (`NO MODS`)** creates and hosts official Mojang `server.jar` worlds (`spawn-protection=0`, `online-mode=false`, auto `/op`, Pinggy/Bore tunnel) directly from Co-Op Hub.
4. **Run the Installer:** Standard user permissions only — if Windows SmartScreen prompts for an unsigned open-source binary, choose **More info &rarr; Run anyway**.
5. **Pick Your Instance:** Launch SculkDock, confirm your detected Minecraft directory (supports `1.x` and `26.x` versions), and start installing mods or hosting worlds immediately.

Need help with older GPUs, `Invalid session` on Open to LAN, or custom ports? Read [`docs/TROUBLESHOOTING.md`](./docs/TROUBLESHOOTING.md).

---

## Technical Architecture

Good software gives users control — and refuses to execute untrusted renderer code against local filesystems.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/architecture-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./docs/assets/architecture-light.svg">
  <img alt="SculkDock Technical Architecture Diagram" src="./docs/assets/architecture-dark.svg" width="100%">
</picture>

- **Renderer Isolation:** `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, strict CSP headers, and typed `contextBridge` API (`electron/preload.ts`).
- **Path & Credential Guards:** Every IPC handler validates sender origin (`assertValidSender`) and enforces authorized instance root containment (`electron/services/pathSafety.ts`). Optional Microsoft OAuth tokens and Ed25519 keys are encrypted using Windows DPAPI (`safeStorage`).
- **Non-Blocking IO:** Asset and library verification streams hashes asynchronously (`fs.createReadStream` + `setImmediate`), keeping the UI responsive across 5,000+ file scans.

Deep dive: [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) &nbsp;&middot;&nbsp; [`SECURITY.md`](./SECURITY.md)

---

## Developer Setup

Prerequisites: **Node.js 20 LTS+** and **npm 10+** on Windows 10/11 `x64`.

```bash
# 1. Clone repository
git clone https://github.com/saksham-kumar1621/sculkdock.git
cd sculkdock

# 2. Install dependencies
npm install

# 3. Typecheck renderer and Electron main/preload
npx tsc --noEmit
npx tsc --noEmit --target es2022 --module esnext --moduleResolution bundler --esModuleInterop --skipLibCheck electron/main.ts electron/preload.ts

# 4. Run development app (Vite + Electron HMR)
npm run dev

# 5. Build production bundle or Windows NSIS installer
npm run build
npm run build:win
```

See [`docs/DEVELOPMENT.md`](./docs/DEVELOPMENT.md) for packaging options (`--config.electronDist`) and Cloudflare Workers relay setup (`relay/worker.ts`).

---

## Documentation Index

| Document | Description |
| :--- | :--- |
| [`docs/INSTALLATION.md`](./docs/INSTALLATION.md) | Setup steps, SHA-256 verification, SmartScreen guidance, `--safe-gpu` mode |
| [`docs/COMPATIBILITY.md`](./docs/COMPATIBILITY.md) | Supported OS, launchers, loaders, optimization stacks, Java matrix |
| [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) | Process isolation, 21 backend services, async asset stream, Safe-GPU lifecycle |
| [`docs/DEVELOPMENT.md`](./docs/DEVELOPMENT.md) | Local dev, TypeScript checks, NSIS packaging, Workers relay setup |
| [`docs/TROUBLESHOOTING.md`](./docs/TROUBLESHOOTING.md) | Exit Code 1, `Invalid session`, Pinggy port discovery, i5 3rd Gen / Intel HD fixes |
| [`docs/FAQ.md`](./docs/FAQ.md) | Privacy, offline skins, launcher safety, world save guarantees |
| [`CHANGELOG.md`](./CHANGELOG.md) | Full release history and binary SHA-256 metadata |
| [`SECURITY.md`](./SECURITY.md) | Threat model, verified outbound endpoints, vulnerability reporting |
| [`CONTRIBUTING.md`](./CONTRIBUTING.md) | Development workflow, coding standards, security invariants |

---

## Contributing & Community

Found a compatibility edge case or want to add a launcher parser? Contributions are welcome:

- Read [`CONTRIBUTING.md`](./CONTRIBUTING.md) and our [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md).
- Open a structured [Bug Report](https://github.com/saksham-kumar1621/sculkdock/issues/new?template=bug_report.yml) or [Feature Request](https://github.com/saksham-kumar1621/sculkdock/issues/new?template=feature_request.yml).
- Check [`SUPPORT.md`](./SUPPORT.md) before filing duplicate diagnostics.

---

<div align="center">

**Go break some blocks, not your Minecraft installation.**

If SculkDock saved your modpack, consider giving the repository a star.

Maintained by **Saksham** ([@OneSaksham](https://github.com/OneSaksham)) &nbsp;&middot;&nbsp; [sculkdock.vercel.app](https://sculkdock.vercel.app/) &nbsp;&middot;&nbsp; [MIT License](./LICENSE)

<br>

<sub>SculkDock is an independent open-source project. Not an official Minecraft product. Not approved by or associated with Mojang Synergies AB or Microsoft Corporation. Modrinth is a registered trademark of Rinth, Inc.</sub>

</div>
