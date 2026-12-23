import './styles/home.css';
import gsap from 'gsap';
import { getQualityTier, onQualityChange, type QualityTier } from './core';
import { attachSlidingIndicator, bindRovingTabs } from './controls';
import { animateSwap, staggerChildren } from './motion';
import type { HeroSceneController } from './heroScene';
import type { SkinPresetKey, SkinStageController } from './skinViewer';

let heroCtrl: HeroSceneController | null = null;
let skinCtrl: SkinStageController | null = null;

async function initHeroAtmosphere(): Promise<void> {
  const stage = document.getElementById('sdHeroAtmosphere');
  if (!stage) return;

  const tryMount = async (tier: QualityTier) => {
    if (tier === 'lightweight' || window.innerWidth < 768) {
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
      // Atmospheric CSS fallback stays active cleanly
    }
  };

  // Defer WebGL Three.js initialization slightly so LCP text/screenshot paints without main-thread stall
  const bootHeroWebGL = () => {
    void tryMount(getQualityTier());
  };
  const win = window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number };
  if (typeof win.requestIdleCallback === 'function') {
    win.requestIdleCallback(bootHeroWebGL, { timeout: 650 });
  } else {
    window.setTimeout(bootHeroWebGL, 420);
  }
  onQualityChange((next) => {
    void tryMount(next);
  });
}

