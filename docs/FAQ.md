# Frequently Asked Questions

### Is SculkDock completely free?
Yes. SculkDock is licensed under the [MIT License](./../LICENSE) with no paywalls, ads, subscriptions, or locked features.

### Do I need a paid Microsoft account to use SculkDock?
No. Mod management, Crash Doctor, Vault snapshots, 3D Skin Studio, Hardware Fit Advisor, and Offline Player profiles work without logging into Microsoft. If you own official Minecraft: Java Edition and want to sign in for official multiplayer servers, optional Microsoft Live / Xbox Live authentication is supported and encrypted locally via Windows DPAPI (`safeStorage`).

### Will SculkDock modify or delete my Minecraft worlds (`saves/`)?
No. SculkDock strictly restricts file operations to authorized instance directories (`mods/`, `shaderpacks/`, `resourcepacks/`, `versions/`, `libraries/`, `assets/`, `runtime/`). Disabling mods renames `.jar` files to `.jar.disabled`, and Vault snapshots let you revert mod changes without touching `saves/`.

### How does the 3D Skin Library apply skins offline?
Instead of modifying launcher credentials or injecting proxies, `SkinService` packages the chosen `.png` skin (`Classic Steve 4px` or `Slim Alex 3px`) cleanly into `resourcepacks/SculkDock-Active-Skin.zip` and enables it in `options.txt`, making your skin visible locally during offline & LAN sessions. You can remove it in one click anytime.

### Does SculkDock support Legacy Launcher (TL Legacy) and TLauncher?
Yes. `LauncherDetector` includes dedicated directory parsers for Legacy Launcher (`%APPDATA%\.tlauncher\legacy\Minecraft\game`), TLauncher (`%APPDATA%\.minecraft`), Official Minecraft, Modrinth App, Prism Launcher, MultiMC, CurseForge, ATLauncher, Feather, Lunar, Badlion, SKLauncher, and custom folders on any drive. It can also reuse shared `versions/`, `libraries/`, and `assets/` caches already downloaded by Legacy Launcher or `.minecraft`.

### Does SculkDock collect analytics or telemetry?
No. There are zero tracking pixels, telemetry SDKs, or behavioral analytics. Network requests happen only when you browse Modrinth, fetch skins, check for app updates on GitHub Releases, sign into Microsoft (optional), or open a Co-Op tunnel/Friends Squad sync.

### Why did Google/Windows warn about an "Unrecognized app"?
Windows SmartScreen warns on unsigned open-source `.exe` installers until an executable builds download reputation or carries an EV code-signing certificate. Every release ships reproducible source code on GitHub along with published SHA-256 checksums.
