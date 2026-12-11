import { ICONS, RELEASE, renderPage } from '../layout.mjs';

export function buildFeaturesHtml() {
  const bodyHtml = `
    <section class="sd-scene sd-scene--hero" aria-labelledby="feat-title">
      <div class="sd-shell">
        <span class="sd-pill sd-pill--emerald sd-mono">Architecture & Capabilities · v${RELEASE.version}</span>
        <h1 id="feat-title" class="sd-display mt-4">An engineering lab,<br>not another JAR folder.</h1>
        <p class="sd-lead mt-4">
          Every module inside SculkDock solves a specific source of Minecraft downtime—missing dependencies, version drift, Java mismatches, GPU crashes on older PCs, or router-blocked LAN play.
        </p>

        <div class="sd-grid-12 mt-8">
          <div class="sd-col-6">
            <div class="sd-surface p-6">
              <h2 class="sd-h3">Interactive Crash Doctor Sandbox</h2>
              <p class="sd-copy mt-2" style="font-size:0.9rem">
                Test how SculkDock inspects <code class="sd-mono">latest.log</code> faults before changing a single byte of your instance.
              </p>
              <div class="sd-tabs mt-4" id="sdFeatCrashTabs" role="tablist">
                <button type="button" class="sd-tab is-active" data-feat-crash="dep">Missing Dep</button>
                <button type="button" class="sd-tab" data-feat-crash="conflict">Duplicate ID</button>
                <button type="button" class="sd-tab" data-feat-crash="java">Java Mismatch</button>
              </div>
              <div id="sdFeatCrashOut" class="sd-well p-5 mt-4"></div>
            </div>
          </div>

          <div class="sd-col-6">
            <div class="sd-app-frame">
              <div class="sd-app-frame-bar">
                <span>Crash Doctor · Real Desktop Capture</span>
                <span class="sd-mono">latest.log + Vault Guard</span>
              </div>
              <img src="./assets/screens/crash-doctor.png" alt="SculkDock Crash Doctor scanning latest.log" width="1280" height="800" loading="lazy">
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="sd-scene" aria-labelledby="feat-systems-title" data-reveal>
      <div class="sd-shell">
        <h2 id="feat-systems-title" class="sd-h2">Core Systems</h2>
        <div class="sd-grid-3 mt-6">
          <article class="sd-surface p-6">
            <h3 class="sd-h3">Zero-Freeze Async Verifier</h3>
            <p class="sd-copy mt-2" style="font-size:0.9rem">
              Uses asynchronous size pre-checks, streaming SHA-1 verification across 5,000+ asset files, and periodic <code class="sd-mono">setImmediate</code> event-loop yields so Windows never marks the UI Not Responding.
            </p>
          </article>
          <article class="sd-surface p-6">
            <h3 class="sd-h3">Vault Snapshots & Rollback</h3>
            <p class="sd-copy mt-2" style="font-size:0.9rem">
              Stores content-addressed checkpoints of <code class="sd-mono">mods/</code> and <code class="sd-mono">config/</code> prior to updates or fixes while leaving <code class="sd-mono">saves/</code> untouched.
            </p>
          </article>
          <article class="sd-surface p-6">
            <h3 class="sd-h3">Portable Temurin Java 8/17/21</h3>
            <p class="sd-copy mt-2" style="font-size:0.9rem">
              Provisions SHA-256 verified Eclipse Temurin runtimes cleanly inside AppData with zero System PATH changes or administrator elevation.
            </p>
          </article>
          <article class="sd-surface p-6">
            <h3 class="sd-h3">Co-Op TCP Relay & SLP Pinger</h3>
            <p class="sd-copy mt-2" style="font-size:0.9rem">
              Detects listening Open to LAN Java ports via <code class="sd-mono">tasklist</code> + <code class="sd-mono">netstat</code> and streams through native OpenSSH Pinggy TLS:443, JS <code class="sd-mono">ssh2</code> fallback, or optional <code class="sd-mono">bore.exe</code>.
            </p>
          </article>
          <article class="sd-surface p-6">
            <h3 class="sd-h3">Friends Squad (Ed25519)</h3>
            <p class="sd-copy mt-2" style="font-size:0.9rem">
              Shares cryptographic <code class="sd-mono">SD-FR1:</code> cards protected locally via Windows DPAPI and relays live Pinggy join endpoints over Cloudflare Workers Durable Objects.
            </p>
          </article>
          <article class="sd-surface p-6">
            <h3 class="sd-h3">Safe-GPU Legacy PC Mode</h3>
            <p class="sd-copy mt-2" style="font-size:0.9rem">
              Automatically recovers older Intel HD / WDDM drivers via <code class="sd-mono">--safe-gpu</code> SwiftShader fallback and disables blur drifts for low-end laptops.
            </p>
          </article>
        </div>

        <div class="sd-table-wrap mt-8">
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
                <td style="color:var(--sd-emerald-bright)">Official, TL Legacy, TLauncher, Prism, Modrinth, CurseForge + custom D:/E:</td>
                <td>Manual %APPDATA% path lookup</td>
              </tr>
              <tr>
                <td><strong>Dependency & Hash Verification</strong></td>
                <td style="color:var(--sd-emerald-bright)">Recursive Modrinth v2 graph + SHA-512 verification</td>
                <td>Manual hunt per dependency</td>
              </tr>
              <tr>
                <td><strong>Crash Diagnostics & Recovery</strong></td>
                <td style="color:var(--sd-emerald-bright)">Crash Doctor + Pre-fix Vault Snapshots</td>
                <td>Raw stack trace debugging</td>
              </tr>
              <tr>
                <td><strong>Co-Op LAN Sharing</strong></td>
                <td style="color:var(--sd-emerald-bright)">Built-in Pinggy OpenSSH/ssh2 + Bore + Friends Squad</td>
                <td>Router port forwarding or paid host</td>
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
    <section class="sd-scene sd-scene--hero" aria-labelledby="mp-title">
      <div class="sd-shell">
        <span class="sd-pill sd-pill--cyan sd-mono">Hardware Configurator · Live Modrinth v2</span>
        <h1 id="mp-title" class="sd-display mt-4">Match modpacks to the hardware you actually own.</h1>
        <p class="sd-lead mt-4">
          Pick a representative PC profile below—or test your browser's privacy-capped hardware hints—to preview safe JVM <code class="sd-mono">-Xmx</code> allocations and filter live Modrinth modpacks cleanly.
        </p>

        <div class="sd-surface p-6 mt-8">
          <div class="flex flex-wrap items-center justify-between gap-4">
            <div class="sd-tabs" id="sdRigButtons" role="group" aria-label="Hardware tier selection">
              <button type="button" class="sd-tab" data-rig-key="potato" aria-pressed="false">Legacy · 4 GB</button>
              <button type="button" class="sd-tab" data-rig-key="laptop" aria-pressed="false">Laptop · 8 GB</button>
              <button type="button" class="sd-tab is-active" data-rig-key="mid" aria-pressed="true">Balanced dGPU · 16 GB</button>
              <button type="button" class="sd-tab" data-rig-key="ultra" aria-pressed="false">Enthusiast · 32 GB</button>
            </div>
            <button type="button" id="sdDetectBrowserBtn" class="sd-btn sd-btn--secondary sd-btn--sm">Check Browser Hint</button>
          </div>

          <div id="sdBrowserSpecNote" class="sd-well p-4 mt-4" hidden style="font-size:0.88rem;color:var(--sd-ink-2)"></div>

          <div class="sd-grid-2 mt-6">
            <div>
              <h2 id="sdRigTitle" class="sd-h3">Shaders & Adventure Ready (~6 GB -Xmx)</h2>
              <p id="sdRigDesc" class="sd-copy mt-2" style="font-size:0.92rem"></p>
              <div id="sdRigChips" class="flex flex-wrap gap-2 mt-4"></div>
            </div>
            <div class="sd-well p-5">
              <div class="flex justify-between sd-mono" style="font-size:0.8rem">
                <span>Recommended Heap Ceiling</span>
                <span id="sdRigXmx" style="color:var(--sd-emerald-bright)">6 GB Safe -Xmx</span>
              </div>
              <div class="sd-meter-track mt-3"><div id="sdRigBar" class="sd-meter-fill"></div></div>
              <p class="sd-mono mt-3" style="font-size:0.75rem;color:var(--sd-ink-muted)">
                Note: Browsers cap <code class="sd-mono">navigator.deviceMemory</code> at 8 GB and hide exact GPU WMI names. The desktop app reads full system specifications directly on Windows.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="sd-scene" aria-labelledby="mp-live-title">
      <div class="sd-shell">
        <div class="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="mp-live-title" class="sd-h2">Live Modrinth Modpack Fit Scorer</h2>
            <p class="sd-copy mt-2">Results fetched live from <code class="sd-mono">api.modrinth.com/v2/search</code> and scored against your selected tier.</p>
          </div>
          <div class="sd-tabs" id="sdPackStyleTabs" role="tablist">
            <button type="button" class="sd-tab is-active" data-pack-style="all" role="tab" aria-selected="true">Best Overall</button>
            <button type="button" class="sd-tab" data-pack-style="fps" role="tab" aria-selected="false">Max FPS</button>
            <button type="button" class="sd-tab" data-pack-style="shaders" role="tab" aria-selected="false">Shaders</button>
            <button type="button" class="sd-tab" data-pack-style="heavy" role="tab" aria-selected="false">Heavy Content</button>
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
    <section class="sd-scene sd-scene--hero" aria-labelledby="dl-title">
      <div class="sd-shell sd-grid-12">
        <div class="sd-col-7">
          <div class="flex flex-wrap gap-2">
            <span class="sd-pill sd-pill--emerald sd-mono">v${RELEASE.version} · Latest Stable</span>
            <span class="sd-pill sd-mono">Windows 10 / 11 x64</span>
            <span class="sd-pill sd-mono">MIT Open Source</span>
          </div>
          <h1 id="dl-title" class="sd-display mt-4">Download SculkDock<br>for Windows.</h1>
          <p class="sd-lead mt-4">
            Zero adware, zero mandatory Microsoft sign-in, context-isolated Electron IPC sandbox, and direct cryptographic release verification.
          </p>

          <div class="flex flex-wrap gap-3 mt-6">
            <a href="${RELEASE.downloadUrl}" class="sd-btn sd-btn--primary">
              ${ICONS.download}
              <span>Download ${RELEASE.exeName} (${RELEASE.sizeMB})</span>
            </a>
            <a href="${RELEASE.releaseUrl}" target="_blank" rel="noopener noreferrer" class="sd-btn sd-btn--secondary">Release Notes on GitHub</a>
          </div>

          <div class="sd-surface p-5 mt-6">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <strong style="font-family:var(--font-display);font-size:0.96rem">Verify Installer Checksum (PowerShell)</strong>
              <button type="button" class="sd-btn sd-btn--ghost sd-btn--sm" data-copy-text="Get-FileHash .\\${RELEASE.exeName} -Algorithm SHA256" data-copied-label="Copied Command">Copy Command</button>
            </div>
            <pre class="sd-well p-4 mt-3 sd-mono" style="margin-bottom:0;overflow-x:auto;font-size:0.82rem;color:var(--sd-emerald-bright)">Get-FileHash .\\${RELEASE.exeName} -Algorithm SHA256</pre>
            <div class="sd-mono mt-3" style="font-size:0.78rem;color:var(--sd-ink-2);overflow-wrap:anywhere">
              Expected SHA-256: <span style="color:var(--sd-ink)">${RELEASE.sha256}</span>
            </div>
          </div>
        </div>

        <div class="sd-col-5" style="display:grid;gap:18px">
          <div class="sd-surface p-6">
            <h2 class="sd-h3">Windows SmartScreen Notice</h2>
            <p class="sd-copy mt-3" style="font-size:0.9rem">
              Because SculkDock is an independent open-source project without a paid commercial EV code-signing certificate, Windows Defender SmartScreen may display an "Unknown Publisher" prompt on first execution.
            </p>
            <p class="sd-copy mt-3" style="font-size:0.9rem">
              Verify the SHA-256 checksum above or inspect our source repository on GitHub, then click <strong style="color:var(--sd-ink)">More info &rarr; Run anyway</strong>.
            </p>
          </div>

          <div class="sd-surface p-6">
            <h2 class="sd-h3">System Requirements</h2>
            <ul class="mt-3" style="margin:0;padding-left:18px;display:grid;gap:8px;color:var(--sd-ink-2);font-size:0.9rem">
              <li>Windows 10 or Windows 11 (64-bit x64)</li>
              <li>4 GB+ RAM (Safe-GPU auto-fallback supports legacy Intel HD iGPUs)</li>
              <li>~250 MB free disk space for app + portable Java runtimes when needed</li>
              <li>No admin rights required (installs cleanly in user space)</li>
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
    <section class="sd-scene sd-scene--hero" aria-labelledby="tut-title">
      <div class="sd-shell">
        <div class="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span class="sd-pill sd-pill--emerald sd-mono">Interactive Walkthrough · 7 Steps</span>
            <h1 id="tut-title" class="sd-display mt-4">From fresh install<br>to modded play.</h1>
          </div>
          <button type="button" id="sdTutReadingMode" class="sd-btn sd-btn--secondary sd-btn--sm">Switch to Plain Text Mode</button>
        </div>

        <div class="sd-meter-track mt-6"><div id="sdTutProgress" class="sd-meter-fill" style="transform:scaleX(0.14)"></div></div>

        <div class="sd-grid-12 mt-6">
          <div class="sd-col-4">
            <div id="sdTutStepList" class="sd-surface p-3" style="display:grid;gap:6px">
              ${stepBtns}
            </div>
          </div>

          <div class="sd-col-8">
            <div class="sd-surface p-6">
              <div class="flex items-center justify-between gap-3">
                <span id="sdTutCounter" class="sd-mono" style="font-size:0.8rem;color:var(--sd-emerald-bright)">Step 01 of 07</span>
                <div class="flex gap-2">
                  <button type="button" id="sdTutPrev" class="sd-btn sd-btn--ghost sd-btn--sm">Previous</button>
                  <button type="button" id="sdTutNext" class="sd-btn sd-btn--primary sd-btn--sm">Next Step</button>
                </div>
              </div>

              <h2 id="sdTutTitle" class="sd-h2 mt-3" style="font-size:clamp(1.4rem,2.4vw,2rem)">Launch & Auto-Detect Minecraft Installations</h2>
              <p id="sdTutSummary" class="sd-copy mt-3"></p>
              <ul id="sdTutBullets" class="mt-4" style="padding-left:20px;display:grid;gap:8px;color:var(--sd-ink-2)"></ul>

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
