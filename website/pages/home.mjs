import { ICONS, RELEASE, renderPage } from '../layout.mjs';

export function buildHomeHtml() {
  const bodyHtml = `
    <!-- SCENE 01 — SPATIAL EXPLODED HERO STAGE (PLANES 01 -> 05) -->
    <section class="sd-scene sd-scene--hero sd-scene--home-hero sd-spatial-bay" aria-labelledby="hero-title">
      <div class="sd-shell sd-grid-hero">
        <div data-plane="3">
          <div class="flex flex-wrap items-center gap-2 mb-4">
            <span class="mc-badge mc-badge--green">${ICONS.emerald}<span>v${RELEASE.version} · Windows x64</span></span>
            <span class="mc-badge mc-badge--cyan">${ICONS.lan}<span>Co-Op & Friends Squad</span></span>
          </div>
          <h1 id="hero-title" class="sd-display">MINECRAFT.<br>WITHOUT THE CHAOS.</h1>
          <p class="sd-lead mt-4">
            One desktop engine to discover your launchers, resolve Modrinth v2 dependencies with SHA-512 verification, isolate crashes with Crash Doctor, and tunnel LAN worlds to friends.
          </p>

          <div class="flex flex-wrap items-center gap-3 mt-6">
            <a href="${RELEASE.downloadUrl}" class="mc-btn-green mc-btn--lg">
              ${ICONS.download}
              <span>Download v${RELEASE.version} (.exe)</span>
            </a>
            <a href="/features" class="mc-btn-sculk mc-btn--lg">
              ${ICONS.compass}
              <span>Explore Engine</span>
            </a>
            <a href="/tutorial" class="mc-btn mc-btn--lg">Quick Start</a>
          </div>

          <div class="sd-stat-grid mt-6">
            <div class="mc-slot p-3" data-plane="4">
              <div class="sd-pixel" style="font-size:0.68rem;color:var(--mc-ink-muted)">Installer Package</div>
              <div class="sd-mono tabular-nums mt-1" style="font-size:0.9rem;color:var(--mc-ink)">${RELEASE.sizeMB} · NSIS x64</div>
            </div>
            <div class="mc-slot p-3" data-plane="4">
              <div class="sd-pixel" style="font-size:0.68rem;color:var(--mc-ink-muted)">Mod Pipeline</div>
              <div class="sd-mono mt-1" style="font-size:0.9rem;color:#55ff55">Modrinth v2 · SHA-512</div>
            </div>
            <div class="mc-slot p-3" data-plane="4">
              <div class="sd-pixel" style="font-size:0.68rem;color:var(--mc-ink-muted)">Legacy Hardware</div>
              <div class="sd-mono mt-1" style="font-size:0.9rem;color:#56f2e2">Safe-GPU Auto-Fallback</div>
            </div>
          </div>
        </div>

        <div class="sd-hero-stage sd-hero-exploded-wrap" id="sdHeroStage" data-plane="2" aria-label="SculkDock v${RELEASE.version} layered spatial product stage">
          <!-- Plane 05 Exploded Foreground Telemetry Chips -->
          <div class="sd-float-chip sd-float-chip--tl" data-depth="1.2" data-plane="5">
            ${ICONS.emerald}<span>SHA-512 VERIFIED</span>
          </div>
          <div class="sd-float-chip sd-float-chip--tr" data-depth="1.5" data-plane="5">
            ${ICONS.lan}<span>PINGGY TLS :443</span>
          </div>
          <div class="sd-float-chip sd-float-chip--br" data-depth="0.9" data-plane="5">
            ${ICONS.redstone}<span>VAULT GUARD ON</span>
          </div>

          <!-- Plane 04 Elevated Tilted Desktop Window -->
          <div class="sd-hero-window" data-plane="4">
            <div class="sd-hero-titlebar">
              <span>${ICONS.grass}</span>
              <span>SCULKDOCK DESKTOP · V${RELEASE.version} (DEEPSLATE)</span>
              <span style="color:#55ff55">● READY</span>
            </div>
            <img id="sdHeroScreenImg" src="./assets/screens/overview.png" alt="SculkDock v${RELEASE.version} desktop application workspace" width="1280" height="800">
          </div>
          <div class="sd-hero-hud mc-well" data-plane="5">
            <div class="flex flex-wrap gap-2" id="sdHeroQuickView" role="tablist" aria-label="Preview desktop tabs">
              <button type="button" class="sd-tab is-active" data-hero-screen="overview" role="tab" aria-selected="true">Overview</button>
              <button type="button" class="sd-tab" data-hero-screen="crash" role="tab" aria-selected="false">Crash Doctor</button>
              <button type="button" class="sd-tab" data-hero-screen="coop" role="tab" aria-selected="false">Co-Op Hub</button>
              <button type="button" class="sd-tab" data-hero-screen="modpacks" role="tab" aria-selected="false">Modpacks</button>
            </div>
            <span class="sd-mono" style="font-size:0.74rem;color:var(--mc-ink-muted)">Scroll to Explode Layers</span>
          </div>
        </div>
      </div>
    </section>

    <!-- SCENE 02 — STRUCTURAL FOUNDATION + CHAOS TO ORDER CONVEYOR -->
    <section class="sd-scene sd-spatial-bay" aria-labelledby="scene2-title" data-reveal>
      <div class="sd-shell">
        <div data-plane="2" class="p-6" data-parallax="0.18">
          <div class="flex flex-wrap items-end justify-between gap-5" data-plane="3">
            <div>
              <div class="sd-scene-tag">${ICONS.anvil}<span>02 · Why Manual Modding Breaks</span></div>
              <h2 id="scene2-title" class="sd-h2">Dependency hunting was never supposed to be a hobby.</h2>
            </div>
            <div class="sd-tabs" id="sdChaosSwitch" role="tablist" aria-label="Compare manual installation vs SculkDock">
              <button type="button" class="sd-tab" data-chaos-mode="chaos" role="tab" aria-selected="false">Manual Chaos</button>
              <button type="button" class="sd-tab is-active" data-chaos-mode="ordered" role="tab" aria-selected="true">SculkDock Engine</button>
            </div>
          </div>

          <div class="mc-panel p-6 mt-6" data-plane="4">
            <div class="flex flex-wrap items-center justify-between gap-3 pb-4" style="border-bottom:2px solid #08090c">
              <strong id="sdChaosStateTitle" class="sd-pixel" style="font-size:0.96rem">SculkDock transactional staging & dependency resolution</strong>
              <span id="sdChaosStateBadge" class="mc-badge mc-badge--green">Verified Graph</span>
            </div>
            <div id="sdChaosStateList" class="sd-grid-2 mt-5"></div>
          </div>
        </div>
      </div>
    </section>

    <!-- SCENE 03 — PINNED & SCROLL-SCRUBBED COCKPIT SHOWCASE -->
    <section id="sdShowcaseSection" class="sd-scene sd-spatial-bay" aria-labelledby="scene3-title">
      <div class="sd-shell">
        <div class="flex flex-wrap items-end justify-between gap-5" data-plane="3">
          <div>
            <div class="sd-scene-tag">${ICONS.compass}<span>03 · Meet the Engine (Scroll-Synced Tour)</span></div>
            <h2 id="scene3-title" class="sd-h2">Four cockpit layers. Scrubbed as you scroll.</h2>
          </div>
          <div class="sd-tabs" id="sdShowcaseTabs" role="tablist" aria-label="SculkDock desktop views">
            <button type="button" class="sd-tab is-active" data-view="overview" role="tab" aria-selected="true">Overview</button>
            <button type="button" class="sd-tab" data-view="discover" role="tab" aria-selected="false">Discover</button>
            <button type="button" class="sd-tab" data-view="crash" role="tab" aria-selected="false">Crash Doctor</button>
            <button type="button" class="sd-tab" data-view="modpacks" role="tab" aria-selected="false">Modpacks</button>
            <button type="button" class="sd-tab" data-view="coop" role="tab" aria-selected="false">Co-Op</button>
            <button type="button" class="sd-tab" data-view="friends" role="tab" aria-selected="false">Friends Squad</button>
            <button type="button" class="sd-tab" data-view="skins" role="tab" aria-selected="false">Skins</button>
          </div>
        </div>

        <div class="mc-xp-bar mt-4" aria-hidden="true">
          <div id="sdShowcasePinXp" class="mc-xp-fill sd-scrub-bar" style="transform:scaleX(0.25)"></div>
          <div class="mc-xp-notches"></div>
        </div>

        <div class="sd-app-frame mt-4" data-plane="4">
          <div class="sd-app-frame-bar">
            <span id="sdShowcaseBar">SCULKDOCK v${RELEASE.version} — OVERVIEW & DEPENDENCY PIPELINE</span>
            <span class="mc-badge mc-badge--green">Authentic v${RELEASE.version} Capture</span>
          </div>
          <img id="sdShowcaseImg" src="./assets/screens/overview.png" alt="SculkDock v${RELEASE.version} Overview workspace" width="1280" height="800" loading="lazy">
        </div>
        <div class="mc-well p-4 mt-4" data-plane="5">
          <p id="sdShowcaseCaption" class="sd-copy" style="max-width:none;font-size:0.92rem">
            Auto-binds active launcher instances, exposes JVM heap tuning, Crash Doctor status, and the integrated bottom Play Bar.
          </p>
        </div>
      </div>
    </section>

    <!-- SCENE 04 — MODRINTH DEPENDENCY PIPELINE -->
    <section id="sdDepSection" class="sd-scene sd-spatial-bay" aria-labelledby="scene4-title" data-reveal>
      <div class="sd-shell sd-grid-12">
        <div class="sd-col-5" data-plane="3">
          <div class="sd-scene-tag">${ICONS.emerald}<span>04 · Modrinth v2 Resolver</span></div>
          <h2 id="scene4-title" class="sd-h2">Pick the mod. We pull the rest cleanly.</h2>
          <p class="sd-copy mt-4">
            Select a mod below to trace how the desktop resolver inspects loader compatibility, walks required libraries recursively, and verifies SHA-512 hashes before touching <code class="sd-mono">mods/</code>.
          </p>
          <p class="sd-mono mt-3" style="font-size:0.78rem;color:var(--mc-ink-muted)">
            Interactive web simulation of the desktop resolver pipeline.
          </p>
          <div class="sd-tabs mt-5" id="sdDepSelect" role="tablist" aria-label="Select mod to inspect dependency graph">
            <button type="button" class="sd-tab is-active" data-dep-mod="iris" role="tab" aria-selected="true">Iris</button>
            <button type="button" class="sd-tab" data-dep-mod="sodium" role="tab" aria-selected="false">Sodium</button>
            <button type="button" class="sd-tab" data-dep-mod="create" role="tab" aria-selected="false">Create</button>
            <button type="button" class="sd-tab" data-dep-mod="voice" role="tab" aria-selected="false">Voice Chat</button>
          </div>
        </div>

        <div class="sd-col-7" data-parallax="-0.15">
          <div class="mc-panel p-6" data-plane="4">
            <svg viewBox="0 0 640 210" class="sd-graph-canvas" role="img" aria-label="Stepped dependency conduit diagram">
              <path d="M 185 105 H 262 V 44 H 340" class="sd-graph-edge is-active"/>
              <path d="M 185 105 H 340" class="sd-graph-edge is-active"/>
              <path d="M 185 105 H 262 V 166 H 340" class="sd-graph-edge is-active"/>
              <g class="sd-graph-node-box">
                <rect x="8" y="75" width="177" height="60" fill="#171920" stroke="#55ff55" stroke-width="2"/>
                <text x="96" y="100" text-anchor="middle" fill="#56f2e2" font-size="10" font-family="Silkscreen, monospace">SELECTED MOD</text>
                <text id="sdGraphRootLabel" x="96" y="121" text-anchor="middle" fill="#f8fafc" font-size="11.5" font-weight="700" font-family="Silkscreen, monospace">Iris Shaders</text>
              </g>
              <g class="sd-graph-node-box">
                <rect x="340" y="20" width="290" height="48" fill="#0e1015" stroke="#434859" stroke-width="2"/>
                <text id="sdGraphDep1" x="356" y="49" fill="#f8fafc" font-size="12" font-family="JetBrains Mono, monospace">Sodium 0.6.x (Required)</text>
              </g>
              <g class="sd-graph-node-box">
                <rect x="340" y="81" width="290" height="48" fill="#0e1015" stroke="#434859" stroke-width="2"/>
                <text id="sdGraphDep2" x="356" y="110" fill="#f8fafc" font-size="12" font-family="JetBrains Mono, monospace">Fabric API (Required)</text>
              </g>
              <g class="sd-graph-node-box">
                <rect x="340" y="142" width="290" height="48" fill="#0e1015" stroke="#434859" stroke-width="2"/>
                <text id="sdGraphDep3" x="356" y="171" fill="#f8fafc" font-size="12" font-family="JetBrains Mono, monospace">Mod Menu (Optional UI)</text>
              </g>
            </svg>
            <div id="sdGraphLog" class="mc-well p-4 mt-4 sd-mono" data-plane="5" style="font-size:0.78rem;color:#55ff55;line-height:1.65"></div>
          </div>
        </div>
      </div>
    </section>

    <!-- SCENE 05 — SCRUBBED CRASH DOCTOR DIAGNOSTIC THEATER -->
    <section id="sdCrashSection" class="sd-scene sd-spatial-bay" aria-labelledby="scene5-title" data-reveal>
      <div class="sd-shell sd-grid-12">
        <div class="sd-col-6" data-parallax="0.14">
          <div class="mc-panel p-6" data-plane="4">
            <div class="flex flex-wrap items-center justify-between gap-2 pb-4" style="border-bottom:2px solid #08090c">
              <div class="sd-tabs" id="sdCrashTabs" role="tablist" aria-label="Crash Doctor simulation cases">
                <button type="button" class="sd-tab is-active" data-crash-case="missing" role="tab" aria-selected="true">Missing Dep</button>
                <button type="button" class="sd-tab" data-crash-case="duplicate" role="tab" aria-selected="false">Duplicate ID</button>
                <button type="button" class="sd-tab" data-crash-case="java" role="tab" aria-selected="false">Java Mismatch</button>
              </div>
              <span id="sdCrashStatus" class="mc-badge mc-badge--amber">Missing Dep Caught</span>
            </div>

            <div class="mt-4">
              <div class="flex justify-between sd-pixel" style="font-size:0.68rem;margin-bottom:6px">
                <span>Scroll-Synced Diagnostic Scan</span>
                <span style="color:#55ff55">PRE-FIX GUARD ARMED</span>
              </div>
              <div class="mc-xp-bar"><div id="sdCrashXpFill" class="mc-xp-fill sd-scrub-bar" style="transform:scaleX(0.18)"></div><div class="mc-xp-notches"></div></div>
            </div>

            <pre id="sdCrashTrace" class="mc-well p-4 mt-4 sd-mono" style="margin-bottom:0;white-space:pre-wrap;font-size:0.8rem;color:#ff7b7b"></pre>
            <div id="sdCrashFix" class="mc-slot p-4 mt-3" data-plane="5" style="font-size:0.9rem;color:var(--mc-ink-body)"></div>
          </div>
        </div>

        <div class="sd-col-6" data-plane="3">
          <div class="sd-scene-tag">${ICONS.redstone}<span>05 · Crash Doctor</span></div>
          <h2 id="scene5-title" class="sd-h2">Minecraft crashed again? How unexpected.</h2>
          <p class="sd-copy mt-4">
            Instead of decoding raw Java stack traces at midnight, inspect documented dependency omissions, duplicate mod IDs, and Java bytecode mismatches cleanly—with a Vault Snapshot checkpoint armed before any repair runs.
          </p>
          <p class="sd-copy mt-3" style="font-size:0.9rem;color:var(--mc-ink-muted)">
            Crash Doctor targets common installation faults transparently; novel internal mod code bugs still display full log context without claiming impossible auto-repairs.
          </p>
          <div class="mt-5">
            <a href="/features" class="mc-btn-sculk">Open Features Lab ${ICONS.arrow}</a>
          </div>
        </div>
      </div>
    </section>

    <!-- SCENE 06 — SEGMENTED TELEMETRY WORKBENCH -->
    <section class="sd-scene sd-spatial-bay" aria-labelledby="scene6-title" data-reveal>
      <div class="sd-shell sd-grid-12">
        <div class="sd-col-5" data-plane="3">
          <div class="sd-scene-tag">${ICONS.sword}<span>06 · Performance Stacks</span></div>
          <h2 id="scene6-title" class="sd-h2">Smooth frame pacing without fake percentages.</h2>
          <p class="sd-copy mt-4">
            Actual FPS varies across CPUs, integrated vs. discrete GPUs, render distance, and shaders. SculkDock pairs proven open-source stacks directly with your system's safe memory envelope.
          </p>
          <div class="sd-tabs mt-5" id="sdPerfStacks" role="tablist" aria-label="Optimization stack presets">
            <button type="button" class="sd-tab" data-perf-stack="vanilla" role="tab" aria-selected="false">Vanilla</button>
            <button type="button" class="sd-tab is-active" data-perf-stack="fps" role="tab" aria-selected="true">Pure FPS</button>
            <button type="button" class="sd-tab" data-perf-stack="shaders" role="tab" aria-selected="false">Shaders</button>
            <button type="button" class="sd-tab" data-perf-stack="safegpu" role="tab" aria-selected="false">Safe-GPU</button>
          </div>
        </div>

        <div class="sd-col-7" data-parallax="-0.12">
          <div class="mc-panel p-6" data-plane="4">
            <h3 id="sdPerfStackTitle" class="sd-h3">Pure FPS Optimization Stack</h3>
            <p id="sdPerfStackMech" class="sd-copy mt-2" style="font-size:0.92rem"></p>

            <div class="mt-5" style="display:grid;gap:14px">
              <div>
                <div class="flex justify-between sd-pixel" style="font-size:0.68rem;margin-bottom:6px">
                  <span>Illustrative Chunk Scheduling Profile</span>
                  <span style="color:#55ff55">RENDER PIPELINE</span>
                </div>
                <div class="mc-xp-bar"><div id="sdPerfBarChunk" class="mc-xp-fill"></div><div class="mc-xp-notches"></div></div>
              </div>
              <div>
                <div class="flex justify-between sd-pixel" style="font-size:0.68rem;margin-bottom:6px">
                  <span>Illustrative Heap Allocation Discipline</span>
                  <span style="color:#56f2e2">MEMORY OVERHEAD</span>
                </div>
                <div class="mc-xp-bar"><div id="sdPerfBarMem" class="mc-xp-fill mc-xp-fill--cyan"></div><div class="mc-xp-notches"></div></div>
              </div>
            </div>

            <div id="sdPerfModsList" class="flex flex-wrap gap-2 mt-5"></div>
            <p class="sd-mono mt-4" style="font-size:0.74rem;color:var(--mc-ink-muted)">
              Segmented bars show illustrative engineering behavior rather than universal hardware benchmarks.
            </p>
          </div>
        </div>
      </div>
    </section>

    <!-- SCENE 07 — MULTI-PLANE LAUNCHER BUS -->
    <section class="sd-scene sd-spatial-bay" aria-labelledby="scene7-title" data-reveal>
      <div class="sd-shell">
        <div class="sd-scene-tag">${ICONS.chest}<span>07 · One Engine. Multiple Launchers.</span></div>
        <h2 id="scene7-title" class="sd-h2">Keep the launcher and worlds you already trust.</h2>
        <p class="sd-copy mt-3">
          Select a launcher node to inspect how SculkDock locates its directories, shares existing assets/libraries cleanly, and adds one-click <code class="sd-mono">Open Legacy</code> handoff.
        </p>

        <div class="p-6 mt-6" data-plane="2">
          <div class="sd-tabs w-full" id="sdLauncherNodes" data-plane="4" role="tablist" aria-label="Supported Minecraft launchers">
            <button type="button" class="sd-tab is-active" data-launcher-key="tllegacy" role="tab" aria-selected="true">TL Legacy</button>
            <button type="button" class="sd-tab" data-launcher-key="tlauncher" role="tab" aria-selected="false">TLauncher</button>
            <button type="button" class="sd-tab" data-launcher-key="official" role="tab" aria-selected="false">Official</button>
            <button type="button" class="sd-tab" data-launcher-key="prism" role="tab" aria-selected="false">Prism</button>
            <button type="button" class="sd-tab" data-launcher-key="modrinth" role="tab" aria-selected="false">Modrinth App</button>
            <button type="button" class="sd-tab" data-launcher-key="custom" role="tab" aria-selected="false">D:/ E:/ Custom</button>
          </div>

          <div class="sd-grid-2 mt-5">
            <div class="mc-slot p-5" data-plane="4">
              <div class="sd-pixel" style="font-size:0.7rem;color:#56f2e2">Detected Instance Path</div>
              <h3 id="sdLauncherName" class="sd-h3 mt-2">TL Legacy (.tlauncher/legacy)</h3>
              <div id="sdLauncherPath" class="mc-well p-3 mt-4 sd-mono" style="font-size:0.82rem;color:#55ff55"></div>
            </div>
            <div class="mc-slot p-5" data-plane="4">
              <div class="sd-pixel" style="font-size:0.7rem;color:var(--mc-emerald-bright)">Shared Integration</div>
              <p id="sdLauncherNote" class="sd-copy mt-3" style="font-size:0.92rem"></p>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- SCENE 08 — CO-OP & FRIENDS SQUAD DUAL-NODE BRIDGE -->
    <section id="sdCoopSection" class="sd-scene sd-spatial-bay" aria-labelledby="scene8-title" data-reveal>
      <div class="sd-shell sd-grid-12">
        <div class="sd-col-5" data-plane="3">
          <div class="sd-scene-tag">${ICONS.lan}<span>08 · Co-Op & Friends Squad</span></div>
          <h2 id="scene8-title" class="sd-h2">Playing with friends shouldn't require a networking degree.</h2>
          <p class="sd-copy mt-4">
            Open your singleplayer world to LAN and SculkDock scans active Java ports via <code class="sd-mono">tasklist</code> and <code class="sd-mono">netstat</code>, binds a public relay, and syncs live endpoints to signed Friends Squad cards.
          </p>
          <div class="sd-tabs mt-5" id="sdCoopModes" role="tablist" aria-label="Co-Op relay architectures">
            <button type="button" class="sd-tab is-active" data-coop-mode="pinggy" role="tab" aria-selected="true">Pinggy TLS</button>
            <button type="button" class="sd-tab" data-coop-mode="bore" role="tab" aria-selected="false">Bore CLI</button>
            <button type="button" class="sd-tab" data-coop-mode="squad" role="tab" aria-selected="false">Friends Squad</button>
          </div>
        </div>

        <div class="sd-col-7" data-parallax="0.16">
          <div class="mc-panel p-6" data-plane="4">
            <div class="flex flex-wrap items-center justify-between gap-2 pb-4" style="border-bottom:2px solid #08090c">
              <span class="sd-pixel" style="font-size:0.76rem;color:#56f2e2">DUAL-PLAYER RELAY HORIZON</span>
              <span class="mc-badge mc-badge--cyan">ZERO ROUTER FORWARDING</span>
            </div>

            <div class="sd-coop-nodes mt-4 p-3 mc-slot" data-plane="5">
              <span class="mc-badge mc-badge--green">HOST LAN :25565</span>
              <div class="sd-coop-track" aria-hidden="true">
                <div id="sdCoopBridgeLine" class="sd-coop-fill sd-scrub-bar" style="transform:scaleX(0.2)"></div>
                <div class="sd-packet-dot"></div>
              </div>
              <span class="mc-badge mc-badge--cyan">FRIEND CLIENT</span>
            </div>

            <div class="mc-well p-4 mt-4">
              <div class="sd-pixel" style="font-size:0.68rem;color:var(--mc-ink-muted)">Public Join Endpoint Example</div>
              <div id="sdCoopEndpoint" class="sd-mono mt-1" style="font-size:0.95rem;color:#55ff55"></div>
              <div class="sd-pixel mt-3" style="font-size:0.68rem;color:var(--mc-ink-muted)">Transport Pipeline</div>
              <div id="sdCoopTransport" class="mt-1" style="font-size:0.88rem;color:var(--mc-ink)"></div>
            </div>
            <p id="sdCoopDetail" class="sd-copy mt-4" style="font-size:0.9rem"></p>
          </div>
        </div>
      </div>
    </section>

    <!-- SCENE 09 — SKIN STUDIO -->
    <section class="sd-scene sd-spatial-bay" aria-labelledby="scene9-title" data-reveal>
      <div class="sd-shell sd-grid-12">
        <div class="sd-col-6" data-parallax="-0.1">
          <div id="sdHomeSkinStage" class="sd-skin-stage" data-plane="4" aria-label="Interactive 3D Minecraft skin viewport">
            <div class="sd-pixel" style="font-size:0.75rem;color:var(--mc-ink-muted)">Loading 3D Skin Stage...</div>
          </div>
        </div>

        <div class="sd-col-6" data-plane="3">
          <div class="sd-scene-tag">${ICONS.skin}<span>09 · Skin Studio</span></div>
          <h2 id="scene9-title" class="sd-h2">Preview in 3D. Equip offline without credentials.</h2>
          <p class="sd-copy mt-4">
            Inspect Classic (4px) and Slim (3px) arm geometry in real time, then export cleanly as a standard offline Resource Pack inside SculkDock without touching Microsoft passwords.
          </p>
          <div id="sdHomeSkinControls" class="mt-5" style="display:grid;gap:12px">
            <div class="sd-tabs">
              <button type="button" class="sd-tab is-active" data-skin-preset="sculk-knight">Sculk Knight</button>
              <button type="button" class="sd-tab" data-skin-preset="emerald-nomad">Emerald</button>
              <button type="button" class="sd-tab" data-skin-preset="classic-steve">Steve</button>
            </div>
            <div class="flex flex-wrap gap-2">
              <button type="button" class="mc-btn mc-btn--sm is-active" data-skin-model="default">Classic 4px</button>
              <button type="button" class="mc-btn mc-btn--sm" data-skin-model="slim">Slim 3px</button>
              <button type="button" class="mc-btn-sculk mc-btn--sm" data-skin-pose="idle">Idle</button>
              <button type="button" class="mc-btn-sculk mc-btn--sm is-active" data-skin-pose="walk">Walk</button>
              <button type="button" class="mc-btn-sculk mc-btn--sm" data-skin-pose="run">Run</button>
            </div>
          </div>
          <div class="mt-5">
            <a href="/minecraft-skin-library" class="mc-btn">Open Full Username Search ${ICONS.arrow}</a>
          </div>
        </div>
      </div>
    </section>

    <!-- SCENE 10 — BUILT IN THE OPEN -->
    <section class="sd-scene sd-spatial-bay" aria-labelledby="scene10-title" data-reveal>
      <div class="sd-shell">
        <div class="sd-scene-tag">${ICONS.book}<span>10 · Open-Source Architecture</span></div>
        <h2 id="scene10-title" class="sd-h2">Transparent code. Verifiable binaries.</h2>
        <div class="sd-grid-3 mt-6">
          <div class="mc-panel p-6" data-plane="4">
            <h3 class="sd-h3">Context-Isolated Sandbox</h3>
            <p class="sd-copy mt-3" style="font-size:0.9rem">
              UI runs with <code class="sd-mono">nodeIntegration: false</code> and scoped preload IPC. Friends Squad keys stay sealed in Windows DPAPI <code class="sd-mono">safeStorage</code>.
            </p>
          </div>
          <div class="mc-panel p-6" data-plane="4">
            <h3 class="sd-h3">Cryptographic Digests</h3>
            <p class="sd-copy mt-3" style="font-size:0.9rem">
              Every installer release carries a verifiable SHA-256 hash and downloads check official Modrinth SHA-512 and Adoptium checksums.
            </p>
          </div>
          <div class="mc-panel p-6" data-plane="4">
            <h3 class="sd-h3">MIT & Open Telemetry</h3>
            <p class="sd-copy mt-3" style="font-size:0.9rem">
              MIT licensed with automated <a href="${RELEASE.scanRepoUrl}" target="_blank" rel="noopener noreferrer" style="color:#56f2e2;text-decoration:underline">ScanRepo analysis</a> (distinct from third-party audits) and clear <code class="sd-mono">SECURITY.md</code> reporting.
            </p>
          </div>
        </div>
      </div>
    </section>

    <!-- SCENE 11 — ELEVATED CLOSING MONOLITH -->
    <section class="sd-scene sd-spatial-bay" aria-labelledby="scene11-title" data-reveal>
      <div class="sd-shell">
        <div class="mc-panel-elevated sd-closing-monolith p-6" data-plane="4" style="text-align:center;padding-block:52px">
          <img src="./logo.svg" alt="SculkDock" width="56" height="56" style="margin:0 auto 18px">
          <h2 id="scene11-title" class="sd-display" style="font-size:clamp(1.65rem,3.6vw,2.75rem)">BREAK BLOCKS.<br>NOT YOUR MINECRAFT INSTALLATION.</h2>
          <p class="sd-lead mt-4" style="margin-inline:auto">
            Less configuring. More playing.
          </p>
          <div class="flex flex-wrap justify-center gap-3 mt-6">
            <a href="${RELEASE.downloadUrl}" class="mc-btn-green mc-btn--lg">
              ${ICONS.download}
              <span>Download v${RELEASE.version} (.exe)</span>
            </a>
            <a href="${RELEASE.repoUrl}" target="_blank" rel="noopener noreferrer" class="mc-btn mc-btn--lg">
              ${ICONS.github}
              <span>GitHub Repository</span>
            </a>
          </div>
        </div>
      </div>
    </section>
  `;

  return renderPage({
    pageKey: 'home',
    title: 'SculkDock — Open-Source Minecraft Mod Engine & Co-Op Suite',
    description:
      'Open-source Windows Minecraft mod engine featuring recursive Modrinth v2 dependency resolution, Crash Doctor diagnostics, optimization presets, 3D Skin Studio, and Pinggy/Bore Co-Op tunneling.',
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
