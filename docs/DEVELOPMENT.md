# Development Guide

Instructions for building, running, typechecking, and packaging SculkDock from source.

---

## Prerequisites

- **Node.js:** `v20 LTS` or newer (tested on Node `22`/`24`)
- **npm:** `v10+`
- **OS:** Windows 10 or Windows 11 (`x64`) for full Electron + NSIS desktop packaging (`npm run build` itself is cross-platform)

---

## Setup & Scripts

Clone and install dependencies:

```bash
git clone https://github.com/saksham-kumar1621/sculkdock.git
cd sculkdock
npm install
```

### Verified `package.json` Scripts

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Starts Vite dev server + Electron hot-reload via `vite-plugin-electron` |
| `npm run build` | Runs `tsc && vite build`, emitting renderer assets (`dist/`) and Electron bundles (`dist-electron/main.js`, `dist-electron/preload.js`) |
| `npm run build:win` | Runs `npm run build && electron-builder --win --x64` to generate NSIS installer + unpacked app in `release/` |
| `npm run start` | Launches `electron .` against compiled `dist-electron/main.js` |
| `npm run preview` | Previews static `dist/` output in web fallback mode |

---

## Typechecking & Verification

Run **both** TypeScript checks before submitting any pull request:

```bash
# 1. Renderer & shared TypeScript check (tsconfig.json)
npx tsc --noEmit

# 2. Strict Electron main + preload check
npx tsc --noEmit --target es2022 --module esnext --moduleResolution bundler --esModuleInterop --skipLibCheck electron/main.ts electron/preload.ts

# 3. Full production bundle check
npm run build
```

---

## Packaging Notes (`electron-builder`)

- `package.json` sets `"npmRebuild": false` so Windows builds skip optional native C++ compilation for `ssh2` (`cpu-features`).
- Unused `node_modules/ssh2/util/*.exe` binaries (`pagent.exe`) are excluded from the ASAR unpack package.
- If local Electron (`node_modules/electron/dist`) is already installed and `electron-builder` pauses fetching cached zips, you can pass:
  ```bash
  npx electron-builder --win --x64 --config.electronDist=node_modules/electron/dist
  ```
- **IDE Shell Caveat (`ELECTRON_RUN_AS_NODE`):** VS Code / Antigravity integrated terminals often inherit `ELECTRON_RUN_AS_NODE=1`. `vite.config.ts` deletes `ELECTRON_RUN_AS_NODE` automatically during `vite` runs; if spawning `release/win-unpacked/SculkDock.exe` directly from an IDE shell, clear `ELECTRON_RUN_AS_NODE` first.

---

## Cloudflare Workers Co-Op Relay (`relay/`)

The Friends Squad presence relay lives in [`relay/worker.ts`](./../relay/worker.ts) (`Durable Objects` + `wrangler.toml`):

- Stores zero permanent databases — presence heartbeats & pending friend requests live only in memory/ephemeral Durable Object state with TTL expiry.
- Authenticated via Ed25519 signature verification (`SD-FR1:`).
- See [`relay/README.md`](./../relay/README.md) if hosting your own private relay instance.
