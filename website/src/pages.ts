import { getQualityTier, onQualityChange } from './core';
import { animateSwap, staggerChildren } from './motion';
import type { SkinPresetKey, SkinStageController } from './skinViewer';

/* ============================================================================
   MODPACKS ADVISOR PAGE (Hardware Configurator + Live Modrinth v2 Catalog)
   ============================================================================ */
function initModpacksPage(): void {
  const rigWrap = document.getElementById('sdRigButtons');
  const styleWrap = document.getElementById('sdPackStyleTabs');
  const grid = document.getElementById('sdLivePacksGrid');
  const detectBtn = document.getElementById('sdDetectBrowserBtn');
  const browserNote = document.getElementById('sdBrowserSpecNote');
  const specTitle = document.getElementById('sdRigTitle');
  const specDesc = document.getElementById('sdRigDesc');
  const specXmx = document.getElementById('sdRigXmx');
  const specBar = document.getElementById('sdRigBar');
  const specChips = document.getElementById('sdRigChips');
  if (!rigWrap || !grid) return;

  interface RigSpec {
    label: string;
    ramGB: number;
    maxSafeGB: number;
    xmxGB: number;
    barScale: number;
    dedicatedGpu: boolean;
    title: string;
    desc: string;
    chips: string[];
  }

  const RIGS: Record<string, RigSpec> = {
    potato: {
      label: 'Legacy / 4 GB',
      ramGB: 4,
      maxSafeGB: 2,
      xmxGB: 2,
      barScale: 0.2,
      dedicatedGpu: false,
      title: 'Pure FPS Rescue (~2 GB -Xmx)',
      desc: 'Maximum optimization with Sodium, Lithium, FerriteCore, Entity Culling, and Safe-GPU awareness. Heavy shader/content packs are flagged red.',
      chips: ['Sodium', 'Lithium', 'FerriteCore', 'Entity Culling', 'ImmediatelyFast'],
    },
    laptop: {
      label: 'Budget Laptop / 8 GB',
      ramGB: 8,
      maxSafeGB: 4,
      xmxGB: 3.5,
      barScale: 0.38,
      dedicatedGpu: false,
      title: 'Balanced FPS & QoL (~3.5 GB -Xmx)',
      desc: 'Smooth chunk streaming and UI quality-of-life utilities without starving Windows pagefile headroom.',
      chips: ['Sodium', 'Lithium', 'AppleSkin', 'Mod Menu', 'FerriteCore'],
    },
    mid: {
      label: 'Mid-Range dGPU / 16 GB',
      ramGB: 16,
      maxSafeGB: 10,
      xmxGB: 6,
      barScale: 0.62,
      dedicatedGpu: true,
      title: 'Shaders & Adventure Ready (~6 GB -Xmx)',
      desc: 'Pairs Iris + Sodium cleanly for Complementary Reimagined and medium/heavy content modpacks.',
      chips: ['Sodium', 'Iris Shaders', 'Lithium', 'FerriteCore'],
    },
    ultra: {
      label: 'Enthusiast RTX / 32 GB',
      ramGB: 32,
      maxSafeGB: 12,
      xmxGB: 10,
      barScale: 0.88,
      dedicatedGpu: true,
      title: 'Heavy Kitchen-Sink & Distant Horizons (~10 GB -Xmx)',
      desc: 'Comfortable headroom for large 250+ mod collections and high-resolution shader pipelines.',
      chips: ['Sodium', 'Iris Shaders', 'Lithium', 'Cloth Config', 'Entity Culling'],
    },
  };

  interface ModrinthHit {
    slug: string;
    title: string;
    author: string;
    description: string;
    icon_url?: string;
    downloads: number;
    categories?: string[];
  }

  let activeRig = 'mid';
  let activeStyle = 'all';
  let cachedHits: ModrinthHit[] = [];

  const scorePack = (pack: ModrinthHit, rig: RigSpec) => {
    const hay = `${pack.title} ${pack.description} ${(pack.categories || []).join(' ')}`.toLowerCase();
    let estGB = 3;
    if (/\b(potato|ultra.?light|fps|simply optimized|additive|performance)\b/.test(hay)) estGB = 2;
    else if (/\b(all the mods|rlcraft|dawncraft|prominence|kitchen|heavy|250\+|300\+)\b/.test(hay)) estGB = 8;
    else if (/\b(create|cobblemon|rpg|adventure|better mc)\b/.test(hay)) estGB = 6;
    else if (/\b(fabulously|shader|complementary|bsl)\b/.test(hay)) estGB = 4;

    let score = 94;
    if (estGB > rig.maxSafeGB * 1.2) score -= 54;
    else if (estGB >= rig.maxSafeGB) score -= 24;
    if (/\b(shader|fabulously|complementary)\b/.test(hay) && !rig.dedicatedGpu && rig.ramGB <= 5) score -= 35;
    score = Math.max(15, Math.min(100, score));

    if (score < 48) return { score, label: `Too Heavy (${estGB}GB+)`, pill: 'mc-badge mc-badge--red' };
    if (score < 72) return { score, label: `Playable (~${estGB}GB)`, pill: 'mc-badge mc-badge--amber' };
    return { score, label: `Ideal Fit (${estGB}GB)`, pill: 'mc-badge mc-badge--green' };
  };

  const renderPacks = () => {
    const rig = RIGS[activeRig] || RIGS.mid;
    if (specTitle) specTitle.textContent = rig.title;
    if (specDesc) specDesc.textContent = rig.desc;
    if (specXmx) specXmx.textContent = `${rig.xmxGB} GB Safe -Xmx (Max ${rig.maxSafeGB} GB)`;
    if (specBar) specBar.style.transform = `scaleX(${rig.barScale})`;
    if (specChips) specChips.innerHTML = rig.chips.map((c) => `<span class="mc-badge">${c}</span>`).join('');

    if (!cachedHits.length) return;
    const scored = cachedHits
      .map((m) => ({ m, fit: scorePack(m, rig) }))
      .sort((a, b) => b.fit.score - a.fit.score || b.m.downloads - a.m.downloads);

    grid.innerHTML = scored
      .slice(0, 9)
      .map(
        ({ m, fit }) => `
      <article class="mc-panel p-5 flex flex-col justify-between gap-4">
        <div class="flex flex-col gap-3">
          <div class="flex items-center gap-3">
            <img src="${m.icon_url || './logo.svg'}" alt="${m.title}" width="40" height="40" style="background:var(--mc-surface-well);border:2px solid #08090c;object-fit:contain">
            <div style="min-width:0">
              <h3 class="sd-h3" style="font-size:0.95rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${m.title}</h3>
              <div class="sd-mono" style="font-size:0.75rem;color:var(--mc-ink-muted)">by ${m.author} · ${(m.downloads / 1e6 >= 1 ? (m.downloads / 1e6).toFixed(1) + 'M' : Math.round(m.downloads / 1e3) + 'K')} DLs</div>
            </div>
          </div>
          <div><span class="${fit.pill}">${fit.label} · ${fit.score}%</span></div>
          <p class="sd-copy" style="font-size:0.86rem;color:var(--mc-ink-body);display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">${m.description || 'Verified Modrinth modpack.'}</p>
        </div>
        <div class="flex items-center justify-between gap-2 pt-2" style="border-top:2px solid #08090c">
          <a href="https://modrinth.com/modpack/${m.slug}" target="_blank" rel="noopener noreferrer" class="sd-mono" style="font-size:0.76rem;color:#56f2e2">Modrinth Page</a>
          <a href="/download" class="mc-btn-green mc-btn--sm">Install in App</a>
        </div>
      </article>`
      )
      .join('');
    staggerChildren(grid, 'article', 45);
  };

  const fetchPacks = async (style: string) => {
    grid.innerHTML = '<div class="mc-well p-6 sd-mono" style="grid-column:1/-1;color:var(--mc-ink-body)">Querying live Modrinth v2 catalog...</div>';
    const queryMap: Record<string, string> = {
      all: '',
      fps: 'optimization fps',
      shaders: 'shaders iris',
      heavy: 'adventure rpg cobblemon',
    };
    const q = encodeURIComponent(queryMap[style] || '');
    const facets = encodeURIComponent('[["project_type:modpack"]]');
    try {
      const res = await fetch(`https://api.modrinth.com/v2/search?query=${q}&facets=${facets}&limit=12&index=downloads`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { hits?: ModrinthHit[] };
      cachedHits = json.hits || [];
      if (!cachedHits.length) {
        grid.innerHTML = '<div class="mc-well p-6" style="grid-column:1/-1">No matching Modrinth packs returned. Try switching category filter.</div>';
        return;
      }
      renderPacks();
    } catch {
      grid.innerHTML = '<div class="mc-well p-6" style="grid-column:1/-1;color:var(--mc-ink-body)">Could not reach api.modrinth.com right now (network offline or blocked). Hardware fit simulation above remains fully active.</div>';
    }
  };

  rigWrap.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-rig-key]');
    if (!btn) return;
    activeRig = btn.getAttribute('data-rig-key') || 'mid';
    rigWrap.querySelectorAll('[data-rig-key]').forEach((b) => {
      b.classList.toggle('is-active', b === btn);
      b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
    });
    renderPacks();
  });

  if (styleWrap) {
    styleWrap.addEventListener('click', (ev) => {
      const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-pack-style]');
      if (!btn) return;
      activeStyle = btn.getAttribute('data-pack-style') || 'all';
      styleWrap.querySelectorAll('[data-pack-style]').forEach((b) => {
        b.classList.toggle('is-active', b === btn);
        b.setAttribute('aria-selected', b === btn ? 'true' : 'false');
      });
      void fetchPacks(activeStyle);
    });
  }

  if (detectBtn && browserNote) {
    detectBtn.addEventListener('click', () => {
      const nav = navigator as Navigator & { deviceMemory?: number };
      const ramHint = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null;
      const cores = navigator.hardwareConcurrency || null;
      let guessed: string = 'laptop';
      if (ramHint && ramHint <= 4) guessed = 'potato';
      else if (ramHint && ramHint >= 8 && cores && cores >= 10) guessed = 'mid';
      activeRig = guessed;
      rigWrap.querySelectorAll('[data-rig-key]').forEach((b) => b.classList.toggle('is-active', b.getAttribute('data-rig-key') === guessed));
      browserNote.hidden = false;
      browserNote.innerHTML = `<strong style="color:var(--mc-cyan)">Browser Estimate:</strong> ${ramHint ? `~${ramHint} GB (privacy-capped at 8 GB by browsers)` : 'RAM withheld by browser'}, ${cores ? `${cores} logical threads` : 'threads unknown'}. For exact full RAM (e.g. 16/32 GB) and exact GPU model reading via Windows WMI, use the SculkDock desktop app.`;
      renderPacks();
    });
  }

  renderPacks();
  void fetchPacks('all');
}