function initProductRevealShowcase(): void {
  const tabs = document.getElementById('sdShowcaseTabs');
  const indicator = document.getElementById('sdShowcaseIndicator');
  const img = document.getElementById('sdShowcaseImg') as HTMLImageElement | null;
  const bar = document.getElementById('sdShowcaseBar');
  const mobileDesc = document.getElementById('sdShowcaseMobileDesc');
  const fsBtn = document.getElementById('sdShowcaseFullscreenBtn');
  const fsDlg = document.getElementById('sdShowcaseFullscreenDlg') as HTMLDialogElement | null;
  const fsClose = document.getElementById('sdShowcaseFsClose');
  const fsImg = document.getElementById('sdShowcaseFsImg') as HTMLImageElement | null;
  const fsTitle = document.getElementById('sdShowcaseFsTitle');
  const fsCaption = document.getElementById('sdShowcaseFsCaption');
  if (!tabs || !img || !bar) return;

  const views: Record<string, { title: string; src: string; alt: string; bar: string; caption: string }> = {
    overview: {
      title: 'Overview',
      src: './assets/screens/overview.png',
      alt: 'SculkDock Overview workspace bound to Legacy Launcher MC 26.3 Fabric',
      bar: 'SculkDock — Overview & Dependency Pipeline',
      caption: 'Auto-binds active launcher instances, exposes JVM heap tuning, Crash Doctor status, and the integrated bottom Play Bar.',
    },
    discover: {
      title: 'Discover',
      src: './assets/screens/discover.png',
      alt: 'SculkDock Modrinth Discover Catalog interface',
      bar: 'SculkDock — Live Modrinth v2 Catalog',
      caption: 'Queries Modrinth v2 directly against your active loader and Minecraft version so incompatible builds stay filtered out.',
    },
    crash: {
      title: 'Crash Doctor',
      src: './assets/screens/crash-doctor.png',
      alt: 'SculkDock Crash Doctor diagnostics screen',
      bar: 'SculkDock — Crash Doctor Diagnostics',
      caption: 'Inspects latest.log, catches missing libraries or duplicate engines, and pairs fixes with 1-click Vault Snapshot rollback.',
    },
    modpacks: {
      title: 'Modpacks',
      src: './assets/screens/modpacks.png',
      alt: 'SculkDock Hardware-Aware Modpacks Advisor interface',
      bar: 'SculkDock — Modpacks & Hardware Fit',
      caption: 'Reads Windows RAM, CPU threads, and GPU capabilities via WMI to score modpacks before committing gigabytes to disk.',
    },
    coop: {
      title: 'Co-Op',
      src: './assets/screens/coop.png',
      alt: 'SculkDock Co-Op TCP Tunnel Hub with Pinggy and Bore',
      bar: 'SculkDock — Co-Op & TCP Tunnel Hub',
      caption: 'Detects active Open to LAN Java ports via tasklist/netstat and opens a public Pinggy TLS:443 or Bore TCP tunnel in one click.',
    },
    friends: {
      title: 'Friends Squad',
      src: './assets/screens/friends-squad.png',
      alt: 'SculkDock Friends Squad encrypted Ed25519 relay interface',
      bar: 'SculkDock — Friends Squad (Ed25519 Relay)',
      caption: 'Zero-account cryptographic friend cards (SD-FR1) synced over Cloudflare Workers Durable Objects for 1-click world joining.',
    },
    skins: {
      title: 'Skins',
      src: './assets/screens/skins.png',
      alt: 'SculkDock 3D Skin Studio with Steve/Alex preview and offline Resource Pack applier',
      bar: 'SculkDock — 3D Skin Library & Studio',
      caption: 'Real-time 3D turntable, Mojang username search, custom PNG import, and offline Resource Pack injection without touching account tokens.',
    },
  };

  const keys = Object.keys(views);
  const preloadedViews = new Map<string, HTMLImageElement>();
  const preloadAllShowcaseViews = () => {
    if (preloadedViews.size > 0) return;
    Object.values(views).forEach(({ src }) => {
      const pre = new Image();
      pre.src = src;
      pre.decode?.().catch(() => undefined);
      preloadedViews.set(src, pre);
    });
  };

  const section = document.getElementById('sdShowcaseSection');
  if (section && 'IntersectionObserver' in window) {
    const preloadIo = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          preloadAllShowcaseViews();
          preloadIo.disconnect();
        }
      },
      { rootMargin: '420px 0px' }
    );
    preloadIo.observe(section);
  }

  let activeIndex = 0;
  let stepProgress = 0;
  let lastTick = 0;
  let isVisible = false;
  let isPaused = false;
  const STEP_DURATION_MS = 3800;
  const prefersReduced = () =>
    typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const syncIndicator = (btn: HTMLElement | null, animate: boolean) => {
    if (!indicator || !btn || window.innerWidth < 1024) return;
    const top = btn.offsetTop + 10;
    const height = Math.max(20, btn.offsetHeight - 20);
    if (animate && getQualityTier() !== 'lightweight' && !prefersReduced()) {
      gsap.killTweensOf(indicator);
      gsap.to(indicator, {
        y: top,
        height,
        opacity: 1,
        duration: 0.34,
        ease: 'power3.out',
      });
    } else {
      gsap.set(indicator, { y: top, height, opacity: 1 });
    }
  };

  const activateView = (key: string, animate = true) => {
    const idx = Math.max(0, keys.indexOf(key));
    activeIndex = idx;
    stepProgress = 0;
    const data = views[keys[idx]] || views.overview;
    const pre = preloadedViews.get(data.src);
    img.src = pre?.src || data.src;
    img.alt = data.alt;
    bar.textContent = data.bar;
    if (mobileDesc) mobileDesc.textContent = data.caption;

    if (fsImg) {
      fsImg.src = pre?.src || data.src;
      fsImg.alt = data.alt;
    }
    if (fsTitle) fsTitle.textContent = data.title;
    if (fsCaption) fsCaption.textContent = data.caption;

    let activeBtn: HTMLButtonElement | null = null;
    tabs.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((b) => {
      const active = b.getAttribute('data-view') === keys[idx];
      b.setAttribute('aria-selected', active ? 'true' : 'false');
      b.classList.toggle('is-active', active);
      if (active) activeBtn = b;
    });

    if (animate && getQualityTier() !== 'lightweight' && !prefersReduced()) {
      gsap.killTweensOf(img);
      gsap.fromTo(
        img,
        { opacity: 0.25, scale: 0.985 },
        {
          opacity: 1,
          scale: 1,
          duration: 0.4,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        }
      );
      if (mobileDesc && window.innerWidth < 1024) {
        gsap.fromTo(mobileDesc, { opacity: 0.35 }, { opacity: 1, duration: 0.3, ease: 'power2.out' });
      }
    }

    // Measure after class toggle / layout so active height is accurate
    requestAnimationFrame(() => syncIndicator(activeBtn, animate));
  };

  tabs.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-view]');
    if (!btn) return;
    isPaused = true;
    activateView(btn.getAttribute('data-view') || 'overview', true);
  });

  // Keyboard navigation across the 7 workspace tabs
  tabs.addEventListener('keydown', (ev) => {
    const targetBtn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-view]');
    if (!targetBtn) return;
    const allBtns = Array.from(tabs.querySelectorAll<HTMLButtonElement>('[data-view]'));
    const cur = allBtns.indexOf(targetBtn);
    if (cur < 0) return;

    let next = -1;
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowRight') next = (cur + 1) % allBtns.length;
    else if (ev.key === 'ArrowUp' || ev.key === 'ArrowLeft') next = (cur - 1 + allBtns.length) % allBtns.length;
    else if (ev.key === 'Home') next = 0;
    else if (ev.key === 'End') next = allBtns.length - 1;
    if (next < 0) return;

    ev.preventDefault();
    isPaused = true;
    const nextBtn = allBtns[next];
    nextBtn.focus();
    activateView(nextBtn.getAttribute('data-view') || 'overview', true);
  });

  // Fullscreen Inspection Lightbox + Escape to exit
  fsBtn?.addEventListener('click', () => {
    isPaused = true;
    fsDlg?.showModal();
  });
  fsClose?.addEventListener('click', () => fsDlg?.close());
  fsDlg?.addEventListener('click', (ev) => {
    if (ev.target === fsDlg) fsDlg.close();
  });

  window.addEventListener(
    'resize',
    () => {
      const activeBtn = tabs.querySelector<HTMLButtonElement>('[data-view].is-active');
      syncIndicator(activeBtn, false);
    },
    { passive: true }
  );

  // Sync initial indicator cleanly after web fonts settle
  const initActive = tabs.querySelector<HTMLButtonElement>('[data-view].is-active');
  syncIndicator(initActive, false);
  document.fonts?.ready.then(() => {
    syncIndicator(tabs.querySelector<HTMLButtonElement>('[data-view].is-active'), false);
  });

  if (section) {
    section.addEventListener('pointerenter', () => { isPaused = true; });
    section.addEventListener('pointerleave', () => {
      if (!fsDlg?.open) {
        isPaused = false;
        lastTick = performance.now();
      }
    });
    section.addEventListener('focusin', () => { isPaused = true; });

    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(
        (entries) => {
          isVisible = Boolean(entries[0]?.isIntersecting);
          if (isVisible) lastTick = performance.now();
        },
        { threshold: 0.16 }
      );
      io.observe(section);
    } else {
      isVisible = true;
    }

    const tick = (now: number) => {
      if (lastTick === 0) lastTick = now;
      const dt = Math.min(100, now - lastTick);
      lastTick = now;

      if (isVisible && !isPaused && !fsDlg?.open && !prefersReduced() && getQualityTier() !== 'lightweight') {
        stepProgress += dt / STEP_DURATION_MS;
        if (stepProgress >= 1) {
          const nextIdx = (activeIndex + 1) % keys.length;
          activateView(keys[nextIdx], true);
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

  const apply = (key: string, animate = true) => {
    const d = mods[key] || mods.iris;
    rootLabel.textContent = d.root;
    dep1.textContent = d.deps[0];
    dep2.textContent = d.deps[1];
    dep3.textContent = d.deps[2];
    logBox.innerHTML = d.logs.map((line) => `<div>${line}</div>`).join('');
    if (animate) {
      staggerChildren(logBox, 'div', 45);
      document.querySelectorAll<SVGPathElement>('.sd-graph-edge').forEach((edge) => {
        edge.classList.remove('is-active');
        void edge.getBoundingClientRect();
        edge.classList.add('is-active');
      });
    } else {
      document.querySelectorAll<SVGPathElement>('.sd-graph-edge').forEach((edge) => edge.classList.add('is-active'));
    }
    buttons.querySelectorAll<HTMLButtonElement>('[data-dep-mod]').forEach((b) => {
      const active = b.getAttribute('data-dep-mod') === key;
      b.setAttribute('aria-selected', active ? 'true' : 'false');
      b.classList.toggle('is-active', active);
    });
    indicatorCtrl.sync(animate);
  };

  const indicatorCtrl = attachSlidingIndicator(buttons, {
    itemSelector: '[data-dep-mod]',
    measureLabel: true,
    axis: 'both',
  });
  bindRovingTabs(buttons, '[data-dep-mod]', (btn) => {
    apply(btn.getAttribute('data-dep-mod') || 'iris', true);
  });

  buttons.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-dep-mod]');
    if (!btn) return;
    apply(btn.getAttribute('data-dep-mod') || 'iris', true);
  });
  apply('iris', false);
}

