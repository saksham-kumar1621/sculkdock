# Troubleshooting Guide

Practical fixes for every common issue encountered on Windows setups, older hardware, and LAN Co-Op sessions.

---

## 1. SculkDock Fails to Start or Shows a Blank/Frozen Window (Older Intel HD PCs)

- **Cause:** Older integrated GPUs (e.g., Intel Core i5 3rd Gen / Intel HD 2500 or HD 4000) often stall or crash inside Chromium D3D11/ANGLE GPU processes.
- **Automatic Fix (`v1.1.1+`):** SculkDock saves `%APPDATA%\SculkDock\gpu-fallback.flag` on GPU process failure and automatically restarts in software-rendered Safe-GPU mode (`--safe-gpu`).
- **Manual Safe-GPU Launch:**
  ```powershell
  "$env:LOCALAPPDATA\Programs\SculkDock\SculkDock.exe" --safe-gpu
  ```
- **Diagnostic Log:** Check `%APPDATA%\SculkDock\logs\main.log` to verify OS build, CPU, RAM, Electron/Chrome version, and any startup errors.
- **OS Floor Note:** Electron 34 requires **Windows 10 or Windows 11 (64-bit)**. Windows 7, 8, 8.1, and 32-bit Windows cannot execute Electron 34 binaries.

---

## 2. Multiplayer Error: `Failed to log in: Invalid session (Try restarting your game and the launcher)`

- **Cause:** Default Minecraft Singleplayer **Open to LAN** and default `server.properties` enforce `online-mode=true`, validating every joining player against official Mojang/Microsoft session servers. Offline players cannot authenticate against `online-mode=true`.
- **Solutions:**
  1. **If both players own official Minecraft:** Sign in with Microsoft via the bottom Play Bar account switcher on both PCs.
  2. **If hosting Singleplayer `Open to LAN` for Offline players:** Only the **host** needs an offline-LAN mod matching their game version (friends can still connect from Vanilla):
     - **Fabric `26.x` / `1.21+`:** Install **`OfflineLAN`** (+ `Fabric API`, resolved automatically by SculkDock Discover Mods), launch with a **Fabric** stack, click **Open to LAN**, and toggle **Online Mode: OFF**.
     - **Fabric/Quilt `1.21.x`:** **`Custom LAN`**.
     - **Forge/NeoForge `1.20.x–1.21.3`:** **`LAN Server Properties`**.
  3. **If hosting a dedicated Vanilla `server.jar` (zero mods required):** Set `online-mode=false` inside `server.properties`, restart the server, and forward port `25565` in SculkDock **Co-Op Hub**.
  4. **Duplicate Usernames:** Ensure Host and Friend use **different** Offline usernames.

---

## 3. Co-Op Pinggy Tunnel Starts, But Friends Cannot Connect

- **Cause:** Most often the tunnel points to port `25565` while Minecraft **Open to LAN** is actually listening on a dynamic or custom port (such as `1212` or `54321`), or `Open to LAN` was closed.
- **Fix (`v1.1.2+`):**
  1. Open your world and click **Open to LAN** inside Minecraft first.
  2. In SculkDock **Co-Op Hub**, click **Scan LAN Ports** — SculkDock scans live `java.exe`/`javaw.exe` TCP listeners plus instance logs and selects the green active port automatically.
  3. Confirm the tunnel log shows `Verified local Minecraft server on 127.0.0.1:<port>` and copy the generated `*.run.pinggy-free.link:<port>` address.
  4. Free Pinggy tunnels stay active for 60 minutes per session; click **Stop Public Tunnel** and **Start Public TCP Tunnel** to refresh after expiry.

---

## 4. `Error invoking remote method 'launcher:launch': Minecraft is already running in SculkDock.`

- **Cause:** A `java.exe` Minecraft process was already launched and is still starting up (common on older CPUs taking 20–60s to load mods) or hung in the background, and Play / Join World was clicked a second time.
- **Fix:**
  1. Click **`> Console`** in the bottom Play Bar to inspect live Java stdout/stderr logs.
  2. Press `Alt + Tab` or check Taskbar to see if Minecraft finished loading behind SculkDock.
  3. Click red **`■ Stop`** in the bottom Play Bar to cleanly terminate the active process and reset Play Bar state.

---

## 5. Game Crashes with `Exit Code 1`

- **Fix:**
  1. Open **Crash Doctor** from the Overview banner.
  2. Review highlighted issues (missing `Fabric API`, Forge mods placed inside a Fabric instance, or conflicting optimization mods like `OptiFine` + `Sodium`).
  3. Apply Crash Doctor's suggested fix — SculkDock creates an automatic Vault snapshot before modifying mods so you can roll back anytime.

---

## 6. Windows SmartScreen Shows "Unknown Publisher"

- Open-source maintainers pay $500+/year for commercial EV certificates. Click **More info → Run anyway** after verifying the SHA-256 checksum on [Releases](https://github.com/saksham-kumar1621/sculkdock/releases/latest).