/* ============================================================================
   TUTORIAL PAGE (7-Step Walkthrough + Accessible Plain Reading Mode)
   ============================================================================ */
function initTutorialPage(): void {
  const navList = document.getElementById('sdTutStepList');
  const titleEl = document.getElementById('sdTutTitle');
  const summaryEl = document.getElementById('sdTutSummary');
  const bulletsEl = document.getElementById('sdTutBullets');
  const imgEl = document.getElementById('sdTutImg') as HTMLImageElement | null;
  const countEl = document.getElementById('sdTutCounter');
  const barEl = document.getElementById('sdTutProgress');
  const prevBtn = document.getElementById('sdTutPrev');
  const nextBtn = document.getElementById('sdTutNext');
  const modeBtn = document.getElementById('sdTutReadingMode');
  if (!navList || !titleEl || !summaryEl || !bulletsEl || !imgEl || !countEl || !barEl) return;

  const STEPS = [
    {
      title: 'Launch & Auto-Detect Minecraft Installations',
      summary: 'Open SculkDock and let it discover TL Legacy, TLauncher, Official Vanilla, Prism, Modrinth App, SKlauncher, or custom D:/E: folders automatically.',
      bullets: ['Click Detect Installations on Step 1.', 'Verify your active mods/ directory and Minecraft version.', 'No Microsoft login or account credentials required.'],
      img: './assets/tutorial/step1_onboarding.jpg',
    },
    {
      title: 'Tune Hardware Profile & Safe JVM Heap',
      summary: 'Inspect your Windows RAM, CPU threads, and GPU adapter before installing heavy modpacks or shader suites.',
      bullets: ['Pick a safe -Xmx limit tuned for your installed memory.', 'Review Fit Badges (Ideal, Playable, Too Heavy) on Modpacks.', 'Low-end PCs automatically favor Sodium + Lithium + FerriteCore.'],
      img: './assets/tutorial/step2_hardware_modpacks.jpg',
    },
    {
      title: 'Browse Live Modrinth Catalog with Auto-Dependencies',
      summary: 'Search mods, shaders, or resource packs filtered cleanly by your bound loader and Minecraft version.',
      bullets: ['Click Install and SculkDock resolves required libraries automatically.', 'Every downloaded JAR is checked against SHA-512 hashes before staging.', 'Switch anytime between Fabric, NeoForge, Forge, and Quilt.'],
      img: './assets/tutorial/step3_discover.jpg',
    },
    {
      title: 'Arm Vault Snapshots & Provision Portable Java',
      summary: 'Keep world saves untouched while Vault checkpoints guard your mods/ and config/ directories before changes.',
      bullets: ['Auto-downloads Eclipse Temurin Java 8, 17, or 21 inside AppData.', 'Restore previous mod configurations in one click if you change your mind.', 'Open legacy folders or export portable SD1 share codes.'],
      img: './assets/tutorial/step5_runtime_java.jpg',
    },
    {
      title: 'Run Crash Doctor on Exit Code 1 Errors',
      summary: 'Inspect logs/latest.log inside SculkDock instead of decoding raw Java stack traces by hand.',
      bullets: ['Catches missing Fabric API / Cloth Config libraries automatically.', 'Quarantines duplicate or mismatched loader JARs safely.', 'Captures pre-fix snapshots before applying any automated repair.'],
      img: './assets/tutorial/step6_crash_doctor.jpg',
    },
    {
      title: 'Equip Free 3D Skins & Host Co-Op TCP Worlds',
      summary: 'Preview skins in 360° 3D or launch an Open to LAN Pinggy / Bore relay tunnel from Co-Op Hub.',
      bullets: ['Apply custom skins offline via Sculpted Resource Packs.', 'Open a public Pinggy TLS:443 address in one click with zero port forwarding.', 'Add trusted friends cleanly with cryptographic Ed25519 SD-FR1 cards.'],
      img: './assets/screens/coop.png',
    },
    {
      title: 'Clone & Migrate Across Minecraft Versions Safely',
      summary: 'Moving from 1.20.1 to 1.21.4? Clone your instance, match compatible Modrinth builds, and preserve old worlds.',
      bullets: ['Automatic clone keeps your working legacy setup intact.', 'Flags mods awaiting updates and finds verified alternatives.', 'Ready to hit Play directly from the bottom Play Bar.'],
      img: './assets/tutorial/step7_migrator.jpg',
    },
  ];

  let idx = 0;

  const render = () => {
    const s = STEPS[idx];
    countEl.textContent = `Step 0${idx + 1} of 0${STEPS.length}`;
    barEl.style.transform = `scaleX(${((idx + 1) / STEPS.length).toFixed(3)})`;
    titleEl.textContent = s.title;
    summaryEl.textContent = s.summary;
    bulletsEl.innerHTML = s.bullets.map((b) => `<li>${b}</li>`).join('');
    imgEl.src = s.img;
    imgEl.alt = s.title;
    animateSwap(titleEl, 'x');
    animateSwap(summaryEl, 'y');
    animateSwap(imgEl, 'fade');
    staggerChildren(bulletsEl, 'li', 45);
    navList.querySelectorAll<HTMLButtonElement>('[data-step-idx]').forEach((btn, i) => {
      btn.classList.toggle('is-active', i === idx);
      btn.setAttribute('aria-current', i === idx ? 'step' : 'false');
    });
    if (prevBtn) (prevBtn as HTMLButtonElement).disabled = idx === 0;
    if (nextBtn) (nextBtn as HTMLButtonElement).disabled = idx === STEPS.length - 1;
  };

  navList.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-step-idx]');
    if (!btn) return;
    idx = Number(btn.getAttribute('data-step-idx') || '0');
    render();
  });
  prevBtn?.addEventListener('click', () => {
    if (idx > 0) {
      idx -= 1;
      render();
    }
  });
  nextBtn?.addEventListener('click', () => {
    if (idx < STEPS.length - 1) {
      idx += 1;
      render();
    }
  });
  modeBtn?.addEventListener('click', () => {
    const isPlain = document.documentElement.getAttribute('data-reading-mode') === 'plain';
    document.documentElement.setAttribute('data-reading-mode', isPlain ? 'visual' : 'plain');
    modeBtn.textContent = isPlain ? 'Switch to Plain Text Mode' : 'Show Visual Previews';
  });

  render();
}