function initCrashDoctorSim(): void {
  const wrap = document.getElementById('sdCrashTabs');
  const traceEl = document.getElementById('sdCrashTrace');
  const diagEl = document.getElementById('sdCrashDiag');
  const fixTitleEl = document.getElementById('sdCrashFixTitle');
  const fixDescEl = document.getElementById('sdCrashFixDesc');
  const recoveryEl = document.getElementById('sdCrashRecovery');
  const statusEl = document.getElementById('sdCrashStatus');
  const pipeStep1 = document.getElementById('sdHomePipeStep1');
  const pipeStep2 = document.getElementById('sdHomePipeStep2');
  const pipeStep3 = document.getElementById('sdHomePipeStep3');
  if (!wrap || !traceEl || !diagEl || !fixTitleEl || !fixDescEl || !recoveryEl || !statusEl) return;

  interface HomeCrashCase {
    status: string;
    pipe: [string, string, string];
    lines: { text: string; sev?: 'error' | 'warn' }[];
    diag: string;
    fixTitle: string;
    fixDesc: string;
    recovery: string;
  }

  const cases: Record<string, HomeCrashCase> = {
    missing: {
      status: 'Missing Dependency Caught',
      pipe: ['missing fabric-api', 'saves/ untouched', 'Stage Fabric API'],
      lines: [
        { text: '[18:42:09] [main/INFO]: Loading Minecraft 1.21.4 with Fabric Loader 0.16.9' },
        { text: '[18:42:10] [main/WARN]: Dependency graph incomplete for mods/', sev: 'warn' },
        { text: '[18:42:10] [main/ERROR]: Incompatible mods found!', sev: 'error' },
        { text: '  -> Mod \'Iris\' (iris) 1.8.0 requires fabric-api (>=0.100.0), missing from mods/', sev: 'error' },
      ],
      diag: 'Iris Shaders 1.8.0 is installed without a matching Fabric API build for Minecraft 1.21.4.',
      fixTitle: 'Install matching Fabric API + verify SHA-512',
      fixDesc: 'Pulls the exact compatible Fabric API archive from Modrinth v2 and stages it atomically inside mods/.',
      recovery: 'Vault Snapshot snap-pre-fix armed automatically prior to installation',
    },
    duplicate: {
      status: 'Duplicate Renderer Blocked',
      pipe: ['duplicate sodium', 'Vault quarantine', 'Retain 0.6.5'],
      lines: [
        { text: '[19:14:21] [main/INFO]: ModDiscovery scanning instance\\mods' },
        { text: '[19:14:21] [main/FATAL]: Duplicate mod ID "sodium" detected in active directory:', sev: 'error' },
        { text: '  - mods/sodium-fabric-0.5.8+mc1.20.4.jar (superseded)', sev: 'warn' },
        { text: '  - mods/sodium-fabric-0.6.5+mc1.21.4.jar (active profile match)' },
      ],
      diag: 'Two conflicting Sodium versions coexist in mods/, blocking classloading during bootstrap.',
      fixTitle: 'Quarantine outdated duplicate JAR cleanly',
      fixDesc: 'Retains sodium-0.6.5 matching your active 1.21.4 profile and isolates the stale 0.5.8 archive.',
      recovery: 'Superseded JAR moved to recoverable Vault quarantine (0 world files touched)',
    },
    java: {
      status: 'Java Version Mismatch Flagged',
      pipe: ['classfile v65 vs 52', 'Backup profile config', 'Bind Temurin 21'],
      lines: [
        { text: '[19:30:04] [main/INFO]: Spawning JVM client net.minecraft.client.main.Main' },
        { text: 'java.lang.UnsupportedClassVersionError: class file version 65.0 (Java 21)', sev: 'error' },
        { text: '  current Java Runtime recognizes class files only up to version 52.0 (Java 8).', sev: 'warn' },
      ],
      diag: 'Your launcher profile invoked system Java 8 while Minecraft 1.20.5+ requires Java 21 bytecode.',
      fixTitle: 'Provision portable Adoptium Temurin Java 21 JRE',
      fixDesc: 'Downloads official SHA-256 verified Eclipse Temurin Java 21 into AppData without admin rights or System PATH edits.',
      recovery: 'Previous JVM path saved inside profile configuration for instant revert',
    },
  };

  const render = (key: string, animate = true) => {
    const c = cases[key] || cases.missing;
    statusEl.textContent = c.status;
    traceEl.innerHTML = c.lines
      .map((l) => `<div class="sd-home-log-line${l.sev === 'error' ? ' is-error' : l.sev === 'warn' ? ' is-warn' : ''}">${l.text}</div>`)
      .join('');
    if (pipeStep1) pipeStep1.textContent = c.pipe[0];
    if (pipeStep2) pipeStep2.textContent = c.pipe[1];
    if (pipeStep3) pipeStep3.textContent = c.pipe[2];
    diagEl.textContent = c.diag;
    fixTitleEl.textContent = c.fixTitle;
    fixDescEl.textContent = c.fixDesc;
    recoveryEl.textContent = c.recovery;
    if (animate) {
      animateSwap(traceEl, 'fade');
      animateSwap(fixTitleEl, 'y');
    }
    wrap.querySelectorAll<HTMLButtonElement>('[data-crash-case]').forEach((b) => {
      const active = b.getAttribute('data-crash-case') === key;
      b.setAttribute('aria-selected', active ? 'true' : 'false');
      b.classList.toggle('is-active', active);
    });
    crashIndicator.sync(animate);
  };

  const crashIndicator = attachSlidingIndicator(wrap, {
    itemSelector: '[data-crash-case]',
    measureLabel: true,
    axis: 'both',
  });
  bindRovingTabs(wrap, '[data-crash-case]', (btn) => {
    render(btn.getAttribute('data-crash-case') || 'missing', true);
  });

  wrap.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-crash-case]');
    if (!btn) return;
    render(btn.getAttribute('data-crash-case') || 'missing', true);
  });
  render('missing', false);
}

