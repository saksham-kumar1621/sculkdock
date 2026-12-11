import { ICONS, RELEASE, renderPage } from '../layout.mjs';

export function buildSkinsHtml() {
  const bodyHtml = `
    <section class="sd-scene sd-scene--hero" aria-labelledby="skin-title">
      <div class="sd-shell sd-grid-12">
        <div class="sd-col-5">
          <span class="sd-pill sd-pill--emerald sd-mono">3D Skin Studio · Zero Account Tokens</span>
          <h1 id="skin-title" class="sd-display mt-4">Preview skins in 3D.<br>Equip offline cleanly.</h1>
          <p class="sd-lead mt-4">
            Search any Minecraft Java username, upload a local <code class="sd-mono">64x64 .png</code> texture, toggle Classic (4px) or Slim (3px) arms, and inspect poses in real time.
          </p>
          <p class="sd-copy mt-3" style="font-size:0.88rem;color:var(--sd-ink-muted)">
            Web Studio handles 3D inspection and raw PNG exports. The SculkDock desktop app packages skins directly into an isolated <code class="sd-mono">SculkDock-Active-Skin.zip</code> Resource Pack on Windows with one click.
          </p>

          <div class="sd-surface p-5 mt-5" style="display:grid;gap:14px">
            <div class="flex gap-2">
              <input id="sdSkinUserInput" type="text" placeholder="Enter Java username (e.g. Notch)" aria-label="Minecraft Java username" style="flex:1;min-width:0;padding:10px 14px;border-radius:6px;border:1px solid var(--sd-line-strong);background:var(--sd-well);color:var(--sd-ink);font-size:0.9rem">
              <button type="button" id="sdSkinSearchBtn" class="sd-btn sd-btn--primary sd-btn--sm">Lookup</button>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2">
              <label class="sd-btn sd-btn--secondary sd-btn--sm" style="cursor:pointer">
                <span>Upload 64x64 PNG</span>
                <input id="sdSkinFileInput" type="file" accept="image/png" hidden>
              </label>
              <a id="sdSkinDownloadLink" href="#" download="sculkdock-skin.png" class="sd-btn sd-btn--ghost sd-btn--sm">Download PNG</a>
            </div>
            <div id="sdSkinStatus" class="sd-mono" style="font-size:0.78rem;color:var(--sd-cyan-bright)">Ready — drag canvas to rotate 360°.</div>
          </div>

          <div id="sdSkinStudioControls" class="mt-4" style="display:grid;gap:10px">
            <div class="flex flex-wrap gap-2">
              <button type="button" class="sd-tab is-active" data-skin-preset="sculk-knight">Sculk Knight</button>
              <button type="button" class="sd-tab" data-skin-preset="emerald-nomad">Emerald Nomad</button>
              <button type="button" class="sd-tab" data-skin-preset="classic-steve">Classic Steve</button>
              <button type="button" class="sd-tab" data-skin-preset="alex-slim">Alex Slim</button>
            </div>
            <div class="flex flex-wrap gap-2">
              <button type="button" class="sd-btn sd-btn--ghost sd-btn--sm" data-skin-model="default">Classic 4px</button>
              <button type="button" class="sd-btn sd-btn--ghost sd-btn--sm" data-skin-model="slim">Slim 3px</button>
              <button type="button" class="sd-btn sd-btn--ghost sd-btn--sm" data-skin-pose="idle">Idle</button>
              <button type="button" class="sd-btn sd-btn--ghost sd-btn--sm" data-skin-pose="walk">Walk</button>
              <button type="button" class="sd-btn sd-btn--ghost sd-btn--sm" data-skin-pose="run">Run</button>
            </div>
          </div>
        </div>

        <div class="sd-col-7">
          <div id="sdSkinStudioStage" class="sd-skin-stage" style="min-height:430px" aria-label="3D Skin Viewer Viewport">
            <div class="sd-mono" style="font-size:0.84rem;color:var(--sd-ink-muted)">Initializing 3D Skin Stage...</div>
          </div>
        </div>
      </div>
    </section>

    <section class="sd-scene" aria-labelledby="skin-faq-title" data-reveal>
      <div class="sd-shell">
        <h2 id="skin-faq-title" class="sd-h2">Frequently Asked Questions</h2>
        <div class="mt-6">
          <details class="sd-faq-item">
            <summary><span>Does SculkDock touch Microsoft or Mojang passwords?</span>${ICONS.chevron}</summary>
            <p>Never. Offline skins inside the desktop app apply via clean standard Resource Packs without altering account credentials.</p>
          </details>
          <details class="sd-faq-item">
            <summary><span>Can I remove an applied offline skin pack cleanly?</span>${ICONS.chevron}</summary>
            <p>Yes. Click Remove Active Skin Pack inside the desktop app to remove the zip and restore your previous options.txt ordering.</p>
          </details>
          <details class="sd-faq-item">
            <summary><span>Classic 4px vs Slim 3px — when should I switch?</span>${ICONS.chevron}</summary>
            <p>Choose Slim 3px when previewing thinner-arm skins so black shoulder seams do not appear in-game.</p>
          </details>
        </div>
      </div>
    </section>
  `;

  return renderPage({
    pageKey: 'skins',
    title: 'Free 3D Minecraft Skin Library & Studio — SculkDock',
    description: 'Inspect any Minecraft Java skin in interactive 3D, search usernames, upload custom 64x64 PNGs, switch Classic/Slim arms, and equip cleanly offline on Windows.',
    canonicalPath: '/minecraft-skin-library',
    includePagesScript: true,
    bodyHtml,
  });
}

