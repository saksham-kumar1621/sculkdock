import { ICONS, RELEASE, renderPage } from '../layout.mjs';

export function buildHomeHtml() {
  const bodyHtml = `
    <!-- SCENE 01 — THE AWAKENING -->
    <section class="sd-scene sd-scene--hero" aria-labelledby="hero-title">
      <div class="sd-shell sd-grid-hero">
        <div>
          <div class="flex flex-wrap items-center gap-2 mb-4" style="margin-bottom:18px">
            <span class="sd-pill sd-pill--emerald sd-mono">v${RELEASE.version} · Windows 10/11 x64</span>
            <span class="sd-pill sd-mono">MIT Open Source</span>
          </div>
          <h1 id="hero-title" class="sd-display">Minecraft.<br>Without the chaos.</h1>
          <p class="sd-lead mt-4">
            SculkDock discovers your existing Minecraft installations, resolves recursive Modrinth dependencies with SHA-512 checks, isolates crashes with Crash Doctor, and tunnels LAN worlds to friends with zero router configuration.
          </p>

          <div class="flex flex-wrap items-center gap-3 mt-6">
            <a href="${RELEASE.downloadUrl}" class="sd-btn sd-btn--primary">
              ${ICONS.download}
              <span>Download for Windows (.exe)</span>
            </a>
            <a href="/features" class="sd-btn sd-btn--secondary">
              <span>Explore Engine</span>
              ${ICONS.arrow}
            </a>
            <a href="/tutorial" class="sd-btn sd-btn--ghost">Quick Start Guide</a>
          </div>

          <div class="sd-stat-grid mt-8 pt-6" style="border-top:1px solid var(--sd-line)">
            <div>
              <div class="sd-mono" style="font-size:0.74rem;color:var(--sd-ink-muted)">Installer Package</div>
              <div class="sd-mono tabular-nums" style="font-size:0.95rem;color:var(--sd-ink)">${RELEASE.sizeMB} · NSIS x64</div>
            </div>
            <div>
              <div class="sd-mono" style="font-size:0.74rem;color:var(--sd-ink-muted)">Mod Pipeline</div>
              <div class="sd-mono" style="font-size:0.95rem;color:var(--sd-emerald-bright)">Modrinth v2 · SHA-512</div>
            </div>
            <div>
              <div class="sd-mono" style="font-size:0.74rem;color:var(--sd-ink-muted)">Legacy Hardware</div>
              <div class="sd-mono" style="font-size:0.95rem;color:var(--sd-cyan-bright)">Safe-GPU Auto-Fallback</div>
            </div>
          </div>
        </div>

        <div class="sd-hero-stage" id="sdHeroStage" aria-label="Interactive 3D SculkDock obsidian core preview">
          <div class="sd-hero-fallback">
            <img src="./logo.svg" alt="SculkDock geometric hexagonal emblem" width="210" height="210">
          </div>
          <div class="sd-hero-hud">
            <span>Obsidian Vault Core · Move pointer to orbit</span>
            <span style="color:var(--sd-emerald-bright)">Adaptive WebGL</span>
          </div>
        </div>
      </div>
    </section>

    <!-- SCENE 02 — THE PROBLEM -->
    <section class="sd-scene" aria-labelledby="scene2-title" data-reveal>
      <div class="sd-shell sd-grid-12">
        <div class="sd-col-5">
          <div class="sd-scene-index">02 · The Problem</div>
          <h2 id="scene2-title" class="sd-h2">Dependency hunting was never supposed to be a hobby.</h2>
          <p class="sd-copy mt-4">
            Modding Minecraft by hand usually means dropping mismatched JARs into the wrong profile folder, discovering missing libraries at launch, and staring at <code class="sd-mono">Exit Code 1</code> with no clean way back.
          </p>
          <div class="sd-tabs mt-6" id="sdChaosSwitch" role="tablist" aria-label="Compare manual installation vs SculkDock workflow">
            <button type="button" class="sd-tab" data-chaos-mode="chaos" role="tab" aria-selected="false">Manual Chaos</button>
            <button type="button" class="sd-tab is-active" data-chaos-mode="ordered" role="tab" aria-selected="true">SculkDock Order</button>
          </div>
        </div>

        <div class="sd-col-7">
          <div class="sd-surface p-6">
            <div class="flex flex-wrap items-center justify-between gap-3 pb-4" style="border-bottom:1px solid var(--sd-line)">
              <strong id="sdChaosStateTitle" style="font-family:var(--font-display);font-size:1.08rem">SculkDock transactional staging & dependency resolution</strong>
              <span id="sdChaosStateBadge" class="sd-pill sd-pill--emerald">Verified Graph</span>
            </div>
            <div id="sdChaosStateList" class="mt-4" style="display:grid;gap:10px"></div>
          </div>
        </div>
      </div>
    </section>

    <!-- SCENE 03 — MEET THE ENGINE (REAL APP UI) -->
    <section class="sd-scene" aria-labelledby="scene3-title" data-reveal>
      <div class="sd-shell">
        <div class="flex flex-wrap items-end justify-between gap-6">
          <div>
            <div class="sd-scene-index">03 · Meet the Engine</div>
            <h2 id="scene3-title" class="sd-h2">Built for control, captured directly from v${RELEASE.version}.</h2>
          </div>
          <div class="sd-tabs" id="sdShowcaseTabs" role="tablist" aria-label="SculkDock desktop views">
            <button type="button" class="sd-tab is-active" data-view="overview" role="tab" aria-selected="true">Overview</button>
            <button type="button" class="sd-tab" data-view="discover" role="tab" aria-selected="false">Discover</button>
            <button type="button" class="sd-tab" data-view="crash" role="tab" aria-selected="false">Crash Doctor</button>
            <button type="button" class="sd-tab" data-view="modpacks" role="tab" aria-selected="false">Modpacks</button>
            <button type="button" class="sd-tab" data-view="coop" role="tab" aria-selected="false">Co-Op Hub</button>
            <button type="button" class="sd-tab" data-view="friends" role="tab" aria-selected="false">Friends Squad</button>
            <button type="button" class="sd-tab" data-view="skins" role="tab" aria-selected="false">Skin Studio</button>
          </div>
        </div>

        <div class="sd-app-frame mt-6">
          <div class="sd-app-frame-bar">
            <span id="sdShowcaseBar">SculkDock v${RELEASE.version} — Overview & Dependency Pipeline</span>
            <span class="sd-pill sd-pill--emerald">Real Desktop Build Capture</span>
          </div>
          <img id="sdShowcaseImg" src="./assets/screens/overview.png" alt="SculkDock v${RELEASE.version} Overview workspace bound to Legacy Launcher MC 26.3 Fabric" width="1280" height="800" loading="lazy">
        </div>
        <p id="sdShowcaseCaption" class="sd-copy mt-4" style="color:var(--sd-ink-2)">
          Auto-binds active launcher instances, exposes JVM heap tuning, Crash Doctor status, and the integrated bottom Play Bar.
        </p>
      </div>
    </section>

    <!-- SCENE 04 — INTELLIGENT DEPENDENCY RESOLUTION -->
    <section class="sd-scene" aria-labelledby="scene4-title" data-reveal>
      <div class="sd-shell sd-grid-12">
        <div class="sd-col-5">
          <div class="sd-scene-index">04 · Dependency Resolution</div>
          <h2 id="scene4-title" class="sd-h2">One selection. Complete dependency tree.</h2>
          <p class="sd-copy mt-4">
            Select a mod below to inspect how SculkDock queries Modrinth v2, resolves transitive libraries recursively, and verifies cryptographic digests before staging files into <code class="sd-mono">mods/</code>.
          </p>
          <p class="sd-mono mt-3" style="font-size:0.78rem;color:var(--sd-ink-muted)">
            Interactive web simulation of the desktop Modrinth v2 resolver.
          </p>
          <div class="sd-tabs mt-5" id="sdDepSelect" role="tablist" aria-label="Select mod to inspect dependency graph">
            <button type="button" class="sd-tab is-active" data-dep-mod="iris" role="tab" aria-selected="true">Iris Shaders</button>
            <button type="button" class="sd-tab" data-dep-mod="sodium" role="tab" aria-selected="false">Sodium</button>
            <button type="button" class="sd-tab" data-dep-mod="create" role="tab" aria-selected="false">Create</button>
            <button type="button" class="sd-tab" data-dep-mod="voice" role="tab" aria-selected="false">Voice Chat</button>
          </div>
        </div>

        <div class="sd-col-7">
          <div class="sd-surface p-6">
            <svg viewBox="0 0 640 210" class="sd-graph-canvas" role="img" aria-label="Directed dependency graph diagram">
              <path d="M 185 105 C 245 105, 255 45, 340 45" class="sd-graph-edge is-active"/>
              <path d="M 185 105 L 340 105" class="sd-graph-edge is-active"/>
              <path d="M 185 105 C 245 105, 255 165, 340 165" class="sd-graph-edge is-active"/>
              <g class="sd-graph-node">
                <rect x="10" y="75" width="175" height="60" rx="10" fill="#101822" stroke="#45f99c" stroke-width="1.5"/>
                <text x="97" y="101" text-anchor="middle" fill="#67e8f9" font-size="11" font-family="JetBrains Mono, monospace">TARGET SELECTION</text>
                <text id="sdGraphRootLabel" x="97" y="121" text-anchor="middle" fill="#f1f5f9" font-size="13" font-weight="700" font-family="Space Grotesk, sans-serif">Iris Shaders 1.8.x</text>
              </g>
              <g>
                <rect x="340" y="20" width="286" height="48" rx="8" fill="#091017" stroke="rgba(148,163,184,0.32)"/>
                <text id="sdGraphDep1" x="358" y="49" fill="#f1f5f9" font-size="12.5" font-family="Plus Jakarta Sans, sans-serif">Sodium 0.6.x (Required)</text>
              </g>
              <g>
                <rect x="340" y="81" width="286" height="48" rx="8" fill="#091017" stroke="rgba(148,163,184,0.32)"/>
                <text id="sdGraphDep2" x="358" y="110" fill="#f1f5f9" font-size="12.5" font-family="Plus Jakarta Sans, sans-serif">Fabric API (Required)</text>
              </g>
              <g>
                <rect x="340" y="142" width="286" height="48" rx="8" fill="#091017" stroke="rgba(148,163,184,0.32)"/>
                <text id="sdGraphDep3" x="358" y="171" fill="#f1f5f9" font-size="12.5" font-family="Plus Jakarta Sans, sans-serif">Mod Menu (Optional UI)</text>
              </g>
            </svg>
            <div id="sdGraphLog" class="sd-well p-4 mt-4 sd-mono" style="font-size:0.78rem;color:var(--sd-emerald-bright);line-height:1.65"></div>
          </div>
        </div>
      </div>
    </section>

    <!-- SCENE 05 — CRASH DOCTOR -->
    <section class="sd-scene" aria-labelledby="scene5-title" data-reveal>
      <div class="sd-shell sd-grid-12">
        <div class="sd-col-6">
          <div class="sd-scene-index">05 · Crash Doctor</div>
          <h2 id="scene5-title" class="sd-h2">Minecraft crashed again? How unexpected.</h2>
          <p class="sd-copy mt-4">
            Instead of decoding forty lines of Java stack traces at midnight, inspect common dependency omissions, duplicate mod IDs, and Java bytecode mismatches cleanly—with a pre-fix Vault Snapshot armed before anything changes.
          </p>
          <p class="sd-copy mt-3" style="font-size:0.9rem;color:var(--sd-ink-muted)">
            Crash Doctor diagnoses documented loader, dependency, conflict, and runtime faults cleanly; unusual internal mod logic bugs remain transparently flagged with full log context.
          </p>
        </div>

        <div class="sd-col-6">
          <div class="sd-surface p-6">
            <div class="flex flex-wrap items-center justify-between gap-2 pb-4" style="border-bottom:1px solid var(--sd-line)">
              <div class="sd-tabs" id="sdCrashTabs" role="tablist" aria-label="Crash Doctor simulation cases">
                <button type="button" class="sd-tab is-active" data-crash-case="missing" role="tab" aria-selected="true">Missing Dep</button>
                <button type="button" class="sd-tab" data-crash-case="duplicate" role="tab" aria-selected="false">Duplicate ID</button>
                <button type="button" class="sd-tab" data-crash-case="java" role="tab" aria-selected="false">Java Mismatch</button>
              </div>
              <span id="sdCrashStatus" class="sd-pill sd-pill--amber">Missing Dependency Caught</span>
            </div>

            <pre id="sdCrashTrace" class="sd-well p-4 mt-4 sd-mono" style="margin-bottom:0;white-space:pre-wrap;font-size:0.8rem;color:var(--sd-red)"></pre>
            <div id="sdCrashFix" class="sd-well p-4 mt-3" style="font-size:0.9rem;color:var(--sd-ink-2)"></div>
          </div>
        </div>
      </div>
    </section>

    <!-- SCENE 06 — PERFORMANCE ENGINE -->
    <section class="sd-scene" aria-labelledby="scene6-title" data-reveal>
      <div class="sd-shell sd-grid-12">
        <div class="sd-col-5">
          <div class="sd-scene-index">06 · Performance Engine</div>
          <h2 id="scene6-title" class="sd-h2">Engineered for smooth frame pacing, honest about numbers.</h2>
          <p class="sd-copy mt-4">
            Actual FPS varies widely across CPUs, integrated vs discrete GPUs, render distance, and shaders. SculkDock skips exaggerated claims and pairs proven optimization stacks directly with your system's safe memory envelope.
          </p>
          <div class="sd-tabs mt-5" id="sdPerfStacks" role="tablist" aria-label="Optimization stack presets">
            <button type="button" class="sd-tab" data-perf-stack="vanilla" role="tab" aria-selected="false">Vanilla</button>
            <button type="button" class="sd-tab is-active" data-perf-stack="fps" role="tab" aria-selected="true">Pure FPS</button>
            <button type="button" class="sd-tab" data-perf-stack="shaders" role="tab" aria-selected="false">Iris Shaders</button>
            <button type="button" class="sd-tab" data-perf-stack="safegpu" role="tab" aria-selected="false">Safe-GPU</button>
          </div>
        </div>

        <div class="sd-col-7">
          <div class="sd-surface p-6">
            <h3 id="sdPerfStackTitle" class="sd-h3">Pure FPS Optimization Stack</h3>
            <p id="sdPerfStackMech" class="sd-copy mt-2" style="font-size:0.92rem"></p>

            <div class="mt-5" style="display:grid;gap:14px">
              <div>
                <div class="flex justify-between sd-mono" style="font-size:0.78rem;margin-bottom:6px">
                  <span>Illustrative Chunk Scheduling Efficiency</span>
                  <span style="color:var(--sd-emerald-bright)">Render Pipeline</span>
                </div>
                <div class="sd-meter-track"><div id="sdPerfBarChunk" class="sd-meter-fill"></div></div>
              </div>
              <div>
                <div class="flex justify-between sd-mono" style="font-size:0.78rem;margin-bottom:6px">
                  <span>Illustrative Heap Allocation Discipline</span>
                  <span style="color:var(--sd-cyan-bright)">Memory Overhead</span>
                </div>
                <div class="sd-meter-track"><div id="sdPerfBarMem" class="sd-meter-fill"></div></div>
              </div>
            </div>

            <div id="sdPerfModsList" class="flex flex-wrap gap-2 mt-5"></div>
            <p class="sd-mono mt-4" style="font-size:0.74rem;color:var(--sd-ink-muted)">
              Indicators above are illustrative engineering profiles based on mod behavior, not universal benchmark guarantees.
            </p>
          </div>
        </div>
      </div>
    </section>

    <!-- SCENE 07 — MULTI-LAUNCHER ECOSYSTEM -->
    <section class="sd-scene" aria-labelledby="scene7-title" data-reveal>
      <div class="sd-shell sd-grid-12">
        <div class="sd-col-6">
          <div class="sd-scene-index">07 · One Engine. Multiple Launchers.</div>
          <h2 id="scene7-title" class="sd-h2">Keep the launcher you already have.</h2>
          <p class="sd-copy mt-4">
            SculkDock does not force you to abandon existing worlds or re-download gigabytes of vanilla game assets. It discovers existing folders across drives, shares libraries cleanly, and lets you play directly or hand off to your preferred launcher.
          </p>
          <div class="flex flex-wrap gap-2 mt-6" id="sdLauncherNodes" role="tablist" aria-label="Supported Minecraft launchers">
            <button type="button" class="sd-tab is-active" data-launcher-key="tllegacy" role="tab" aria-selected="true">TL Legacy</button>
            <button type="button" class="sd-tab" data-launcher-key="tlauncher" role="tab" aria-selected="false">TLauncher</button>
            <button type="button" class="sd-tab" data-launcher-key="official" role="tab" aria-selected="false">Official Vanilla</button>
            <button type="button" class="sd-tab" data-launcher-key="prism" role="tab" aria-selected="false">Prism</button>
            <button type="button" class="sd-tab" data-launcher-key="modrinth" role="tab" aria-selected="false">Modrinth App</button>
            <button type="button" class="sd-tab" data-launcher-key="custom" role="tab" aria-selected="false">D:/ E:/ Custom</button>
          </div>
        </div>

        <div class="sd-col-6">
          <div class="sd-surface p-6">
            <div class="sd-mono" style="font-size:0.76rem;color:var(--sd-cyan-bright)">Detected Target</div>
            <h3 id="sdLauncherName" class="sd-h3 mt-1">TL Legacy (.tlauncher/legacy)</h3>
            <div id="sdLauncherPath" class="sd-well p-3 mt-4 sd-mono" style="font-size:0.8rem;color:var(--sd-emerald-bright);overflow-wrap:anywhere"></div>
            <p id="sdLauncherNote" class="sd-copy mt-4" style="font-size:0.92rem"></p>
          </div>
        </div>
      </div>
    </section>

    <!-- SCENE 08 — CO-OP WITHOUT THE DRAMA -->
    <section class="sd-scene" aria-labelledby="scene8-title" data-reveal>
      <div class="sd-shell sd-grid-12">
        <div class="sd-col-5">
          <div class="sd-scene-index">08 · Co-Op & Friends Squad</div>
          <h2 id="scene8-title" class="sd-h2">Playing with friends shouldn't require a networking degree.</h2>
          <p class="sd-copy mt-4">
            Open your singleplayer world to LAN, and SculkDock automatically detects the active Java listening port via <code class="sd-mono">tasklist</code> and <code class="sd-mono">netstat</code>, binds a public TLS relay, and lets trusted Friends Squad peers join cleanly.
          </p>
          <div class="sd-tabs mt-5" id="sdCoopModes" role="tablist" aria-label="Co-Op relay architectures">
            <button type="button" class="sd-tab is-active" data-coop-mode="pinggy" role="tab" aria-selected="true">Pinggy OpenSSH</button>
            <button type="button" class="sd-tab" data-coop-mode="bore" role="tab" aria-selected="false">Bore CLI</button>
            <button type="button" class="sd-tab" data-coop-mode="squad" role="tab" aria-selected="false">Friends Squad</button>
          </div>
        </div>

        <div class="sd-col-7">
          <div class="sd-surface p-6">
            <div class="flex flex-wrap items-center justify-between gap-2 pb-4" style="border-bottom:1px solid var(--sd-line)">
              <span class="sd-mono" style="font-size:0.8rem;color:var(--sd-cyan-bright)">Live Relay Handshake</span>
              <span class="sd-pill sd-pill--emerald">Zero Router Port-Forwarding</span>
            </div>
            <div class="sd-well p-4 mt-4">
              <div class="sd-mono" style="font-size:0.74rem;color:var(--sd-ink-muted)">Public Join Endpoint Example</div>
              <div id="sdCoopEndpoint" class="sd-mono mt-1" style="font-size:0.95rem;color:var(--sd-emerald-bright);overflow-wrap:anywhere"></div>
              <div class="sd-mono mt-3" style="font-size:0.74rem;color:var(--sd-ink-muted)">Transport Stack</div>
              <div id="sdCoopTransport" style="font-size:0.88rem;color:var(--sd-ink);margin-top:2px"></div>
            </div>
            <p id="sdCoopDetail" class="sd-copy mt-4" style="font-size:0.9rem"></p>
          </div>
        </div>
      </div>
    </section>

    <!-- SCENE 09 — THE SKIN STUDIO -->
    <section class="sd-scene" aria-labelledby="scene9-title" data-reveal>
      <div class="sd-shell sd-grid-12">
        <div class="sd-col-5">
          <div class="sd-scene-index">09 · Skin Studio</div>
          <h2 id="scene9-title" class="sd-h2">Preview in 3D. Apply offline without touching credentials.</h2>
          <p class="sd-copy mt-4">
            Switch seamlessly between Classic (4px) and Slim (3px) models, inspect walk/run animations in 360° 3D, or package any skin PNG inside the desktop app as a clean offline Resource Pack with automatic backups.
          </p>
          <div id="sdHomeSkinControls" class="mt-5" style="display:grid;gap:12px">
            <div class="flex flex-wrap gap-2">
              <button type="button" class="sd-tab is-active" data-skin-preset="sculk-knight">Sculk Knight</button>
              <button type="button" class="sd-tab" data-skin-preset="emerald-nomad">Emerald Nomad</button>
              <button type="button" class="sd-tab" data-skin-preset="classic-steve">Steve</button>
            </div>
            <div class="flex flex-wrap gap-2">
              <button type="button" class="sd-btn sd-btn--ghost sd-btn--sm is-active" data-skin-model="default">Classic 4px</button>
              <button type="button" class="sd-btn sd-btn--ghost sd-btn--sm" data-skin-model="slim">Slim 3px</button>
              <button type="button" class="sd-btn sd-btn--ghost sd-btn--sm" data-skin-pose="idle">Idle</button>
              <button type="button" class="sd-btn sd-btn--ghost sd-btn--sm is-active" data-skin-pose="walk">Walk</button>
              <button type="button" class="sd-btn sd-btn--ghost sd-btn--sm" data-skin-pose="run">Run</button>
            </div>
          </div>
          <div class="mt-5">
            <a href="/minecraft-skin-library" class="sd-btn sd-btn--secondary sd-btn--sm">
              <span>Open Full Username Search & Studio</span>
              ${ICONS.arrow}
            </a>
          </div>
        </div>

        <div class="sd-col-7">
          <div id="sdHomeSkinStage" class="sd-skin-stage" aria-label="Interactive 3D Minecraft character preview">
            <div class="sd-mono" style="font-size:0.8rem;color:var(--sd-ink-muted)">Loading 3D preview when in view...</div>
          </div>
        </div>
      </div>
    </section>

    <!-- SCENE 10 — BUILT IN THE OPEN -->
    <section class="sd-scene" aria-labelledby="scene10-title" data-reveal>
      <div class="sd-shell">
        <div class="sd-scene-index">10 · Built in the Open</div>
        <h2 id="scene10-title" class="sd-h2">Good software gives users control.</h2>
        <p class="sd-lead mt-3">Every binary claim is backed by inspectable TypeScript & Electron source code.</p>

        <div class="sd-grid-3 mt-8">
          <div class="sd-surface p-6">
            <h3 class="sd-h3">Context-Isolated IPC Sandbox</h3>
            <p class="sd-copy mt-2" style="font-size:0.9rem">
              Renderer UI runs sandboxed with <code class="sd-mono">nodeIntegration: false</code> and structured preload bridges. Sensitive Ed25519 keys stay sealed inside Windows DPAPI <code class="sd-mono">safeStorage</code>.
            </p>
          </div>
          <div class="sd-surface p-6">
            <h3 class="sd-h3">Verified File Integrity</h3>
            <p class="sd-copy mt-2" style="font-size:0.9rem">
              Downloads stream directly from official Modrinth CDNs and Adoptium Eclipse Temurin with SHA-512 / SHA-256 verification before entering your game folder.
            </p>
          </div>
          <div class="sd-surface p-6">
            <h3 class="sd-h3">Transparent Security Model</h3>
            <p class="sd-copy mt-2" style="font-size:0.9rem">
              MIT licensed with automated <a href="${RELEASE.scanRepoUrl}" target="_blank" rel="noopener noreferrer" style="color:var(--sd-cyan-bright);text-decoration:underline">ScanRepo telemetry</a> (not a substitute for independent security audits) and clear <code class="sd-mono">SECURITY.md</code> disclosure paths.
            </p>
          </div>
        </div>
      </div>
    </section>

    <!-- SCENE 11 — THE FINAL INVITATION -->
    <section class="sd-scene" aria-labelledby="scene11-title" data-reveal>
      <div class="sd-shell" style="text-align:center">
        <img src="./logo.svg" alt="SculkDock" width="56" height="56" style="margin:0 auto 20px">
        <h2 id="scene11-title" class="sd-display" style="font-size:clamp(2.1rem,4.4vw,3.6rem)">Less configuring.<br>More playing.</h2>
        <p class="sd-lead mt-4" style="margin-inline:auto">
          Break blocks. Not your Minecraft installation.
        </p>
        <div class="flex flex-wrap justify-center gap-3 mt-6">
          <a href="${RELEASE.downloadUrl}" class="sd-btn sd-btn--primary">
            ${ICONS.download}
            <span>Download v${RELEASE.version} (.exe)</span>
          </a>
          <a href="${RELEASE.repoUrl}" target="_blank" rel="noopener noreferrer" class="sd-btn sd-btn--secondary">
            ${ICONS.github}
            <span>Inspect Source on GitHub</span>
          </a>
          <a href="/tutorial" class="sd-btn sd-btn--ghost">7-Step Quick Start</a>
        </div>
      </div>
    </section>
  `;

  return renderPage({
    pageKey: 'home',
    title: 'SculkDock — Open-Source Minecraft Mod Engine & Co-Op Suite',
    description:
      'Open-source Windows Minecraft mod engine with recursive Modrinth v2 dependency resolution, Crash Doctor diagnostics, optimization presets, 3D Skin Studio, and Pinggy/Bore Co-Op TCP tunneling.',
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