function initPerformanceStackExplorer(): void {
  const wrap = document.getElementById('sdPerfStacks');
  const titleEl = document.getElementById('sdPerfStackTitle');
  const xmxEl = document.getElementById('sdPerfXmxHint');
  const mechEl = document.getElementById('sdPerfStackMech');
  const archRender = document.getElementById('sdPerfArchRender');
  const archMem = document.getElementById('sdPerfArchMem');
  const modsEl = document.getElementById('sdPerfModsList');
  if (!wrap || !titleEl || !mechEl || !modsEl) return;

  const stacks: Record<
    string,
    { title: string; xmx: string; mech: string; renderNote: string; memNote: string; mods: string[] }
  > = {
    vanilla: {
      title: 'Unmodified Vanilla Rendering Pipeline',
      xmx: '2 GB – 4 GB Default',
      mech: 'Baseline immediate-mode chunk scheduling with higher memory churn and zero entity occlusion culling outside frustum.',
      renderNote: 'Standard Mojang OpenGL draw submission',
      memNote: 'Default blockstate & GC heap churn',
      mods: ['Vanilla Client', 'Default Garbage Collection'],
    },
    fps: {
      title: 'Pure FPS Optimization Stack (4–8 GB PCs)',
      xmx: '2 – 3.5 GB Safe -Xmx',
      mech: 'Sodium modernizes OpenGL terrain rendering; Lithium streamlines tick physics; FerriteCore compacts blockstate structures; Entity Culling skips occluded entities.',
      renderNote: 'Sodium chunk batching + Entity occlusion',
      memNote: 'FerriteCore state deduplication + Lithium',
      mods: ['Sodium', 'Lithium', 'FerriteCore', 'Entity Culling', 'ImmediatelyFast'],
    },
    shaders: {
      title: 'Iris + Sodium Shaders Stack (16 GB+ dGPU)',
      xmx: '6 – 8 GB Safe -Xmx',
      mech: 'Preserves Sodium chunk batching efficiency while enabling full OptiFine-format shaderpacks (Complementary / BSL).',
      renderNote: 'Iris shader pipelines atop Sodium batching',
      memNote: 'Dedicated shadow-pass headroom (6–8 GB)',
      mods: ['Sodium', 'Iris Shaders', 'Lithium', 'FerriteCore'],
    },
    safegpu: {
      title: 'Safe-GPU Legacy Hardware Mode (--safe-gpu)',
      xmx: '2 GB Safe -Xmx',
      mech: 'Reduces launcher compositing cost and switches gracefully to SwiftShader software rasterization when older Intel HD WDDM drivers crash Chromium.',
      renderNote: 'Low-preset Sodium + SwiftShader UI fallback',
      memNote: 'Minimal 2 GB heap cap leaving Windows headroom',
      mods: ['Sodium (Low-Preset)', 'FerriteCore', 'Launcher --safe-gpu Flag'],
    },
  };

  const apply = (key: string, animate = true) => {
    const s = stacks[key] || stacks.fps;
    titleEl.textContent = s.title;
    if (xmxEl) xmxEl.textContent = s.xmx;
    mechEl.textContent = s.mech;
    if (archRender) archRender.textContent = s.renderNote;
    if (archMem) archMem.textContent = s.memNote;
    modsEl.innerHTML = s.mods.map((m) => `<span class="sd-stack-item">${m}</span>`).join('');
    if (animate) {
      animateSwap(titleEl, 'y');
      staggerChildren(modsEl, '.sd-stack-item', 35);
    }
    wrap.querySelectorAll<HTMLButtonElement>('[data-perf-stack]').forEach((b) => {
      const active = b.getAttribute('data-perf-stack') === key;
      b.setAttribute('aria-selected', active ? 'true' : 'false');
      b.classList.toggle('is-active', active);
    });
    perfIndicator.sync(animate);
  };

  const perfIndicator = attachSlidingIndicator(wrap, {
    itemSelector: '[data-perf-stack]',
    indicatorSelector: '#sdPerfIndicator',
    axis: 'vertical',
  });
  bindRovingTabs(wrap, '[data-perf-stack]', (btn) => {
    apply(btn.getAttribute('data-perf-stack') || 'fps', true);
  });

  wrap.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-perf-stack]');
    if (!btn) return;
    apply(btn.getAttribute('data-perf-stack') || 'fps', true);
  });
  apply('fps', false);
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

  const apply = (key: string, animate = true) => {
    const item = data[key] || data.tllegacy;
    nameEl.textContent = item.name;
    pathEl.textContent = item.path;
    noteEl.textContent = item.note;
    if (animate) {
      animateSwap(nameEl, 'y');
      animateSwap(pathEl, 'fade');
    }
    wrap.querySelectorAll<HTMLButtonElement>('[data-launcher-key]').forEach((b) => {
      const active = b.getAttribute('data-launcher-key') === key;
      b.setAttribute('aria-selected', active ? 'true' : 'false');
      b.classList.toggle('is-active', active);
    });
    launcherIndicator.sync(animate);
  };

  const launcherIndicator = attachSlidingIndicator(wrap, {
    itemSelector: '[data-launcher-key]',
    measureLabel: true,
    axis: 'both',
  });
  bindRovingTabs(wrap, '[data-launcher-key]', (btn) => {
    apply(btn.getAttribute('data-launcher-key') || 'tllegacy', true);
  });

  wrap.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-launcher-key]');
    if (!btn) return;
    apply(btn.getAttribute('data-launcher-key') || 'tllegacy', true);
  });
  apply('tllegacy', false);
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

  const apply = (key: string, animate = true) => {
    const m = modes[key] || modes.pinggy;
    endpointEl.textContent = m.endpoint;
    transportEl.textContent = m.transport;
    detailEl.textContent = m.detail;
    if (animate) {
      animateSwap(endpointEl, 'fade');
      animateSwap(detailEl, 'y');
    }
    wrap.querySelectorAll<HTMLButtonElement>('[data-coop-mode]').forEach((b) => {
      const active = b.getAttribute('data-coop-mode') === key;
      b.setAttribute('aria-selected', active ? 'true' : 'false');
      b.classList.toggle('is-active', active);
    });
    coopIndicator.sync(animate);
  };

  const coopIndicator = attachSlidingIndicator(wrap, {
    itemSelector: '[data-coop-mode]',
    measureLabel: true,
    axis: 'both',
  });
  bindRovingTabs(wrap, '[data-coop-mode]', (btn) => {
    apply(btn.getAttribute('data-coop-mode') || 'pinggy', true);
  });

  wrap.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-coop-mode]');
    if (!btn) return;
    apply(btn.getAttribute('data-coop-mode') || 'pinggy', true);
  });
  apply('pinggy', false);
}

