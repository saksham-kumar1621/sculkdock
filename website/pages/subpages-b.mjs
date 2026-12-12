import { ICONS, RELEASE, renderPage } from '../layout.mjs';

export function buildSkinsHtml() {
  const bodyHtml = `
    <section class="sd-scene sd-scene--hero sd-spatial-bay" aria-labelledby="skin-title">
      <div class="sd-shell sd-grid-12">
        <div class="sd-col-5" data-plane="3">
          <span class="mc-badge mc-badge--green">${ICONS.skin}<span>3D Skin Studio · Zero Passwords</span></span>
          <h1 id="skin-title" class="sd-display mt-4">PREVIEW IN 3D.<br>EQUIP OFFLINE CLEANLY.</h1>
          <p class="sd-lead mt-4">
            Search any Minecraft Java username, upload a local <code class="sd-mono">64x64 .png</code> skin sheet, toggle Classic (4px) or Slim (3px) arms, and inspect poses in 360°.
          </p>
          <p class="sd-copy mt-3" style="font-size:0.88rem;color:var(--mc-ink-muted)">
            Web Studio handles interactive 3D previewing and raw PNG exports. The SculkDock desktop app packages active skins offline into <code class="sd-mono">SculkDock-Active-Skin.zip</code> inside your Resource Packs cleanly.
          </p>

          <div class="mc-panel p-5 mt-5" data-plane="4" style="display:grid;gap:14px">
            <div class="flex gap-2">
              <input id="sdSkinUserInput" type="text" placeholder="Enter Java username (e.g. Notch)" aria-label="Minecraft Java username" class="mc-well" style="flex:1;min-width:0;padding:10px 14px;font-size:0.9rem">
              <button type="button" id="sdSkinSearchBtn" class="mc-btn-green mc-btn--sm">Lookup</button>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2">
              <label class="mc-btn-sculk mc-btn--sm" style="cursor:pointer">
                <span>Upload 64x64 PNG</span>
                <input id="sdSkinFileInput" type="file" accept="image/png" hidden>
              </label>
              <a id="sdSkinDownloadLink" href="#" download="sculkdock-skin.png" class="mc-btn mc-btn--sm">Download PNG</a>
            </div>
            <div id="sdSkinStatus" class="sd-mono" style="font-size:0.78rem;color:#56f2e2">Ready — drag canvas to rotate 360°.</div>
          </div>

          <div id="sdSkinStudioControls" class="mt-4" style="display:grid;gap:10px">
            <div class="sd-tabs">
              <button type="button" class="sd-tab is-active" data-skin-preset="sculk-knight">Sculk Knight</button>
              <button type="button" class="sd-tab" data-skin-preset="emerald-nomad">Emerald</button>
              <button type="button" class="sd-tab" data-skin-preset="classic-steve">Steve</button>
              <button type="button" class="sd-tab" data-skin-preset="alex-slim">Alex</button>
            </div>
            <div class="flex flex-wrap gap-2">
              <button type="button" class="mc-btn mc-btn--sm" data-skin-model="default">Classic 4px</button>
              <button type="button" class="mc-btn mc-btn--sm" data-skin-model="slim">Slim 3px</button>
              <button type="button" class="mc-btn-sculk mc-btn--sm" data-skin-pose="idle">Idle</button>
              <button type="button" class="mc-btn-sculk mc-btn--sm" data-skin-pose="walk">Walk</button>
              <button type="button" class="mc-btn-sculk mc-btn--sm" data-skin-pose="run">Run</button>
            </div>
          </div>
        </div>

        <div class="sd-col-7">
          <div id="sdSkinStudioStage" class="sd-skin-stage" data-plane="4" data-parallax="0.12" style="min-height:430px" aria-label="3D Skin Viewer Viewport">
            <div class="sd-pixel" style="font-size:0.8rem;color:var(--mc-ink-muted)">Initializing 3D Skin Stage...</div>
          </div>
        </div>
      </div>
    </section>

    <section class="sd-scene sd-spatial-bay" aria-labelledby="skin-faq-title" data-reveal>
      <div class="sd-shell" data-plane="3">
        <h2 id="skin-faq-title" class="sd-h2">Frequently Asked Questions</h2>
        <div class="mt-6">
          <details class="sd-faq-item">
            <summary><span>Does SculkDock touch Microsoft or Mojang passwords?</span>${ICONS.chevron}</summary>
            <p>Never. Offline skins inside the desktop app apply via clean standard Resource Packs without altering launcher authentication tokens.</p>
          </details>
          <details class="sd-faq-item">
            <summary><span>Can I remove an applied offline skin pack cleanly?</span>${ICONS.chevron}</summary>
            <p>Yes. Click Remove Active Skin Pack inside the desktop app to remove the zip and restore your previous options.txt priority order.</p>
          </details>
          <details class="sd-faq-item">
            <summary><span>Classic 4px vs Slim 3px — when should I switch?</span>${ICONS.chevron}</summary>
            <p>Choose Slim 3px when previewing thinner-arm textures so black shoulder gaps never appear in-game.</p>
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
    <section class="sd-scene sd-scene--hero sd-spatial-bay" aria-labelledby="guides-title">
      <div class="sd-shell" data-plane="3">
        <span class="mc-badge mc-badge--cyan">${ICONS.book}<span>Editorial Documentation</span></span>
        <h1 id="guides-title" class="sd-display mt-4">GUIDES BUILT FROM REAL<br>TROUBLESHOOTING.</h1>
        <p class="sd-lead mt-4">
          Spacious documentation covering low-end performance mechanics, multi-launcher folder wiring, Exit Code 1 crash diagnostics, and Co-Op LAN relays.
        </p>

        <div class="sd-tabs mt-6" id="sdGuidesFilter" role="tablist">
          <button type="button" class="sd-tab is-active" data-topic="all">All Guides</button>
          <button type="button" class="sd-tab" data-topic="performance">Performance</button>
          <button type="button" class="sd-tab" data-topic="launchers">Launchers</button>
          <button type="button" class="sd-tab" data-topic="coop">Walkthrough</button>
        </div>

        <div class="sd-grid-3 mt-6">
          <article class="mc-panel p-6" data-plane="4" data-guide-topic="performance">
            <h2 class="sd-h3">FPS Optimization for Low-End PCs</h2>
            <p class="sd-copy mt-3" style="font-size:0.9rem">
              Learn what Sodium, Lithium, FerriteCore, Entity Culling, and SculkDock's Safe-GPU fallback change mechanically on 4-8 GB laptops.
            </p>
            <a href="/fps-booster-minecraft" class="mc-btn-green mc-btn--sm mt-5">Read FPS Guide ${ICONS.arrow}</a>
          </article>

          <article class="mc-panel p-6" data-plane="4" data-guide-topic="launchers">
            <h2 class="sd-h3">TLauncher & TL Legacy Mod Setup</h2>
            <p class="sd-copy mt-3" style="font-size:0.9rem">
              Auto-detect game folders, eliminate duplicate Fabric API traps, align Eclipse Temurin Java 21, and reuse existing libraries cleanly.
            </p>
            <a href="/tlauncher-mod-installer" class="mc-btn-sculk mc-btn--sm mt-5">Read Launcher Guide ${ICONS.arrow}</a>
          </article>

          <article class="mc-panel p-6" data-plane="4" data-guide-topic="coop">
            <h2 class="sd-h3">7-Step Complete App Walkthrough</h2>
            <p class="sd-copy mt-3" style="font-size:0.9rem">
              Step from initial detection through Crash Doctor diagnostics and Pinggy Co-Op LAN hosting with interactive or plain reading modes.
            </p>
            <a href="/tutorial" class="mc-btn mc-btn--sm mt-5">Start Tutorial ${ICONS.arrow}</a>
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
    <section class="sd-scene sd-scene--hero sd-spatial-bay" aria-labelledby="fps-title">
      <div class="sd-shell" data-plane="3">
        <span class="mc-badge mc-badge--green">${ICONS.sword}<span>Optimization Mechanics · Transparent Guide</span></span>
        <h1 id="fps-title" class="sd-display mt-4">SMOOTH FRAME PACING.<br>NO SNAKE-OIL CLAIMS.</h1>
        <p class="sd-lead mt-4">
          Real FPS depends on your CPU single-thread throughput, GPU driver efficiency, render distance, and shaders. Here is what open-source Fabric optimization mods alter inside the engine—and how SculkDock wires them cleanly.
        </p>

        <div class="sd-grid-3 mt-8">
          <div class="mc-panel p-6" data-plane="4">
            <h2 class="sd-h3">Sodium (Render Pipeline)</h2>
            <p class="sd-copy mt-3" style="font-size:0.9rem">
              Replaces legacy immediate-mode chunk rendering with modern vertex buffering and frustum culling to sharply reduce CPU draw-call overhead.
            </p>
          </div>
          <div class="mc-panel p-6" data-plane="4">
            <h2 class="sd-h3">Lithium & FerriteCore</h2>
            <p class="sd-copy mt-3" style="font-size:0.9rem">
              Lithium streamlines block physics and entity AI ticks while FerriteCore compacts internal blockstate structures so 4–8 GB systems swap less.
            </p>
          </div>
          <div class="mc-panel p-6" data-plane="4">
            <h2 class="sd-h3">Safe-GPU Mode (Intel iGPUs)</h2>
            <p class="sd-copy mt-3" style="font-size:0.9rem">
              In SculkDock v${RELEASE.version}, older Intel HD / WDDM drivers that fail Chromium hardware acceleration drop cleanly into software-rendered <code class="sd-mono">--safe-gpu</code> mode.
            </p>
          </div>
        </div>

        <div class="mc-panel p-6 mt-8" data-plane="2">
          <h2 class="sd-h3">Recommended Starting Envelope by RAM</h2>
          <div class="sd-table-wrap mt-4">
            <table class="sd-table">
              <thead>
                <tr><th>System RAM</th><th>Suggested Heap (-Xmx)</th><th>Recommended Stack</th><th>Shaders Note</th></tr>
              </thead>
              <tbody>
                <tr><td>4 GB Total</td><td class="sd-mono" style="color:#55ff55">2 GB (-Xmx2G)</td><td>Sodium + Lithium + FerriteCore + Entity Culling</td><td>Keep shaders off to avoid OS paging spikes</td></tr>
                <tr><td>8 GB Total</td><td class="sd-mono" style="color:#55ff55">3.5 – 4 GB</td><td>Pure FPS Stack + ImmediatelyFast + Mod Menu</td><td>Lightweight packs only at lowered shadow distance</td></tr>
                <tr><td>16 GB+ Total</td><td class="sd-mono" style="color:#56f2e2">6 – 8 GB</td><td>Iris Shaders + Sodium + Lithium + FerriteCore</td><td>Complementary / BSL supported on discrete GPU</td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="mt-6 flex flex-wrap gap-3">
          <a href="/download" class="mc-btn-green mc-btn--lg">${ICONS.download} <span>Download v${RELEASE.version}</span></a>
          <a href="/modpacks" class="mc-btn-sculk mc-btn--lg">Open Modpacks Advisor</a>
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
    <section class="sd-scene sd-scene--hero sd-spatial-bay" aria-labelledby="tl-title">
      <div class="sd-shell" data-plane="3">
        <span class="mc-badge mc-badge--cyan">${ICONS.chest}<span>Multi-Launcher Compatibility</span></span>
        <h1 id="tl-title" class="sd-display mt-4">MOD TLAUNCHER & TL LEGACY<br>WITHOUT FOLDER GUESSWORK.</h1>
        <p class="sd-lead mt-4">
          SculkDock auto-discovers existing <code class="sd-mono">.tlauncher/legacy/Minecraft</code> and <code class="sd-mono">.minecraft</code> stores, reuses downloaded vanilla assets, aligns Eclipse Temurin Java runtimes, and cuts down common Exit Code 1 conflicts.
        </p>

        <div class="sd-grid-2 mt-8">
          <div class="mc-panel p-6" data-plane="4">
            <h2 class="sd-h3">1. Auto-Discovery & Asset Reuse</h2>
            <p class="sd-copy mt-3" style="font-size:0.92rem">
              Instead of duplicating gigabytes of vanilla <code class="sd-mono">assets/</code> and <code class="sd-mono">libraries/</code>, SculkDock reuses existing TL Legacy stores and provides one-click <strong style="color:#ffffff">Open Legacy</strong> or integrated Play Bar launch options.
            </p>
          </div>
          <div class="mc-panel p-6" data-plane="4">
            <h2 class="sd-h3">2. Catching Installation Faults Early</h2>
            <p class="sd-copy mt-3" style="font-size:0.92rem">
              No manager can prevent every third-party mod defect, but recursive dependency matching, SHA-512 hash checking, Java 8/17/21 isolation, and duplicate JAR detection eliminate most manual installation crashes before boot.
            </p>
          </div>
        </div>

        <div class="mt-8 flex flex-wrap gap-3">
          <a href="/download" class="mc-btn-green mc-btn--lg">${ICONS.download} <span>Download v${RELEASE.version}</span></a>
          <a href="/tutorial" class="mc-btn mc-btn--lg">7-Step Setup Walkthrough</a>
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
