import { ICONS, RELEASE, renderPage } from '../layout.mjs';

export function buildFeaturesHtml() {
  const bodyHtml = `
    <section class="sd-scene sd-scene--hero sd-spatial-bay" aria-labelledby="feat-title">
      <div class="sd-shell" data-plane="3">
        <span class="mc-badge mc-badge--green">${ICONS.anvil}<span>Features Lab · v${RELEASE.version}</span></span>
        <h1 id="feat-title" class="sd-display mt-4">BUILT LIKE A COCKPIT.<br>NOT ANOTHER FOLDER.</h1>
        <p class="sd-lead mt-4">
          Every module inside SculkDock targets a concrete failure mode in Minecraft Java modding—missing transitive libraries, stale Java versions, duplicate mods, older iGPU driver crashes, or locked-down home routers.
        </p>

        <div class="sd-grid-12 mt-8">
          <div class="sd-col-6">
            <div class="mc-panel p-6" data-plane="4">
              <h2 class="sd-h3">Interactive Crash Doctor Sandbox</h2>
              <p class="sd-copy mt-2" style="font-size:0.9rem">
                Test how SculkDock inspects <code class="sd-mono">latest.log</code> faults before changing a single byte of your instance.
              </p>
              <div class="sd-tabs mt-4" id="sdFeatCrashTabs" role="tablist">
                <button type="button" class="sd-tab is-active" data-feat-crash="dep">Missing Dep</button>
                <button type="button" class="sd-tab" data-feat-crash="conflict">Duplicate ID</button>
                <button type="button" class="sd-tab" data-feat-crash="java">Java Mismatch</button>
              </div>
              <div id="sdFeatCrashOut" class="mc-well p-5 mt-4" data-plane="5"></div>
            </div>
          </div>

          <div class="sd-col-6">
            <div class="sd-app-frame" data-plane="4" data-parallax="0.16">
              <div class="sd-app-frame-bar">
                <span>CRASH DOCTOR · REAL BUILD CAPTURE</span>
                <span class="mc-badge mc-badge--amber">latest.log + Vault</span>
              </div>
              <img src="./assets/screens/crash-doctor.png" alt="SculkDock Crash Doctor scanning latest.log" width="1280" height="800" loading="lazy">
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="sd-scene sd-spatial-bay" aria-labelledby="feat-systems-title" data-reveal>
      <div class="sd-shell" data-plane="3">
        <h2 id="feat-systems-title" class="sd-h2">Core Architecture Systems</h2>
        <div class="sd-grid-3 mt-6">
          <article class="mc-panel p-6" data-plane="4">
            <div class="mb-4">${ICONS.emerald}</div>
            <h3 class="sd-h3">Zero-Freeze Async Verifier</h3>
            <p class="sd-copy mt-2" style="font-size:0.9rem">
              Uses asynchronous size pre-checks, streaming SHA-1 verification across 5,000+ assets, and periodic <code class="sd-mono">setImmediate</code> yields so Windows stays responsive.
            </p>
          </article>
          <article class="mc-panel p-6" data-plane="4">
            <div class="mb-4">${ICONS.chest}</div>
            <h3 class="sd-h3">Vault Snapshots</h3>
            <p class="sd-copy mt-2" style="font-size:0.9rem">
              Captures content-addressed checkpoints of <code class="sd-mono">mods/</code> and <code class="sd-mono">config/</code> prior to changes while leaving world <code class="sd-mono">saves/</code> untouched.
            </p>
          </article>
          <article class="mc-panel p-6" data-plane="4">
            <div class="mb-4">${ICONS.compass}</div>
            <h3 class="sd-h3">Portable Temurin Java</h3>
            <p class="sd-copy mt-2" style="font-size:0.9rem">
              Provisions SHA-256 verified Eclipse Temurin 8/17/21 runtimes inside AppData cleanly with zero System PATH edits or admin elevation.
            </p>
          </article>
          <article class="mc-panel p-6" data-plane="4">
            <div class="mb-4">${ICONS.lan}</div>
            <h3 class="sd-h3">Co-Op TCP Relay</h3>
            <p class="sd-copy mt-2" style="font-size:0.9rem">
              Detects listening Open to LAN Java ports via <code class="sd-mono">tasklist</code> + <code class="sd-mono">netstat</code> and streams over Pinggy TLS:443, JS <code class="sd-mono">ssh2</code>, or Bore CLI.
            </p>
          </article>
          <article class="mc-panel p-6" data-plane="4">
            <div class="mb-4">${ICONS.sword}</div>
            <h3 class="sd-h3">Friends Squad (Ed25519)</h3>
            <p class="sd-copy mt-2" style="font-size:0.9rem">
              Cryptographic <code class="sd-mono">SD-FR1:</code> cards protected via Windows DPAPI and synced through Cloudflare Workers Durable Objects for 1-click joining.
            </p>
          </article>
          <article class="mc-panel p-6" data-plane="4">
            <div class="mb-4">${ICONS.redstone}</div>
            <h3 class="sd-h3">Safe-GPU Legacy Mode</h3>
            <p class="sd-copy mt-2" style="font-size:0.9rem">
              Recovers automatically from older Intel HD WDDM GPU driver hangs using SwiftShader <code class="sd-mono">--safe-gpu</code> fallback mode.
            </p>
          </article>
        </div>

        <div class="sd-table-wrap mt-8" data-plane="2">
          <table class="sd-table">
            <thead>
              <tr>
                <th>Capability</th>
                <th>SculkDock v${RELEASE.version}</th>
                <th>Manual Folder Copying</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>Multi-Launcher Detection</strong></td>
                <td style="color:#55ff55">Official, TL Legacy, TLauncher, Prism, Modrinth, CurseForge + custom D:/E:</td>
                <td>Manual %APPDATA% lookup</td>
              </tr>
              <tr>
                <td><strong>Dependency & Hash Checks</strong></td>
                <td style="color:#55ff55">Recursive Modrinth v2 graph + SHA-512</td>
                <td>Manual hunt per dependency</td>
              </tr>
              <tr>
                <td><strong>Crash Recovery</strong></td>
                <td style="color:#55ff55">Crash Doctor + Pre-fix Vault Snapshots</td>
                <td>Raw log stack trace debugging</td>
              </tr>
              <tr>
                <td><strong>Co-Op LAN Sharing</strong></td>
                <td style="color:#55ff55">Built-in Pinggy OpenSSH/ssh2 + Bore + Friends Squad</td>
                <td>Router port forwarding or paid server</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>
  `;

  return renderPage({
    pageKey: 'features',
    title: 'SculkDock Features Lab — Crash Doctor, Co-Op Hub & Mod Engine',
    description: 'Explore Crash Doctor diagnostics, Vault Snapshots, portable Temurin Java 21, Safe-GPU legacy compatibility, Co-Op TCP tunneling, and Friends Squad.',
    canonicalPath: '/features',
    includePagesScript: true,
    bodyHtml,
  });
}

