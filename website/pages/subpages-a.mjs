import { ICONS, RELEASE, renderPage } from '../layout.mjs';

export function buildFeaturesHtml() {
  const bodyHtml = `
    <!-- SECTION 1 — HERO: ENGINEERING LABORATORY + EXPLODED ENGINE CUBE (38.2% Copy / 61.8% 3D Engine) -->
    <section class="sd-feat-hero" aria-labelledby="feat-title">
      <div class="sd-feat-blueprint" aria-hidden="true"></div>
      <div class="sd-shell sd-shell--wide sd-feat-hero-grid">
        <div>
          <span class="sd-kicker sd-kicker--accent">Engineering Lab &middot; v${RELEASE.version}</span>
          <h1 id="feat-title" class="sd-display mt-4">Built for everything<br><span class="sd-accent-sculk">that can go wrong.</span></h1>
          <p class="sd-lead mt-4">
            Inspect how SculkDock isolates missing transitive dependencies, duplicate renderers, Java classfile mismatches, legacy WDDM iGPU hangs, and locked-down home routers before they break your world.
          </p>
          <div class="flex flex-wrap gap-3 mt-6">
            <a href="#sdFeatCrashLab" class="sd-btn sd-btn--primary sd-btn--lg">Open Crash Doctor Lab</a>
            <a href="/download" class="sd-btn sd-btn--secondary sd-btn--lg">${ICONS.download} <span>Download v${RELEASE.version}</span></a>
          </div>
        </div>

        <div class="sd-cube-lab" aria-label="Interactive 3D exploded mechanical voxel engine">
          <div class="flex items-center justify-between gap-2 pb-3" style="border-bottom:1px solid var(--border)">
            <span class="sd-kicker sd-kicker--accent">3D Mechanical Voxel Engine</span>
            <button type="button" id="sdFeatExplodeBtn" class="sd-btn sd-btn--secondary sd-btn--sm" aria-pressed="true">Assemble / Explode</button>
          </div>
          <div class="sd-cube-stage mt-3">
            <div id="sdFeatEngineViewport" class="sd-engine-viewport" role="region" aria-label="Interactive 3D voxel engine layers">
              <img
                id="sdFeatEngineFallback"
                src="./assets/art/sculkdock-core.webp"
                alt="SculkDock 3D modular voxel engine core"
                width="960"
                height="960"
                class="sd-engine-fallback-img"
              >
            </div>
          </div>
          <div class="sd-underline-tabs mt-3" id="sdFeatCube" role="tablist" aria-label="Select engine physical layer">
            <span class="sd-underline-indicator" aria-hidden="true"></span>
            <button type="button" class="sd-underline-tab sd-underline-tab--compact is-active" data-cube-layer="ipc" role="tab" aria-selected="true" aria-pressed="true"><span>01 · IPC</span></button>
            <button type="button" class="sd-underline-tab sd-underline-tab--compact" data-cube-layer="crash" role="tab" aria-selected="false" aria-pressed="false"><span>02 · Crash</span></button>
            <button type="button" class="sd-underline-tab sd-underline-tab--compact" data-cube-layer="deps" role="tab" aria-selected="false" aria-pressed="false"><span>03 · Modrinth</span></button>
            <button type="button" class="sd-underline-tab sd-underline-tab--compact" data-cube-layer="coop" role="tab" aria-selected="false" aria-pressed="false"><span>04 · Co-Op</span></button>
          </div>
          <div id="sdFeatCubeInfo" class="sd-cube-readout">
            Preload-bridged renderer with <code class="sd-mono">nodeIntegration: false</code> and automatic SwiftShader <code class="sd-mono">--safe-gpu</code> driver recovery.
          </div>
        </div>
      </div>
    </section>

    <!-- SECTION 2 — 3-PANE INTERACTIVE CRASH DOCTOR WORKSPACE -->
    <section id="sdFeatCrashLab" class="sd-scene sd-spatial-bay" aria-labelledby="feat-crash-title">
      <div class="sd-shell sd-shell--wide">
        <div class="sd-grid-2" style="align-items:end">
          <div>
            <h2 id="feat-crash-title" class="sd-h2">Interactive Crash Doctor Sandbox</h2>
          </div>
          <p class="sd-lead">
            Step through documented Minecraft startup faults to preview how Crash Doctor parses <code class="sd-mono">latest.log</code> without modifying your local game files.
          </p>
        </div>

        <div class="sd-crash-app" data-plane="4">
          <div class="sd-crash-app-head">
            <div class="sd-meta-strip">
              <span class="sd-meta-inline" style="color:var(--status-warning)"><i class="sd-status-dot sd-status-dot--amber" aria-hidden="true"></i>Simulated latest.log Sandbox</span>
              <span aria-hidden="true">&middot;</span>
              <span>Interactive browser simulation &mdash; desktop app scans real instance logs on Windows</span>
            </div>
            <span class="sd-meta-inline" style="color:var(--accent-primary)" id="sdFeatCrashBadge">Rule: Missing Dependency</span>
          </div>

          <div class="sd-crash-app-grid">
            <!-- Left Panel (61.8%): Compact Terminal + Scenario Selector + Highlighted Log -->
            <div class="sd-crash-pane-left">
              <div class="sd-crash-term-bar">
                <span class="sd-mono" style="font-size:0.78rem;color:var(--text-secondary)" id="sdFeatLogFile">Sample Log · logs/latest.log</span>
                <span style="font-size:0.78rem;font-weight:500;color:var(--accent-primary)" id="sdFeatCrashScanStat">Parser Scan Complete</span>
              </div>

              <div class="sd-underline-tabs" id="sdFeatCrashTabs" role="tablist" aria-label="Crash Doctor fault scenarios">
                <span class="sd-underline-indicator" aria-hidden="true"></span>
                <button type="button" class="sd-underline-tab sd-underline-tab--compact is-active" data-feat-crash="dep" role="tab" aria-selected="true"><span>Missing Dependency</span></button>
                <button type="button" class="sd-underline-tab sd-underline-tab--compact" data-feat-crash="conflict" role="tab" aria-selected="false"><span>Duplicate Mod ID</span></button>
                <button type="button" class="sd-underline-tab sd-underline-tab--compact" data-feat-crash="java" role="tab" aria-selected="false"><span>Java Mismatch</span></button>
                <button type="button" class="sd-underline-tab sd-underline-tab--compact" data-feat-crash="loader" role="tab" aria-selected="false"><span>Loader Mixup</span></button>
              </div>

              <div id="sdFeatLogLines" class="sd-crash-log-lines" role="log" aria-label="Simulated latest.log lines"></div>

              <div class="sd-crash-context-note">
                <span id="sdFeatCrashContext">Context: Fabric 1.21.4 loader bootstrap dependency check</span>
                <span style="color:var(--text-muted)">0 local files altered</span>
              </div>
            </div>

            <!-- Right Panel (38.2%): Diagnosis, Solution, Recovery & Repaired 3-Step Pipeline -->
            <div id="sdFeatCrashOut" class="sd-crash-pane-right"></div>
          </div>

          <!-- Expandable Real Desktop Screenshot -->
          <details class="sd-crash-preview-toggle">
            <summary>
              <span>Inspect Real Desktop Capture · Crash Doctor Modal (v${RELEASE.version})</span>
              <span class="sd-meta-inline" style="color:var(--accent-primary);font-size:0.82rem">Expand Screenshot</span>
            </summary>
            <div class="sd-app-frame mt-4">
              <div class="sd-app-frame-bar">
                <span>SculkDock v${RELEASE.version} — Crash Doctor Pre-Flight Verification</span>
                <span class="sd-meta-inline" style="color:var(--accent-primary)"><i class="sd-status-dot sd-status-dot--accent" aria-hidden="true"></i>Authentic Build Capture</span>
              </div>
              <img src="./assets/screens/crash-doctor.png" alt="Real capture of SculkDock Crash Doctor running inside Windows desktop build" width="1280" height="800" loading="lazy">
            </div>
          </details>
        </div>
      </div>
    </section>

    <!-- SECTION 3 — SYMMETRICAL CORE ARCHITECTURE SYSTEMS (2 COLS x 3 ROWS) -->
    <section class="sd-scene sd-spatial-bay" aria-labelledby="feat-systems-title">
      <div class="sd-shell sd-shell--wide">
        <div class="sd-sys-section-intro">
          <h2 id="feat-systems-title" class="sd-h2">Core Architecture Systems</h2>
          <p class="sd-lead mt-4">
            Six engineered hardware and file-system subsystems built for real Windows environments, isolated Java runtimes, and CGNAT-ready multiplayer.
          </p>
        </div>

        <div class="sd-feat-sys-grid">
          <!-- 1. Zero-Freeze Async Verifier -->
          <article class="sd-sys-card" id="sdSysVerifier" data-plane="4">
            <div class="sd-sys-editorial">
              <div class="sd-sys-name">Zero-Freeze Async Verifier</div>
              <h3 class="sd-sys-title">Verify without slowing down.</h3>
              <p class="sd-sys-desc">
                Checks thousands of game assets asynchronously in the background so Windows stays responsive instead of locking up before launch.
              </p>
              <div class="sd-sys-controls">
                <button type="button" class="sd-sys-trigger" id="sdVerifierScanBtn">Run verification scan</button>
                <details class="sd-sys-details">
                  <summary>Technical details</summary>
                  <div class="sd-sys-details-body">
                    <p>Runs size pre-checks before streaming hashes and yields the Node event loop every 200 assets so UI frames never freeze.</p>
                    <code class="sd-sys-code">fs.stat pre-check &middot; SHA-1 stream &middot; setImmediate yield (200 files)</code>
                  </div>
                </details>
              </div>
            </div>

            <div class="sd-sys-canvas sd-sys-canvas--verifier" tabindex="0" role="region" aria-label="Interactive verification scanner demonstration">
              <div class="sd-sys-art-wrap">
                <img
                  src="./assets/art/sys-verifier-chamber.webp"
                  alt="Isometric dark obsidian voxel verification chamber with glowing cyan scanning beam"
                  width="1200"
                  height="675"
                  loading="lazy"
                  decoding="async"
                  class="sd-sys-art-img"
                >
                <svg class="sd-sys-overlay" viewBox="0 0 480 270" aria-hidden="true">
                  <defs>
                    <linearGradient id="sdScanPlaneGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stop-color="#36F1D0" stop-opacity="0"/>
                      <stop offset="50%" stop-color="#36F1D0" stop-opacity="0.45"/>
                      <stop offset="100%" stop-color="#36F1D0" stop-opacity="0"/>
                    </linearGradient>
                  </defs>
                  <!-- Active laser plane inside isometric gate -->
                  <rect class="sd-scan-beam" x="228" y="64" width="24" height="128" rx="12" fill="url(#sdScanPlaneGrad)"/>
                  <!-- Travelling isometric file cubes entering unverified left -> illuminated right -->
                  <g class="sd-scan-cube sd-scan-cube--1">
                    <polygon points="0,-7 11,-1 0,5 -11,-1" fill="#465872" stroke="#36F1D0" stroke-width="0.9"/>
                    <polygon points="-11,-1 0,5 0,15 -11,9" fill="#1A2433"/>
                    <polygon points="11,-1 0,5 0,15 11,9" fill="#29384D"/>
                  </g>
                  <g class="sd-scan-cube sd-scan-cube--2">
                    <polygon points="0,-7 11,-1 0,5 -11,-1" fill="#36F1D0" fill-opacity="0.82" stroke="#A7FFF0" stroke-width="0.9"/>
                    <polygon points="-11,-1 0,5 0,15 -11,9" fill="#134C48"/>
                    <polygon points="11,-1 0,5 0,15 11,9" fill="#1E7B73"/>
                  </g>
                  <g class="sd-scan-cube sd-scan-cube--3">
                    <polygon points="0,-6 9,-1 0,4 -9,-1" fill="#36F1D0" fill-opacity="0.58" stroke="#36F1D0" stroke-width="0.8"/>
                    <polygon points="-9,-1 0,4 0,12 -9,7" fill="#103638"/>
                    <polygon points="9,-1 0,4 0,12 9,7" fill="#185457"/>
                  </g>
                </svg>
              </div>
              <div class="sd-sys-caption" id="sdVerifierStatus">Hover or trigger scan to pass voxel asset blocks through the async check plane</div>
            </div>
          </article>

          <!-- 2. Vault Snapshots -->
          <article class="sd-sys-card" id="sdSysVault" data-plane="4">
            <div class="sd-sys-editorial">
              <div class="sd-sys-name">Vault Snapshots</div>
              <h3 class="sd-sys-title">Every change has a way back.</h3>
              <p class="sd-sys-desc">
                Captures restorable checkpoints of your mods and configuration files before repairs while keeping world saves completely isolated.
              </p>
              <div class="sd-sys-controls">
                <button type="button" class="sd-sys-trigger" id="sdVaultInspectBtn" aria-pressed="false">Separate snapshot layers</button>
                <details class="sd-sys-details">
                  <summary>Technical details</summary>
                  <div class="sd-sys-details-body">
                    <p>Content-addressed checkpoints track <code class="sd-mono">mods/</code> and <code class="sd-mono">config/</code> prior to automated changes; world <code class="sd-mono">saves/</code> remain excluded and untouched.</p>
                    <code class="sd-sys-code">snap-pre-fix &middot; mods/ + config/ checkpoint &middot; saves/ excluded</code>
                  </div>
                </details>
              </div>
            </div>

            <div class="sd-sys-canvas sd-sys-canvas--vault" tabindex="0" role="region" aria-label="Interactive layered snapshot diorama showing mods, config, and isolated world saves">
              <svg class="sd-vault-svg" viewBox="0 0 480 264" aria-hidden="true">
                <defs>
                  <radialGradient id="sdVaultFloorGlow" cx="38%" cy="82%" r="45%">
                    <stop offset="0%" stop-color="#36F1D0" stop-opacity="0.16"/>
                    <stop offset="65%" stop-color="#648BFF" stop-opacity="0.06"/>
                    <stop offset="100%" stop-color="#10161E" stop-opacity="0"/>
                  </radialGradient>
                  <linearGradient id="sdVaultBeamGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#36F1D0" stop-opacity="0.95"/>
                    <stop offset="100%" stop-color="#648BFF" stop-opacity="0.25"/>
                  </linearGradient>
                </defs>
                <ellipse cx="182" cy="224" rx="140" ry="32" fill="url(#sdVaultFloorGlow)"/>

                <!-- Recovery beam between tracked layers (mods & config only) -->
                <line class="sd-vault-beam" x1="182" y1="74" x2="182" y2="152" stroke="url(#sdVaultBeamGrad)" stroke-width="2" stroke-dasharray="4 4"/>

                <!-- Bottom Layer: saves/ Protected & Untouched -->
                <g class="sd-vault-layer sd-vault-layer--saves">
                  <polygon points="182,158 296,193 182,228 68,193" fill="#151D28" stroke="rgba(255,255,255,0.18)" stroke-width="1.2"/>
                  <polygon points="68,193 182,228 182,244 68,209" fill="#0B1017"/>
                  <polygon points="296,193 182,228 182,244 296,209" fill="#0F1620"/>
                  <polygon points="182,169 266,195 182,221 98,195" fill="none" stroke="rgba(160,172,188,0.22)" stroke-width="1"/>
                  <line x1="296" y1="196" x2="328" y2="196" stroke="rgba(160,172,188,0.38)" stroke-width="1" stroke-dasharray="3 3"/>
                  <circle cx="328" cy="196" r="2.5" fill="#A0ACBC"/>
                  <text x="338" y="193" fill="#D5DCE6" font-family="var(--font-mono)" font-size="12.5" font-weight="600">saves/</text>
                  <text x="338" y="209" fill="#929CAB" font-family="var(--font-sans)" font-size="11.5">Protected &amp; untouched</text>
                </g>

                <!-- Middle Layer: config/ Diff Tracked -->
                <g class="sd-vault-layer sd-vault-layer--config">
                  <polygon points="182,106 290,139 182,172 74,139" fill="#1B2639" stroke="rgba(100,139,255,0.58)" stroke-width="1.3"/>
                  <polygon points="74,139 182,172 182,187 74,154" fill="#0F182A"/>
                  <polygon points="290,139 182,172 182,187 290,154" fill="#152238"/>
                  <polygon points="182,116 260,140 182,164 104,140" fill="rgba(100,139,255,0.08)" stroke="rgba(100,139,255,0.36)" stroke-width="1"/>
                  <rect x="92" y="152" width="18" height="3" rx="1.5" fill="#648BFF" transform="skewY(17)"/>
                  <line x1="290" y1="142" x2="328" y2="142" stroke="rgba(100,139,255,0.55)" stroke-width="1" stroke-dasharray="3 3"/>
                  <circle cx="328" cy="142" r="2.5" fill="#648BFF"/>
                  <text x="338" y="139" fill="#F4F7FA" font-family="var(--font-mono)" font-size="12.5" font-weight="600">config/</text>
                  <text x="338" y="155" fill="#9BB4FF" font-family="var(--font-sans)" font-size="11.5">Snapshot diff tracked</text>
                </g>

                <!-- Top Layer: mods/ Highlighted Active Checkpoint -->
                <g class="sd-vault-layer sd-vault-layer--mods">
                  <polygon points="182,54 284,86 182,118 80,86" fill="#16343D" stroke="#36F1D0" stroke-width="1.6"/>
                  <polygon points="80,86 182,118 182,133 80,101" fill="#0C2127"/>
                  <polygon points="284,86 182,118 182,133 284,101" fill="#122E37"/>
                  <polygon points="182,63 255,86 182,109 109,86" fill="rgba(54,241,208,0.14)" stroke="rgba(54,241,208,0.52)" stroke-width="1"/>
                  <rect x="98" y="99" width="22" height="3.5" rx="1.5" fill="#36F1D0" transform="skewY(17)"/>
                  <line x1="284" y1="88" x2="328" y2="88" stroke="rgba(54,241,208,0.68)" stroke-width="1" stroke-dasharray="3 3"/>
                  <circle cx="328" cy="88" r="3" fill="#36F1D0"/>
                  <text x="338" y="85" fill="#F4F7FA" font-family="var(--font-mono)" font-size="13" font-weight="700">mods/</text>
                  <text x="338" y="101" fill="#36F1D0" font-family="var(--font-sans)" font-size="11.5" font-weight="600">Active Checkpoint</text>
                </g>
              </svg>
              <div class="sd-sys-caption" id="sdVaultStatus">Hover or toggle inspection to separate restorable config &amp; mod layers above isolated saves</div>
            </div>
          </article>

          <!-- 3. Portable Temurin Java -->
          <article class="sd-sys-card" id="sdSysJava" data-plane="4" data-java-active="21">
            <div class="sd-sys-editorial">
              <div class="sd-sys-name">Portable Temurin Java</div>
              <h3 class="sd-sys-title">The right Java, already inside.</h3>
              <p class="sd-sys-desc">
                Installs verified Eclipse Temurin runtimes quietly inside local AppData per Minecraft profile with no System PATH edits or admin prompts.
              </p>

              <div class="sd-sys-java-bar">
                <div class="sd-underline-tabs" id="sdFeatJavaPicker" role="tablist" aria-label="Portable Temurin Java runtime selector">
                  <span class="sd-underline-indicator" aria-hidden="true"></span>
                  <button type="button" class="sd-underline-tab sd-underline-tab--compact" data-java-ver="8" role="tab" aria-selected="false"><span>Java 8</span></button>
                  <button type="button" class="sd-underline-tab sd-underline-tab--compact" data-java-ver="17" role="tab" aria-selected="false"><span>Java 17</span></button>
                  <button type="button" class="sd-underline-tab sd-underline-tab--compact is-active" data-java-ver="21" role="tab" aria-selected="true"><span>Java 21</span></button>
                </div>
                <div id="sdFeatJavaInfo" class="sd-sys-java-compat">Temurin 21 JRE &middot; Minecraft 1.20.5 &ndash; 26.x</div>
              </div>

              <div class="sd-sys-controls">
                <details class="sd-sys-details">
                  <summary>Technical details</summary>
                  <div class="sd-sys-details-body">
                    <p>Selects clean SHA-256 verified Adoptium Eclipse Temurin JRE builds per instance without touching global environment variables.</p>
                    <code class="sd-sys-code" id="sdFeatJavaPath">%LOCALAPPDATA%\\SculkDock\\java\\temurin-21 &middot; Zero UAC</code>
                  </div>
                </details>
              </div>
            </div>

            <div class="sd-sys-canvas sd-sys-canvas--java">
              <div class="sd-sys-art-wrap">
                <div class="sd-java-core-aura" aria-hidden="true"></div>
                <img
                  src="./assets/art/sys-java-core.webp"
                  alt="Isometric dark obsidian and machined slate Java runtime core"
                  width="1200"
                  height="675"
                  loading="lazy"
                  decoding="async"
                  class="sd-sys-art-img sd-java-core-img"
                >
                <div class="sd-java-badge-overlay" aria-hidden="true">
                  <span class="sd-java-ring-num" id="sdFeatJavaNum">21</span>
                  <span class="sd-java-ring-sub" id="sdFeatJavaSub">Temurin LTS</span>
                </div>
              </div>
              <div class="sd-sys-caption" id="sdFeatJavaStageCaption">Runtime 21 selected &middot; Active classfile target for modern Fabric and NeoForge</div>
            </div>
          </article>

          <!-- 4. Co-Op TCP Relay -->
          <article class="sd-sys-card" id="sdSysCoop" data-plane="4">
            <div class="sd-sys-editorial">
              <div class="sd-sys-name">Co-Op TCP Relay</div>
              <h3 class="sd-sys-title">Bring your worlds together.</h3>
              <p class="sd-sys-desc">
                Turns Open to LAN singleplayer worlds into encrypted joinable sessions over home routers and restricted Wi-Fi with zero port forwarding.
              </p>
              <div class="sd-sys-controls">
                <button type="button" class="sd-sys-trigger" id="sdCoopPulseBtn">Pulse relay bridge</button>
                <details class="sd-sys-details">
                  <summary>Technical details</summary>
                  <div class="sd-sys-details-body">
                    <p>Detects live Open to LAN Java listening ports and streams TCP over TLS:443 via native OpenSSH Pinggy, embedded <code class="sd-mono">ssh2</code> fallback, or Bore CLI.</p>
                    <code class="sd-sys-code">tasklist + netstat port scan &middot; Pinggy TLS:443 / ssh2 / Bore</code>
                  </div>
                </details>
              </div>
            </div>

            <div class="sd-sys-canvas sd-sys-canvas--coop" tabindex="0" role="region" aria-label="Connected voxel worlds bridged by encrypted Co-Op relay">
              <div class="sd-sys-art-wrap sd-sys-art-wrap--wide">
                <img
                  src="./assets/art/coop-voxel-bridge.webp"
                  alt="Two centered isometric Minecraft islands linked by a glowing cyan Co-Op energy bridge"
                  width="1200"
                  height="675"
                  loading="lazy"
                  decoding="async"
                  class="sd-sys-art-img sd-sys-art-img--coop"
                >
                <svg class="sd-sys-overlay" viewBox="0 0 480 270" aria-hidden="true">
                  <defs>
                    <filter id="sdCoopGlow" x="-40%" y="-40%" width="180%" height="180%">
                      <feGaussianBlur stdDeviation="2.5" result="blur"/>
                      <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
                    </filter>
                  </defs>
                  <!-- Subtle energy signals travelling across the bridge span -->
                  <path id="sdCoopPath" d="M 190 156 L 296 106" fill="none" stroke="rgba(54,241,208,0.35)" stroke-width="1.5" stroke-dasharray="4 6"/>
                  <circle class="sd-bridge-signal sd-bridge-signal--1" r="4" fill="#A7FFF0" filter="url(#sdCoopGlow)">
                    <animateMotion dur="2.8s" repeatCount="indefinite" path="M 190 156 L 296 106"/>
                  </circle>
                  <circle class="sd-bridge-signal sd-bridge-signal--2" r="3" fill="#36F1D0" opacity="0.85">
                    <animateMotion dur="2.8s" begin="1.4s" repeatCount="indefinite" path="M 296 106 L 190 156"/>
                  </circle>
                </svg>
              </div>
              <div class="sd-sys-caption" id="sdCoopRelayCaption">Encrypted TLS :443 tunnel bridging Host LAN to remote friend clients</div>
            </div>
          </article>

          <!-- 5. Friends Squad -->
          <article class="sd-sys-card" id="sdSysFriends" data-plane="4">
            <div class="sd-sys-editorial">
              <div class="sd-sys-name">Friends Squad</div>
              <h3 class="sd-sys-title">Your squad, one connection away.</h3>
              <p class="sd-sys-desc">
                Pair once with local cryptographic friend cards to see active Co-Op worlds and connect in one click without logins or passwords.
              </p>
              <div class="sd-sys-controls">
                <button type="button" class="sd-sys-trigger" id="sdSquadSyncBtn">Demonstrate handshake</button>
                <details class="sd-sys-details">
                  <summary>Technical details</summary>
                  <div class="sd-sys-details-body">
                    <p>Local Ed25519 keypairs export portable <code class="sd-mono">SD-FR1:</code> cards protected via Windows DPAPI <code class="sd-mono">safeStorage</code> and coordinate presence on Cloudflare Durable Objects.</p>
                    <code class="sd-sys-code">Ed25519 SD-FR1 card &middot; Windows DPAPI &middot; Durable Objects</code>
                  </div>
                </details>
              </div>
            </div>

            <div class="sd-sys-canvas sd-sys-canvas--friends" tabindex="0" role="region" aria-label="Sample Friends Squad symmetrical connection diorama">
              <div class="sd-sys-art-wrap sd-sys-art-wrap--wide">
                <img
                  src="./assets/art/sys-friends-squad.webp"
                  alt="Four original isometric Minecraft voxel character heads connected to a glowing central SculkDock crystal beacon"
                  width="1200"
                  height="675"
                  loading="lazy"
                  decoding="async"
                  class="sd-sys-art-img sd-sys-art-img--coop"
                >
                <svg class="sd-sys-overlay" viewBox="0 0 480 270" aria-hidden="true">
                  <!-- Subtle central presence halo + handshake signals aligned to render beams -->
                  <circle class="sd-squad-halo" cx="239" cy="134" r="34" fill="none" stroke="rgba(54,241,208,0.45)" stroke-width="1.2"/>
                  <circle class="sd-squad-signal" r="3" fill="#A7FFF0">
                    <animateMotion dur="2.1s" repeatCount="indefinite" path="M 172 92 L 218 119"/>
                  </circle>
                  <circle class="sd-squad-signal" r="3" fill="#A7FFF0">
                    <animateMotion dur="2.1s" begin="0.52s" repeatCount="indefinite" path="M 310 92 L 263 119"/>
                  </circle>
                  <circle class="sd-squad-signal" r="3" fill="#9BB4FF">
                    <animateMotion dur="2.1s" begin="1.05s" repeatCount="indefinite" path="M 172 174 L 218 148"/>
                  </circle>
                  <circle class="sd-squad-signal" r="3" fill="#A7FFF0">
                    <animateMotion dur="2.1s" begin="1.58s" repeatCount="indefinite" path="M 310 174 L 263 148"/>
                  </circle>
                </svg>
              </div>
              <div class="sd-sys-caption" id="sdSquadCaption">Illustrative squad layout &middot; Live player status syncs inside Windows app</div>
            </div>
          </article>

          <!-- 6. Safe-GPU Legacy Mode -->
          <article class="sd-sys-card" id="sdSysGpu" data-plane="4" data-gpu-state="recovery">
            <div class="sd-sys-editorial">
              <div class="sd-sys-name">Safe-GPU Legacy Mode</div>
              <h3 class="sd-sys-title">Keep older hardware in the game.</h3>
              <p class="sd-sys-desc">
                Prevents blank or frozen launcher windows on older Intel HD GPUs by switching automatically to stable SwiftShader software rasterization.
              </p>
              <div class="sd-sys-controls">
                <button type="button" class="sd-sys-trigger" id="sdGpuToggleBtn">Preview WDDM fault &rarr; Safe-GPU</button>
                <details class="sd-sys-details">
                  <summary>Technical details</summary>
                  <div class="sd-sys-details-body">
                    <p>When legacy WDDM drivers stall Chromium hardware acceleration inside the desktop app, SculkDock relaunches automatically with software rasterization.</p>
                    <code class="sd-sys-code">--safe-gpu &middot; SwiftShader fallback &middot; Intel HD 2nd&ndash;5th Gen tested</code>
                  </div>
                </details>
              </div>
            </div>

            <div class="sd-sys-canvas sd-sys-canvas--gpu" tabindex="0" role="region" aria-label="Isometric GPU hardware module illustrating Safe-GPU fallback transition">
              <div class="sd-sys-art-wrap">
                <div class="sd-gpu-aura" aria-hidden="true"></div>
                <img
                  src="./assets/art/sys-gpu-module.webp"
                  alt="Isometric dark graphite voxel GPU hardware module with cooling fins and illuminated circuit pathways"
                  width="1200"
                  height="675"
                  loading="lazy"
                  decoding="async"
                  class="sd-sys-art-img sd-gpu-img"
                >
                <svg class="sd-sys-overlay sd-gpu-circuit" viewBox="0 0 480 270" aria-hidden="true">
                  <path class="sd-gpu-trace" d="M 164 176 L 210 154 L 238 168 L 288 142" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
                  <circle class="sd-gpu-node" cx="288" cy="142" r="4"/>
                </svg>
              </div>
              <div class="sd-sys-caption" id="sdGpuCaption">SwiftShader Safe-GPU active &middot; Protects desktop launcher UI stability on legacy iGPUs</div>
            </div>
          </article>
        </div>
      </div>
    </section>

    <!-- SECTION 4 — CAPABILITY COMPARISON -->
    <section class="sd-scene" aria-labelledby="feat-compare-title">
      <div class="sd-shell">
        <div style="max-width:640px">
          <h2 id="feat-compare-title" class="sd-h2">How SculkDock compares</h2>
          <p class="sd-lead mt-3">
            Expand any row below for exact implementation notes comparing SculkDock against manual folder management.
          </p>
        </div>

        <div class="sd-table-wrap sd-compare-matrix">
          <table class="sd-table">
            <thead>
              <tr>
                <th>Capability</th>
                <th class="sd-compare-col-sd">SculkDock v${RELEASE.version}</th>
                <th>Manual Folder Copying</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <strong>Multi-Launcher Detection</strong>
                  <details class="sd-compare-detail">
                    <summary>Technical details +</summary>
                    <p>Reuses existing shared assets and libraries across detected instances and supports manual path selection on D:/ or E:/ drives.</p>
                  </details>
                </td>
                <td class="sd-compare-col-sd" style="color:var(--accent-primary)">Official, TL Legacy, TLauncher, Prism, Modrinth, CurseForge + custom D:/E:</td>
                <td>Manual %APPDATA% lookup</td>
              </tr>
              <tr>
                <td>
                  <strong>Dependency & Hash Checks</strong>
                  <details class="sd-compare-detail">
                    <summary>Technical details +</summary>
                    <p>Resolves transitive dependencies recursively via Modrinth v2 and checks SHA-512 digests prior to staging files into mods/.</p>
                  </details>
                </td>
                <td class="sd-compare-col-sd" style="color:var(--accent-primary)">Recursive Modrinth v2 graph + SHA-512</td>
                <td>Manual hunt per dependency</td>
              </tr>
              <tr>
                <td>
                  <strong>Crash Recovery</strong>
                  <details class="sd-compare-detail">
                    <summary>Technical details +</summary>
                    <p>Pairs latest.log parsing with pre-change Vault Snapshots of mods/ and config/ so fixes remain cleanly reversible.</p>
                  </details>
                </td>
                <td class="sd-compare-col-sd" style="color:var(--accent-primary)">Crash Doctor + Pre-fix Vault Snapshots</td>
                <td>Raw log stack trace debugging</td>
              </tr>
              <tr>
                <td>
                  <strong>Co-Op LAN Sharing</strong>
                  <details class="sd-compare-detail">
                    <summary>Technical details +</summary>
                    <p>Detects Open to LAN ports via tasklist + netstat and binds Pinggy OpenSSH/ssh2 or optional Bore CLI with Ed25519 Friend Cards.</p>
                  </details>
                </td>
                <td class="sd-compare-col-sd" style="color:var(--accent-primary)">Built-in Pinggy OpenSSH/ssh2 + Bore + Friends Squad</td>
                <td>Router port forwarding or paid server</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- SECTION 5 — CTA -->
    <section class="sd-feat-cta" aria-labelledby="feat-cta-title">
      <div class="sd-shell" style="max-width:720px">
        <h2 id="feat-cta-title" class="sd-display" style="font-size:clamp(2.2rem,1.4rem + 3vw,4.25rem)">Spend more time playing.</h2>
        <p class="sd-lead mt-4" style="margin-inline:auto">
          Download the verified Windows installer or step through the interactive 7-part walkthrough.
        </p>
        <div class="flex flex-wrap justify-center items-center gap-5 mt-6">
          <a href="/download" class="sd-btn sd-btn--primary sd-btn--lg">${ICONS.download} <span>Download v${RELEASE.version}</span></a>
          <a href="/tutorial" class="sd-text-btn">Explore Tutorial ${ICONS.arrow}</a>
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
  const hwIcons = {
    legacy: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="3" width="12" height="18" rx="2"/><line x1="9" y1="7" x2="15" y2="7"/><line x1="9" y1="11" x2="15" y2="11"/><circle cx="12" cy="17" r="1"/></svg>',
    laptop: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="12" rx="2"/><line x1="2" y1="19" x2="22" y2="19"/></svg>',
    dgpu: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="13" r="4"/><line x1="9" y1="6.5" x2="15" y2="6.5"/></svg>',
    rtx: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M8 9h8M8 13h8M8 17h5"/></svg>',
    scan: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><line x1="7" y1="12" x2="17" y2="12"/></svg>',
    search: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
  };

  const bodyHtml = `
    <!-- SECTION 1 — PAGE HEADER -->
    <section class="sd-scene sd-mp-hero sd-spatial-bay" aria-labelledby="mp-title">
      <div class="sd-shell sd-shell--wide" data-plane="3">
        <div class="sd-mp-hero-row">
          <div>
            <h1 id="mp-title" class="sd-display">Find your next adventure.</h1>
            <p class="sd-lead mt-3">
              Discover modpacks that fit your hardware and playstyle.
            </p>
          </div>
          <form id="sdMpHeroSearchForm" class="sd-mp-search-wrap" role="search" aria-label="Search Modrinth modpacks">
            <span class="sd-mp-search-icon">${hwIcons.search}</span>
            <input
              type="search"
              id="sdMpHeroSearchInput"
              class="sd-input"
              placeholder="Search Fabulously Optimized, Create, Cobblemon..."
              autocomplete="off"
              aria-label="Search Modrinth modpacks"
            >
            <button type="button" id="sdMpHeroSearchClear" class="sd-icon-btn sd-mp-search-clear" hidden aria-label="Clear search">${ICONS.close}</button>
            <button type="submit" class="sd-btn sd-btn--primary sd-btn--sm" style="flex-shrink:0">Search</button>
          </form>
        </div>
      </div>
    </section>

    <!-- SECTION 2 — HARDWARE FIT CONFIGURATOR (Borderless Apple/Gaming Configurator) -->
    <section class="sd-scene sd-cfg-section" id="sdHardwareAdvisor" aria-labelledby="mp-advisor-title">
      <div class="sd-shell sd-shell--wide">
        <!-- Optional compact summary strip for returning users -->
        <div id="sdCfgCollapsedBar" class="sd-cfg-collapsed" hidden>
          <span class="sd-cfg-collapsed-text">
            <strong id="sdCfgSummaryTier">Gaming</strong>
            <span aria-hidden="true">&middot;</span>
            <span id="sdCfgSummaryRam">16 GB RAM</span>
            <span aria-hidden="true">&middot;</span>
            <span id="sdCfgSummaryXmx" style="color:var(--accent-primary)">6 GB recommended</span>
          </span>
          <button type="button" id="sdCfgExpandBtn" class="sd-text-btn" style="min-height:36px">Change setup</button>
        </div>

        <div id="sdCfgExpandedWrap" class="sd-cfg-wrap">
          <!-- Area 1: Section Header & Minimal Estimate Action -->
          <div class="sd-cfg-head">
            <div>
              <h2 id="mp-advisor-title" class="sd-cfg-heading">What's powering your world?</h2>
              <p class="sd-cfg-sub">Choose your hardware to discover modpacks that fit your setup.</p>
            </div>
            <div class="sd-cfg-head-actions">
              <button type="button" id="sdDetectBrowserBtn" class="sd-cfg-scan-btn">
                <span class="sd-cfg-scan-icon">${hwIcons.scan}</span>
                <span id="sdDetectBtnLabel">Estimate my setup</span>
              </button>
            </div>
          </div>

          <div id="sdBrowserSpecNote" class="sd-cfg-estimate-note" hidden aria-live="polite"></div>

          <!-- Area 2: Borderless Horizontal Hardware Profile Navigation -->
          <div class="sd-cfg-tabs" id="sdRigButtons" role="tablist" aria-label="Hardware profile selection">
            <span class="sd-underline-indicator" aria-hidden="true"></span>
            <button type="button" class="sd-cfg-tab" data-rig-key="potato" role="tab" aria-selected="false">
              <span class="sd-cfg-tab-icon">${hwIcons.legacy}</span>
              <span class="sd-cfg-tab-copy">
                <strong data-tab-label>Legacy</strong>
                <span>4 GB RAM</span>
              </span>
            </button>
            <button type="button" class="sd-cfg-tab" data-rig-key="laptop" role="tab" aria-selected="false">
              <span class="sd-cfg-tab-icon">${hwIcons.laptop}</span>
              <span class="sd-cfg-tab-copy">
                <strong data-tab-label>Laptop</strong>
                <span>8 GB RAM</span>
              </span>
            </button>
            <button type="button" class="sd-cfg-tab is-active" data-rig-key="mid" role="tab" aria-selected="true">
              <span class="sd-cfg-tab-icon">${hwIcons.dgpu}</span>
              <span class="sd-cfg-tab-copy">
                <strong data-tab-label>Gaming</strong>
                <span>16 GB RAM</span>
              </span>
            </button>
            <button type="button" class="sd-cfg-tab" data-rig-key="ultra" role="tab" aria-selected="false">
              <span class="sd-cfg-tab-icon">${hwIcons.rtx}</span>
              <span class="sd-cfg-tab-copy">
                <strong data-tab-label>High-End</strong>
                <span>32 GB RAM</span>
              </span>
            </button>
          </div>

          <!-- Area 3: Golden Ratio Configurator (38.2% Hardware Visual / 61.8% Recommendations) -->
          <div class="sd-cfg-grid">
            <!-- LEFT: Dynamic Isometric Voxel Hardware Stage -->
            <div class="sd-cfg-stage" data-active-rig="mid" id="sdCfgStage" aria-label="Selected hardware illustration">
              <div class="sd-cfg-aura" aria-hidden="true"></div>
              <img
                src="./assets/art/hw-legacy.webp"
                alt="Isometric voxel Legacy compact desktop PC with integrated graphics"
                width="960"
                height="720"
                decoding="async"
                data-rig-img="potato"
                class="sd-cfg-hw-img"
              >
              <img
                src="./assets/art/hw-laptop.webp"
                alt="Isometric voxel dark metallic gaming laptop with cyan-backlit keyboard"
                width="960"
                height="720"
                decoding="async"
                data-rig-img="laptop"
                class="sd-cfg-hw-img"
              >
              <img
                src="./assets/art/hw-gaming.webp"
                alt="Isometric voxel mid-tower gaming desktop with dedicated GPU and dual RAM modules"
                width="960"
                height="720"
                decoding="async"
                data-rig-img="mid"
                class="sd-cfg-hw-img is-visible"
              >
              <img
                src="./assets/art/hw-highend.webp"
                alt="Isometric voxel high-end workstation with liquid cooling and triple-fan GPU"
                width="960"
                height="720"
                decoding="async"
                data-rig-img="ultra"
                class="sd-cfg-hw-img"
              >
            </div>

            <!-- RIGHT: Editorial Recommendation, Memory Focal Point, DIMM Allocation & Mods -->
            <div class="sd-cfg-panel" id="sdCfgPanel">
              <div>
                <h3 id="sdRigTitle" class="sd-cfg-rec-title">Ready for shaders and adventures.</h3>
                <p id="sdRigDesc" class="sd-cfg-rec-desc"></p>
              </div>

              <!-- Primary Memory Focal Point -->
              <div class="sd-cfg-focal">
                <div class="sd-cfg-mem-hero">
                  <span id="sdRigXmxNum" class="sd-cfg-mem-num tabular-nums">6</span>
                  <span class="sd-cfg-mem-unit">GB</span>
                </div>
                <div class="sd-cfg-mem-meta">
                  <strong class="sd-cfg-mem-label">Recommended Minecraft memory</strong>
                  <span class="sd-cfg-mem-sub">
                    <span id="sdRigMaxXmx" class="tabular-nums">10 GB</span> maximum suggested allocation
                    &middot; <span id="sdRigTotalMem" class="tabular-nums">16 GB</span> system RAM (<code class="sd-mono" style="font-size:0.86em">-Xmx</code>)
                  </span>
                </div>
              </div>

              <!-- Physical Memory Module Segmented Allocation Visualization -->
              <div class="sd-dimm-wrap">
                <div class="sd-dimm-bar" id="sdDimmBar" role="group" aria-label="Memory allocation across operating system, Minecraft, and free headroom">
                  <button type="button" class="sd-dimm-seg sd-dimm-seg--os" id="sdRamSegOs" style="flex-grow:4" aria-label="OS Reserve 4 GB" data-tip="Reserved for Windows, drivers, and background apps"></button>
                  <button type="button" class="sd-dimm-seg sd-dimm-seg--mc" id="sdRamSegJvm" style="flex-grow:6" aria-label="Minecraft memory 6 GB" data-tip="Recommended JVM heap allocation (-Xmx) for Minecraft"></button>
                  <button type="button" class="sd-dimm-seg sd-dimm-seg--free" id="sdRamSegFree" style="flex-grow:6" aria-label="Available headroom 6 GB" data-tip="Remaining memory headroom for browsers, Discord, and voice chat"></button>
                </div>
                <div class="sd-dimm-tooltip" id="sdDimmTooltip" hidden role="tooltip"></div>
                <div class="sd-dimm-legend">
                  <div class="sd-dimm-key">
                    <i class="sd-dimm-swatch sd-dimm-swatch--os" aria-hidden="true"></i>
                    <span>OS Reserve</span>
                    <strong id="sdRamValOs" class="tabular-nums">4 GB</strong>
                  </div>
                  <div class="sd-dimm-key">
                    <i class="sd-dimm-swatch sd-dimm-swatch--mc" aria-hidden="true"></i>
                    <span>Minecraft</span>
                    <strong id="sdRamValJvm" class="tabular-nums" style="color:var(--accent-primary)">6 GB</strong>
                  </div>
                  <div class="sd-dimm-key">
                    <i class="sd-dimm-swatch sd-dimm-swatch--free" aria-hidden="true"></i>
                    <span>Headroom</span>
                    <strong id="sdRamValFree" class="tabular-nums">6 GB</strong>
                  </div>
                </div>
              </div>

              <!-- Recommended Optimization Stack (Real Modrinth Icons + Tooltips) -->
              <div class="sd-cfg-mods-block">
                <div class="sd-cfg-mods-label">Recommended optimization mods</div>
                <div id="sdRigChips" class="sd-cfg-mods-row" aria-label="Recommended optimization mods"></div>
              </div>

              <!-- Marketplace Handoff & Returning User Collapse -->
              <div class="sd-cfg-footer">
                <a href="#sdModpacksLiveSection" class="sd-cfg-cta" id="sdCfgExploreBtn">
                  <span>Explore compatible modpacks</span>
                  <span aria-hidden="true">&rarr;</span>
                </a>
                <button type="button" id="sdCfgCollapseBtn" class="sd-cfg-collapse-btn">Minimize</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- SECTION 3 & 4 — DISCOVERY TOOLBAR & MODPACK GALLERY -->
    <section id="sdModpacksLiveSection" class="sd-scene" style="padding-top:var(--space-5)" aria-labelledby="mp-live-title">
      <div class="sd-shell sd-shell--wide">
        <div class="flex flex-wrap items-end justify-between gap-3 mb-4">
          <div>
            <h2 id="mp-live-title" class="sd-h2">Modpack Marketplace</h2>
            <p class="sd-copy mt-1" style="font-size:0.92rem">Live results from Modrinth v2 scored against your selected RAM &amp; GPU headroom.</p>
          </div>
          <span id="sdMpResultCount" class="sd-meta-inline tabular-nums" style="color:var(--accent-primary);font-size:0.84rem">Loading Modrinth catalog...</span>
        </div>

        <div class="sd-mp-toolbar" id="sdMpToolbar">
          <div class="sd-mp-toolbar-left">
            <div class="sd-underline-tabs" id="sdPackStyleTabs" role="tablist" aria-label="Modpack playstyle filter" style="border-bottom:none">
              <span class="sd-underline-indicator" aria-hidden="true"></span>
              <button type="button" class="sd-underline-tab is-active" data-pack-style="all" role="tab" aria-selected="true"><span>Best Overall</span></button>
              <button type="button" class="sd-underline-tab" data-pack-style="fps" role="tab" aria-selected="false"><span>Max FPS</span></button>
              <button type="button" class="sd-underline-tab" data-pack-style="shaders" role="tab" aria-selected="false"><span>Shaders</span></button>
              <button type="button" class="sd-underline-tab" data-pack-style="heavy" role="tab" aria-selected="false"><span>Heavy</span></button>
            </div>
          </div>
          <div class="sd-mp-toolbar-right">
            <label for="sdMpSortSelect" class="sd-mono" style="font-size:0.76rem;color:var(--text-muted)">Sort</label>
            <select id="sdMpSortSelect" class="sd-select sd-mp-select" aria-label="Sort modpacks">
              <option value="fit">Hardware Fit Score</option>
              <option value="downloads">Most Downloaded</option>
              <option value="follows">Most Followed</option>
              <option value="updated">Recently Updated</option>
            </select>
          </div>
        </div>

        <div id="sdLivePacksGrid" class="sd-mp-gallery" aria-live="polite"></div>
      </div>
    </section>

    <!-- SECTION 5 — ACCESSIBLE MODPACK DETAILS DIALOG -->
    <dialog id="sdPackDialog" class="sd-dialog sd-mp-dialog" aria-labelledby="sdDlgTitle">
      <div class="sd-mp-dlg-hero">
        <img id="sdDlgBanner" src="./assets/screens/modpacks.png" alt="" width="720" height="190">
        <button type="button" class="sd-icon-btn sd-mp-dlg-close" id="sdDlgCloseBtn" aria-label="Close modpack details" data-tooltip="Close">${ICONS.close}</button>
      </div>
      <div class="sd-mp-dlg-body">
        <div class="flex items-center gap-3">
          <img id="sdDlgIcon" src="./logo.svg" alt="" width="52" height="52" class="sd-mp-icon">
          <div style="min-width:0;flex:1">
            <h2 id="sdDlgTitle" class="sd-h3">Modpack Details</h2>
            <div id="sdDlgMeta" class="sd-mono mt-1" style="font-size:0.78rem;color:var(--text-muted)"></div>
          </div>
          <span id="sdDlgFitPill" class="sd-mp-fit-pill is-ideal">Ideal Fit</span>
        </div>

        <p id="sdDlgDesc" class="sd-copy" style="font-size:0.95rem"></p>

        <div class="sd-ram-card sd-divider-top" style="padding:14px 0 0">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="sd-kicker" style="color:var(--text-primary)">Hardware Compatibility Notes</span>
            <span id="sdDlgRamEst" class="sd-meta-inline tabular-nums" style="color:var(--accent-primary);font-size:0.84rem">Est. 4 GB RAM</span>
          </div>
          <ul id="sdDlgReasons" style="margin:0;padding-left:18px;display:grid;gap:6px;font-size:0.86rem;color:var(--text-secondary)"></ul>
          <div id="sdDlgVersions" class="flex flex-wrap gap-3 mt-1" style="font-size:0.8rem;color:var(--text-secondary)"></div>
        </div>

        <div id="sdDlgHandoffFallback" class="sd-mp-handoff-fallback" hidden>
          <strong style="color:var(--status-warning)">Desktop app handoff did not respond in browser</strong>
          <span>Browsers cannot verify whether SculkDock is installed locally. Download SculkDock for Windows to install modpacks with automatic dependency and hash checks, or copy the slug to search inside the app.</span>
          <div class="flex flex-wrap gap-2">
            <a href="/download" class="sd-btn sd-btn--primary sd-btn--sm">Download SculkDock v${RELEASE.version}</a>
            <button type="button" id="sdDlgCopySlugBtn" class="sd-btn sd-btn--secondary sd-btn--sm">Copy Modrinth Slug</button>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3 pt-2" style="border-top:1px solid var(--border)">
          <a id="sdDlgModrinthLink" href="https://modrinth.com" target="_blank" rel="noopener noreferrer" class="sd-text-btn">Open on Modrinth ${ICONS.arrow}</a>
          <div class="flex flex-wrap gap-2">
            <button type="button" id="sdDlgAppInstallBtn" class="sd-btn sd-btn--primary sd-btn--sm">Install in App</button>
          </div>
        </div>
      </div>
    </dialog>
  `;

  return renderPage({
    pageKey: 'modpacks',
    title: 'SculkDock Modpacks Discovery — Hardware Fit Advisor & Live Modrinth Catalog',
    description: 'Discover Minecraft modpacks from Modrinth v2 tuned to 4GB, 8GB, 16GB, and 32GB PCs with safe -Xmx JVM allocation estimates.',
    canonicalPath: '/modpacks',
    includePagesScript: true,
    bodyHtml,
  });
}

export function buildDownloadHtml() {
  const bodyHtml = `
    <section class="sd-scene sd-doc-header" aria-labelledby="dl-title">
      <div class="sd-shell sd-shell--wide">
        <div class="sd-grid-golden-rev" style="align-items:center">
          <div>
            <div class="sd-meta-strip">
              <span class="sd-meta-inline" style="color:var(--accent-primary)"><i class="sd-status-dot sd-status-dot--accent" aria-hidden="true"></i>v${RELEASE.version} &middot; Latest Stable</span>
              <span aria-hidden="true">&middot;</span>
              <span>Windows 10 / 11 x64</span>
              <span aria-hidden="true">&middot;</span>
              <span style="color:#9BB4FF">MIT Open Source</span>
            </div>
            <h1 id="dl-title" class="sd-display mt-4">Download SculkDock for Windows.</h1>
            <p class="sd-lead mt-4">
              Free, open-source mod management, Crash Doctor diagnostics, and Co-Op LAN relays. No accounts or ads.
            </p>

            <div class="flex flex-wrap gap-3 mt-6">
              <a href="${RELEASE.downloadUrl}" class="sd-btn sd-btn--primary sd-btn--lg">
                ${ICONS.download}
                <span>Download for Windows</span>
              </a>
              <a href="${RELEASE.releaseUrl}" target="_blank" rel="noopener noreferrer" class="sd-btn sd-btn--secondary sd-btn--lg">Release Notes &rarr;</a>
            </div>
            <div class="sd-mono mt-3" style="font-size:0.84rem;color:var(--text-secondary)">
              ${RELEASE.exeName} &middot; v${RELEASE.version} &middot; ${RELEASE.sizeMB}
            </div>

            <div class="sd-doc-codeblock mt-6">
              <div class="sd-doc-codeblock-head">
                <span>Verify Installer SHA-256 (PowerShell)</span>
                <button type="button" class="sd-btn sd-btn--ghost sd-btn--sm" data-copy-text="Get-FileHash .\\${RELEASE.exeName} -Algorithm SHA256" data-copied-label="Copied" style="min-height:28px;padding:3px 10px">Copy Command</button>
              </div>
              <pre>Get-FileHash .\\${RELEASE.exeName} -Algorithm SHA256</pre>
              <div class="sd-mono" style="padding:10px 14px;border-top:1px solid var(--border);font-size:0.8125rem;color:var(--text-secondary);overflow-wrap:anywhere">
                Expected SHA-256: <span style="color:var(--text-primary)">${RELEASE.sha256}</span>
              </div>
            </div>
          </div>

          <div>
            <div class="sd-floating-core-stage">
              <div class="sd-floating-core-halo" aria-hidden="true"></div>
              <img
                src="./assets/art/sculkdock-core.webp"
                alt="Floating SculkDock isometric deepslate monolith core housing glowing cyan sculk crystal"
                width="960"
                height="960"
                class="sd-floating-core-img"
              >
              <div class="sd-floating-core-shadow" aria-hidden="true"></div>
            </div>
          </div>
        </div>

        <div class="sd-grid-2 mt-6" style="gap:20px">
          <div class="sd-sys-card" style="padding:22px">
            <h2 class="sd-h3">Windows SmartScreen Notice</h2>
            <p class="sd-copy mt-2" style="font-size:0.9375rem">
              Independent open-source software without an EV code-signing certificate may trigger a Windows &ldquo;Unknown Publisher&rdquo; prompt on first launch. Verify the SHA-256 checksum above, then choose <strong style="color:var(--text-primary)">More info &rarr; Run anyway</strong>.
            </p>
          </div>

          <div class="sd-sys-card" style="padding:22px">
            <h2 class="sd-h3">System Requirements</h2>
            <ul class="mt-2" style="margin:0;padding-left:18px;display:grid;gap:8px;color:var(--text-secondary);font-size:0.9375rem">
              <li>Windows 10 or Windows 11 (64-bit x64) &middot; Zero admin UAC required</li>
              <li>4 GB+ RAM (Safe-GPU supports legacy Intel HD drivers)</li>
              <li>~250 MB free disk space plus optional portable Temurin Java</li>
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
  const STEPS_META = [
    {
      num: '01',
      nav: 'Detect installations',
      title: 'Launch & Auto-Detect Minecraft Installations',
      summary: 'Open SculkDock and let it discover TL Legacy, TLauncher, Official Vanilla, Prism, Modrinth App, SKlauncher, or custom D:/E: folders automatically.',
      instructions: [
        'Open SculkDock on Windows and click Detect Installations on the Overview cockpit.',
        'Confirm your active mods/ folder path, Minecraft game version, and loader (Fabric, NeoForge, Forge, or Quilt).',
        'Bind any external instance on D:/ or E:/ manually if you store portable packs outside %APPDATA%.',
      ],
      tip: 'SculkDock never asks for Microsoft passwords or alters your launcher credentials.',
      outcome: 'Your active instance badge turns emerald-lit in the top cockpit bar and binds your target mod loader.',
    },
    {
      num: '02',
      nav: 'Tune hardware and memory',
      title: 'Tune Hardware Profile & Safe JVM Heap',
      summary: 'Inspect your Windows RAM, CPU threads, and GPU adapter before installing heavy modpacks or shader suites.',
      instructions: [
        'Open Modpacks & Fit to view detected Windows WMI GPU, physical RAM, and logical CPU thread headroom.',
        'Pick a safe -Xmx limit aligned with your installed memory (leaving Windows OS headroom intact).',
        'Check compatibility badges (Ideal, Playable, Too Heavy) before committing large packs to disk.',
      ],
      tip: 'Integrated GPU PCs automatically favor Sodium + Lithium + FerriteCore over heavy ray-traced shader packs.',
      outcome: 'Safe JVM -Xmx memory bounds are persisted per profile and modpacks score accurately against your real hardware.',
    },
    {
      num: '03',
      nav: 'Explore Modrinth',
      title: 'Browse Live Modrinth Catalog with Auto-Dependencies',
      summary: 'Search mods, shaders, or resource packs filtered cleanly by your bound loader and Minecraft version.',
      instructions: [
        'Switch to Discover Mods and filter or search directly across live Modrinth v2 builds.',
        'Click Install on any mod card — SculkDock recursively resolves required libraries (e.g. Fabric API, Cloth Config).',
        'Inspect SHA-512 hash verification status in the background activity queue.',
      ],
      tip: 'Need an OptiFine or Performance stack fast? Load a one-click optimization preset from Overview.',
      outcome: 'Mod JARs and transitive dependencies stage cleanly into mods/ without loader or version mismatches.',
    },
    {
      num: '04',
      nav: 'Snapshots and Java',
      title: 'Arm Vault Snapshots & Provision Portable Java',
      summary: 'Keep world saves untouched while Vault checkpoints guard your mods/ and config/ directories before changes.',
      instructions: [
        'Verify Vault Snapshot state before bulk changes so every mods/ and config/ edit stays reversible.',
        'Allow SculkDock to fetch verified Eclipse Temurin Java 8, 17, or 21 inside AppData if an older/newer Minecraft profile requires it.',
        'Export portable SD1 share codes or open folders directly whenever sharing builds.',
      ],
      tip: 'Portable Temurin runtimes live strictly inside user-space AppData with zero System PATH mutations or UAC prompts.',
      outcome: 'Java version mismatches stop triggering UnsupportedClassVersionError crashes, and bad mod edits roll back in one click.',
    },
    {
      num: '05',
      nav: 'Crash Doctor',
      title: 'Run Crash Doctor on Exit Code 1 Errors',
      summary: 'Inspect logs/latest.log inside SculkDock instead of decoding raw Java stack traces by hand.',
      instructions: [
        'When Minecraft fails to start, open Crash Doctor directly from the Overview banner or sidebar.',
        'Review highlighted fault lines extracted from logs/latest.log (missing libraries, duplicate mod IDs, or Java classfile mismatches).',
        'Trigger guided resolution — SculkDock captures a snapshot prior to quarantining duplicates or fetching missing dependencies.',
      ],
      tip: 'Every repair arms a reversible Vault checkpoint first so your saves/ and working mods remain protected.',
      outcome: 'Diagnosed root causes resolve before your next launch instead of looping through vague Exit Code 1 popups.',
    },
    {
      num: '06',
      nav: 'Skins and Co-op',
      title: 'Equip Free 3D Skins & Host Co-Op TCP Worlds',
      summary: 'Preview skins in 360° 3D or launch an Open to LAN Pinggy / Bore relay tunnel from Co-Op Hub.',
      instructions: [
        'Visit Skin Studio to preview Classic 4px or Slim 3px skins in 3D and apply clean offline Resource Packs (SculkDock-Active-Skin.zip).',
        'Open a singleplayer Minecraft world, click Open to LAN, then open Co-Op Hub in SculkDock.',
        'Click Start Pinggy Tunnel (TLS:443 with OpenSSH/ssh2) or Bore relay, or pair friends permanently via Ed25519 SD-FR1 Friend Cards.',
      ],
      tip: 'No router port forwarding required — Pinggy TLS:443 works over restrictive CGNAT and hostel/college Wi-Fi.',
      outcome: 'Your friends paste one public TCP endpoint in Multiplayer -> Direct Connection and join cleanly.',
    },
    {
      num: '07',
      nav: 'Migrate Minecraft versions',
      title: 'Clone & Migrate Across Minecraft Versions Safely',
      summary: 'Moving from 1.20.1 to 1.21.4? Clone your instance, match compatible Modrinth builds, and preserve old worlds.',
      instructions: [
        'Launch the Version Migrator modal and pick your target Minecraft version (e.g. 1.21.4) and loader.',
        'Keep Automatic Clone checked so your existing working instance stays intact beside the migrated copy.',
        'Inspect mod availability status, swap mods awaiting updates, and hit Play from the integrated Play Bar.',
      ],
      tip: 'Test new major releases on a cloned profile first before updating primary survival saves.',
      outcome: 'Your updated profile runs with matched Modrinth builds while your original profile remains untouched.',
    },
  ];

  const timelineBtns = STEPS_META.map(
    (s, i) => `
      <button type="button" class="sd-tl-btn${i === 0 ? ' is-active' : ''}" data-step-idx="${i}" aria-current="${i === 0 ? 'step' : 'false'}">
        <span class="sd-tl-node">${s.num}</span>
        <span class="sd-tl-text">
          <strong>${s.nav}</strong>
          <span>Step ${s.num} of 07</span>
        </span>
      </button>`
  ).join('');

  const mobileStepBtns = STEPS_META.map(
    (s, i) => `
      <button type="button" class="sd-tl-btn${i === 0 ? ' is-active' : ''}" data-step-idx="${i}">
        <span class="sd-tl-node">${s.num}</span>
        <span class="sd-tl-text"><strong>${s.nav}</strong></span>
      </button>`
  ).join('');

  const jumpDots = STEPS_META.map(
    (s, i) =>
      `<button type="button" class="sd-tut-dot${i === 0 ? ' is-active' : ''}" data-step-dot="${i}" aria-label="Jump to step ${s.num}: ${s.nav}">${s.num}</button>`
  ).join('');

  const plainToc = STEPS_META.map(
    (s) => `<a href="#tut-plain-step-${s.num}">${s.num} · ${s.nav}</a>`
  ).join('');

  const plainSteps = STEPS_META.map(
    (s) => `
      <article id="tut-plain-step-${s.num}" class="sd-plain-step">
        <div class="sd-kicker sd-kicker--accent">Step ${s.num} of 07 &middot; ${s.nav}</div>
        <h2 class="sd-h3">${s.title}</h2>
        <p class="sd-copy">${s.summary}</p>
        <ol class="sd-tut-ol">
          ${s.instructions.map((line) => `<li>${line}</li>`).join('')}
        </ol>
        <div class="sd-tut-callout-card">
          <span class="sd-kicker">Tip</span>
          <p style="margin:0;font-size:0.9rem;color:var(--text-secondary)">${s.tip}</p>
        </div>
        <div class="sd-tut-callout-card sd-tut-callout-card--outcome">
          <span class="sd-kicker sd-kicker--accent">Expected Outcome</span>
          <p style="margin:0;font-size:0.9rem;color:var(--text-primary)">${s.outcome}</p>
        </div>
      </article>`
  ).join('');

  const bodyHtml = `
    <!-- STREAMLINED HEADER & SINGLE PROGRESS LINE -->
    <section class="sd-scene sd-tut-hero" aria-labelledby="tut-title">
      <div class="sd-shell sd-shell--wide">
        <div class="sd-tut-head-row">
          <div>
            <h1 id="tut-title" class="sd-display" style="font-size:clamp(2.2rem,1.5rem + 2.5vw,3.75rem)">Let's get you playing.</h1>
            <p class="sd-lead mt-2">Set up SculkDock in seven guided steps.</p>
          </div>
          <div class="sd-sel-group sd-tut-mode-switch" id="sdTutModeGroup" role="group" aria-label="Reading mode switch">
            <span class="sd-sel-thumb" aria-hidden="true"></span>
            <button type="button" id="sdTutModeInteractive" class="sd-sel-btn is-active" aria-pressed="true">Interactive Guide</button>
            <button type="button" id="sdTutReadingMode" class="sd-sel-btn" aria-pressed="false">Plain Text Docs</button>
          </div>
        </div>

        <div class="sd-tut-progress-wrap" id="sdTutProgressWrap">
          <div class="sd-tut-progress-meta">
            <span id="sdTutCounter" style="font-size:0.86rem;color:var(--accent-primary);font-weight:600">Step 01 of 07</span>
            <span style="font-size:0.82rem;color:var(--text-muted)">Use numbers or Left / Right arrow keys</span>
          </div>
          <div class="sd-progress"><div id="sdTutProgress" class="sd-progress-fill" style="transform:scaleX(0.142)"></div></div>
        </div>
      </div>
    </section>

    <!-- INTERACTIVE TWO-COLUMN ONBOARDING WORKSPACE -->
    <section class="sd-scene sd-tut-workspace-section sd-tut-interactive-wrap" id="sdTutInteractiveWrap" aria-label="Interactive Onboarding Walkthrough">
      <div class="sd-shell sd-shell--wide">
        <div class="sd-tut-grid">

          <!-- MOBILE COLLAPSIBLE STEP SELECTOR -->
          <details class="sd-tut-mobile-nav" id="sdTutMobileNav">
            <summary>
              <span id="sdTutMobileLabel">Step 01 · Detect installations</span>
              ${ICONS.chevron}
            </summary>
            <div class="mt-3" id="sdTutMobileList" style="display:grid;gap:4px">
              ${mobileStepBtns}
            </div>
          </details>

          <!-- DESKTOP STICKY TIMELINE -->
          <aside class="sd-tut-sidebar-desktop" aria-label="Walkthrough Steps Timeline">
            <div class="sd-timeline" id="sdTutStepList">
              <div class="sd-timeline-track" aria-hidden="true">
                <div class="sd-timeline-fill" id="sdTutTimelineFill" style="transform:scaleY(0)"></div>
              </div>
              ${timelineBtns}
            </div>
          </aside>

          <!-- RIGHT — LEARNING WORKSPACE -->
          <div style="display:grid;gap:var(--space-4)">
            <article class="sd-tut-stage" id="sdTutWorkspace">
              <div class="sd-tut-stage-head">
                <div class="sd-meta-strip">
                  <span id="sdTutBadgeNum" style="color:var(--text-muted);font-weight:600">Step 01 / 07</span>
                  <span aria-hidden="true">&middot;</span>
                  <span id="sdTutNavTitle" class="sd-meta-inline" style="color:var(--accent-primary)">Detect installations</span>
                </div>
              </div>

              <div>
                <h2 id="sdTutTitle" class="sd-h2">Launch &amp; Auto-Detect Minecraft Installations</h2>
                <p id="sdTutSummary" class="sd-lead mt-2"></p>
              </div>

              <!-- PRIMARY ACTION INSTRUCTIONS ABOVE SUPPORTING SCREENSHOT -->
              <div class="sd-tut-details-grid">
                <div class="sd-tut-steps-box">
                  <span class="sd-kicker sd-kicker--accent">Primary Action Instructions</span>
                  <ol id="sdTutBullets" class="sd-tut-ol"></ol>
                </div>
              </div>

              <!-- CONSTRAINED BRIGHT APPLICATION SCREENSHOT + CLICK TO ZOOM -->
              <div class="sd-tut-shot-frame">
                <button type="button" id="sdTutShotZoomBtn" class="sd-tut-shot-trigger" aria-label="Click to inspect full size">
                  <img id="sdTutImg" src="./assets/tutorial/step1_onboarding.jpg" alt="SculkDock Step 1 onboarding screenshot" width="1200" height="760">
                  <span class="sd-tut-zoom-pill">Click to inspect full size</span>
                </button>
                <div class="sd-tut-callouts" id="sdTutCallouts" aria-label="Key visible interface controls"></div>
              </div>

              <!-- TIP & EXPECTED OUTCOME -->
              <div class="sd-tut-outcome-row">
                <div class="sd-tut-callout-card">
                  <span class="sd-kicker">Tip</span>
                  <p id="sdTutTip" style="margin:0;font-size:0.9rem;color:var(--text-secondary)"></p>
                </div>
                <div class="sd-tut-callout-card sd-tut-callout-card--outcome">
                  <span class="sd-kicker sd-kicker--accent">Expected Outcome</span>
                  <p id="sdTutOutcome" style="margin:0;font-size:0.9rem;color:var(--text-primary)"></p>
                </div>
              </div>

              <!-- SINGLE PRIMARY NAVIGATION GROUP -->
              <div class="sd-tut-stage-foot">
                <span style="font-size:0.82rem;color:var(--text-muted)">Progress saved locally in browser</span>
                <div class="flex flex-wrap gap-2">
                  <button type="button" id="sdTutPrev" class="sd-btn sd-btn--secondary sd-btn--sm">&larr; Previous</button>
                  <button type="button" id="sdTutNext" class="sd-btn sd-btn--primary sd-btn--sm">Continue to Step 02 &rarr;</button>
                </div>
              </div>
            </article>

            <!-- COMPLETION STATE -->
            <div id="sdTutCompleteCard" class="sd-tut-complete" hidden>
              <span class="sd-kicker sd-kicker--accent">All 7 Steps Complete</span>
              <h2 id="sdTutCompleteTitle" class="sd-display" style="font-size:clamp(1.85rem,1.2rem + 2vw,2.75rem)">You're ready to play.</h2>
              <p class="sd-lead" style="max-width:52ch">
                SculkDock is ready to manage verified Modrinth instances, guard changes with Vault snapshots, diagnose crashes, and host Co-Op LAN sessions cleanly.
              </p>
              <div class="flex flex-wrap items-center justify-center gap-4 mt-2">
                <a href="/download" class="sd-btn sd-btn--primary sd-btn--lg">${ICONS.download} <span>Download SculkDock</span></a>
                <a href="/modpacks" class="sd-btn sd-btn--secondary sd-btn--lg">Explore Modpacks</a>
                <a href="/guides" class="sd-text-btn">Read Guides ${ICONS.arrow}</a>
              </div>
              <button type="button" id="sdTutRestartBtn" class="sd-text-btn sd-text-btn--muted mt-1">Review from Step 01</button>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- PLAIN TEXT DOCUMENTATION READING MODE -->
    <section class="sd-scene sd-tut-workspace-section sd-tut-plain-wrap" id="sdTutPlainWrap" hidden aria-label="Plain Text Documentation">
      <div class="sd-shell sd-shell--wide">
        <div class="sd-tut-plain-grid">
          <nav class="sd-plain-toc" aria-label="Tutorial Table of Contents">
            <span class="sd-kicker sd-kicker--accent">Table of Contents</span>
            ${plainToc}
          </nav>
          <div class="sd-plain-article">
            ${plainSteps}
            <div class="sd-tut-complete">
              <h2 class="sd-h2">You're ready to play.</h2>
              <p class="sd-copy">Install SculkDock for Windows, match modpacks to your PC hardware, or browse troubleshooting guides.</p>
              <div class="flex flex-wrap items-center justify-center gap-4">
                <a href="/download" class="sd-btn sd-btn--primary sd-btn--sm">Download SculkDock</a>
                <a href="/modpacks" class="sd-btn sd-btn--secondary sd-btn--sm">Explore Modpacks</a>
                <a href="/guides" class="sd-text-btn">Read Guides ${ICONS.arrow}</a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ACCESSIBLE CLICK-TO-ZOOM SCREENSHOT DIALOG -->
    <dialog id="sdTutZoomDialog" class="sd-dialog sd-tut-zoom-dialog" aria-labelledby="sdTutZoomTitle">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px;background:var(--surface);border-bottom:1px solid var(--border)">
        <strong id="sdTutZoomTitle" class="sd-mono" style="font-size:0.84rem;color:var(--text-primary)">Step Screenshot</strong>
        <button type="button" id="sdTutZoomClose" class="sd-icon-btn" aria-label="Close zoomed screenshot" data-tooltip="Close">${ICONS.close}</button>
      </div>
      <img id="sdTutZoomImg" src="./assets/tutorial/step1_onboarding.jpg" alt="Zoomed SculkDock screenshot" width="1200" height="760">
    </dialog>
  `;

  return renderPage({
    pageKey: 'tutorial',
    title: 'SculkDock App Tutorial — 7-Step Onboarding & Documentation',
    description: 'Set up SculkDock in seven guided steps: auto-detect Minecraft installations, tune safe JVM RAM, install verified mods, run Crash Doctor, and host Co-Op worlds.',
    canonicalPath: '/tutorial',
    includePagesScript: true,
    bodyHtml,
  });
}
