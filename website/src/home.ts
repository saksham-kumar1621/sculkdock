import { getQualityTier, onQualityChange, type QualityTier } from './core';
import { animateSwap, staggerChildren } from './motion';
import type { HeroSceneController } from './heroScene';
import type { SkinPresetKey, SkinStageController } from './skinViewer';

let heroCtrl: HeroSceneController | null = null;
let skinCtrl: SkinStageController | null = null;

async function initHeroCoreStage(): Promise<void> {
  const stage = document.getElementById('sdHeroStage');
  if (!stage) return;

  // Bind hero desktop showcase screen tabs inside the tilted product window
  const quickTabs = document.getElementById('sdHeroQuickView');
  const heroImg = document.getElementById('sdHeroScreenImg') as HTMLImageElement | null;
  if (quickTabs && heroImg) {
    const heroScreens: Record<string, { src: string; alt: string }> = {
      overview: { src: './assets/screens/overview.png', alt: 'SculkDock v1.1.3 Overview workspace' },
      crash: { src: './assets/screens/crash-doctor.png', alt: 'SculkDock Crash Doctor diagnostics screen' },
      coop: { src: './assets/screens/coop.png', alt: 'SculkDock Co-Op Pinggy & Bore Tunnel Hub' },
      modpacks: { src: './assets/screens/modpacks.png', alt: 'SculkDock Hardware Modpacks Advisor' },
    };
    quickTabs.addEventListener('click', (ev) => {
      const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-hero-screen]');
      if (!btn) return;
      const key = btn.getAttribute('data-hero-screen') || 'overview';
      const data = heroScreens[key] || heroScreens.overview;
      heroImg.src = data.src;
      heroImg.alt = data.alt;
      animateSwap(heroImg, 'fade');
      quickTabs.querySelectorAll<HTMLButtonElement>('[data-hero-screen]').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
    });
  }

  const tryMount = async (tier: QualityTier) => {
    if (tier === 'lightweight') {
      heroCtrl?.destroy();
      heroCtrl = null;
      return;
    }
    if (heroCtrl) {
      heroCtrl.setQuality(tier);
      return;
    }
    try {
      const mod = await import('./heroScene');
      heroCtrl = mod.mountHeroCore(stage, tier);
    } catch {
      // Fallback remains crisp without WebGL
    }
  };

  await tryMount(getQualityTier());
  onQualityChange((next) => {
    void tryMount(next);
  });
}

function initChaosToOrderToggle(): void {
  const wrap = document.getElementById('sdChaosSwitch');
  if (!wrap) return;
  const titleEl = document.getElementById('sdChaosStateTitle');
  const badgeEl = document.getElementById('sdChaosStateBadge');
  const listEl = document.getElementById('sdChaosStateList');
  if (!titleEl || !badgeEl || !listEl) return;

  const states: Record<string, { title: string; badge: string; badgeClass: string; items: { label: string; meta: string; status: string }[] }> = {
    chaos: {
      title: 'Manual mods/ folder without pre-flight verification',
      badge: 'Fragile State · Exit Code 1 Risk',
      badgeClass: 'mc-badge mc-badge--red',
      items: [
        { label: 'fabric-api-0.92.jar + fabric-api-0.104.jar', meta: 'Duplicate library dropped by hand', status: 'Conflict' },
        { label: 'iris-1.8.0-mc1.21.4.jar on Java 8', meta: 'Incompatible classfile version 65 vs 52', status: 'Blocked' },
        { label: 'indium (missing)', meta: 'Required bridge omitted by manual copy', status: 'Missing Dep' },
        { label: 'config/iris.properties', meta: 'Overwritten directly with zero backup', status: 'No Rollback' },
      ],
    },
    ordered: {
      title: 'SculkDock transactional staging & dependency resolution',
      badge: 'Verified Graph · Snapshot Armed',
      badgeClass: 'mc-badge mc-badge--green',
      items: [
        { label: 'Vault Snapshot snap-pre-iris', meta: 'Content-addressed mods/ + config/ checkpoint', status: 'Armed' },
        { label: 'Adoptium Temurin Java 21 JRE', meta: 'Portable runtime matched to MC 1.21.4', status: 'Aligned' },
        { label: 'fabric-api + sodium + iris-shaders', meta: 'Recursive Modrinth v2 graph resolved', status: 'SHA-512 OK' },
        { label: 'mods/ atomic swap', meta: 'World saves/ never touched during updates', status: 'Clean' },
      ],
    },
  };

  const render = (key: string) => {
    const s = states[key] || states.ordered;
    titleEl.textContent = s.title;
    badgeEl.textContent = s.badge;
    badgeEl.className = s.badgeClass;
    listEl.innerHTML = s.items
      .map(
        (it) => `
      <div class="mc-slot p-4 flex items-center justify-between gap-3">
        <div>
          <div class="sd-mono" style="font-size:0.84rem;color:var(--mc-ink);font-weight:600">${it.label}</div>
          <div style="font-size:0.82rem;color:var(--mc-ink-body);margin-top:2px">${it.meta}</div>
        </div>
        <span class="${key === 'chaos' ? 'mc-badge mc-badge--red' : 'mc-badge mc-badge--green'}">${it.status}</span>
      </div>`
      )
      .join('');
    animateSwap(titleEl, 'x');
    staggerChildren(listEl, '.mc-slot', 48);

    wrap.querySelectorAll<HTMLButtonElement>('[data-chaos-mode]').forEach((btn) => {
      const active = btn.getAttribute('data-chaos-mode') === key;
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
      btn.classList.toggle('is-active', active);
    });
  };

  wrap.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-chaos-mode]');
    if (!btn) return;
    render(btn.getAttribute('data-chaos-mode') || 'ordered');
  });
  render('ordered');
}