function initHomeSkinPreview(): void {
  const stage = document.getElementById('sdHomeSkinStage');
  const controls = document.getElementById('sdHomeSkinControls');
  if (!stage || !controls) return;

  let currentPreset: SkinPresetKey = 'sculk-knight';
  let currentModel: 'default' | 'slim' = 'default';
  let currentPose: 'idle' | 'walk' | 'run' = 'walk';
  let mounted = false;

  const presetWrap = document.getElementById('sdHomeSkinPresets');
  const modelGroup = document.getElementById('sdHomeSkinModelGroup');
  const poseGroup = document.getElementById('sdHomeSkinPoseGroup');

  const presetIndicator = attachSlidingIndicator(presetWrap, {
    itemSelector: '[data-skin-preset]',
    measureLabel: true,
    axis: 'both',
  });
  const modelSlider = attachSlidingIndicator(modelGroup, {
    itemSelector: '[data-skin-model]',
    indicatorSelector: '.sd-sel-thumb',
    axis: 'both',
  });
  const poseSlider = attachSlidingIndicator(poseGroup, {
    itemSelector: '[data-skin-pose]',
    indicatorSelector: '.sd-sel-thumb',
    axis: 'both',
  });

  const renderFallback = (mod: typeof import('./skinViewer')) => {
    const dataUrl = mod.generateProceduralSkinDataUrl(currentPreset);
    stage.innerHTML = `<div style="text-align:center;padding:24px"><img src="${dataUrl}" alt="${currentPreset} 64x64 texture preview" style="width:96px;height:96px;image-rendering:pixelated;margin:0 auto 12px;border-radius:8px;border:1px solid var(--border-strong)"><div class="sd-mono" style="font-size:0.8125rem;color:var(--text-secondary)">Lightweight 2D Preview · ${currentPreset}</div></div>`;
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
      skinCtrl = await mod.mountSkinStage(stage, dataUrl, currentModel, tier, {
        studioEnvironment: true,
        initialPose: currentPose,
        initialAutoRotate: true,
      });
      if (!skinCtrl) {
        renderFallback(mod);
      } else {
        skinCtrl.setPose(currentPose);
      }
    }

    onQualityChange(async (next) => {
      if (next === 'lightweight') {
        skinCtrl?.destroy();
        skinCtrl = null;
        renderFallback(mod);
      } else if (!skinCtrl) {
        const nextUrl = mod.generateProceduralSkinDataUrl(currentPreset);
        skinCtrl = await mod.mountSkinStage(stage, nextUrl, currentModel, next, { studioEnvironment: true });
        skinCtrl?.setPose(currentPose);
      }
    });

    const applySkinControlBtn = (btn: HTMLButtonElement) => {
      const preset = btn.getAttribute('data-skin-preset') as SkinPresetKey | null;
      const model = btn.getAttribute('data-skin-model') as 'default' | 'slim' | null;
      const pose = btn.getAttribute('data-skin-pose') as 'idle' | 'walk' | 'run' | null;

      if (preset) {
        currentPreset = preset;
        const url = mod.generateProceduralSkinDataUrl(preset);
        if (skinCtrl) void skinCtrl.setSkinUrl(url, currentModel);
        else renderFallback(mod);
        controls.querySelectorAll('[data-skin-preset]').forEach((b) => {
          const on = b === btn;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        presetIndicator.sync(true);
      }
      if (model) {
        currentModel = model;
        skinCtrl?.setModel(model);
        controls.querySelectorAll('[data-skin-model]').forEach((b) => {
          const on = b === btn;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        modelSlider.sync(true);
      }
      if (pose) {
        currentPose = pose;
        skinCtrl?.setPose(pose);
        controls.querySelectorAll('[data-skin-pose]').forEach((b) => {
          const on = b === btn;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        poseSlider.sync(true);
      }
    };

    bindRovingTabs(presetWrap, '[data-skin-preset]', (b) => applySkinControlBtn(b as HTMLButtonElement));
    bindRovingTabs(modelGroup, '[data-skin-model]', (b) => applySkinControlBtn(b as HTMLButtonElement));
    bindRovingTabs(poseGroup, '[data-skin-pose]', (b) => applySkinControlBtn(b as HTMLButtonElement));

    controls.addEventListener('click', (ev) => {
      const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('button');
      if (btn) applySkinControlBtn(btn);
    });
  };

  const io = new IntersectionObserver(
    (entries) => {
      if (entries[0]?.isIntersecting) {
        io.disconnect();
        void ensureMounted();
      }
    },
    { rootMargin: '640px 0px' }
  );
  io.observe(stage);
}

function initHome(): void {
  void initHeroAtmosphere();
  initProductRevealShowcase();
  initHomeSkinPreview();

  const hydrateInteractiveSections = () => {
    initDependencyGraph();
    initCrashDoctorSim();
    initPerformanceStackExplorer();
    initLauncherNetwork();
    initCoopSimulator();
    window.dispatchEvent(new CustomEvent('sculkdock:home-ready'));
  };

  const win = window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number };
  if (typeof win.requestIdleCallback === 'function') {
    win.requestIdleCallback(hydrateInteractiveSections, { timeout: 280 });
  } else {
    window.setTimeout(hydrateInteractiveSections, 120);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initHome);
} else {
  initHome();
}