export function buildModpacksHtml() {
  const bodyHtml = `
    <section class="sd-scene sd-scene--hero sd-spatial-bay" aria-labelledby="mp-title">
      <div class="sd-shell" data-plane="3">
        <span class="mc-badge mc-badge--cyan">${ICONS.anvil}<span>Hardware Fit Advisor · Live Modrinth v2</span></span>
        <h1 id="mp-title" class="sd-display mt-4">TUNE MODPACKS TO THE<br>PC YOU ACTUALLY OWN.</h1>
        <p class="sd-lead mt-4">
          Pick a representative hardware tier below—or test your browser's privacy-capped hints—to inspect safe JVM <code class="sd-mono">-Xmx</code> allocations and filter live Modrinth modpacks cleanly.
        </p>

        <div class="mc-panel p-6 mt-8" data-plane="4">
          <div class="flex flex-wrap items-center justify-between gap-4">
            <div class="sd-tabs" id="sdRigButtons" role="group" aria-label="Hardware tier selection">
              <button type="button" class="sd-tab" data-rig-key="potato" aria-pressed="false">Legacy · 4 GB</button>
              <button type="button" class="sd-tab" data-rig-key="laptop" aria-pressed="false">Laptop · 8 GB</button>
              <button type="button" class="sd-tab is-active" data-rig-key="mid" aria-pressed="true">dGPU · 16 GB</button>
              <button type="button" class="sd-tab" data-rig-key="ultra" aria-pressed="false">RTX · 32 GB</button>
            </div>
            <button type="button" id="sdDetectBrowserBtn" class="mc-btn-sculk mc-btn--sm">Check Browser Hint</button>
          </div>

          <div id="sdBrowserSpecNote" class="mc-well p-4 mt-4" hidden style="font-size:0.88rem;color:var(--mc-ink-body)"></div>

          <div class="sd-grid-2 mt-6">
            <div>
              <h2 id="sdRigTitle" class="sd-h3">Shaders & Adventure Ready (~6 GB -Xmx)</h2>
              <p id="sdRigDesc" class="sd-copy mt-2" style="font-size:0.92rem"></p>
              <div id="sdRigChips" class="flex flex-wrap gap-2 mt-4"></div>
            </div>
            <div class="mc-slot p-5" data-plane="5">
              <div class="flex justify-between sd-pixel" style="font-size:0.72rem">
                <span>Safe JVM Allocation</span>
                <span id="sdRigXmx" style="color:#55ff55">6 GB Safe -Xmx</span>
              </div>
              <div class="mc-xp-bar mt-3"><div id="sdRigBar" class="mc-xp-fill"></div><div class="mc-xp-notches"></div></div>
              <p class="sd-mono mt-3" style="font-size:0.75rem;color:var(--mc-ink-muted)">
                Note: Browsers cap <code class="sd-mono">navigator.deviceMemory</code> at 8 GB and hide exact GPU WMI names. The desktop app reads full system specifications directly on Windows.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section id="sdModpacksLiveSection" class="sd-scene sd-spatial-bay" aria-labelledby="mp-live-title">
      <div class="sd-shell" data-plane="3">
        <div class="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="mp-live-title" class="sd-h2">Live Modrinth Modpack Scorer</h2>
            <p class="sd-copy mt-2">Results queried live from <code class="sd-mono">api.modrinth.com/v2/search</code> and scored against your selected RAM tier.</p>
          </div>
          <div class="sd-tabs" id="sdPackStyleTabs" role="tablist">
            <button type="button" class="sd-tab is-active" data-pack-style="all" role="tab" aria-selected="true">Best Overall</button>
            <button type="button" class="sd-tab" data-pack-style="fps" role="tab" aria-selected="false">Max FPS</button>
            <button type="button" class="sd-tab" data-pack-style="shaders" role="tab" aria-selected="false">Shaders</button>
            <button type="button" class="sd-tab" data-pack-style="heavy" role="tab" aria-selected="false">Heavy</button>
          </div>
        </div>

        <div id="sdLivePacksGrid" class="sd-grid-3 mt-6"></div>
      </div>
    </section>
  `;

  return renderPage({
    pageKey: 'modpacks',
    title: 'SculkDock Modpacks Advisor — Safe JVM RAM & Live Modrinth Fit Scores',
    description: 'Check safe -Xmx JVM heap targets for 4GB, 8GB, 16GB, and 32GB PCs and score live Modrinth modpacks honestly before downloading.',
    canonicalPath: '/modpacks',
    includePagesScript: true,
    bodyHtml,
  });
}