function initShowcaseInspector(): void {
  const tabs = document.getElementById('sdShowcaseTabs');
  const img = document.getElementById('sdShowcaseImg') as HTMLImageElement | null;
  const bar = document.getElementById('sdShowcaseBar');
  const caption = document.getElementById('sdShowcaseCaption');
  if (!tabs || !img || !bar || !caption) return;

  const views: Record<string, { src: string; alt: string; bar: string; caption: string }> = {
    overview: {
      src: './assets/screens/overview.png',
      alt: 'SculkDock v1.1.3 Overview workspace bound to Legacy Launcher MC 26.3 Fabric',
      bar: 'SculkDock v1.1.3 — Overview & Dependency Pipeline',
      caption: 'Auto-binds active launcher instances, exposes JVM heap tuning, Crash Doctor status, and the integrated bottom Play Bar.',
    },
    discover: {
      src: './assets/screens/discover.png',
      alt: 'SculkDock Modrinth Discover Catalog interface',
      bar: 'SculkDock — Live Modrinth v2 Catalog',
      caption: 'Queries Modrinth v2 directly against your active loader and Minecraft version so incompatible builds stay filtered out.',
    },
    crash: {
      src: './assets/screens/crash-doctor.png',
      alt: 'SculkDock Crash Doctor diagnostics screen',
      bar: 'SculkDock — Crash Doctor Diagnostics',
      caption: 'Inspects latest.log, catches missing libraries or duplicate engines, and pairs fixes with 1-click Vault Snapshot rollback.',
    },
    modpacks: {
      src: './assets/screens/modpacks.png',
      alt: 'SculkDock Hardware-Aware Modpacks Advisor interface',
      bar: 'SculkDock — Modpacks & Hardware Fit',
      caption: 'Reads Windows RAM, CPU threads, and GPU capabilities via WMI to score modpacks before committing gigabytes to disk.',
    },
    coop: {
      src: './assets/screens/coop.png',
      alt: 'SculkDock Co-Op TCP Tunnel Hub with Pinggy and Bore',
      bar: 'SculkDock — Co-Op & TCP Tunnel Hub',
      caption: 'Detects active Open to LAN Java ports via tasklist/netstat and opens a public Pinggy TLS:443 or Bore TCP tunnel in one click.',
    },
    friends: {
      src: './assets/screens/friends-squad.png',
      alt: 'SculkDock Friends Squad encrypted Ed25519 relay interface',
      bar: 'SculkDock — Friends Squad (Ed25519 Relay)',
      caption: 'Zero-account cryptographic friend cards (SD-FR1) synced over Cloudflare Workers Durable Objects for 1-click world joining.',
    },
    skins: {
      src: './assets/screens/skins.png',
      alt: 'SculkDock 3D Skin Studio with Steve/Alex preview and offline Resource Pack applier',
      bar: 'SculkDock — 3D Skin Library & Studio',
      caption: 'Real-time 3D turntable, Mojang username search, custom PNG import, and offline Resource Pack injection without touching account tokens.',
    },
  };

  const keys = Object.keys(views);
  const preloadedViews = new Map<string, HTMLImageElement>();
  Object.values(views).forEach(({ src }) => {
    const pre = new Image();
    pre.src = src;
    pre.decode?.().catch(() => undefined);
    preloadedViews.set(src, pre);
  });

  const xpBar = document.getElementById('sdShowcasePinXp');
  const section = document.getElementById('sdShowcaseSection');
  let activeIndex = 0;
  let stepProgress = 0;
  let lastTick = 0;
  let isVisible = false;
  let isPaused = false;
  const STEP_DURATION_MS = 2800;

  const activateView = (key: string, animate = true) => {
    const idx = Math.max(0, keys.indexOf(key));
    activeIndex = idx;
    stepProgress = 0;
    const data = views[keys[idx]] || views.overview;
    const pre = preloadedViews.get(data.src);
    img.src = pre?.src || data.src;
    img.alt = data.alt;
    bar.textContent = data.bar;
    caption.textContent = data.caption;
    if (animate) {
      animateSwap(img, 'fade');
      animateSwap(caption, 'y');
    }
    tabs.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((b) => {
      const active = b.getAttribute('data-view') === keys[idx];
      b.setAttribute('aria-selected', active ? 'true' : 'false');
      b.classList.toggle('is-active', active);
    });
    if (xpBar) {
      xpBar.style.transform = `scaleX(${((idx + 0.12) / keys.length).toFixed(3)})`;
    }
  };

  tabs.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-view]');
    if (!btn) return;
    activateView(btn.getAttribute('data-view') || 'overview', true);
  });

  if (section) {
    section.addEventListener('pointerenter', () => {
      isPaused = true;
    });
    section.addEventListener('pointerleave', () => {
      isPaused = false;
      lastTick = performance.now();
    });
    section.addEventListener('focusin', () => {
      isPaused = true;
    });
    section.addEventListener('focusout', () => {
      isPaused = false;
      lastTick = performance.now();
    });

    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(
        (entries) => {
          isVisible = Boolean(entries[0]?.isIntersecting);
          if (isVisible) lastTick = performance.now();
        },
        { threshold: 0.18 }
      );
      io.observe(section);
    } else {
      isVisible = true;
    }

    const tick = (now: number) => {
      if (lastTick === 0) lastTick = now;
      const dt = Math.min(100, now - lastTick);
      lastTick = now;

      if (isVisible && !isPaused && getQualityTier() !== 'lightweight') {
        stepProgress += dt / STEP_DURATION_MS;
        if (stepProgress >= 1) {
          const nextIdx = (activeIndex + 1) % keys.length;
          activateView(keys[nextIdx], true);
        } else if (xpBar) {
          const total = (activeIndex + Math.max(0.12, stepProgress)) / keys.length;
          xpBar.style.transform = `scaleX(${Math.min(1, total).toFixed(3)})`;
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}

function initDependencyGraph(): void {
  const buttons = document.getElementById('sdDepSelect');
  const rootLabel = document.getElementById('sdGraphRootLabel');
  const dep1 = document.getElementById('sdGraphDep1');
  const dep2 = document.getElementById('sdGraphDep2');
  const dep3 = document.getElementById('sdGraphDep3');
  const logBox = document.getElementById('sdGraphLog');
  if (!buttons || !rootLabel || !dep1 || !dep2 || !dep3 || !logBox) return;

  const mods: Record<string, { root: string; deps: [string, string, string]; logs: string[] }> = {
    iris: {
      root: 'Iris Shaders 1.8.x',
      deps: ['Sodium 0.6.x (Required)', 'Fabric API (Required)', 'Mod Menu (Optional UI)'],
      logs: [
        'GET api.modrinth.com/v2/project/iris/version?loaders=["fabric"]&game_versions=["1.21.4"]',
        '[DEP] Iris Shaders -> requires Sodium + Fabric API',
        '[HASH] sha512 verified before atomic stage -> mods/',
        '[READY] Clean shader pipeline provisioned.',
      ],
    },
    create: {
      root: 'Create Mod 6.x',
      deps: ['Flywheel Engine (Bundled)', 'Fabric / NeoForge Runtime', 'Java 21 Temurin JRE'],
      logs: [
        'GET api.modrinth.com/v2/project/create/version',
        '[DEP] Loader & game version matrix verified cleanly',
        '[HEAP] Suggested JVM ceiling: -Xmx4G to -Xmx6G',
        '[READY] Staged with Vault pre-install snapshot.',
      ],
    },
    sodium: {
      root: 'Sodium 0.6.x',
      deps: ['Fabric API (Recommended)', 'Lithium (TPS Companion)', 'FerriteCore (RAM Guard)'],
      logs: [
        'GET api.modrinth.com/v2/project/sodium/version',
        '[COMPANION] Paired with Lithium + FerriteCore stack',
        '[CHECK] Optifine / conflicting renderer absent',
        '[READY] Staged with SHA-512 verification.',
      ],
    },
    voice: {
      root: 'Simple Voice Chat',
      deps: ['Fabric API (Required)', 'Cloth Config API', 'UDP / Co-Op Relay Note'],
      logs: [
        'GET api.modrinth.com/v2/project/simple-voice-chat/version',
        '[DEP] Resolved Fabric API + Cloth Config automatically',
        '[NOTE] TCP tunnels carry world packets; voice UDP requires direct/P2P relay',
        '[READY] Staged cleanly with client & host parity check.',
      ],
    },
  };

  const apply = (key: string) => {
    const d = mods[key] || mods.iris;
    rootLabel.textContent = d.root;
    dep1.textContent = d.deps[0];
    dep2.textContent = d.deps[1];
    dep3.textContent = d.deps[2];
    logBox.innerHTML = d.logs.map((line) => `<div>${line}</div>`).join('');
    staggerChildren(logBox, 'div', 45);
    document.querySelectorAll<SVGPathElement>('.sd-graph-edge').forEach((edge) => {
      edge.classList.remove('is-active');
      void edge.getBoundingClientRect();
      edge.classList.add('is-active');
    });
    buttons.querySelectorAll<HTMLButtonElement>('[data-dep-mod]').forEach((b) => {
      const active = b.getAttribute('data-dep-mod') === key;
      b.setAttribute('aria-selected', active ? 'true' : 'false');
      b.classList.toggle('is-active', active);
    });
  };

  buttons.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-dep-mod]');
    if (!btn) return;
    apply(btn.getAttribute('data-dep-mod') || 'iris');
  });
  apply('iris');
}

