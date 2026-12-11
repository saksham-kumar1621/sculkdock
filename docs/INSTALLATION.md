# Installation Guide

Follow these steps to download, verify, and run **SculkDock** on Windows.

---

## System Requirements

| Component | Requirement | Notes |
| :--- | :--- | :--- |
| **Operating System** | Windows 10 or Windows 11 (64-bit / `x64`) | Required by Electron 34 / Chromium 132. Windows 7, 8, 8.1, and 32-bit Windows are not supported. |
| **Architecture** | `x64` (`AMD64`) | Built cleanly for standard desktop/laptop Windows PCs. |
| **Permissions** | Standard User Account | Administrator privileges are not required (`perMachine: false` NSIS installer). |
| **Java** | Optional (Auto-Managed) | SculkDock can install portable Eclipse Temurin JRE 8, 17, or 21 inside its local runtime folder. |

---

## 1. Download the Installer

Download the latest verified Windows setup executable from:

- **Official Website:** [https://sculkdock.vercel.app/download](https://sculkdock.vercel.app/download)
- **GitHub Releases (Latest):** [https://github.com/saksham-kumar1621/sculkdock/releases/latest](https://github.com/saksham-kumar1621/sculkdock/releases/latest)

Latest release binary (`v1.1.3`):
- **File:** `SculkDock-Setup-1.1.3.exe` (`94,685,290` bytes / `90.30 MB`)
- **SHA-256:** `DF77ECAE68CB24D23EC45165707560B013A90C6AB8096D1A3EC28FCC4632FDC1`

---

## 2. Verify SHA-256 Integrity (Recommended)

Before running any open-source executable, verify the downloaded installer checksum in PowerShell:

```powershell
Get-FileHash .\SculkDock-Setup-1.1.3.exe -Algorithm SHA256
```

Compare the output hash against the checksum listed on the [GitHub Release page](https://github.com/saksham-kumar1621/sculkdock/releases/latest) or `CHANGELOG.md`.

---

## 3. Windows SmartScreen Prompt

Because SculkDock is an independent MIT open-source project without a commercial EV code-signing certificate, Windows Defender SmartScreen may display **"Windows protected your PC"** on first launch:

1. Click **More info**.
2. Click **Run anyway**.

*(You can inspect every line of source code or build the executable yourself via [docs/DEVELOPMENT.md](./DEVELOPMENT.md).)*

---

## 4. First Launch & Instance Binding

1. Run `SculkDock-Setup-1.1.3.exe` and complete the setup wizard (custom install path supported).
2. On first launch, the onboarding wizard automatically scans standard Windows launcher folders.
3. Confirm your active Minecraft instance (or click **Switch Instance → Add Custom Folder** to bind any drive such as `D:\` or `E:\`).

---

## 5. Older PCs / Intel HD Graphics (`--safe-gpu`)

SculkDock includes automatic Safe-GPU fallback for legacy integrated GPUs (for example Intel Core i5 3rd Gen / Intel HD 2500 & 4000).

- If Chromium detects a GPU child-process crash, SculkDock automatically writes `%APPDATA%\SculkDock\gpu-fallback.flag` and relaunches in software-rendered Safe-GPU mode (`--safe-gpu`), disabling heavy CSS blurs and panorama drift animations.
- You can also force Safe-GPU mode manually from PowerShell or a desktop shortcut target:
  ```powershell
  "$env:LOCALAPPDATA\Programs\SculkDock\SculkDock.exe" --safe-gpu
  ```
- Startup diagnostics and errors are logged locally to `%APPDATA%\SculkDock\logs\main.log`.

---

## 6. Clean Uninstallation

1. Open **Windows Settings → Apps → Installed apps**.
2. Find **SculkDock** and select **Uninstall** (or run `Uninstall SculkDock.exe` in its install directory).
3. Your Minecraft worlds (`saves/`), servers, and existing launcher profiles remain untouched.

---

**Next:** [Compatibility Matrix](./COMPATIBILITY.md) · [Troubleshooting](./TROUBLESHOOTING.md) · [Architecture](./ARCHITECTURE.md)