export function buildDownloadHtml() {
  const bodyHtml = `
    <section class="sd-scene sd-scene--hero sd-spatial-bay" aria-labelledby="dl-title">
      <div class="sd-shell sd-grid-12">
        <div class="sd-col-7" data-plane="3">
          <div class="flex flex-wrap gap-2">
            <span class="mc-badge mc-badge--green">v${RELEASE.version} · Latest Stable</span>
            <span class="mc-badge">Windows 10 / 11 x64</span>
            <span class="mc-badge mc-badge--cyan">MIT Open Source</span>
          </div>
          <h1 id="dl-title" class="sd-display mt-4">DOWNLOAD SCULKDOCK<br>FOR WINDOWS.</h1>
          <p class="sd-lead mt-4">
            Zero adware, zero mandatory Microsoft accounts, context-isolated Electron IPC sandbox, and direct cryptographic release verification.
          </p>

          <div class="flex flex-wrap gap-3 mt-6">
            <a href="${RELEASE.downloadUrl}" class="mc-btn-green mc-btn--lg">
              ${ICONS.download}
              <span>Download ${RELEASE.exeName} (${RELEASE.sizeMB})</span>
            </a>
            <a href="${RELEASE.releaseUrl}" target="_blank" rel="noopener noreferrer" class="mc-btn mc-btn--lg">Release Notes</a>
          </div>

          <div class="mc-panel p-5 mt-6" data-plane="4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <strong class="sd-pixel" style="font-size:0.84rem">Verify Installer SHA-256 (PowerShell)</strong>
              <button type="button" class="mc-btn mc-btn--sm" data-copy-text="Get-FileHash .\\${RELEASE.exeName} -Algorithm SHA256" data-copied-label="COPIED">Copy Command</button>
            </div>
            <pre class="mc-well p-4 mt-3 sd-mono" data-plane="2" style="margin-bottom:0;overflow-x:auto;font-size:0.84rem;color:#55ff55">Get-FileHash .\\${RELEASE.exeName} -Algorithm SHA256</pre>
            <div class="sd-mono mt-3" style="font-size:0.78rem;color:var(--mc-ink-body);overflow-wrap:anywhere">
              Expected SHA-256: <span style="color:#ffffff">${RELEASE.sha256}</span>
            </div>
          </div>
        </div>

        <div class="sd-col-5" style="display:grid;gap:16px">
          <div class="mc-panel p-6" data-plane="4" data-parallax="0.12">
            <h2 class="sd-h3">Windows SmartScreen Notice</h2>
            <p class="sd-copy mt-3" style="font-size:0.9rem">
              Because SculkDock is an independent open-source project without a paid commercial EV code-signing certificate, Windows Defender SmartScreen may show an "Unknown Publisher" prompt on first launch.
            </p>
            <p class="sd-copy mt-3" style="font-size:0.9rem">
              Confirm the SHA-256 checksum or inspect the GitHub release source, then click <strong style="color:#ffffff">More info &rarr; Run anyway</strong>.
            </p>
          </div>

          <div class="mc-panel p-6" data-plane="4">
            <h2 class="sd-h3">System Requirements</h2>
            <ul class="mt-3" style="margin:0;padding-left:18px;display:grid;gap:8px;color:var(--mc-ink-body);font-size:0.9rem">
              <li>Windows 10 or Windows 11 (64-bit x64)</li>
              <li>4 GB+ RAM (Safe-GPU fallback supports legacy Intel HD iGPUs)</li>
              <li>~250 MB free disk space for app + portable Java runtimes when needed</li>
              <li>No admin rights required (user-space installer)</li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  `;

  return renderPage({
    pageKey: 'download',
    title: `Download SculkDock v${RELEASE.version} for Windows (.exe) — Official Installer`,
    description: `Download ${RELEASE.exeName} (${RELEASE.sizeMB}) for Windows 10/11 x64 with verified SHA-256 hash, release notes, system requirements, and SmartScreen instructions.`,
    canonicalPath: '/download',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: 'SculkDock',
        softwareVersion: RELEASE.version,
        fileSize: RELEASE.sizeMB,
        operatingSystem: 'Windows 10, Windows 11 x64',
        downloadUrl: RELEASE.downloadUrl,
      },
    ],
    bodyHtml,
  });
}