function initCrashDoctorSim(): void {
  const wrap = document.getElementById('sdCrashTabs');
  const traceEl = document.getElementById('sdCrashTrace');
  const fixEl = document.getElementById('sdCrashFix');
  const statusEl = document.getElementById('sdCrashStatus');
  if (!wrap || !traceEl || !fixEl || !statusEl) return;

  const cases: Record<string, { status: string; trace: string; fixTitle: string; fixDesc: string }> = {
    missing: {
      status: 'Missing Dependency Caught',
      trace: '[main/ERROR]: Could not find required mod: iris requires {fabric-api @ >=0.100.0}',
      fixTitle: 'Fetch matching Fabric API + verify SHA-512',
      fixDesc: 'Arms automatic Vault Snapshot snap-pre-fix first, pulls the matching Modrinth build for your active MC version, and verifies hash integrity.',
    },
    duplicate: {
      status: 'Duplicate Renderer Blocked',
      trace: '[ModDiscoverer/FATAL]: Duplicate mod ID "sodium" found in sodium-0.5.8.jar and sodium-0.6.5.jar',
      fixTitle: 'Quarantine outdated duplicate JAR cleanly',
      fixDesc: 'Retains the loader-compatible release, moves superseded JARs to recoverable snapshot quarantine, and leaves world saves untouched.',
    },
    java: {
      status: 'Java Version Mismatch Flagged',
      trace: 'UnsupportedClassVersionError: net/minecraft/client/main/Main compiled by class file version 65.0 (Java 21)',
      fixTitle: 'Provision portable Adoptium Temurin Java 21 JRE',
      fixDesc: 'Downloads official Eclipse Temurin inside AppData without System PATH pollution or admin UAC prompts and binds the profile.',
    },
  };

  const render = (key: string) => {
    const c = cases[key] || cases.missing;
    statusEl.textContent = c.status;
    traceEl.textContent = c.trace;
    fixEl.innerHTML = `<strong style="color:var(--mc-emerald-bright);display:block;margin-bottom:4px">${c.fixTitle}</strong><span>${c.fixDesc}</span>`;
    animateSwap(traceEl, 'x');
    animateSwap(fixEl, 'y');
    wrap.querySelectorAll<HTMLButtonElement>('[data-crash-case]').forEach((b) => {
      const active = b.getAttribute('data-crash-case') === key;
      b.setAttribute('aria-selected', active ? 'true' : 'false');
      b.classList.toggle('is-active', active);
    });
  };

  wrap.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-crash-case]');
    if (!btn) return;
    render(btn.getAttribute('data-crash-case') || 'missing');
  });
  render('missing');
}