/* ============================================================================
   SKIN LIBRARY STUDIO PAGE (3D Viewer + Username Search + PNG Upload)
   ============================================================================ */
function initSkinsPage(): void {
  const stage = document.getElementById('sdSkinStudioStage');
  if (!stage) return;

  const input = document.getElementById('sdSkinUserInput') as HTMLInputElement | null;
  const searchBtn = document.getElementById('sdSkinSearchBtn');
  const fileInput = document.getElementById('sdSkinFileInput') as HTMLInputElement | null;
  const statusEl = document.getElementById('sdSkinStatus');
  const dlLink = document.getElementById('sdSkinDownloadLink') as HTMLAnchorElement | null;
  const controls = document.getElementById('sdSkinStudioControls');

  let ctrl: SkinStageController | null = null;
  let activeUrl = '';
  let activeModel: 'default' | 'slim' = 'default';

  const setStatus = (msg: string) => {
    if (statusEl) statusEl.textContent = msg;
  };

  const loadIntoStage = async (url: string, label: string, mod: typeof import('./skinViewer')) => {
    activeUrl = url;
    if (dlLink) {
      dlLink.href = url;
      dlLink.download = `${label.replace(/[^a-z0-9_-]/gi, '_')}.png`;
    }
    const tier = getQualityTier();
    if (tier === 'lightweight') {
      stage.innerHTML = `<div style="text-align:center;padding:28px"><img src="${url}" alt="${label} skin sheet" style="width:120px;height:120px;image-rendering:pixelated;margin:0 auto 12px;border-radius:8px;border:1px solid var(--mc-bevel-light)"><div class="sd-mono" style="font-size:0.8rem;color:var(--mc-ink-body)">Lightweight 2D Sheet · ${label}</div></div>`;
      return;
    }
    if (!ctrl) {
      ctrl = await mod.mountSkinStage(stage, url, activeModel, tier);
    } else {
      await ctrl.setSkinUrl(url, activeModel);
    }
  };

  void (async () => {
    const mod = await import('./skinViewer');
    const starter = mod.generateProceduralSkinDataUrl('sculk-knight');
    await loadIntoStage(starter, 'sculk-knight', mod);

    onQualityChange(async (next) => {
      if (next === 'lightweight') {
        ctrl?.destroy();
        ctrl = null;
      }
      await loadIntoStage(activeUrl || starter, 'skin', mod);
    });

    controls?.addEventListener('click', async (ev) => {
      const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('button');
      if (!btn) return;
      const preset = btn.getAttribute('data-skin-preset') as SkinPresetKey | null;
      const model = btn.getAttribute('data-skin-model') as 'default' | 'slim' | null;
      const pose = btn.getAttribute('data-skin-pose') as 'idle' | 'walk' | 'run' | null;
      if (preset) {
        await loadIntoStage(mod.generateProceduralSkinDataUrl(preset), preset, mod);
        setStatus(`Loaded built-in preset: ${preset}`);
      }
      if (model) {
        activeModel = model;
        ctrl?.setModel(model);
      }
      if (pose) ctrl?.setPose(pose);
    });

    const lookupUser = async () => {
      const raw = (input?.value || '').trim();
      if (!raw) {
        setStatus('Enter a Minecraft Java username (e.g. Notch or Dream).');
        return;
      }
      setStatus(`Looking up ${raw} via Mojang/Ashcon API...`);
      try {
        const res = await fetch(`https://api.ashcon.app/mojang/v2/user/${encodeURIComponent(raw)}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { username?: string; textures?: { slim?: boolean; skin?: { url?: string } } };
        const skinUrl = data?.textures?.skin?.url;
        if (!skinUrl) throw new Error('No custom skin URL returned');
        activeModel = data?.textures?.slim ? 'slim' : 'default';
        await loadIntoStage(skinUrl, data.username || raw, mod);
        setStatus(`Loaded ${data.username || raw} (${activeModel === 'slim' ? 'Slim 3px' : 'Classic 4px'}).`);
      } catch {
        setStatus(`Could not load "${raw}" right now. Try another valid Java username or upload a local 64x64 .png.`);
      }
    };

    searchBtn?.addEventListener('click', () => void lookupUser());
    input?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') void lookupUser();
    });

    fileInput?.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      const objectUrl = URL.createObjectURL(file);
      await loadIntoStage(objectUrl, file.name.replace(/\.png$/i, ''), mod);
      setStatus(`Loaded local texture: ${file.name}`);
    });
  })();
}

/* ============================================================================
   FEATURES LAB (Crash Doctor + MC Migrator)
   ============================================================================ */
function initFeaturesPage(): void {
  const crashTabs = document.getElementById('sdFeatCrashTabs');
  const crashOut = document.getElementById('sdFeatCrashOut');
  if (crashTabs && crashOut) {
    const cases: Record<string, string> = {
      dep: '<strong style="color:var(--mc-amber)">[DETECTED] Iris Shaders requires fabric-api</strong><p class="mt-2 sd-copy">SculkDock arms a pre-fix Vault Snapshot, downloads the verified matching Fabric API JAR from Modrinth v2, checks SHA-512, and commits atomically.</p>',
      conflict: '<strong style="color:var(--mc-red)">[CONFLICT] Duplicate engine IDs in mods/</strong><p class="mt-2 sd-copy">Isolates conflicting copies of Sodium/Embeddium or OptiFine vs Sodium traps, moving outdated JARs to snapshot quarantine.</p>',
      java: '<strong style="color:var(--mc-cyan)">[RUNTIME] Java classfile version mismatch</strong><p class="mt-2 sd-copy">Provisions portable Eclipse Temurin 8, 17, or 21 cleanly inside AppData with zero admin UAC requirements.</p>',
    };
    const render = (k: string) => {
      crashOut.innerHTML = cases[k] || cases.dep;
      animateSwap(crashOut, 'y');
      crashTabs.querySelectorAll('[data-feat-crash]').forEach((b) => b.classList.toggle('is-active', b.getAttribute('data-feat-crash') === k));
    };
    crashTabs.addEventListener('click', (ev) => {
      const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-feat-crash]');
      if (b) render(b.getAttribute('data-feat-crash') || 'dep');
    });
    render('dep');
  }
}

/* ============================================================================
   GUIDES HUB FILTER
   ============================================================================ */
function initGuidesPage(): void {
  const filterWrap = document.getElementById('sdGuidesFilter');
  const cards = document.querySelectorAll<HTMLElement>('[data-guide-topic]');
  if (!filterWrap || !cards.length) return;

  filterWrap.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-topic]');
    if (!btn) return;
    const topic = btn.getAttribute('data-topic') || 'all';
    filterWrap.querySelectorAll('[data-topic]').forEach((b) => b.classList.toggle('is-active', b === btn));
    cards.forEach((card) => {
      const match = topic === 'all' || card.getAttribute('data-guide-topic') === topic;
      card.hidden = !match;
      if (match) animateSwap(card, 'y');
    });
  });
}

function initPages(): void {
  const page = document.body.getAttribute('data-page');
  if (page === 'modpacks') initModpacksPage();
  else if (page === 'tutorial') initTutorialPage();
  else if (page === 'skins') initSkinsPage();
  else if (page === 'features') initFeaturesPage();
  else if (page === 'guides') initGuidesPage();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initPages);
} else {
  initPages();
}