export function buildTutorialHtml() {
  const stepBtns = [
    '01 · Detect Installations',
    '02 · Tune Hardware & -Xmx',
    '03 · Live Modrinth Catalog',
    '04 · Snapshots & Java 21',
    '05 · Crash Doctor Repair',
    '06 · Skins & Co-Op Tunnels',
    '07 · Migrate MC Versions',
  ]
    .map(
      (label, i) =>
        `<button type="button" class="sd-tab${i === 0 ? ' is-active' : ''}" style="text-align:left;width:100%" data-step-idx="${i}">${label}</button>`
    )
    .join('\n');

  const bodyHtml = `
    <section class="sd-scene sd-scene--hero sd-spatial-bay" aria-labelledby="tut-title">
      <div class="sd-shell" data-plane="3">
        <div class="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span class="mc-badge mc-badge--green">${ICONS.book}<span>Interactive Walkthrough · 7 Steps</span></span>
            <h1 id="tut-title" class="sd-display mt-4">FROM CLEAN INSTALL<br>TO MODDED PLAY.</h1>
          </div>
          <button type="button" id="sdTutReadingMode" class="mc-btn mc-btn--sm">Switch to Plain Text Mode</button>
        </div>

        <div class="mc-xp-bar mt-6"><div id="sdTutProgress" class="mc-xp-fill" style="transform:scaleX(0.14)"></div><div class="mc-xp-notches"></div></div>

        <div class="sd-grid-12 mt-6">
          <div class="sd-col-4">
            <div id="sdTutStepList" class="mc-well sd-tut-rail p-3" data-plane="2" style="display:grid;gap:6px">
              ${stepBtns}
            </div>
          </div>

          <div class="sd-col-8">
            <div class="mc-panel p-6" data-plane="4">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <span id="sdTutCounter" class="sd-pixel" style="font-size:0.78rem;color:#55ff55">STEP 01 OF 07</span>
                <div class="flex gap-2">
                  <button type="button" id="sdTutPrev" class="mc-btn mc-btn--sm">Previous</button>
                  <button type="button" id="sdTutNext" class="mc-btn-green mc-btn--sm">Next Step</button>
                </div>
              </div>

              <h2 id="sdTutTitle" class="sd-h2 mt-3" style="font-size:clamp(1.2rem,2.2vw,1.7rem)">Launch & Auto-Detect Minecraft Installations</h2>
              <p id="sdTutSummary" class="sd-copy mt-3"></p>
              <ul id="sdTutBullets" class="mt-4" style="padding-left:20px;display:grid;gap:8px;color:var(--mc-ink-body)"></ul>

              <div class="sd-app-frame sd-visual-only mt-5">
                <img id="sdTutImg" src="./assets/tutorial/step1_onboarding.jpg" alt="SculkDock Step 1 onboarding" width="1280" height="720">
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  `;

  return renderPage({
    pageKey: 'tutorial',
    title: 'SculkDock App Tutorial — Complete 7-Step Walkthrough',
    description: 'Follow our interactive 7-step SculkDock walkthrough: auto-detect Minecraft folders, set safe JVM RAM, install verified mods, run Crash Doctor, and host Co-Op worlds.',
    canonicalPath: '/tutorial',
    includePagesScript: true,
    bodyHtml,
  });
}