function initPerformanceStackExplorer(): void {
  const wrap = document.getElementById('sdPerfStacks');
  const titleEl = document.getElementById('sdPerfStackTitle');
  const mechEl = document.getElementById('sdPerfStackMech');
  const barChunk = document.getElementById('sdPerfBarChunk');
  const barMem = document.getElementById('sdPerfBarMem');
  const modsEl = document.getElementById('sdPerfModsList');
  if (!wrap || !titleEl || !mechEl || !barChunk || !barMem || !modsEl) return;

  const stacks: Record<string, { title: string; mech: string; chunk: number; mem: number; mods: string[] }> = {
    vanilla: {
      title: 'Unmodified Vanilla Rendering Pipeline',
      mech: 'Baseline immediate-mode chunk scheduling with higher memory churn and zero entity occlusion culling outside frustum.',
      chunk: 0.34,
      mem: 0.38,
      mods: ['Vanilla Client', 'Default Garbage Collection'],
    },
    fps: {
      title: 'Pure FPS Optimization Stack (Recommended for 4-8 GB PCs)',
      mech: 'Sodium modernizes OpenGL terrain rendering; Lithium speeds server tick physics; FerriteCore compacts blockstate structures; Entity Culling skips unseen entities.',
      chunk: 0.92,
      mem: 0.88,
      mods: ['Sodium', 'Lithium', 'FerriteCore', 'Entity Culling', 'ImmediatelyFast'],
    },
    shaders: {
      title: 'Iris + Sodium Shaders Stack (Recommended for 16 GB+ dGPU)',
      mech: 'Preserves Sodium chunk batching efficiency while adding full OptiFine-format shaderpack loading (Complementary / BSL).',
      chunk: 0.78,
      mem: 0.72,
      mods: ['Sodium', 'Iris Shaders', 'Lithium', 'FerriteCore'],
    },
    safegpu: {
      title: 'Safe-GPU Legacy Hardware Fallback (--safe-gpu)',
      mech: 'Disables heavy blur drifts in the launcher UI and falls back cleanly to SwiftShader software rasterization when older Intel HD WDDM drivers crash Electron.',
      chunk: 0.84,
      mem: 0.9,
      mods: ['Sodium (Legacy-Tuned)', 'FerriteCore', 'Launcher --safe-gpu Flag'],
    },
  };

  const apply = (key: string) => {
    const s = stacks[key] || stacks.fps;
    titleEl.textContent = s.title;
    mechEl.textContent = s.mech;
    barChunk.style.transform = `scaleX(${s.chunk})`;
    barMem.style.transform = `scaleX(${s.mem})`;
    modsEl.innerHTML = s.mods.map((m) => `<span class="mc-badge">${m}</span>`).join('');
    animateSwap(titleEl, 'x');
    staggerChildren(modsEl, '.mc-badge', 40);
    wrap.querySelectorAll<HTMLButtonElement>('[data-perf-stack]').forEach((b) => {
      const active = b.getAttribute('data-perf-stack') === key;
      b.setAttribute('aria-selected', active ? 'true' : 'false');
      b.classList.toggle('is-active', active);
    });
  };

  wrap.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-perf-stack]');
    if (!btn) return;
    apply(btn.getAttribute('data-perf-stack') || 'fps');
  });
  apply('fps');
}

