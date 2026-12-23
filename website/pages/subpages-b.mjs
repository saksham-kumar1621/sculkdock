import { ICONS, RELEASE, renderPage } from '../layout.mjs';

export function buildSkinsHtml() {
  const studioIcons = {
    rotate: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><polyline points="21 3 21 8 16 8"/></svg>',
    zoomIn: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>',
    zoomOut: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/></svg>',
    expand: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>',
    upload: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
  };

  const bodyHtml = `
    <!-- PAGE HEADER -->
    <section class="sd-scene sd-skin-hero" aria-labelledby="skin-title">
      <div class="sd-shell sd-shell--studio">
        <div class="sd-skin-head-row">
          <div>
            <h1 id="skin-title" class="sd-display" style="font-size:var(--type-page)">Skin Studio</h1>
            <p class="sd-lead mt-1">Preview, customize and export your Minecraft skin.</p>
          </div>
          <span class="sd-meta-inline"><i class="sd-status-dot sd-status-dot--accent" aria-hidden="true"></i>Browser 3D Showroom &middot; Zero passwords</span>
        </div>
      </div>
    </section>

    <!-- 3-COLUMN STUDIO WORKSPACE (19.1% / 61.8% / 19.1%) -->
    <section class="sd-scene sd-studio-section" aria-label="3D Minecraft Skin Studio">
      <div class="sd-shell sd-shell--studio">
        <div class="sd-studio-shell" id="sdStudioShell">
          <div class="sd-studio-grid">

            <!-- LEFT PANEL — SKIN LIBRARY -->
            <aside class="sd-studio-pane" aria-label="Skin Library and Upload">
              <details class="sd-pane-drawer" open data-skin-drawer>
                <summary><span>01 · Skin Library</span>${ICONS.chevron}</summary>
                <div class="sd-pane-drawer-body">
                  <!-- Java Username Lookup -->
                  <div class="sd-ctrl-group">
                    <label for="sdSkinUserInput" class="sd-ctrl-label">Minecraft Java Username</label>
                    <div class="flex gap-2">
                      <input id="sdSkinUserInput" type="text" placeholder="Java username" class="sd-input" style="min-height:38px;padding:6px 10px;font-size:0.86rem">
                      <button type="button" id="sdSkinSearchBtn" class="sd-btn sd-btn--primary sd-btn--sm" style="flex-shrink:0">Lookup</button>
                    </div>
                  </div>

                  <!-- Drag & Drop / Local PNG Upload -->
                  <div class="sd-ctrl-group">
                    <span class="sd-ctrl-label">Local PNG Texture</span>
                    <label id="sdSkinDropZone" class="sd-skin-dropzone">
                      <span style="color:var(--accent-primary)">${studioIcons.upload}</span>
                      <span style="font-size:0.84rem;font-weight:500;color:var(--text-primary)">Drop 64&times;64 PNG here</span>
                      <span class="sd-mono" style="font-size:0.78rem;color:var(--text-muted)">or click to browse local .png</span>
                      <input id="sdSkinFileInput" type="file" accept="image/png" hidden>
                    </label>
                  </div>

                  <!-- Preset Skins with Visual Thumbnails -->
                  <div class="sd-ctrl-group">
                    <span class="sd-ctrl-label">Studio Presets</span>
                    <div class="sd-preset-grid" id="sdSkinPresets">
                      <button type="button" class="sd-preset-btn is-active" data-skin-preset="sculk-knight" aria-pressed="true">
                        <img class="sd-preset-thumb" data-preset-thumb="sculk-knight" src="./logo.svg" alt="" width="28" height="28">
                        <span style="white-space:nowrap;font-size:0.84rem;font-weight:500">Sculk Knight</span>
                      </button>
                      <button type="button" class="sd-preset-btn" data-skin-preset="emerald-nomad" aria-pressed="false">
                        <img class="sd-preset-thumb" data-preset-thumb="emerald-nomad" src="./logo.svg" alt="" width="28" height="28">
                        <span style="white-space:nowrap;font-size:0.84rem;font-weight:500">Emerald Nomad</span>
                      </button>
                      <button type="button" class="sd-preset-btn" data-skin-preset="classic-steve" aria-pressed="false">
                        <img class="sd-preset-thumb" data-preset-thumb="classic-steve" src="./logo.svg" alt="" width="28" height="28">
                        <span style="white-space:nowrap;font-size:0.84rem;font-weight:500">Classic Steve</span>
                      </button>
                      <button type="button" class="sd-preset-btn" data-skin-preset="alex-slim" aria-pressed="false">
                        <img class="sd-preset-thumb" data-preset-thumb="alex-slim" src="./logo.svg" alt="" width="28" height="28">
                        <span style="white-space:nowrap;font-size:0.84rem;font-weight:500">Alex Slim</span>
                      </button>
                    </div>
                  </div>

                  <!-- Active Skin Telemetry -->
                  <div class="sd-skin-info-card">
                    <span class="sd-kicker">Active Texture</span>
                    <strong id="sdActiveSkinName" style="color:var(--text-primary);font-size:0.9rem">Sculk Knight (Built-in)</strong>
                    <span id="sdSkinStatus" style="font-size:0.8125rem;color:var(--accent-primary)">Ready &mdash; 64&times;64 PNG validated</span>
                  </div>
                </div>
              </details>
            </aside>

            <!-- CENTER PANEL — 3D VIRTUAL SHOWROOM (55-65% WIDTH) -->
            <div class="sd-studio-center" id="sdStudioViewportWrap">
              <img
                src="./assets/art/sculk-cavern-hero-sm.webp"
                alt=""
                aria-hidden="true"
                class="sd-studio-bg-img"
                width="760"
                height="428"
              >
              <div id="sdSkinStudioStage" class="sd-studio-viewport" role="region" aria-label="Interactive 3D Skin Viewport">
                <div class="sd-mono" style="font-size:0.84rem;color:var(--text-muted)">Initializing 3D Skin Studio...</div>
              </div>

              <div class="sd-studio-viewport-hud" aria-label="3D Viewport Camera Controls">
                <div class="sd-hud-group">
                  <button type="button" class="sd-filter-chip" id="sdCamFrontBtn">Front</button>
                  <button type="button" class="sd-filter-chip" id="sdCamBackBtn">Back</button>
                  <button type="button" class="sd-filter-chip" id="sdCamAutoBtn" aria-pressed="false" data-tooltip="Toggle auto-rotation">${studioIcons.rotate}<span>Auto-Rotate</span></button>
                  <button type="button" class="sd-filter-chip is-active" id="sdStageGridBtn" aria-pressed="true" data-tooltip="Toggle floor grid">Grid</button>
                </div>
                <div class="sd-hud-group">
                  <button type="button" class="sd-icon-btn" id="sdZoomOutBtn" aria-label="Zoom out" data-tooltip="Zoom out">${studioIcons.zoomOut}</button>
                  <button type="button" class="sd-icon-btn" id="sdZoomInBtn" aria-label="Zoom in" data-tooltip="Zoom in">${studioIcons.zoomIn}</button>
                  <button type="button" class="sd-icon-btn" id="sdCamResetBtn" aria-label="Reset camera" data-tooltip="Reset camera">${studioIcons.rotate}</button>
                  <button type="button" class="sd-icon-btn" id="sdStageFullscreenBtn" aria-label="Toggle fullscreen preview" data-tooltip="Fullscreen">${studioIcons.expand}</button>
                </div>
              </div>
            </div>

            <!-- RIGHT PANEL — CUSTOMIZATION & EXPORT -->
            <aside class="sd-studio-pane" aria-label="Model, Animation, and Export Controls">
              <details class="sd-pane-drawer" open data-skin-drawer>
                <summary><span>02 · Customize &amp; Export</span>${ICONS.chevron}</summary>
                <div class="sd-pane-drawer-body" id="sdSkinStudioControls">
                  <!-- Model -->
                  <div class="sd-ctrl-group">
                    <span class="sd-ctrl-label">Arm Geometry Model</span>
                    <div class="sd-sel-group sd-seg-group--2" id="sdSkinModelGroup" role="group" aria-label="Skin arm model" style="width:100%">
                      <span class="sd-sel-thumb" aria-hidden="true"></span>
                      <button type="button" class="sd-sel-btn is-active" data-skin-model="default" aria-pressed="true">Classic 4px</button>
                      <button type="button" class="sd-sel-btn" data-skin-model="slim" aria-pressed="false">Slim 3px</button>
                    </div>
                  </div>

                  <!-- Animation -->
                  <div class="sd-ctrl-group">
                    <span class="sd-ctrl-label">Character Animation</span>
                    <div class="sd-sel-group sd-seg-group--3" id="sdSkinPoseGroup" role="group" aria-label="Character animation" style="width:100%">
                      <span class="sd-sel-thumb" aria-hidden="true"></span>
                      <button type="button" class="sd-sel-btn is-active" data-skin-pose="idle" aria-pressed="true">Idle</button>
                      <button type="button" class="sd-sel-btn" data-skin-pose="walk" aria-pressed="false">Walk</button>
                      <button type="button" class="sd-sel-btn" data-skin-pose="run" aria-pressed="false">Run</button>
                    </div>
                  </div>

                  <!-- Rendering Options -->
                  <div class="sd-ctrl-group">
                    <span class="sd-ctrl-label">Studio Layers &amp; Lighting</span>
                    <div style="display:grid;gap:6px" role="group" aria-label="Studio rendering options">
                      <button type="button" class="sd-switch-item is-active" id="sdOuterLayerBtn" role="switch" aria-checked="true" aria-pressed="true">
                        <span>Outer Layer</span>
                        <span class="sd-switch-track" aria-hidden="true"><span class="sd-switch-knob"></span></span>
                      </button>
                      <button type="button" class="sd-switch-item is-active" id="sdRimLightBtn" role="switch" aria-checked="true" aria-pressed="true">
                        <span>Cyan Rim Light</span>
                        <span class="sd-switch-track" aria-hidden="true"><span class="sd-switch-knob"></span></span>
                      </button>
                    </div>
                  </div>

                  <!-- Export & Desktop App Action -->
                  <div class="sd-ctrl-group" style="padding-top:6px;border-top:1px solid var(--border)">
                    <span class="sd-ctrl-label">Export &amp; Offline Apply</span>
                    <a id="sdSkinDownloadLink" href="#" download="sculkdock-skin.png" class="sd-btn sd-btn--primary" style="width:100%">
                      ${ICONS.download}
                      <span>Download PNG</span>
                    </a>
                    <a href="/download" class="sd-text-btn" style="justify-content:center">Apply Offline in App ${ICONS.arrow}</a>
                  </div>

                  <div class="sd-skin-handoff-note">
                    <strong style="color:var(--accent-primary)">Browser vs Desktop App</strong>
                    <span>This web studio previews in 3D and exports clean PNG sheets. The Windows desktop app writes <code class="sd-mono">SculkDock-Active-Skin.zip</code> cleanly into your Resource Packs with zero passwords.</span>
                  </div>
                </div>
              </details>
            </aside>
          </div>

          <!-- BOTTOM TOOLBAR -->
          <div class="sd-studio-bottombar">
            <div class="sd-bottom-meta">
              <span>Model: <strong id="sdBottomModel" style="color:var(--text-primary)">Classic 4px</strong></span>
              <span>Pose: <strong id="sdBottomPose" style="color:var(--text-primary)">Idle</strong></span>
              <span>Sheet: <strong id="sdBottomDims" class="tabular-nums" style="color:var(--accent-primary)">64&times;64 px</strong></span>
            </div>
            <span style="color:var(--text-muted)">Drag canvas to orbit · Scroll to zoom · Double-click to reset</span>
          </div>
        </div>
      </div>
    </section>

    <!-- COMPACT FAQ SECTION -->
    <section class="sd-scene" style="padding-top:var(--space-6);padding-bottom:var(--space-7)" aria-labelledby="skin-faq-title" data-reveal>
      <div class="sd-shell" style="max-width:1040px" data-plane="3">
        <h2 id="skin-faq-title" class="sd-h2">Frequently Asked Questions</h2>
        <div class="mt-5">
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
    title: 'SculkDock Skin Studio — 3D Minecraft Skin Viewer & Export',
    description: 'Preview any Minecraft Java skin in interactive 3D, lookup usernames, upload local PNGs, toggle Classic 4px or Slim 3px arms, and export clean skin files.',
    canonicalPath: '/minecraft-skin-library',
    includePagesScript: true,
    bodyHtml,
  });
}

function calcReadMinutes(text) {
  const words = text.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).filter(Boolean).length;
  return `${Math.max(1, Math.ceil(words / 160))} min read`;
}

function renderDocArticle({
  title,
  metaTitle,
  description,
  canonicalPath,
  category,
  lead,
  sections,
  screenshot,
  related,
  prevLink,
  nextLink,
}) {
  const bodyWords = `${title} ${lead} ${sections.map((s) => `${s.heading} ${s.html}`).join(' ')}`;
  const readTime = calcReadMinutes(bodyWords);

  const tocHtml = sections
    .map((s) => `<a href="#${s.id}" data-toc-link="${s.id}">${s.heading}</a>`)
    .join('');

  const sectionsHtml = sections
    .map(
      (s) => `
      <section id="${s.id}" class="sd-doc-section">
        <h2 class="sd-doc-h2">
          <span>${s.heading}</span>
          <a href="#${s.id}" class="sd-anchor-link" aria-label="Link to ${s.heading}">#</a>
        </h2>
        ${s.html}
      </section>`
    )
    .join('');

  const shotHtml = screenshot
    ? `
      <details class="sd-doc-shot">
        <summary>
          <span>${screenshot.label}</span>
          <span class="sd-meta-inline" style="color:var(--accent-primary);font-size:0.82rem">Expand Screenshot</span>
        </summary>
        <div class="sd-app-frame mt-3">
          <img src="${screenshot.src}" alt="${screenshot.alt}" width="1280" height="800" decoding="async">
        </div>
      </details>`
    : '';

  const relatedHtml = related?.length
    ? `
      <div class="sd-doc-callout" style="border-left-color:var(--accent-secondary)">
        <span class="sd-mono" style="font-size:0.78rem;color:var(--text-muted)">Related Documentation</span>
        <div class="flex flex-wrap gap-3 mt-1">
          ${related.map((r) => `<a href="${r.href}" class="sd-mono" style="font-size:0.86rem;color:var(--accent-primary)">${r.label} &rarr;</a>`).join('')}
        </div>
      </div>`
    : '';

  const coverBannerHtml = screenshot?.cover
    ? `
      <div class="sd-doc-cover-wrap mt-6">
        <img src="${screenshot.cover}" alt="${title} editorial illustration" width="1100" height="619" class="sd-doc-cover-img">
      </div>`
    : '';

  const bodyHtml = `
    <section class="sd-scene sd-doc-header" aria-labelledby="doc-title">
      <div class="sd-shell sd-shell--wide">
        <nav class="sd-breadcrumbs" aria-label="Breadcrumb">
          <a href="/">Home</a>
          <span aria-hidden="true">/</span>
          <a href="/guides">Guides</a>
          <span aria-hidden="true">/</span>
          <span style="color:var(--text-primary)">${category}</span>
        </nav>

        <div class="sd-meta-strip mt-4">
          <span class="sd-meta-inline" style="color:var(--accent-primary)"><i class="sd-status-dot sd-status-dot--accent" aria-hidden="true"></i>${category}</span>
          <span aria-hidden="true">&middot;</span>
          <span>${readTime}</span>
        </div>

        <h1 id="doc-title" class="sd-display mt-3" style="max-width:22ch">${title}</h1>
        <p class="sd-lead mt-3" style="max-width:68ch">${lead}</p>
        ${coverBannerHtml}
      </div>
    </section>

    <section class="sd-scene" style="padding-top:var(--space-2);padding-bottom:var(--space-8)">
      <div class="sd-shell sd-shell--wide sd-doc-layout">
        <article class="sd-doc-prose" data-doc-article>
          ${sectionsHtml}
          ${shotHtml}
          ${relatedHtml}

          <nav class="sd-doc-pager" aria-label="Article navigation">
            <a href="${prevLink.href}" class="sd-doc-pager-link">
              <span class="sd-mono" style="font-size:0.78rem;color:var(--text-muted)">&larr; Previous</span>
              <strong style="color:var(--text-primary)">${prevLink.label}</strong>
            </a>
            <a href="${nextLink.href}" class="sd-doc-pager-link" style="text-align:right">
              <span class="sd-mono" style="font-size:0.78rem;color:var(--accent-primary)">Next &rarr;</span>
              <strong style="color:var(--text-primary)">${nextLink.label}</strong>
            </a>
          </nav>
        </article>

        <aside class="sd-doc-toc" aria-label="On this page">
          <span class="sd-mono" style="font-size:0.78rem;color:var(--accent-primary)">On this page</span>
          ${tocHtml}
          <div style="padding-top:10px;border-top:1px solid var(--border);display:grid;gap:6px">
            <a href="/download" class="sd-btn sd-btn--primary sd-btn--sm" style="border-left:none;padding:0 14px;color:#061411">Download v${RELEASE.version}</a>
            <a href="/guides" class="sd-text-btn sd-text-btn--muted" style="border-left:none;padding:4px 0;min-height:36px">&larr; All Guides</a>
          </div>
        </aside>
      </div>
    </section>
  `;

  return renderPage({
    pageKey: 'guides',
    title: metaTitle,
    description,
    canonicalPath,
    includePagesScript: true,
    bodyHtml,
  });
}

const FPS_SECTIONS = [
  {
    id: 'sodium-pipeline',
    heading: 'Sodium & Render Pipeline Mechanics',
    html: `
      <p class="sd-copy">Real frame rate depends on your CPU single-thread throughput, GPU driver efficiency, simulation distance, and shader pass cost. Open-source Fabric optimization mods change specific bottlenecks rather than promising synthetic jumps.</p>
      <div class="sd-doc-callout">
        <strong style="color:var(--text-primary)">Sodium (Chunk Vertex Buffering)</strong>
        <span style="font-size:0.9rem;color:var(--text-secondary)">Replaces legacy immediate-mode chunk rendering with modern vertex buffering and frustum culling to sharply cut CPU draw-call overhead.</span>
      </div>
      <div class="sd-doc-callout" style="border-left-color:var(--accent-secondary)">
        <strong style="color:var(--text-primary)">Lithium &amp; FerriteCore</strong>
        <span style="font-size:0.9rem;color:var(--text-secondary)">Lithium streamlines block physics and entity AI ticks while FerriteCore compacts internal blockstate structures so 4–8 GB Windows machines swap less.</span>
      </div>
    `,
  },
  {
    id: 'ram-envelope',
    heading: 'Recommended Starting Envelope by RAM',
    html: `
      <p class="sd-copy">Never allocate every gigabyte of physical RAM to Java. Leave headroom for Windows and GPU drivers using these tested starting targets:</p>
      <div class="sd-table-wrap">
        <table class="sd-table">
          <thead>
            <tr><th>System RAM</th><th>Suggested Heap (-Xmx)</th><th>Recommended Stack</th><th>Shaders Note</th></tr>
          </thead>
          <tbody>
            <tr><td>4 GB Total</td><td class="sd-mono" style="color:var(--accent-primary)">2 GB (-Xmx2G)</td><td>Sodium + Lithium + FerriteCore + Entity Culling</td><td>Keep shaders off to avoid OS paging spikes</td></tr>
            <tr><td>8 GB Total</td><td class="sd-mono" style="color:var(--accent-primary)">3.5 – 4 GB</td><td>Pure FPS Stack + ImmediatelyFast + Mod Menu</td><td>Lightweight packs only at lowered shadow distance</td></tr>
            <tr><td>16 GB+ Total</td><td class="sd-mono" style="color:var(--accent-primary)">6 – 8 GB</td><td>Iris Shaders + Sodium + Lithium + FerriteCore</td><td>Complementary / BSL supported on discrete GPU</td></tr>
          </tbody>
        </table>
      </div>
      <div class="sd-doc-codeblock">
        <div class="sd-doc-codeblock-head">
          <span>Safe JVM Arguments (4 GB Laptop Example)</span>
          <button type="button" class="sd-btn sd-btn--ghost sd-btn--sm" data-copy-text="-Xmx2G -Xms1G -XX:+UseG1GC" data-copied-label="Copied" style="min-height:26px;padding:2px 8px">Copy</button>
        </div>
        <pre>-Xmx2G -Xms1G -XX:+UseG1GC</pre>
      </div>
    `,
  },
  {
    id: 'safe-gpu',
    heading: 'Safe-GPU Legacy Intel iGPU Fallback',
    html: `
      <p class="sd-copy">On older Intel HD WDDM 1.x / 2.x laptop graphics adapters, Electron Chromium windows can freeze or display blank frames under broken GPU acceleration drivers.</p>
      <div class="sd-doc-codeblock">
        <div class="sd-doc-codeblock-head">
          <span>SculkDock Safe-GPU Recovery Flag</span>
          <button type="button" class="sd-btn sd-btn--ghost sd-btn--sm" data-copy-text="SculkDock.exe --safe-gpu" data-copied-label="Copied" style="min-height:26px;padding:2px 8px">Copy</button>
        </div>
        <pre>SculkDock.exe --safe-gpu</pre>
      </div>
      <p class="sd-copy">SculkDock v${RELEASE.version} detects stalled hardware acceleration automatically and switches to SwiftShader <code class="sd-mono">--safe-gpu</code> fallback rendering without deleting mods or asking you to edit JSON configs by hand.</p>
    `,
  },
];

const TL_SECTIONS = [
  {
    id: 'auto-discovery',
    heading: 'Auto-Discovery & Asset Reuse',
    html: `
      <p class="sd-copy">Instead of duplicating gigabytes of vanilla <code class="sd-mono">assets/</code> and <code class="sd-mono">libraries/</code>, SculkDock automatically scans common installation roots and binds your active loader cleanly.</p>
      <div class="sd-doc-codeblock">
        <div class="sd-doc-codeblock-head">
          <span>Default Legacy Launcher Mods Directory</span>
          <button type="button" class="sd-btn sd-btn--ghost sd-btn--sm" data-copy-text="%APPDATA%\\.tlauncher\\legacy\\Minecraft\\mods" data-copied-label="Copied" style="min-height:26px;padding:2px 8px">Copy</button>
        </div>
        <pre>%APPDATA%\\.tlauncher\\legacy\\Minecraft\\mods</pre>
      </div>
      <p class="sd-copy">You can also bind custom portable game folders on <code class="sd-mono">D:/</code> or <code class="sd-mono">E:/</code> drives and launch via either the one-click <strong style="color:var(--text-primary)">Open Legacy</strong> shortcut or the integrated desktop Play Bar.</p>
    `,
  },
  {
    id: 'early-faults',
    heading: 'Eliminating Exit Code 1 Conflicts Early',
    html: `
      <p class="sd-copy">Manual folder drag-and-drop frequently breaks when <code class="sd-mono">fabric-api</code> is missing or two versions of <code class="sd-mono">sodium</code> sit side-by-side.</p>
      <div class="sd-doc-callout">
        <strong style="color:var(--text-primary)">Recursive Graph + SHA-512 + Portable Temurin JRE</strong>
        <span style="font-size:0.9rem;color:var(--text-secondary)">SculkDock resolves Modrinth v2 dependencies recursively, checks SHA-512 digests prior to staging files, and provisions isolated Eclipse Temurin Java 8, 17, or 21 inside AppData so Java version mismatches stop causing boot crashes.</span>
      </div>
    `,
  },
];

export function buildGuidesHtml() {
  const fpsTime = calcReadMinutes(FPS_SECTIONS.map((s) => `${s.heading} ${s.html}`).join(' '));
  const tlTime = calcReadMinutes(TL_SECTIONS.map((s) => `${s.heading} ${s.html}`).join(' '));

  const topicIcons = {
    all: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>',
    perf: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>',
    launcher: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>',
    walk: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>',
    search: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
  };

  // Original Deep Dark Voxel Editorial Covers
  const artPerf = `<img src="./assets/art/guide-fps.webp" alt="Isometric voxel kinetic optimization engine core artwork" width="1100" height="619" loading="eager">`;
  const artLaunchers = `<img src="./assets/art/guide-launchers.webp" alt="Isometric deepslate voxel vault storing organized launcher library modules" width="1100" height="619" loading="lazy">`;
  const artWalk = `<img src="./assets/art/guide-walkthrough.webp" alt="Isometric Deep Dark voxel staircase waypoints ascending toward the portal dock" width="1100" height="619" loading="lazy">`;

  const bodyHtml = `
    <!-- SECTION 1 — SEARCH HERO -->
    <section class="sd-scene sd-guides-hero" aria-labelledby="guides-title">
      <div class="sd-guides-voxel-bg" aria-hidden="true">
        <svg viewBox="0 0 640 240" width="640" height="240" fill="none">
          <path d="M60 120 H580 M180 30 V210 M460 30 V210" stroke="rgba(54,241,208,0.16)" stroke-dasharray="4 4"/>
          <polygon points="320,24 372,54 372,114 320,144 268,114 268,54" stroke="rgba(54,241,208,0.22)" stroke-width="1.2"/>
        </svg>
      </div>
      <div class="sd-shell sd-guides-hero-inner">
        <h1 id="guides-title" class="sd-display" style="font-size:clamp(2.2rem,1.4rem + 2.8vw,3.75rem)">How can we help?</h1>
        <p class="sd-lead mt-3" style="margin-inline:auto">
          Find setup instructions, performance tips and troubleshooting guides.
        </p>

        <div class="sd-guides-search-box">
          <span class="sd-guides-search-icon">${topicIcons.search}</span>
          <input
            id="sdGuidesSearchInput"
            type="search"
            class="sd-input"
            placeholder="Search Sodium, Safe-GPU, TLauncher, Exit Code 1..."
            aria-label="Search SculkDock guides and quick help"
          >
          <div class="sd-guides-search-meta">
            <button type="button" id="sdGuidesSearchClear" class="sd-guides-clear" hidden>Clear</button>
            <kbd class="sd-kbd" title="Press / to focus search">/</kbd>
          </div>
        </div>
        <div id="sdGuidesSearchStatus" class="sd-mono mt-3" style="font-size:0.78rem;color:var(--text-secondary)" aria-live="polite">
          Showing all 3 documentation guides &amp; 6 direct topics
        </div>
      </div>
    </section>

    <!-- SECTION 2 & 3 — TOPIC NAV + FEATURED DOCUMENTATION -->
    <section class="sd-scene" style="padding-top:var(--space-5);padding-bottom:var(--space-6)" aria-label="Documentation Categories and Guides">
      <div class="sd-shell sd-shell--wide">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="sd-underline-tabs" id="sdGuidesFilter" role="tablist" aria-label="Filter guides by topic">
            <span class="sd-underline-indicator" aria-hidden="true"></span>
            <button type="button" class="sd-underline-tab is-active" data-topic="all" role="tab" aria-selected="true">${topicIcons.all}<span>All Guides</span></button>
            <button type="button" class="sd-underline-tab" data-topic="performance" role="tab" aria-selected="false">${topicIcons.perf}<span>Performance</span></button>
            <button type="button" class="sd-underline-tab" data-topic="launchers" role="tab" aria-selected="false">${topicIcons.launcher}<span>Launchers</span></button>
            <button type="button" class="sd-underline-tab" data-topic="walkthrough" role="tab" aria-selected="false">${topicIcons.walk}<span>Walkthrough</span></button>
          </div>
        </div>

        <div class="sd-guides-grid" id="sdGuidesGrid">
          <!-- Primary Featured Guide -->
          <article
            class="sd-guide-card sd-guide-card--featured"
            data-guide-topic="performance"
            data-guide-search="fps optimization sodium lithium ferritecore entity culling safe-gpu intel igpu ram heap laptop performance"
          >
            <div class="sd-guide-visual">${artPerf}</div>
            <div class="sd-guide-body">
              <div class="sd-guide-meta-row">
                <span class="sd-meta-inline" style="color:var(--accent-primary)"><i class="sd-status-dot sd-status-dot--accent" aria-hidden="true"></i>Performance</span>
                <span style="font-size:0.8125rem;color:var(--text-muted)">${fpsTime}</span>
              </div>
              <h2 class="sd-h2">FPS Optimization for Low-End PCs</h2>
              <p class="sd-copy">
                Understand what Sodium vertex buffering, Lithium tick tuning, FerriteCore memory compaction, and SculkDock's Safe-GPU fallback actually change on 4–16 GB Windows systems.
              </p>
              <div>
                <a href="/fps-booster-minecraft" class="sd-text-btn">Read FPS Guide ${ICONS.arrow}</a>
              </div>
            </div>
          </article>

          <!-- Guide 2 -->
          <article
            class="sd-guide-card"
            data-guide-topic="launchers"
            data-guide-search="tlauncher tl legacy mod setup folder detection auto discovery fabric api java 21 temurin exit code 1 launcher"
          >
            <div class="sd-guide-visual">${artLaunchers}</div>
            <div class="sd-guide-body">
              <div class="sd-guide-meta-row">
                <span class="sd-meta-inline" style="color:#9BB4FF"><i class="sd-status-dot sd-status-dot--cobalt" aria-hidden="true"></i>Launchers</span>
                <span style="font-size:0.8125rem;color:var(--text-muted)">${tlTime}</span>
              </div>
              <h2 class="sd-h3">TLauncher &amp; TL Legacy Mod Setup</h2>
              <p class="sd-copy" style="font-size:0.92rem">
                Auto-detect game directories, reuse downloaded vanilla libraries, isolate Java 8/17/21 runtimes, and cut Exit Code 1 traps.
              </p>
              <div>
                <a href="/tlauncher-mod-installer" class="sd-text-btn">Read Launcher Guide ${ICONS.arrow}</a>
              </div>
            </div>
          </article>

          <!-- Guide 3 -->
          <article
            class="sd-guide-card"
            data-guide-topic="walkthrough"
            data-guide-search="walkthrough tutorial 7 steps onboarding setup crash doctor co-op pinggy tunnel skins migration"
          >
            <div class="sd-guide-visual">${artWalk}</div>
            <div class="sd-guide-body">
              <div class="sd-guide-meta-row">
                <span class="sd-meta-inline"><i class="sd-status-dot" aria-hidden="true"></i>Walkthrough</span>
                <span style="font-size:0.8125rem;color:var(--text-muted)">7 guided steps</span>
              </div>
              <h2 class="sd-h3">7-Step Complete App Walkthrough</h2>
              <p class="sd-copy" style="font-size:0.92rem">
                Walk visually from initial folder binding through Crash Doctor diagnostics, Vault snapshots, and Co-Op LAN hosting.
              </p>
              <div>
                <a href="/tutorial" class="sd-text-btn">Explore Tutorial ${ICONS.arrow}</a>
              </div>
            </div>
          </article>

          <div id="sdGuidesEmpty" class="sd-guides-empty" hidden>
            <h3 class="sd-h3">No matching documentation found</h3>
            <p class="sd-copy">Try searching for Sodium, Java, TLauncher, Crash Doctor, or reset filters to view all guides.</p>
            <button type="button" id="sdGuidesResetBtn" class="sd-btn sd-btn--primary sd-btn--sm">Reset Filter &amp; Search</button>
          </div>
        </div>
      </div>
    </section>

    <!-- SECTION 4 — QUICK HELP -->
    <section class="sd-scene" style="padding-top:var(--space-5);padding-bottom:var(--space-6)" aria-labelledby="quickhelp-title">
      <div class="sd-shell sd-shell--wide">
        <h2 id="quickhelp-title" class="sd-h3">Quick Help Topics</h2>
        <div class="sd-quickhelp-grid" id="sdQuickHelpGrid">
          <a href="/fps-booster-minecraft#sodium-pipeline" class="sd-quickhelp-link" data-qh-search="sodium render pipeline fps vertex buffering culling">
            <span>Sodium &amp; Render Pipeline Mechanics</span>
            ${ICONS.arrow}
          </a>
          <a href="/fps-booster-minecraft#ram-envelope" class="sd-quickhelp-link" data-qh-search="ram heap xmx 4gb 8gb 16gb jvm arguments">
            <span>Safe -Xmx RAM Targets (4–16 GB)</span>
            ${ICONS.arrow}
          </a>
          <a href="/fps-booster-minecraft#safe-gpu" class="sd-quickhelp-link" data-qh-search="safe gpu intel hd wddm igpu black screen freeze">
            <span>Safe-GPU Legacy Intel iGPU Mode</span>
            ${ICONS.arrow}
          </a>
          <a href="/tlauncher-mod-installer#auto-discovery" class="sd-quickhelp-link" data-qh-search="tlauncher tl legacy folder mods auto discovery">
            <span>TLauncher &amp; TL Legacy Directory Wiring</span>
            ${ICONS.arrow}
          </a>
          <a href="/tlauncher-mod-installer#early-faults" class="sd-quickhelp-link" data-qh-search="exit code 1 crash doctor fabric api temurin java">
            <span>Stopping Exit Code 1 Conflicts Early</span>
            ${ICONS.arrow}
          </a>
          <a href="/features#sdFeatCrashLab" class="sd-quickhelp-link" data-qh-search="crash doctor sandbox logs latest log duplicate mod">
            <span>Crash Doctor Log Sandbox</span>
            ${ICONS.arrow}
          </a>
        </div>
      </div>
    </section>

    <!-- SECTION 5 — SUPPORT -->
    <section class="sd-scene" style="padding-top:var(--space-5);padding-bottom:var(--space-8)" aria-labelledby="support-title">
      <div class="sd-shell sd-shell--wide">
        <div class="sd-support-card">
          <div style="max-width:560px">
            <h2 id="support-title" class="sd-h2">Still need help?</h2>
            <p class="sd-copy mt-2">
              Open a diagnostic bug report on GitHub with your <code class="sd-mono">latest.log</code>, test faults in Crash Doctor Lab, or verify your Windows installer SHA-256 hash.
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-4">
            <a href="${RELEASE.repoUrl}/issues" target="_blank" rel="noopener noreferrer" class="sd-btn sd-btn--primary">
              ${ICONS.github}
              <span>Report Issue on GitHub</span>
            </a>
            <a href="/features#sdFeatCrashLab" class="sd-btn sd-btn--secondary">Crash Doctor Lab</a>
            <a href="/download" class="sd-text-btn sd-text-btn--muted">Download &amp; Verify SHA-256 ${ICONS.arrow}</a>
          </div>
        </div>
      </div>
    </section>
  `;

  return renderPage({
    pageKey: 'guides',
    title: 'SculkDock Guides & Documentation — Performance, Launchers & Setup',
    description: 'Search SculkDock documentation covering low-end FPS tuning, TLauncher/TL Legacy mod setup, Safe-GPU compatibility, and the 7-step onboarding walkthrough.',
    canonicalPath: '/guides',
    includePagesScript: true,
    bodyHtml,
  });
}

export function buildFpsBoosterHtml() {
  return renderDocArticle({
    title: 'FPS Optimization for Low-End PCs',
    metaTitle: 'Minecraft FPS Optimization Guide — Sodium, Lithium & Low-End PCs | SculkDock',
    description: 'Understand how Sodium, Lithium, FerriteCore, Entity Culling, and Safe-GPU fallback reduce lag stutters on 4GB-16GB Windows PCs cleanly.',
    canonicalPath: '/fps-booster-minecraft',
    category: 'Performance',
    lead: 'Practical, transparent documentation explaining how open-source Fabric performance mods and safe -Xmx heap sizing stabilize frame pacing on 4–16 GB Windows systems.',
    sections: FPS_SECTIONS,
    screenshot: {
      cover: './assets/art/guide-fps.webp',
      src: './assets/screens/modpacks.png',
      alt: 'SculkDock Modpacks & Fit hardware performance tuning interface',
      label: 'Inspect Desktop Hardware Tuning UI',
    },
    related: [
      { href: '/modpacks', label: 'Open Interactive Modpacks Advisor' },
      { href: '/tlauncher-mod-installer', label: 'TLauncher & TL Legacy Setup' },
    ],
    prevLink: { href: '/guides', label: 'Guides Hub' },
    nextLink: { href: '/tlauncher-mod-installer', label: 'TLauncher & TL Legacy Mod Setup' },
  });
}

export function buildTlauncherHtml() {
  return renderDocArticle({
    title: 'TLauncher & TL Legacy Mod Setup',
    metaTitle: 'TLauncher & TL Legacy Mod Installer Guide — Clean Fabric & Forge Setup | SculkDock',
    description: 'Auto-detect TL Legacy, TLauncher, and custom folders in SculkDock to resolve Modrinth dependencies, Java 21 runtimes, and reduce Exit Code 1 conflicts.',
    canonicalPath: '/tlauncher-mod-installer',
    category: 'Launchers',
    lead: 'Auto-discover existing %APPDATA% or portable D:/E: game folders, reuse vanilla assets without disk duplication, and prevent common Exit Code 1 boot errors.',
    sections: TL_SECTIONS,
    screenshot: {
      cover: './assets/art/guide-launchers.webp',
      src: './assets/screens/overview.png',
      alt: 'SculkDock Overview binding TL Legacy installation and dependency pipeline',
      label: 'Inspect Desktop Overview & Dependency Pipeline',
    },
    related: [
      { href: '/tutorial', label: 'Interactive 7-Step Walkthrough' },
      { href: '/features#sdFeatCrashLab', label: 'Crash Doctor Log Sandbox' },
    ],
    prevLink: { href: '/fps-booster-minecraft', label: 'FPS Optimization for Low-End PCs' },
    nextLink: { href: '/tutorial', label: '7-Step Complete App Walkthrough' },
  });
}