export function buildGuidesHtml() {
  const bodyHtml = `
    <section class="sd-scene sd-scene--hero" aria-labelledby="guides-title">
      <div class="sd-shell">
        <span class="sd-pill sd-pill--cyan sd-mono">Editorial Documentation</span>
        <h1 id="guides-title" class="sd-display mt-4">Guides built from real troubleshooting, not filler.</h1>
        <p class="sd-lead mt-4">
          Practical guides covering performance tuning on older PCs, multi-launcher folder setups, Exit Code 1 crash diagnostics, and Co-Op LAN relays.
        </p>

        <div class="sd-tabs mt-6" id="sdGuidesFilter" role="tablist">
          <button type="button" class="sd-tab is-active" data-topic="all">All Guides</button>
          <button type="button" class="sd-tab" data-topic="performance">Performance</button>
          <button type="button" class="sd-tab" data-topic="launchers">Launchers</button>
          <button type="button" class="sd-tab" data-topic="coop">Co-Op & Skins</button>
        </div>

        <div class="sd-grid-3 mt-6">
          <article class="sd-surface p-6" data-guide-topic="performance">
            <h2 class="sd-h3">FPS Optimization for Low-End PCs</h2>
            <p class="sd-copy mt-2" style="font-size:0.9rem">
              Learn what Sodium, Lithium, FerriteCore, Entity Culling, and SculkDock's Safe-GPU fallback change mechanically on 4-8 GB systems.
            </p>
            <a href="/fps-booster-minecraft" class="sd-btn sd-btn--secondary sd-btn--sm mt-5">Read FPS Guide ${ICONS.arrow}</a>
          </article>

          <article class="sd-surface p-6" data-guide-topic="launchers">
            <h2 class="sd-h3">TLauncher & TL Legacy 1-Click Mod Setup</h2>
            <p class="sd-copy mt-2" style="font-size:0.9rem">
              Auto-detect game folders, eliminate duplicate Fabric API traps, align Adoptium Java 21, and reuse existing libraries cleanly.
            </p>
            <a href="/tlauncher-mod-installer" class="sd-btn sd-btn--secondary sd-btn--sm mt-5">Read Launcher Guide ${ICONS.arrow}</a>
          </article>

          <article class="sd-surface p-6" data-guide-topic="coop">
            <h2 class="sd-h3">7-Step Complete App Walkthrough</h2>
            <p class="sd-copy mt-2" style="font-size:0.9rem">
              Follow an interactive or plain-text walkthrough from first installation to Crash Doctor recovery and Pinggy Co-Op hosting.
            </p>
            <a href="/tutorial" class="sd-btn sd-btn--secondary sd-btn--sm mt-5">Start Tutorial ${ICONS.arrow}</a>
          </article>
        </div>
      </div>
    </section>
  `;

  return renderPage({
    pageKey: 'guides',
    title: 'SculkDock Minecraft Guides — FPS Tuning, Launchers, Co-Op & Crash Recovery',
    description: 'Practical open-source guides for low-end Minecraft performance optimization, TLauncher/TL Legacy mod installation, and Co-Op LAN hosting.',
    canonicalPath: '/guides',
    includePagesScript: true,
    bodyHtml,
  });
}