function initLauncherNetwork(): void {
  const wrap = document.getElementById('sdLauncherNodes');
  const nameEl = document.getElementById('sdLauncherName');
  const pathEl = document.getElementById('sdLauncherPath');
  const noteEl = document.getElementById('sdLauncherNote');
  if (!wrap || !nameEl || !pathEl || !noteEl) return;

  const data: Record<string, { name: string; path: string; note: string }> = {
    tllegacy: {
      name: 'TL Legacy (.tlauncher/legacy)',
      path: '%APPDATA%\\.tlauncher\\legacy\\Minecraft\\game\\mods',
      note: 'Reuses shared assets/, libraries/, and versions/ automatically and provides 1-click Open Legacy + custom .exe linking from the bottom Play Bar.',
    },
    tlauncher: {
      name: 'TLauncher',
      path: '%APPDATA%\\.minecraft\\versions\\<profile>\\mods',
      note: 'Scans version-isolated and global mod directories cleanly, installing matching Fabric/Forge dependencies alongside Java 17/21.',
    },
    official: {
      name: 'Official Minecraft Launcher',
      path: '%APPDATA%\\.minecraft\\mods',
      note: 'Discovers official Mojang profiles and keeps world saves untouched while wiring Fabric, NeoForge, or Forge loader profiles cleanly.',
    },
    prism: {
      name: 'Prism Launcher',
      path: '%APPDATA%\\PrismLauncher\\instances\\<name>\\.minecraft\\mods',
      note: 'Detects per-instance Prism folders so you can run Crash Doctor, 3D Skin Packs, and Co-Op TCP relays without switching launchers.',
    },
    modrinth: {
      name: 'Modrinth App',
      path: '%APPDATA%\\ModrinthApp\\profiles\\<name>\\mods',
      note: 'Inspects installed Modrinth App profiles, shares downloaded game meta cleanly, and adds Co-Op tunneling & Crash Doctor recovery.',
    },
    custom: {
      name: 'Custom D: / E: Drives & SKlauncher / CurseForge',
      path: 'Any Drive:\\CustomMinecraft\\mods',
      note: 'Select any non-standard drive path manually once and SculkDock remembers it permanently across updates.',
    },
  };

  const apply = (key: string) => {
    const item = data[key] || data.tllegacy;
    nameEl.textContent = item.name;
    pathEl.textContent = item.path;
    noteEl.textContent = item.note;
    animateSwap(nameEl, 'x');
    animateSwap(pathEl, 'fade');
    animateSwap(noteEl, 'y');
    wrap.querySelectorAll<HTMLButtonElement>('[data-launcher-key]').forEach((b) => {
      const active = b.getAttribute('data-launcher-key') === key;
      b.setAttribute('aria-selected', active ? 'true' : 'false');
      b.classList.toggle('is-active', active);
    });
  };

  wrap.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-launcher-key]');
    if (!btn) return;
    apply(btn.getAttribute('data-launcher-key') || 'tllegacy');
  });
  apply('tllegacy');
}

