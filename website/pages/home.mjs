import { ICONS, RELEASE, renderPage } from '../layout.mjs';

export function buildHomeHtml() {
  const bodyHtml = `
    <!-- SECTION 1 — HERO: UNDERGROUND DEEP DARK SANCTUARY -->
    <section id="sdHeroSection" class="sd-home-hero" aria-labelledby="hero-title">
      <div id="sdHeroAtmosphere" class="sd-hero-atmosphere" aria-hidden="true">
        <picture class="sd-hero-cavern-picture">
          <source
            srcset="./assets/art/sculk-cavern-hero-sm.webp 760w, ./assets/art/sculk-cavern-hero.webp 1344w"
            sizes="100vw"
            type="image/webp"
          >
          <img
            src="./assets/art/sculk-cavern-hero.webp"
            alt=""
            class="sd-hero-cavern-img"
            width="1344"
            height="756"
            loading="eager"
          >
        </picture>
        <div class="sd-hero-scrim"></div>
        <div class="sd-hero-volumetric"></div>
        <!-- Foreground Deep Dark Voxel Silhouettes for Real Spatial Parallax -->
        <div class="sd-hero-fg-left"></div>
        <div class="sd-hero-fg-right"></div>
      </div>

      <div class="sd-shell sd-shell--wide">
        <div class="sd-hero-center">
          <h1 id="hero-title" class="sd-home-hero-title sd-display">
            Minecraft.<br><span class="sd-accent-sculk">Without the chaos.</span>
          </h1>
          <p class="sd-hero-copy">
            Manage mods, resolve crashes and build your perfect Minecraft setup from one desktop app.
          </p>

          <div class="sd-hero-actions">
            <a href="${RELEASE.downloadUrl}" class="sd-btn sd-btn--primary sd-btn--lg">
              ${ICONS.download}
              <span>Download for Windows</span>
            </a>
            <a href="/features" class="sd-btn sd-btn--secondary sd-btn--lg">
              <span>Explore Features</span>
              ${ICONS.arrow}
            </a>
          </div>

          <div class="sd-hero-meta">
            <span>v${RELEASE.version}</span>
            <span aria-hidden="true">·</span>
            <span>Windows 10/11 x64 (${RELEASE.sizeMB})</span>
            <span aria-hidden="true">·</span>
            <span>Open-Source MIT</span>
            <span aria-hidden="true">·</span>
            <a href="/download">Verify SHA-256 & Checksums</a>
          </div>
        </div>

        <div class="sd-hero-emerge">
          <div id="sdHeroEmergeFrame" class="sd-hero-emerge-frame">
            <div class="sd-frame-bar">
              <span>SculkDock v${RELEASE.version} — Unified Desktop Workspace</span>
              <span class="sd-tech-label sd-tech-label--accent">Windows Desktop</span>
            </div>
            <picture>
              <source
                srcset="./assets/screens/overview-sm.webp 640w, ./assets/screens/overview.webp 1280w"
                sizes="(max-width: 720px) 92vw, 1080px"
                type="image/webp"
              >
              <img
                src="./assets/screens/overview.png"
                alt="SculkDock desktop application overview managing Minecraft instances, dependencies, and Crash Doctor"
                width="1280"
                height="800"
                loading="eager"
                fetchpriority="high"
              >
            </picture>
            <div class="sd-hero-emerge-fade" aria-hidden="true"></div>
          </div>
        </div>
      </div>
    </section>

    <!-- SECTION 2 — PRODUCT REVEAL: INTERACTIVE VERTICAL WORKSPACE TOUR -->
    <section id="sdShowcaseSection" class="sd-home-reveal" aria-labelledby="scene2-title">
      <div class="sd-shell sd-shell--wide">
        <div class="sd-reveal-header">
          <h2 id="scene2-title" class="sd-reveal-title">Seven workspaces.<br>One precision cockpit.</h2>
          <p class="sd-lead sd-reveal-sub">
            Switch views below to inspect real captures across mod discovery, diagnostics, hardware fitting, LAN tunneling, and 3D skins.
          </p>
        </div>

        <div class="sd-tour-layout">
          <!-- LEFT: VERTICAL WORKSPACE NAVIGATION + EXPANDABLE DESCRIPTION + CTA -->
          <aside class="sd-tour-sidebar" aria-label="Workspace selector">
            <div class="sd-tour-nav" id="sdShowcaseTabs" role="tablist" aria-label="SculkDock desktop views">
              <span class="sd-tour-indicator" id="sdShowcaseIndicator" aria-hidden="true"></span>

              <button type="button" class="sd-tour-item is-active" data-view="overview" role="tab" aria-selected="true">
                <span class="sd-tour-row">
                  <svg class="sd-tour-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/></svg>
                  <span class="sd-tour-name">Overview</span>
                </span>
                <span class="sd-tour-desc-wrap">
                  <span class="sd-tour-desc">Auto-binds active launcher instances, exposes JVM heap tuning, Crash Doctor status, and the integrated bottom Play Bar.</span>
                </span>
              </button>

              <button type="button" class="sd-tour-item" data-view="discover" role="tab" aria-selected="false">
                <span class="sd-tour-row">
                  <svg class="sd-tour-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                  <span class="sd-tour-name">Discover</span>
                </span>
                <span class="sd-tour-desc-wrap">
                  <span class="sd-tour-desc">Queries Modrinth v2 directly against your active loader and Minecraft version so incompatible builds stay filtered out.</span>
                </span>
              </button>

              <button type="button" class="sd-tour-item" data-view="crash" role="tab" aria-selected="false">
                <span class="sd-tour-row">
                  <svg class="sd-tour-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>
                  <span class="sd-tour-name">Crash Doctor</span>
                </span>
                <span class="sd-tour-desc-wrap">
                  <span class="sd-tour-desc">Inspects latest.log, catches missing libraries or duplicate engines, and pairs fixes with 1-click Vault Snapshot rollback.</span>
                </span>
              </button>

              <button type="button" class="sd-tour-item" data-view="modpacks" role="tab" aria-selected="false">
                <span class="sd-tour-row">
                  <svg class="sd-tour-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>
                  <span class="sd-tour-name">Modpacks</span>
                </span>
                <span class="sd-tour-desc-wrap">
                  <span class="sd-tour-desc">Reads Windows RAM, CPU threads, and GPU capabilities via WMI to score modpacks before committing gigabytes to disk.</span>
                </span>
              </button>

              <button type="button" class="sd-tour-item" data-view="coop" role="tab" aria-selected="false">
                <span class="sd-tour-row">
                  <svg class="sd-tour-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>
                  <span class="sd-tour-name">Co-Op</span>
                </span>
                <span class="sd-tour-desc-wrap">
                  <span class="sd-tour-desc">Detects active Open to LAN Java ports via tasklist/netstat and opens a public Pinggy TLS:443 or Bore TCP tunnel in one click.</span>
                </span>
              </button>

              <button type="button" class="sd-tour-item" data-view="friends" role="tab" aria-selected="false">
                <span class="sd-tour-row">
                  <svg class="sd-tour-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                  <span class="sd-tour-name">Friends Squad</span>
                </span>
                <span class="sd-tour-desc-wrap">
                  <span class="sd-tour-desc">Zero-account cryptographic friend cards (SD-FR1) synced over Cloudflare Workers Durable Objects for 1-click world joining.</span>
                </span>
              </button>

              <button type="button" class="sd-tour-item" data-view="skins" role="tab" aria-selected="false">
                <span class="sd-tour-row">
                  <svg class="sd-tour-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                  <span class="sd-tour-name">Skins</span>
                </span>
                <span class="sd-tour-desc-wrap">
                  <span class="sd-tour-desc">Real-time 3D turntable, Mojang username search, custom PNG import, and offline Resource Pack injection without touching account tokens.</span>
                </span>
              </button>
            </div>

            <!-- Mobile/Tablet active description strip (keeps horizontal mobile pills crisp single-line) -->
            <p id="sdShowcaseMobileDesc" class="sd-tour-mobile-desc">
              Auto-binds active launcher instances, exposes JVM heap tuning, Crash Doctor status, and the integrated bottom Play Bar.
            </p>

            <div class="sd-tour-cta-wrap">
              <a href="/tutorial" class="sd-btn sd-btn--secondary sd-btn--sm" style="width:100%">7-Step Walkthrough ${ICONS.arrow}</a>
            </div>
          </aside>

          <!-- RIGHT: CLEAN FULL-RESOLUTION SCREENSHOT STAGE -->
          <div id="sdShowcaseStageFrame" class="sd-tour-stage">
            <img
              id="sdShowcaseImg"
              src="./assets/screens/overview.png"
              alt="SculkDock Overview workspace bound to Legacy Launcher MC 26.3 Fabric"
              width="2560"
              height="1600"
              decoding="async"
            >
            <button
              type="button"
              id="sdShowcaseFullscreenBtn"
              class="sd-icon-btn sd-tour-fs-btn"
              aria-label="Inspect workspace screenshot fullscreen"
              title="Inspect fullscreen"
              data-tooltip="Fullscreen preview"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>
            </button>
            <span id="sdShowcaseBar" class="sd-sr-only" aria-live="polite">SculkDock — Overview &amp; Dependency Pipeline</span>
          </div>
        </div>
      </div>

      <!-- Lightbox Fullscreen Dialog (Escape to exit) -->
      <dialog id="sdShowcaseFullscreenDlg" class="sd-dialog sd-tour-fs-dialog" aria-labelledby="sdShowcaseFsTitle">
        <div class="sd-tour-fs-head">
          <div>
            <strong id="sdShowcaseFsTitle" style="color:var(--text-primary)">Overview</strong>
            <span id="sdShowcaseFsCaption" class="sd-mono" style="display:block;font-size:0.78rem;color:var(--text-secondary)"></span>
          </div>
          <button type="button" id="sdShowcaseFsClose" class="sd-icon-btn" aria-label="Close fullscreen inspection (Escape)" data-tooltip="Close (Esc)">${ICONS.close}</button>
        </div>
        <img id="sdShowcaseFsImg" src="./assets/screens/overview.png" alt="Fullscreen workspace preview" width="2560" height="1600">
      </dialog>
    </section>

    <!-- SECTION 3 — MOD MANAGEMENT: DEPENDENCY VISUALIZATION -->
    <section id="sdDepSection" class="sd-scene sd-spatial-bay" aria-labelledby="scene3-title">
      <div class="sd-shell sd-shell--wide sd-grid-golden">
        <div>
          <h2 id="scene3-title" class="sd-h2">Pick a mod.<br>We'll handle the rest.</h2>
          <p class="sd-lead mt-4">
            SculkDock walks Modrinth v2 transitive dependencies recursively, checks loader and Minecraft version parity, and verifies SHA-512 hashes before touching your <code class="sd-mono">mods/</code> folder.
          </p>
          <p class="mt-3" style="font-size:0.875rem;color:var(--text-muted)">
            Interactive web simulation of the desktop Modrinth dependency resolver.
          </p>

          <div class="sd-underline-tabs mt-5" id="sdDepSelect" role="tablist" aria-label="Select mod to inspect dependency graph">
            <span class="sd-underline-indicator" aria-hidden="true"></span>
            <button type="button" class="sd-underline-tab is-active" data-dep-mod="iris" role="tab" aria-selected="true"><span>Iris Shaders</span></button>
            <button type="button" class="sd-underline-tab" data-dep-mod="sodium" role="tab" aria-selected="false"><span>Sodium</span></button>
            <button type="button" class="sd-underline-tab" data-dep-mod="create" role="tab" aria-selected="false"><span>Create</span></button>
            <button type="button" class="sd-underline-tab" data-dep-mod="voice" role="tab" aria-selected="false"><span>Voice Chat</span></button>
          </div>
        </div>

        <div class="sd-dep-stage" data-plane="4">
          <div class="sd-dep-svg-wrap">
            <svg viewBox="0 0 640 248" class="sd-graph-canvas" role="img" aria-label="Isometric voxel mod dependency resolution pipeline">
              <defs>
                <linearGradient id="sdIsoCyanTop" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stop-color="#36F1D0" stop-opacity="0.34" />
                  <stop offset="100%" stop-color="#153238" stop-opacity="0.95" />
                </linearGradient>
                <linearGradient id="sdIsoSlateTop" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stop-color="#233042" />
                  <stop offset="100%" stop-color="#161E29" />
                </linearGradient>
              </defs>

              <!-- Glowing Voxel Conduit Channels -->
              <path d="M 196 124 C 248 124, 270 46, 330 46" class="sd-graph-edge is-active" />
              <path d="M 196 124 L 330 124" class="sd-graph-edge is-active" />
              <path d="M 196 124 C 248 124, 270 202, 330 202" class="sd-graph-edge is-active" />

              <!-- Root Isometric Voxel Cube + Label -->
              <g class="sd-graph-node-box">
                <rect x="8" y="66" width="190" height="116" rx="10" fill="#10161E" stroke="#36F1D0" stroke-width="1.5" />
                <!-- Mini Isometric Voxel Cube inside Root -->
                <polygon points="40,86 58,76 76,86 58,96" fill="url(#sdIsoCyanTop)" stroke="#36F1D0" stroke-width="1.2" />
                <polygon points="40,86 58,96 58,116 40,106" fill="#0E2028" stroke="#36F1D0" stroke-width="1" />
                <polygon points="76,86 58,96 58,116 76,106" fill="#132B33" stroke="#36F1D0" stroke-width="1" />
                <text x="86" y="96" fill="#A0ACBC" font-size="11.5" font-family="JetBrains Mono, monospace">Target Cube</text>
                <text x="86" y="112" fill="#36F1D0" font-size="11" font-family="JetBrains Mono, monospace">SHA-512 Check</text>
                <text id="sdGraphRootLabel" x="22" y="152" fill="#F4F7FA" font-size="15" font-weight="600" font-family="Space Grotesk, sans-serif">Iris Shaders 1.8.x</text>
              </g>

              <!-- Dependency Voxel Cube 1 -->
              <g class="sd-graph-node-box">
                <rect x="330" y="16" width="302" height="60" rx="8" fill="#0B1017" stroke="rgba(54,241,208,0.34)" stroke-width="1.2" />
                <polygon points="346,38 358,31 370,38 358,45" fill="url(#sdIsoCyanTop)" stroke="#36F1D0" stroke-width="1" />
                <polygon points="346,38 358,45 358,58 346,51" fill="#0E2028" stroke="#36F1D0" stroke-width="0.9" />
                <polygon points="370,38 358,45 358,58 370,51" fill="#132B33" stroke="#36F1D0" stroke-width="0.9" />
                <text id="sdGraphDep1" x="384" y="51" fill="#F4F7FA" font-size="13" font-family="JetBrains Mono, monospace">Sodium 0.6.x (Required)</text>
              </g>

              <!-- Dependency Voxel Cube 2 -->
              <g class="sd-graph-node-box">
                <rect x="330" y="94" width="302" height="60" rx="8" fill="#0B1017" stroke="rgba(54,241,208,0.34)" stroke-width="1.2" />
                <polygon points="346,116 358,109 370,116 358,123" fill="url(#sdIsoCyanTop)" stroke="#36F1D0" stroke-width="1" />
                <polygon points="346,116 358,123 358,136 346,129" fill="#0E2028" stroke="#36F1D0" stroke-width="0.9" />
                <polygon points="370,116 358,123 358,136 370,129" fill="#132B33" stroke="#36F1D0" stroke-width="0.9" />
                <text id="sdGraphDep2" x="384" y="129" fill="#F4F7FA" font-size="13" font-family="JetBrains Mono, monospace">Fabric API (Required)</text>
              </g>

              <!-- Dependency Voxel Cube 3 (Cobalt Optional) -->
              <g class="sd-graph-node-box">
                <rect x="330" y="172" width="302" height="60" rx="8" fill="#0B1017" stroke="rgba(100,139,255,0.38)" stroke-width="1.2" />
                <polygon points="346,194 358,187 370,194 358,201" fill="url(#sdIsoSlateTop)" stroke="#648BFF" stroke-width="1" />
                <polygon points="346,194 358,201 358,214 346,207" fill="#121B2D" stroke="#648BFF" stroke-width="0.9" />
                <polygon points="370,194 358,201 358,214 370,207" fill="#18253E" stroke="#648BFF" stroke-width="0.9" />
                <text id="sdGraphDep3" x="384" y="207" fill="#F4F7FA" font-size="13" font-family="JetBrains Mono, monospace">Mod Menu (Optional UI)</text>
              </g>
            </svg>
          </div>
          <div id="sdGraphLog" class="sd-dep-log"></div>
        </div>
      </div>
    </section>

    <!-- SECTION 4 — CRASH DOCTOR: DIAGNOSTIC THEATER & DAMAGED CORE RESTORATION -->
    <section id="sdCrashSection" class="sd-scene sd-spatial-bay sd-scene--ambient-cyan" aria-labelledby="scene4-title">
      <div class="sd-shell sd-shell--wide">
        <div class="sd-grid-golden" style="align-items:center">
          <div>
            <h2 id="scene4-title" class="sd-h2">Crash logs decoded before you lose an evening.</h2>
            <p class="sd-lead mt-4">
              Crash Doctor inspects <code class="sd-mono">latest.log</code>, flags missing dependencies, duplicate renderers, and Java version mismatches, and arms a Vault Snapshot prior to any change.
            </p>
          </div>
          <div class="sd-floating-art-stage" data-parallax-art>
            <img
              src="./assets/art/crash-recovery-core.webp"
              alt="Damaged obsidian voxel core stabilized by cyan restoration conduits and protective cobalt cage"
              width="1080"
              height="608"
              decoding="async"
              class="sd-floating-art-img"
            >
          </div>
        </div>

        <div class="sd-crash-workbench">
          <div class="sd-crash-terminal" data-plane="4">
            <div class="sd-crash-term-head">
              <div class="flex flex-wrap items-center gap-3">
                <span class="sd-mono" id="sdCrashLogLabel" style="font-size:0.8125rem;color:var(--text-secondary)">logs/latest.log</span>
                <span class="sd-meta-inline" style="font-size:0.8125rem"><i class="sd-status-dot sd-status-dot--warn" aria-hidden="true"></i><span id="sdCrashStatus">Missing Dependency Caught</span></span>
              </div>
              <div class="sd-underline-tabs" id="sdCrashTabs" role="tablist" aria-label="Crash Doctor simulation cases" style="border-bottom:none">
                <span class="sd-underline-indicator" aria-hidden="true"></span>
                <button type="button" class="sd-underline-tab sd-underline-tab--compact is-active" data-crash-case="missing" role="tab" aria-selected="true"><span>Missing Dep</span></button>
                <button type="button" class="sd-underline-tab sd-underline-tab--compact" data-crash-case="duplicate" role="tab" aria-selected="false"><span>Duplicate ID</span></button>
                <button type="button" class="sd-underline-tab sd-underline-tab--compact" data-crash-case="java" role="tab" aria-selected="false"><span>Java Mismatch</span></button>
              </div>
            </div>

            <div id="sdCrashTrace" class="sd-crash-log-body" role="log" aria-label="Highlighted crash log excerpt"></div>

            <div class="sd-crash-sim-note">
              <span>Simulation using safe sample logs &mdash; no local game files modified</span>
              <span class="sd-meta-inline" style="font-size:0.8125rem;color:var(--accent-primary)">Fault pattern matched</span>
            </div>
          </div>

          <div class="sd-crash-diagnosis" data-plane="4">
            <!-- Sleek Borderless 3-Step Recovery Flow -->
            <div class="sd-diag-steps" role="img" aria-label="Vault snapshot recovery workflow from fault detection to snapshot and recovery">
              <div class="sd-diag-step">
                <span class="sd-diag-node sd-diag-node--danger">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                </span>
                <span class="sd-diag-title">Detect Fault</span>
                <span id="sdHomePipeStep1" class="sd-diag-sub sd-mono" style="font-size:0.75rem">missing fabric-api</span>
              </div>

              <div class="sd-diag-step">
                <span class="sd-diag-node sd-diag-node--cobalt">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                </span>
                <span class="sd-diag-title">Vault Snapshot</span>
                <span id="sdHomePipeStep2" class="sd-diag-sub sd-mono" style="font-size:0.75rem">saves/ untouched</span>
              </div>

              <div class="sd-diag-step">
                <span class="sd-diag-node sd-diag-node--cyan">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
                </span>
                <span class="sd-diag-title">Clean Recovery</span>
                <span id="sdHomePipeStep3" class="sd-diag-sub">Stage Fabric API</span>
              </div>
            </div>

            <div class="sd-crash-block">
              <span class="sd-kicker">Diagnosis</span>
              <p id="sdCrashDiag" class="sd-copy" style="font-size:0.9375rem"></p>
            </div>

            <div class="sd-crash-block">
              <span class="sd-kicker sd-kicker--accent">Recommended Solution</span>
              <h3 id="sdCrashFixTitle" class="sd-h3" style="font-size:1.0625rem"></h3>
              <p id="sdCrashFixDesc" class="sd-copy" style="font-size:0.92rem"></p>
            </div>

            <div class="sd-crash-block">
              <span class="sd-kicker sd-kicker--cobalt">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>
                <span>Recovery Protection</span>
              </span>
              <p id="sdCrashRecovery" class="sd-copy" style="font-size:0.875rem;color:var(--text-primary)"></p>
              <div>
                <a href="/features" class="sd-text-btn">Try Crash Doctor Lab ${ICONS.arrow}</a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- SECTION 5 — PERFORMANCE CONFIGURATION & HARDWARE ASSEMBLY -->
    <section id="sdPerfSection" class="sd-scene sd-spatial-bay sd-scene--ambient-cobalt" aria-labelledby="scene5-title">
      <div class="sd-shell sd-shell--wide">
        <div class="sd-grid-golden" style="align-items:center">
          <div>
            <h2 id="scene5-title" class="sd-h2">Tuned for your hardware.<br>Grounded in real mods.</h2>
            <p class="sd-lead mt-4">
              Inspect the optimization presets SculkDock recommends across 4 GB iGPUs through 32 GB dGPU setups. Pipeline indicators reflect mod architecture rather than synthetic benchmark claims.
            </p>
          </div>
          <div class="sd-floating-art-stage" data-parallax-art>
            <img
              src="./assets/art/perf-hardware-rig.webp"
              alt="Energized isometric deepslate voxel hardware assembly with cyan cooling blades and cobalt memory cubes"
              width="1080"
              height="608"
              decoding="async"
              class="sd-floating-art-img"
            >
          </div>
        </div>

        <div class="sd-perf-grid">
          <div class="sd-perf-presets" id="sdPerfStacks" role="tablist" aria-label="Optimization stack presets">
            <span class="sd-perf-indicator" id="sdPerfIndicator" aria-hidden="true"></span>
            <button type="button" class="sd-perf-btn" data-perf-stack="vanilla" role="tab" aria-selected="false">
              <span><strong>Vanilla Baseline</strong><br><small style="color:var(--text-muted);font-size:0.8125rem">Unmodified renderer · Default GC</small></span>
              <span style="font-size:0.8125rem;color:var(--text-muted)">Reference</span>
            </button>
            <button type="button" class="sd-perf-btn is-active" data-perf-stack="fps" role="tab" aria-selected="true">
              <span><strong>Pure FPS Stack</strong><br><small style="color:var(--text-muted);font-size:0.8125rem">4–8 GB Laptops · 2–3.5 GB -Xmx</small></span>
              <span class="sd-meta-inline" style="font-size:0.8125rem;color:var(--accent-primary)"><i class="sd-status-dot sd-status-dot--accent" aria-hidden="true"></i>Recommended</span>
            </button>
            <button type="button" class="sd-perf-btn" data-perf-stack="shaders" role="tab" aria-selected="false">
              <span><strong>Iris + Sodium Shaders</strong><br><small style="color:var(--text-muted);font-size:0.8125rem">16 GB+ dGPU · 6 GB+ -Xmx</small></span>
              <span style="font-size:0.8125rem;color:#9BB4FF">Visuals</span>
            </button>
            <button type="button" class="sd-perf-btn" data-perf-stack="safegpu" role="tab" aria-selected="false">
              <span><strong>Safe-GPU Legacy Mode</strong><br><small style="color:var(--text-muted);font-size:0.8125rem">Older Intel HD iGPUs · <code class="sd-mono">--safe-gpu</code></small></span>
              <span style="font-size:0.8125rem;color:var(--text-muted)">Fallback</span>
            </button>
          </div>

          <div class="sd-card p-6" data-plane="4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h3 id="sdPerfStackTitle" class="sd-h3">Pure FPS Optimization Stack</h3>
              <span class="sd-meta-inline" style="color:var(--accent-primary)"><i class="sd-status-dot sd-status-dot--accent" aria-hidden="true"></i><span id="sdPerfXmxHint" class="sd-mono">2 – 3.5 GB Safe -Xmx</span></span>
            </div>
            <p id="sdPerfStackMech" class="sd-copy mt-3" style="font-size:0.95rem"></p>

            <!-- Architectural Optimization Breakdown (Replaces Misleading Benchmark Bars) -->
            <div class="sd-arch-breakdown mt-5" id="sdPerfArchBreakdown">
              <div class="sd-arch-row">
                <span class="sd-arch-label">Render Pipeline</span>
                <span id="sdPerfArchRender" class="sd-arch-val">Sodium OpenGL chunk batching</span>
              </div>
              <div class="sd-arch-row">
                <span class="sd-arch-label">Memory &amp; GC</span>
                <span id="sdPerfArchMem" class="sd-arch-val">FerriteCore state compaction</span>
              </div>
            </div>

            <div class="sd-divider-top mt-4">
              <span class="sd-kicker">Active Stack Composition</span>
              <div id="sdPerfModsList" class="sd-stack-list"></div>
            </div>
            <div class="sd-divider-top mt-4 flex flex-wrap items-center justify-between gap-3">
              <span style="font-size:0.8125rem;color:var(--text-muted)">Real frame pacing depends on CPU single-thread speed, drivers, and world density.</span>
              <a href="/modpacks" class="sd-text-btn">Hardware Fit Advisor ${ICONS.arrow}</a>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- SECTION 6 — ECOSYSTEM: LAUNCHERS, CO-OP, SKINS & RUNTIME -->
    <section id="sdEcosystemSection" class="sd-scene sd-spatial-bay" aria-labelledby="scene6-title">
      <div class="sd-shell sd-shell--wide">
        <div style="max-width:680px">
          <h2 id="scene6-title" class="sd-h2">Works with your setup.<br>Connects every layer.</h2>
          <p class="sd-lead mt-4">
            Keep your existing launcher and worlds, host LAN worlds without router forwarding, preview 3D skins offline, and isolate Java runtimes automatically.
          </p>
        </div>

        <div class="sd-eco-grid">
          <!-- Module A: Multi-Launcher Hub -->
          <div class="sd-eco-card sd-eco-launchers" data-plane="4">
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <h3 class="sd-h3">Multi-Launcher Detection</h3>
              <span class="sd-meta-inline"><i class="sd-status-dot sd-status-dot--accent" aria-hidden="true"></i>Scans in place · Zero duplication</span>
            </div>

            <div class="sd-art-blend">
              <img
                src="./assets/art/launcher-vault-hub.webp"
                alt="Isometric voxel architecture showing detected Minecraft launchers feeding into the SculkDock core hub and protected vault"
                width="1200"
                height="675"
                decoding="async"
              >
            </div>
            <div class="sd-meta-strip" style="justify-content:center;font-size:0.8125rem;color:var(--text-muted)">
              <span>Installed Environments</span>
              <span aria-hidden="true">&rarr;</span>
              <span style="color:var(--accent-primary)">SculkDock Core</span>
              <span aria-hidden="true">&rarr;</span>
              <span style="color:#9BB4FF">Protected Directories</span>
            </div>

            <div class="sd-underline-tabs" id="sdLauncherNodes" role="tablist" aria-label="Supported Minecraft launchers">
              <span class="sd-underline-indicator" aria-hidden="true"></span>
              <button type="button" class="sd-underline-tab sd-underline-tab--compact is-active" data-launcher-key="tllegacy" role="tab" aria-selected="true"><span>TL Legacy</span></button>
              <button type="button" class="sd-underline-tab sd-underline-tab--compact" data-launcher-key="tlauncher" role="tab" aria-selected="false"><span>TLauncher</span></button>
              <button type="button" class="sd-underline-tab sd-underline-tab--compact" data-launcher-key="official" role="tab" aria-selected="false"><span>Official</span></button>
              <button type="button" class="sd-underline-tab sd-underline-tab--compact" data-launcher-key="prism" role="tab" aria-selected="false"><span>Prism</span></button>
              <button type="button" class="sd-underline-tab sd-underline-tab--compact" data-launcher-key="modrinth" role="tab" aria-selected="false"><span>Modrinth</span></button>
              <button type="button" class="sd-underline-tab sd-underline-tab--compact" data-launcher-key="custom" role="tab" aria-selected="false"><span>Custom</span></button>
            </div>

            <div class="sd-eco-content">
              <div id="sdLauncherName" class="sd-h3" style="font-size:1.0625rem">TL Legacy (.tlauncher/legacy)</div>
              <div id="sdLauncherPath" class="sd-mono mt-1" style="font-size:0.8125rem;color:var(--accent-primary);overflow-wrap:anywhere"></div>
              <p id="sdLauncherNote" class="sd-copy mt-2" style="font-size:0.9rem"></p>
            </div>
          </div>

          <!-- Module B: Co-Op LAN Relay & Friends Squad -->
          <div id="sdCoopSection" class="sd-eco-card sd-eco-coop" data-plane="4">
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <h3 class="sd-h3">Co-Op &amp; Friends Squad</h3>
              <span class="sd-meta-inline"><i class="sd-status-dot sd-status-dot--cobalt" aria-hidden="true"></i>TLS :443 relay · No port forwarding</span>
            </div>

            <div class="sd-art-blend">
              <img
                src="./assets/art/coop-voxel-bridge.webp"
                alt="Isometric Minecraft voxel islands linked across a Deep Dark chasm by an encrypted cyan Co-Op relay beam"
                width="1200"
                height="675"
                decoding="async"
              >
            </div>

            <div class="sd-coop-route" aria-hidden="true">
              <span class="sd-meta-inline" style="color:var(--accent-primary)"><code class="sd-mono" style="font-size:0.8rem">LAN :25565</code></span>
              <div class="sd-coop-track">
                <div id="sdCoopBridgeLine" class="sd-coop-fill sd-scrub-bar" style="transform:scaleX(0.25)"></div>
                <div class="sd-packet-dot"></div>
              </div>
              <span class="sd-meta-inline" style="color:#9BB4FF">Friend Direct Connect</span>
            </div>

            <div class="sd-underline-tabs" id="sdCoopModes" role="tablist" aria-label="Co-Op relay architectures">
              <span class="sd-underline-indicator" aria-hidden="true"></span>
              <button type="button" class="sd-underline-tab sd-underline-tab--compact is-active" data-coop-mode="pinggy" role="tab" aria-selected="true"><span>Pinggy TLS</span></button>
              <button type="button" class="sd-underline-tab sd-underline-tab--compact" data-coop-mode="bore" role="tab" aria-selected="false"><span>Bore CLI</span></button>
              <button type="button" class="sd-underline-tab sd-underline-tab--compact" data-coop-mode="squad" role="tab" aria-selected="false"><span>Friends Squad</span></button>
            </div>

            <div class="sd-eco-content">
              <div id="sdCoopEndpoint" class="sd-mono" style="font-size:0.84375rem;color:var(--accent-primary);overflow-wrap:anywhere"></div>
              <div id="sdCoopTransport" class="mt-2" style="font-size:0.9rem;font-weight:500;color:var(--text-primary)"></div>
              <p id="sdCoopDetail" class="sd-copy mt-2" style="font-size:0.9rem"></p>
            </div>
          </div>

          <!-- Module C: 3D Skin Studio + Portable Java Runtime -->
          <div class="sd-eco-card sd-eco-skins" data-plane="4">
            <div class="sd-skin-layout">
              <div>
                <div id="sdHomeSkinStage" class="sd-skin-stage" role="region" aria-label="Interactive 3D Minecraft skin viewport">
                  <img
                    src="./assets/screens/skins.webp"
                    alt="SculkDock 3D Skin Studio pedestal preview"
                    width="1280"
                    height="800"
                    decoding="async"
                    class="sd-skin-static-fallback"
                  >
                </div>
              </div>

              <div style="display:grid;gap:14px">
                <div class="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 class="sd-h3">3D Skin Studio &amp; Offline Packs</h3>
                  <span class="sd-meta-inline"><i class="sd-status-dot sd-status-dot--accent" aria-hidden="true"></i>Works without login</span>
                </div>
                <p class="sd-copy" style="font-size:0.9375rem">
                  Preview Classic (4px) and Slim (3px) arm geometry interactively in 3D, look up Java usernames, or package custom PNG skins cleanly inside SculkDock without touching Microsoft authentication tokens.
                </p>

                <div id="sdHomeSkinControls" style="display:grid;gap:14px">
                  <div class="sd-underline-tabs" id="sdHomeSkinPresets" role="tablist" aria-label="3D skin preview presets">
                    <span class="sd-underline-indicator" aria-hidden="true"></span>
                    <button type="button" class="sd-underline-tab sd-underline-tab--compact is-active" data-skin-preset="sculk-knight" role="tab" aria-selected="true"><span>Sculk Knight</span></button>
                    <button type="button" class="sd-underline-tab sd-underline-tab--compact" data-skin-preset="emerald-nomad" role="tab" aria-selected="false"><span>Sculk Nomad</span></button>
                    <button type="button" class="sd-underline-tab sd-underline-tab--compact" data-skin-preset="classic-steve" role="tab" aria-selected="false"><span>Steve</span></button>
                  </div>
                  <div class="flex flex-wrap items-center gap-3">
                    <div class="sd-sel-group" id="sdHomeSkinModelGroup" role="group" aria-label="Arm model">
                      <span class="sd-sel-thumb" aria-hidden="true"></span>
                      <button type="button" class="sd-sel-btn is-active" data-skin-model="default" aria-pressed="true">Classic 4px</button>
                      <button type="button" class="sd-sel-btn" data-skin-model="slim" aria-pressed="false">Slim 3px</button>
                    </div>
                    <div class="sd-sel-group" id="sdHomeSkinPoseGroup" role="group" aria-label="Animation pose">
                      <span class="sd-sel-thumb" aria-hidden="true"></span>
                      <button type="button" class="sd-sel-btn" data-skin-pose="idle" aria-pressed="false">Idle</button>
                      <button type="button" class="sd-sel-btn is-active" data-skin-pose="walk" aria-pressed="true">Walk</button>
                      <button type="button" class="sd-sel-btn" data-skin-pose="run" aria-pressed="false">Run</button>
                    </div>
                    <a href="/minecraft-skin-library" class="sd-text-btn">Full Username Lookup ${ICONS.arrow}</a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- SECTION 7 — QUIET OPEN-SOURCE TRUST ARCHITECTURE -->
    <section id="sdTrustSection" class="sd-scene sd-trust-section" aria-labelledby="scene7-title">
      <div class="sd-shell">
        <div style="max-width:640px">
          <h2 id="scene7-title" class="sd-h2">Built in the open.<br>Verified before launch.</h2>
          <p class="sd-lead mt-4">
            Zero telemetry walls, zero forced logins, and full cryptographic checksum parity across the application binary and its runtime dependencies.
          </p>
        </div>

        <div class="sd-trust-grid">
          <div class="sd-trust-cell">
            <h3 class="sd-h3">Context-Isolated IPC</h3>
            <p class="sd-copy mt-2" style="font-size:0.9375rem">
              Renderer runs with <code class="sd-mono">nodeIntegration: false</code> and strict preload bridging. Ed25519 Friends Squad secrets remain encrypted under Windows DPAPI <code class="sd-mono">safeStorage</code>.
            </p>
          </div>
          <div class="sd-trust-cell">
            <h3 class="sd-h3">Release & Asset Checksums</h3>
            <p class="sd-copy mt-2" style="font-size:0.9375rem">
              Verify the Windows setup <code class="sd-mono">SHA-256</code> hash on <a href="/download" style="color:var(--accent-primary);text-decoration:underline">Download Hub</a>. Mod downloads validate Modrinth <code class="sd-mono">SHA-512</code> and Adoptium Java digests.
            </p>
          </div>
          <div class="sd-trust-cell">
            <h3 class="sd-h3">MIT Source & Security</h3>
            <p class="sd-copy mt-2" style="font-size:0.9375rem">
              Inspect the source on <a href="${RELEASE.repoUrl}" target="_blank" rel="noopener noreferrer" style="color:var(--accent-primary);text-decoration:underline">GitHub</a>, review automated <a href="${RELEASE.scanRepoUrl}" target="_blank" rel="noopener noreferrer" style="color:var(--accent-primary);text-decoration:underline">ScanRepo output</a>, or report vulnerabilities via <code class="sd-mono">SECURITY.md</code>.
            </p>
          </div>
        </div>
      </div>
    </section>

    <!-- SECTION 8 — FINAL ATMOSPHERIC CTA: MONUMENTAL VOXEL PORTAL -->
    <section id="sdClosingSection" class="sd-closing-horizon" aria-labelledby="scene8-title">
      <div class="sd-closing-portal-bg" aria-hidden="true">
        <img
          src="./assets/art/guide-walkthrough.webp"
          alt=""
          width="1100"
          height="619"
          decoding="async"
          class="sd-closing-portal-img"
        >
        <div class="sd-closing-portal-scrim"></div>
      </div>
      <div class="sd-shell sd-shell--wide">
        <div class="sd-closing-grid sd-closing-monolith">
          <div class="sd-closing-inner">
            <img src="./logo.svg" alt="SculkDock emblem" width="52" height="52" style="margin-bottom:21px">
            <h2 id="scene8-title" class="sd-display" style="font-size:clamp(2.25rem,1.4rem + 2.8vw,4.25rem)">Your next world starts here.</h2>
            <p class="sd-hero-copy" style="margin-inline:0;max-width:46ch">
              Clean mod installs, predictable recovery, and instant Co-Op play for Windows Minecraft Java.
            </p>
            <div class="sd-hero-actions" style="justify-content:flex-start">
              <a href="${RELEASE.downloadUrl}" class="sd-btn sd-btn--primary sd-btn--lg">
                ${ICONS.download}
                <span>Download for Windows</span>
              </a>
              <a href="/download" class="sd-btn sd-btn--secondary sd-btn--lg">
                <span>Release Notes & SHA-256</span>
              </a>
            </div>
          </div>

          <div class="sd-floating-core-stage" data-parallax-art>
            <div class="sd-floating-core-halo" aria-hidden="true"></div>
            <img
              src="./assets/art/sculkdock-core.webp"
              alt="Floating SculkDock isometric deepslate monolith core housing glowing cyan sculk crystal"
              width="960"
              height="960"
              decoding="async"
              class="sd-floating-core-img"
            >
            <div class="sd-floating-core-shadow" aria-hidden="true"></div>
          </div>
        </div>
      </div>
    </section>
  `;

  return renderPage({
    pageKey: 'home',
    title: 'SculkDock — Open-Source Minecraft Mod Engine & Co-Op Suite',
    description:
      'Manage mods, resolve crashes and build your perfect Minecraft setup from one open-source desktop app featuring Modrinth v2 dependency resolution, Crash Doctor, and Co-Op LAN relays.',
    canonicalPath: '/',
    includeHomeScript: true,
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: 'SculkDock',
        operatingSystem: 'Windows 10, Windows 11 (x64)',
        applicationCategory: 'UtilitiesApplication',
        softwareVersion: RELEASE.version,
        license: 'https://opensource.org/licenses/MIT',
        url: RELEASE.siteUrl,
        downloadUrl: RELEASE.downloadUrl,
        author: { '@type': 'Person', name: 'Saksham', url: RELEASE.repoUrl },
      },
    ],
    bodyHtml,
  });
}