export function buildFpsBoosterHtml() {
  const bodyHtml = `
    <section class="sd-scene sd-scene--hero" aria-labelledby="fps-title">
      <div class="sd-shell">
        <span class="sd-pill sd-pill--emerald sd-mono">Optimization Mechanics · Transparent Guide</span>
        <h1 id="fps-title" class="sd-display mt-4">Smooth frame pacing without snake-oil numbers.</h1>
        <p class="sd-lead mt-4">
          Real frame-rate gains depend on your CPU single-thread speed, integrated or discrete GPU architecture, render distance, and loaded entities. Here is how modern open-source mods reduce bottlenecks—and how SculkDock wires them safely.
        </p>

        <div class="sd-grid-3 mt-8">
          <div class="sd-surface p-6">
            <h2 class="sd-h3">Sodium (Render Pipeline)</h2>
            <p class="sd-copy mt-2" style="font-size:0.9rem">
              Replaces legacy immediate-mode chunk rendering paths with modern vertex buffering and frustum culling to sharply cut CPU draw-call overhead.
            </p>
          </div>
          <div class="sd-surface p-6">
            <h2 class="sd-h3">Lithium & FerriteCore</h2>
            <p class="sd-copy mt-2" style="font-size:0.9rem">
              Lithium streamlines block physics and entity AI ticks while FerriteCore compacts internal blockstate tables so 4–8 GB laptops swap less to disk.
            </p>
          </div>
          <div class="sd-surface p-6">
            <h2 class="sd-h3">Safe-GPU Mode (Intel iGPUs)</h2>
            <p class="sd-copy mt-2" style="font-size:0.9rem">
              Inside SculkDock v${RELEASE.version}, older Intel HD / WDDM drivers that fail Chromium hardware acceleration automatically drop cleanly into software-rendered <code class="sd-mono">--safe-gpu</code> mode.
            </p>
          </div>
        </div>

        <div class="sd-surface p-6 mt-8">
          <h2 class="sd-h3">Sensible Starting Stack by RAM Envelope</h2>
          <div class="sd-table-wrap mt-4">
            <table class="sd-table">
              <thead>
                <tr><th>System RAM</th><th>Suggested Heap (-Xmx)</th><th>Recommended Stack</th><th>Shaders Advisory</th></tr>
              </thead>
              <tbody>
                <tr><td>4 GB Total</td><td class="sd-mono">2 GB (-Xmx2G)</td><td>Sodium + Lithium + FerriteCore + Entity Culling</td><td>Keep disabled to avoid VRAM/paging spikes</td></tr>
                <tr><td>8 GB Total</td><td class="sd-mono">3.5 – 4 GB</td><td>Pure FPS Stack + ImmediatelyFast + Mod Menu</td><td>Lightweight shaders only at reduced shadow distance</td></tr>
                <tr><td>16 GB+ Total</td><td class="sd-mono">6 – 8 GB</td><td>Iris Shaders + Sodium + Lithium + FerriteCore</td><td>Complementary / BSL comfortably supported on dGPU</td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="mt-6 flex flex-wrap gap-3">
          <a href="/download" class="sd-btn sd-btn--primary">${ICONS.download} <span>Download SculkDock v${RELEASE.version}</span></a>
          <a href="/modpacks" class="sd-btn sd-btn--secondary">Test Your Spec in Modpacks Advisor</a>
        </div>
      </div>
    </section>
  `;

  return renderPage({
    pageKey: 'guides',
    title: 'Minecraft FPS Optimization Guide — Sodium, Lithium & Low-End PCs | SculkDock',
    description: 'Understand how Sodium, Lithium, FerriteCore, Entity Culling, and Safe-GPU fallback reduce lag stutters on 4GB-16GB Windows PCs without misleading benchmark hype.',
    canonicalPath: '/fps-booster-minecraft',
    bodyHtml,
  });
}

export function buildTlauncherHtml() {
  const bodyHtml = `
    <section class="sd-scene sd-scene--hero" aria-labelledby="tl-title">
      <div class="sd-shell">
        <span class="sd-pill sd-pill--cyan sd-mono">Multi-Launcher Compatibility Guide</span>
        <h1 id="tl-title" class="sd-display mt-4">Mod TLauncher & TL Legacy without folder guesswork.</h1>
        <p class="sd-lead mt-4">
          SculkDock auto-discovers existing <code class="sd-mono">.tlauncher/legacy/Minecraft</code> and <code class="sd-mono">.minecraft</code> paths, reuses already downloaded vanilla game assets, aligns Eclipse Temurin Java runtimes, and reduces common Exit Code 1 conflicts.
        </p>

        <div class="sd-grid-2 mt-8">
          <div class="sd-surface p-6">
            <h2 class="sd-h3">1. Auto-Discovery Without Re-Downloading Assets</h2>
            <p class="sd-copy mt-3" style="font-size:0.92rem">
              Instead of cloning gigabytes of <code class="sd-mono">assets/</code> and <code class="sd-mono">libraries/</code> unnecessarily, SculkDock links existing TL Legacy / Vanilla stores cleanly and lets you click <strong style="color:var(--sd-ink)">Open Legacy</strong> or launch directly from its bottom Play Bar.
            </p>
          </div>
          <div class="sd-surface p-6">
            <h2 class="sd-h3">2. Common Causes of Exit Code 1 Reduced Early</h2>
            <p class="sd-copy mt-3" style="font-size:0.92rem">
              No tool can prevent every third-party mod bug, but automatic recursive dependency matching, SHA-512 hash checking, Java 8/17/21 isolation, and duplicate JAR detection eliminate the vast majority of manual installation crashes before launch.
            </p>
          </div>
        </div>

        <div class="mt-8 flex flex-wrap gap-3">
          <a href="/download" class="sd-btn sd-btn--primary">${ICONS.download} <span>Download v${RELEASE.version}</span></a>
          <a href="/tutorial" class="sd-btn sd-btn--secondary">Follow 7-Step Setup</a>
        </div>
      </div>
    </section>
  `;

  return renderPage({
    pageKey: 'guides',
    title: 'TLauncher & TL Legacy Mod Installer Guide — Clean Fabric & Forge Setup | SculkDock',
    description: 'Auto-detect TL Legacy, TLauncher, and custom folders in SculkDock to resolve Modrinth dependencies, Java 21 runtimes, and reduce Exit Code 1 conflicts.',
    canonicalPath: '/tlauncher-mod-installer',
    bodyHtml,
  });
}