function initCoopSimulator(): void {
  const wrap = document.getElementById('sdCoopModes');
  const endpointEl = document.getElementById('sdCoopEndpoint');
  const transportEl = document.getElementById('sdCoopTransport');
  const detailEl = document.getElementById('sdCoopDetail');
  if (!wrap || !endpointEl || !transportEl || !detailEl) return;

  const modes: Record<string, { endpoint: string; transport: string; detail: string }> = {
    pinggy: {
      endpoint: 'tcp://a-sculk-relay.a.pinggy.link:41289',
      transport: 'Windows Native OpenSSH (ssh.exe + SSH_ASKPASS) -> JS ssh2 auto-fallback',
      detail: 'Auto-discovers active Java LAN listening ports via tasklist + netstat and binds -R 0:127.0.0.1:<port> over TLS port 443. Free Pinggy sessions expire after 60 minutes unless a Pinggy Pro token is supplied.',
    },
    bore: {
      endpoint: 'bore.pub:49102',
      transport: 'Optional local bore.exe Rust CLI binary',
      detail: 'Lightweight single-hop Rust TCP forwarding when bore.exe is available on PATH. Clean process teardown guarantees ports close automatically when SculkDock exits.',
    },
    squad: {
      endpoint: 'SD-FR1:Ed25519 -> sculkdock-friends-relay.workers.dev',
      transport: 'Signed Ed25519 Friend Cards + Cloudflare Workers Durable Object Relay',
      detail: 'Zero account sign-ups. Private keys stay encrypted in Windows DPAPI (safeStorage). Mutual consent shares live Pinggy world state for 1-click --quickPlayMultiplayer joins. Note: Offline LAN players require server.properties online-mode=false.',
    },
  };

  const apply = (key: string) => {
    const m = modes[key] || modes.pinggy;
    endpointEl.textContent = m.endpoint;
    transportEl.textContent = m.transport;
    detailEl.textContent = m.detail;
    animateSwap(endpointEl, 'fade');
    animateSwap(detailEl, 'y');
    wrap.querySelectorAll<HTMLButtonElement>('[data-coop-mode]').forEach((b) => {
      const active = b.getAttribute('data-coop-mode') === key;
      b.setAttribute('aria-selected', active ? 'true' : 'false');
      b.classList.toggle('is-active', active);
    });
  };

  wrap.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-coop-mode]');
    if (!btn) return;
    apply(btn.getAttribute('data-coop-mode') || 'pinggy');
  });
  apply('pinggy');
}

