# Contributing to SculkDock

Contributions from developers, modpack authors, and Minecraft players are welcome. Thank you for helping keep Minecraft modding predictable, safe, and open.

---

## Community Standards

Participation in this repository is governed by our [Code of Conduct](./CODE_OF_CONDUCT.md). Be constructive, direct, and respectful across issues, pull requests, and discussions.

---

## Development Setup

1. **Fork and Clone**:
   ```bash
   git clone https://github.com/<your-username>/sculkdock.git
   cd sculkdock
   ```

2. **Install Dependencies** (Node.js 20 LTS+ and npm 10+):
   ```bash
   npm install
   ```

3. **Create a Branch**:
   ```bash
   git checkout -b fix/short-descriptive-name
   ```

4. **Start Development Mode** (Vite + Electron):
   ```bash
   npm run dev
   ```
   *(If launching Electron inside an integrated IDE shell where `ELECTRON_RUN_AS_NODE=1` is inherited, ensure `ELECTRON_RUN_AS_NODE` is unset — `vite.config.ts` already clears it during `vite` runs.)*

5. **Run Required Verification Checks**:
   ```bash
   npx tsc --noEmit
   npx tsc --noEmit --target es2022 --module esnext --moduleResolution bundler --esModuleInterop --skipLibCheck electron/main.ts electron/preload.ts
   npm run build
   ```

6. **Package Windows Installer (Optional, Windows x64)**:
   ```bash
   npm run build:win
   ```

See [docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md) and [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) for deeper internals.

---

## Engineering & Safety Invariants

Pull requests must preserve these core guarantees:

- **Sandboxed Renderer & IPC Integrity**: Keep `contextIsolation: true`, `nodeIntegration: false`, and `sandbox: true`. All `ipcMain.handle` listeners must call `assertValidSender(event)` and validate file paths through `isPathWithinAuthorizedRoots()` / `resolveSafeChildPath()` (`electron/services/pathSafety.ts`).
- **World Save Safety**: Never modify, parse, or overwrite Minecraft `saves/` directories. Prefer reversible `.jar.disabled` renames and Vault snapshots (`VaultProfileService`) over destructive deletions.
- **No Unsolicited Telemetry or Obfuscation**: Zero hidden network calls, analytics trackers, or undocumented remote endpoints.
- **Legacy Hardware & Non-Blocking IO**: Keep disk/hash operations asynchronous (`fs.promises` / `fs.createReadStream` with event-loop yields) so low-end PCs never freeze.
- **Documentation Sync**: Keep version references, security boundaries, and docs updated whenever behavior changes.

---

## Opening a Pull Request

1. Keep PRs focused on a single bug fix, feature, or documentation improvement.
2. Fill out the [Pull Request Template](./.github/PULL_REQUEST_TEMPLATE.md) checklist honestly.
3. Attach before/after screenshots for UI or layout changes.