function initHomeSkinPreview(): void {
  const stage = document.getElementById('sdHomeSkinStage');
  const controls = document.getElementById('sdHomeSkinControls');
  if (!stage || !controls) return;

  let currentPreset: SkinPresetKey = 'sculk-knight';
  let currentModel: 'default' | 'slim' = 'default';
  let currentPose: 'idle' | 'walk' | 'run' = 'walk';
  let mounted = false;

  const renderFallback = (mod: typeof import('./skinViewer')) => {
    const dataUrl = mod.generateProceduralSkinDataUrl(currentPreset);
    stage.innerHTML = `<div style="text-align:center;padding:24px"><img src="${dataUrl}" alt="${currentPreset} 64x64 texture preview" style="width:96px;height:96px;image-rendering:pixelated;margin:0 auto 12px;border-radius:6px;border:1px solid var(--mc-bevel-light)"><div class="sd-mono" style="font-size:0.78rem;color:var(--mc-ink-body)">Lightweight 2D Preview · ${currentPreset}</div></div>`;
  };

  const ensureMounted = async () => {
    if (mounted) return;
    mounted = true;
    const mod = await import('./skinViewer');
    const dataUrl = mod.generateProceduralSkinDataUrl(currentPreset);
    const tier = getQualityTier();
    if (tier === 'lightweight') {
      renderFallback(mod);
    } else {
      skinCtrl = await mod.mountSkinStage(stage, dataUrl, currentModel, tier);
      if (!skinCtrl) renderFallback(mod);
    }

    onQualityChange(async (next) => {
      if (next === 'lightweight') {
        skinCtrl?.destroy();
        skinCtrl = null;
        renderFallback(mod);
      } else if (!skinCtrl) {
        const freshUrl = mod.generateProceduralSkinDataUrl(currentPreset);
        skinCtrl = await mod.mountSkinStage(stage, freshUrl, currentModel, next);
      }
    });

    controls.addEventListener('click', async (ev) => {
      const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('button');
      if (!btn) return;
      const preset = btn.getAttribute('data-skin-preset') as SkinPresetKey | null;
      const model = btn.getAttribute('data-skin-model') as 'default' | 'slim' | null;
      const pose = btn.getAttribute('data-skin-pose') as 'idle' | 'walk' | 'run' | null;

      if (preset) {
        currentPreset = preset;
        const url = mod.generateProceduralSkinDataUrl(preset);
        if (skinCtrl) await skinCtrl.setSkinUrl(url, currentModel);
        else renderFallback(mod);
        controls.querySelectorAll('[data-skin-preset]').forEach((b) => b.classList.toggle('is-active', b === btn));
      }
      if (model) {
        currentModel = model;
        skinCtrl?.setModel(model);
        controls.querySelectorAll('[data-skin-model]').forEach((b) => b.classList.toggle('is-active', b === btn));
      }
      if (pose) {
        currentPose = pose;
        skinCtrl?.setPose(pose);
        controls.querySelectorAll('[data-skin-pose]').forEach((b) => b.classList.toggle('is-active', b === btn));
      }
    });
  };

  const io = new IntersectionObserver(
    (entries) => {
      if (entries[0]?.isIntersecting) {
        io.disconnect();
        void ensureMounted();
      }
    },
    { rootMargin: '250px 0px' }
  );
  io.observe(stage);
}

function initHome(): void {
  void initHeroCoreStage();
  initChaosToOrderToggle();
  initShowcaseInspector();
  initDependencyGraph();
  initCrashDoctorSim();
  initPerformanceStackExplorer();
  initLauncherNetwork();
  initCoopSimulator();
  initHomeSkinPreview();
  window.dispatchEvent(new CustomEvent('sculkdock:home-ready'));
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initHome);
} else {
  initHome();
}
