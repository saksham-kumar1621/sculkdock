import './styles/features.css';
import './styles/modpacks.css';
import './styles/skins.css';
import './styles/tutorial.css';
import './styles/guides.css';
import gsap from 'gsap';
import { getQualityTier, onQualityChange, prefersReducedMotion, showNotice } from './core';
import { attachSlidingIndicator, bindRovingTabs } from './controls';
import { animateSwap, staggerChildren } from './motion';
import type { SkinPresetKey, SkinStageController } from './skinViewer';

function escapeHtml(raw: string): string {
  return String(raw)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/* ============================================================================
   MODPACKS MARKETPLACE (Hardware Fit Advisor + Live Modrinth v2 Catalog)
   ============================================================================ */
function initModpacksPage(): void {
  const rigWrap = document.getElementById('sdRigButtons');
  const styleWrap = document.getElementById('sdPackStyleTabs');
  const grid = document.getElementById('sdLivePacksGrid');
  const detectBtn = document.getElementById('sdDetectBrowserBtn');
  const browserNote = document.getElementById('sdBrowserSpecNote');
  const specTitle = document.getElementById('sdRigTitle');
  const specDesc = document.getElementById('sdRigDesc');
  const specXmxNum = document.getElementById('sdRigXmxNum');
  const specMaxXmx = document.getElementById('sdRigMaxXmx');
  const specTotalMem = document.getElementById('sdRigTotalMem');
  const cfgStage = document.getElementById('sdCfgStage');
  const cfgPanel = document.getElementById('sdCfgPanel');
  const ramSegOs = document.getElementById('sdRamSegOs');
  const ramSegJvm = document.getElementById('sdRamSegJvm');
  const ramSegFree = document.getElementById('sdRamSegFree');
  const ramValOs = document.getElementById('sdRamValOs');
  const ramValJvm = document.getElementById('sdRamValJvm');
  const ramValFree = document.getElementById('sdRamValFree');
  const dimmTooltip = document.getElementById('sdDimmTooltip');
  const specChips = document.getElementById('sdRigChips');
  const detectLabel = document.getElementById('sdDetectBtnLabel');
  const collapsedBar = document.getElementById('sdCfgCollapsedBar');
  const expandedWrap = document.getElementById('sdCfgExpandedWrap');
  const collapseBtn = document.getElementById('sdCfgCollapseBtn');
  const expandBtn = document.getElementById('sdCfgExpandBtn');
  const summaryTier = document.getElementById('sdCfgSummaryTier');
  const summaryRam = document.getElementById('sdCfgSummaryRam');
  const summaryXmx = document.getElementById('sdCfgSummaryXmx');
  const searchForm = document.getElementById('sdMpHeroSearchForm') as HTMLFormElement | null;
  const searchInput = document.getElementById('sdMpHeroSearchInput') as HTMLInputElement | null;
  const searchClear = document.getElementById('sdMpHeroSearchClear') as HTMLButtonElement | null;
  const sortSelect = document.getElementById('sdMpSortSelect') as HTMLSelectElement | null;
  const resultCount = document.getElementById('sdMpResultCount');

  // Accessible Detail Dialog Elements
  const dialog = document.getElementById('sdPackDialog') as HTMLDialogElement | null;
  const dlgCloseBtn = document.getElementById('sdDlgCloseBtn');
  const dlgBanner = document.getElementById('sdDlgBanner') as HTMLImageElement | null;
  const dlgIcon = document.getElementById('sdDlgIcon') as HTMLImageElement | null;
  const dlgTitle = document.getElementById('sdDlgTitle');
  const dlgMeta = document.getElementById('sdDlgMeta');
  const dlgFitPill = document.getElementById('sdDlgFitPill');
  const dlgDesc = document.getElementById('sdDlgDesc');
  const dlgRamEst = document.getElementById('sdDlgRamEst');
  const dlgReasons = document.getElementById('sdDlgReasons');
  const dlgVersions = document.getElementById('sdDlgVersions');
  const dlgModrinthLink = document.getElementById('sdDlgModrinthLink') as HTMLAnchorElement | null;
  const dlgAppInstallBtn = document.getElementById('sdDlgAppInstallBtn') as HTMLButtonElement | null;
  const dlgHandoffFallback = document.getElementById('sdDlgHandoffFallback');
  const dlgCopySlugBtn = document.getElementById('sdDlgCopySlugBtn') as HTMLButtonElement | null;

  if (!rigWrap || !grid) return;

  interface RigSpec {
    label: string;
    ramGB: number;
    osReserveGB: number;
    maxSafeGB: number;
    xmxGB: number;
    dedicatedGpu: boolean;
    title: string;
    desc: string;
    chips: string[];
  }

  const RIGS: Record<string, RigSpec> = {
    potato: {
      label: 'Legacy',
      ramGB: 4,
      osReserveGB: 2,
      maxSafeGB: 2,
      xmxGB: 2,
      dedicatedGpu: false,
      title: 'Built for essential performance.',
      desc: 'Maximum optimization with Sodium, Lithium, FerriteCore, Entity Culling, and Safe-GPU awareness. Heavy shader or kitchen-sink packs are flagged before download.',
      chips: ['Sodium', 'Lithium', 'FerriteCore', 'Entity Culling', 'ImmediatelyFast'],
    },
    laptop: {
      label: 'Laptop',
      ramGB: 8,
      osReserveGB: 2.5,
      maxSafeGB: 4,
      xmxGB: 3.5,
      dedicatedGpu: false,
      title: 'Balanced for everyday Minecraft.',
      desc: 'Smooth chunk streaming and UI utilities without exhausting Windows background pagefile memory on integrated graphics laptops.',
      chips: ['Sodium', 'Lithium', 'AppleSkin', 'Mod Menu', 'FerriteCore'],
    },
    mid: {
      label: 'Gaming',
      ramGB: 16,
      osReserveGB: 4,
      maxSafeGB: 10,
      xmxGB: 6,
      dedicatedGpu: true,
      title: 'Ready for shaders and adventures.',
      desc: 'Pairs Iris + Sodium cleanly for Complementary Reimagined and medium or heavy modpacks with comfortable OS memory headroom.',
      chips: ['Sodium', 'Iris Shaders', 'Lithium', 'FerriteCore'],
    },
    ultra: {
      label: 'High-End',
      ramGB: 32,
      osReserveGB: 4,
      maxSafeGB: 12,
      xmxGB: 10,
      dedicatedGpu: true,
      title: 'Ready for demanding modpacks.',
      desc: 'Clean headroom for large 250+ mod collections and high-resolution shader pipelines while keeping GC pauses tight below 12 GB.',
      chips: ['Sodium', 'Iris Shaders', 'Lithium', 'Cloth Config', 'Entity Culling'],
    },
  };

  const MOD_META: Record<string, { slug: string; fallback: string; desc: string }> = {
    Sodium: { slug: 'sodium', fallback: 'So', desc: 'Modern OpenGL chunk renderer for higher frame rates.' },
    'Iris Shaders': { slug: 'iris', fallback: 'Ir', desc: 'Modern shader pack loader designed to work with Sodium.' },
    Lithium: { slug: 'lithium', fallback: 'Li', desc: 'Optimizes game physics, mob AI, and server tick logic.' },
    FerriteCore: { slug: 'ferrite-core', fallback: 'Fc', desc: 'Reduces Minecraft blockstate and model memory footprint.' },
    'Entity Culling': { slug: 'entityculling', fallback: 'Ec', desc: 'Skips rendering hidden entities and block entities.' },
    ImmediatelyFast: { slug: 'immediatelyfast', fallback: 'If', desc: 'Improves immediate-mode GUI and entity rendering speed.' },
    AppleSkin: { slug: 'appleskin', fallback: 'As', desc: 'Adds food saturation and hunger previews to the HUD.' },
    'Mod Menu': { slug: 'modmenu', fallback: 'Mm', desc: 'Provides an in-game list and settings menu for mods.' },
    'Cloth Config': { slug: 'cloth-config', fallback: 'Cc', desc: 'Shared configuration screen library used by Fabric mods.' },
  };
  const modIconCache = new Map<string, { icon?: string; desc?: string }>();
  let modIconsLoaded = false;

  const formatGB = (n: number): string => (Number.isInteger(n) ? `${n} GB` : `${n.toFixed(1)} GB`);
  let currentDisplayedXmx = 6;
  const xmxCounter = { val: 6 };

  interface ModrinthHit {
    project_id?: string;
    slug: string;
    title: string;
    author: string;
    description: string;
    icon_url?: string | null;
    featured_gallery?: string | null;
    gallery?: string[];
    versions?: string[];
    license?: string;
    date_modified?: string;
    downloads: number;
    follows?: number;
    categories?: string[];
    display_categories?: string[];
  }

  let activeRig = 'mid';
  let activeStyle = 'all';
  let sortMode: 'fit' | 'downloads' | 'follows' | 'updated' = 'fit';
  let searchQuery = '';
  let cachedHits: ModrinthHit[] = [];
  let activeDialogPack: ModrinthHit | null = null;
  let searchAbort: AbortController | null = null;
  let debounceTimer: number | null = null;
  const requestCache = new Map<string, ModrinthHit[]>();

  const formatDownloads = (count: number) => {
    if (count >= 1e6) return `${(count / 1e6).toFixed(1)}M`;
    if (count >= 1e3) return `${Math.round(count / 1e3)}K`;
    return String(count);
  };

  const scorePack = (pack: ModrinthHit, rig: RigSpec) => {
    const hay = `${pack.title} ${pack.description} ${(pack.categories || []).join(' ')}`.toLowerCase();
    let estGB = 3;
    if (/\b(potato|ultra.?light|minimal|fps|simply optimized|additive|performance)\b/.test(hay)) estGB = 2;
    else if (/\b(all the mods|atm\d+|rlcraft|dawncraft|prominence|kitchen|heavy|250\+|300\+|400\+)\b/.test(hay)) estGB = 8;
    else if (/\b(create|cobblemon|rpg|magic|adventure|better mc|bmc\d*)\b/.test(hay)) estGB = 6;
    else if (/\b(fabulously|shader|complementary|bsl)\b/.test(hay)) estGB = 4;

    const reasons: string[] = [];
    let score = 92;
    const ratio = estGB / Math.max(1.5, rig.maxSafeGB);

    if (ratio > 1.25) {
      score -= 55;
      reasons.push(`Needs ~${estGB} GB heap, exceeding the ${rig.maxSafeGB} GB safe limit for this profile.`);
    } else if (ratio > 0.98) {
      score -= 24;
      reasons.push(`Approaches your ${rig.maxSafeGB} GB maximum safe -Xmx budget.`);
    } else {
      reasons.push(`Fits within your ${rig.ramGB} GB profile (~${estGB} GB estimated heap vs ${rig.maxSafeGB} GB safe cap).`);
    }

    const isShaderPack = /\b(shader|fabulously|complementary|bsl|seus|photoreal|iris)\b/.test(hay);
    if (isShaderPack && !rig.dedicatedGpu && rig.ramGB <= 5) {
      score -= 40;
      reasons.push('4 GB iGPU profiles run better on pure Sodium FPS optimization.');
    } else if (isShaderPack && !rig.dedicatedGpu) {
      score -= 12;
      reasons.push('Integrated graphics should toggle shaders to Light or Off for smooth frame pacing.');
    } else if (isShaderPack && rig.dedicatedGpu) {
      score = Math.min(100, score + 5);
      reasons.push('Dedicated GPU headroom supports shaders cleanly.');
    }

    score = Math.max(15, Math.min(100, score));

    if (score < 48) {
      return { score, estGB, reasons, label: `Too Heavy · ${score}%`, cls: 'sd-mp-fit-pill is-heavy' };
    }
    if (score < 72) {
      return { score, estGB, reasons, label: `Playable · ${score}%`, cls: 'sd-mp-fit-pill is-playable' };
    }
    return { score, estGB, reasons, label: `Ideal Fit · ${score}%`, cls: 'sd-mp-fit-pill is-ideal' };
  };

  const renderModChips = (rig: RigSpec) => {
    if (!specChips) return;
    specChips.innerHTML = rig.chips
      .map((name) => {
        const meta = MOD_META[name];
        const cached = meta ? modIconCache.get(meta.slug) : undefined;
        const tip = escapeHtml(cached?.desc || meta?.desc || `${name} optimization mod`);
        const iconHtml = cached?.icon
          ? `<img src="${escapeHtml(cached.icon)}" alt="" width="24" height="24" class="sd-cfg-mod-icon" loading="lazy" decoding="async">`
          : `<span class="sd-cfg-mod-icon" aria-hidden="true">${escapeHtml(meta?.fallback || name.slice(0, 2))}</span>`;
        return `<span class="sd-cfg-mod-item" title="${tip}" tabindex="0" aria-label="${escapeHtml(name)}: ${tip}">${iconHtml}<span>${escapeHtml(name)}</span></span>`;
      })
      .join('');
    specChips.querySelectorAll<HTMLImageElement>('img.sd-cfg-mod-icon').forEach((img) => {
      img.addEventListener(
        'error',
        () => {
          const fallbackSpan = document.createElement('span');
          fallbackSpan.className = 'sd-cfg-mod-icon';
          fallbackSpan.setAttribute('aria-hidden', 'true');
          fallbackSpan.textContent = img.nextElementSibling?.textContent?.slice(0, 2) || 'Md';
          img.replaceWith(fallbackSpan);
        },
        { once: true }
      );
    });
  };

  const loadModrinthModIcons = async () => {
    if (modIconsLoaded) return;
    modIconsLoaded = true;
    try {
      const slugs = Object.values(MOD_META).map((m) => m.slug);
      const url = `https://api.modrinth.com/v2/projects?ids=${encodeURIComponent(JSON.stringify(slugs))}`;
      const res = await fetch(url);
      if (!res.ok) return;
      const items = (await res.json()) as Array<{ slug?: string; icon_url?: string; description?: string }>;
      items.forEach((item) => {
        if (item.slug) {
          modIconCache.set(item.slug, { icon: item.icon_url || undefined, desc: item.description || undefined });
        }
      });
      renderModChips(RIGS[activeRig] || RIGS.mid);
    } catch {
      // Fallback monogram icons remain cleanly visible offline
    }
  };

  const renderHardwareAdvisor = (animate = false) => {
    const rig = RIGS[activeRig] || RIGS.mid;
    const reduced = prefersReducedMotion() || getQualityTier() === 'lightweight';
    const freeGB = Math.max(0, +(rig.ramGB - rig.osReserveGB - rig.xmxGB).toFixed(1));

    if (specTitle) specTitle.textContent = rig.title;
    if (specDesc) specDesc.textContent = rig.desc;
    if (specMaxXmx) specMaxXmx.textContent = formatGB(rig.maxSafeGB);
    if (specTotalMem) specTotalMem.textContent = formatGB(rig.ramGB);
    if (summaryTier) summaryTier.textContent = rig.label;
    if (summaryRam) summaryRam.textContent = `${rig.ramGB} GB RAM`;
    if (summaryXmx) summaryXmx.textContent = `${formatGB(rig.xmxGB)} recommended`;

    // Crossfade hardware stage visual
    if (cfgStage) {
      cfgStage.setAttribute('data-active-rig', activeRig);
      cfgStage.querySelectorAll<HTMLImageElement>('[data-rig-img]').forEach((img) => {
        img.classList.toggle('is-visible', img.getAttribute('data-rig-img') === activeRig);
      });
    }

    // Animate numerical focal value cleanly (cancel overlapping tweens on rapid switches)
    if (specXmxNum) {
      gsap.killTweensOf(xmxCounter);
      if (!animate || reduced || currentDisplayedXmx === rig.xmxGB) {
        xmxCounter.val = rig.xmxGB;
        specXmxNum.textContent = Number.isInteger(rig.xmxGB) ? String(rig.xmxGB) : rig.xmxGB.toFixed(1);
      } else {
        gsap.to(xmxCounter, {
          val: rig.xmxGB,
          duration: 0.36,
          ease: 'power2.out',
          onUpdate: () => {
            const rounded = Math.round(xmxCounter.val * 2) / 2;
            specXmxNum.textContent = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
          },
          onComplete: () => {
            specXmxNum.textContent = Number.isInteger(rig.xmxGB) ? String(rig.xmxGB) : rig.xmxGB.toFixed(1);
          },
        });
      }
      currentDisplayedXmx = rig.xmxGB;
    }

    // Physical DIMM proportional allocation (exact GB sums == rig.ramGB)
    if (ramSegOs) {
      ramSegOs.style.flexGrow = String(rig.osReserveGB);
      ramSegOs.setAttribute('aria-label', `OS Reserve ${formatGB(rig.osReserveGB)}`);
      ramSegOs.setAttribute('data-tip', `OS Reserve (${formatGB(rig.osReserveGB)}) — Windows, drivers & background apps`);
    }
    if (ramSegJvm) {
      ramSegJvm.style.flexGrow = String(rig.xmxGB);
      ramSegJvm.setAttribute('aria-label', `Minecraft ${formatGB(rig.xmxGB)}`);
      ramSegJvm.setAttribute('data-tip', `Minecraft (${formatGB(rig.xmxGB)}) — Recommended JVM heap (-Xmx)`);
    }
    if (ramSegFree) {
      ramSegFree.style.flexGrow = String(Math.max(0, freeGB));
      ramSegFree.setAttribute('data-zero', freeGB <= 0 ? 'true' : 'false');
      ramSegFree.setAttribute('aria-label', `Available headroom ${formatGB(freeGB)}`);
      ramSegFree.setAttribute('data-tip', `Headroom (${formatGB(freeGB)}) — Free RAM for browser, Discord & voice chat`);
    }
    if (ramValOs) ramValOs.textContent = formatGB(rig.osReserveGB);
    if (ramValJvm) ramValJvm.textContent = formatGB(rig.xmxGB);
    if (ramValFree) ramValFree.textContent = formatGB(freeGB);

    renderModChips(rig);
    if (animate && !reduced && cfgPanel) {
      animateSwap(specTitle, 'fade');
    }
  };

  const renderSkeletons = () => {
    grid.innerHTML = Array.from({ length: 8 })
      .map(
        () => `
      <div class="sd-mp-skel-card" aria-hidden="true">
        <div class="sd-skeleton" style="aspect-ratio:16/9;border-radius:0;border:none;border-bottom:1px solid var(--border)"></div>
        <div style="padding:14px 16px;display:grid;gap:10px">
          <div class="flex items-center gap-3">
            <div class="sd-skeleton" style="width:42px;height:42px;flex-shrink:0"></div>
            <div style="flex:1;display:grid;gap:6px">
              <div class="sd-skeleton sd-skeleton--text" style="width:78%"></div>
              <div class="sd-skeleton sd-skeleton--text" style="width:48%;height:11px"></div>
            </div>
          </div>
          <div class="sd-skeleton sd-skeleton--text" style="width:94%;height:12px"></div>
          <div class="sd-skeleton sd-skeleton--text" style="width:70%;height:12px"></div>
        </div>
      </div>`
      )
      .join('');
  };

  const attemptDesktopHandoff = (slug: string) => {
    if (!dlgHandoffFallback) return;
    dlgHandoffFallback.hidden = true;
    const uri = `sculkdock://install/modpack/${encodeURIComponent(slug)}`;
    let blurred = false;
    const onBlur = () => {
      blurred = true;
    };
    window.addEventListener('blur', onBlur, { once: true });

    const probeLink = document.createElement('a');
    probeLink.href = uri;
    probeLink.style.display = 'none';
    document.body.appendChild(probeLink);
    try {
      probeLink.click();
    } catch {
      // Browser blocked unknown scheme immediately
    }
    probeLink.remove();

    window.setTimeout(() => {
      window.removeEventListener('blur', onBlur);
      if (!blurred) {
        dlgHandoffFallback.hidden = false;
        showNotice('Desktop app handler not detected — install SculkDock for Windows or copy the pack slug.', 'info', 3400);
      }
    }, 520);
  };

  const openPackDialog = (slug: string, triggerHandoff = false) => {
    if (!dialog) return;
    const pack = cachedHits.find((h) => h.slug === slug);
    if (!pack) return;
    activeDialogPack = pack;
    const rig = RIGS[activeRig] || RIGS.mid;
    const fit = scorePack(pack, rig);
    const artwork = pack.featured_gallery || (Array.isArray(pack.gallery) && pack.gallery[0]) || '';

    if (dlgBanner) {
      dlgBanner.src = artwork || './assets/screens/modpacks.png';
      dlgBanner.alt = `${pack.title} preview`;
      dlgBanner.onerror = () => {
        dlgBanner.src = './assets/screens/modpacks.png';
      };
    }
    if (dlgIcon) {
      dlgIcon.src = pack.icon_url || './logo.svg';
      dlgIcon.alt = pack.title;
      dlgIcon.onerror = () => {
        dlgIcon.src = './logo.svg';
      };
    }
    if (dlgTitle) dlgTitle.textContent = pack.title;
    if (dlgMeta) {
      const updatedStr = pack.date_modified ? ` · Updated ${pack.date_modified.slice(0, 10)}` : '';
      dlgMeta.textContent = `by ${pack.author} · ${formatDownloads(pack.downloads)} downloads${updatedStr}`;
    }
    if (dlgFitPill) {
      dlgFitPill.className = fit.cls;
      dlgFitPill.textContent = fit.label;
    }
    if (dlgDesc) dlgDesc.textContent = pack.description || 'Verified Modrinth modpack listing.';
    if (dlgRamEst) dlgRamEst.textContent = `Est. ${fit.estGB} GB RAM`;
    if (dlgReasons) {
      dlgReasons.innerHTML = fit.reasons.map((r) => `<li>${escapeHtml(r)}</li>`).join('');
    }
    if (dlgVersions) {
      const recentVersions = (pack.versions || []).filter((v) => /^\d+\.\d+/.test(v)).slice(-6).reverse();
      dlgVersions.innerHTML = recentVersions.length
        ? `<span style="color:var(--text-muted)">MC Versions:</span> ${recentVersions.map((v) => `<code class="sd-mono" style="color:var(--text-primary)">${escapeHtml(v)}</code>`).join(' <span aria-hidden="true">&middot;</span> ')}`
        : '<span>Check Modrinth for supported MC versions</span>';
    }
    if (dlgModrinthLink) {
      dlgModrinthLink.href = `https://modrinth.com/modpack/${encodeURIComponent(pack.slug)}`;
    }
    if (dlgHandoffFallback) dlgHandoffFallback.hidden = true;
    dialog.showModal();
    if (triggerHandoff) {
      attemptDesktopHandoff(pack.slug);
    }
  };

  const renderPacks = () => {
    const rig = RIGS[activeRig] || RIGS.mid;

    if (!cachedHits.length) {
      if (resultCount) resultCount.textContent = '0 live packs found';
      grid.innerHTML = `
        <div class="sd-mp-state-box">
          <h3 class="sd-h3">No matching Modrinth modpacks found</h3>
          <p class="sd-copy" style="max-width:48ch">Try clearing your search filter or switching back to Best Overall to view popular verified packs.</p>
          <button type="button" id="sdMpResetBtn" class="sd-btn sd-btn--primary sd-btn--sm">Reset Search &amp; Filters</button>
        </div>`;
      document.getElementById('sdMpResetBtn')?.addEventListener('click', () => {
        searchQuery = '';
        activeStyle = 'all';
        if (searchInput) searchInput.value = '';
        if (searchClear) searchClear.hidden = true;
        styleWrap?.querySelectorAll<HTMLButtonElement>('[data-pack-style]').forEach((b) => {
          const on = b.getAttribute('data-pack-style') === 'all';
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        void fetchPacks();
      });
      return;
    }

    const scored = cachedHits.map((m) => ({ m, fit: scorePack(m, rig) }));
    if (sortMode === 'fit') {
      scored.sort((a, b) => b.fit.score - a.fit.score || b.m.downloads - a.m.downloads);
    } else if (sortMode === 'downloads') {
      scored.sort((a, b) => b.m.downloads - a.m.downloads);
    } else if (sortMode === 'follows') {
      scored.sort((a, b) => (b.m.follows || 0) - (a.m.follows || 0));
    }

    const sortLabels: Record<string, string> = {
      fit: 'Hardware Fit',
      downloads: 'Downloads',
      follows: 'Follows',
      updated: 'Recently Updated',
    };
    if (resultCount) {
      resultCount.textContent = `${scored.length} live packs · ${sortLabels[sortMode] || 'Hardware Fit'}`;
    }

    grid.innerHTML = scored
      .slice(0, 12)
      .map(({ m, fit }) => {
        const safeSlug = encodeURIComponent(m.slug);
        const safeTitle = escapeHtml(m.title);
        const safeAuthor = escapeHtml(m.author);
        const safeDesc = escapeHtml(m.description || 'Verified Modrinth modpack listing.');
        const artwork = m.featured_gallery || (Array.isArray(m.gallery) && m.gallery[0]) || '';
        const iconUrl = m.icon_url || './logo.svg';

        return `
      <article class="sd-mp-card" data-pack-slug="${escapeHtml(m.slug)}">
        <div class="sd-mp-art">
          ${
            artwork
              ? `<img src="${escapeHtml(artwork)}" alt="${safeTitle} screenshot" width="350" height="197" class="sd-mp-art-img" loading="lazy" decoding="async">`
              : `<div class="sd-mp-art-fallback"><img src="${escapeHtml(iconUrl)}" alt="" width="56" height="56" style="border-radius:10px;opacity:0.65;border:1px solid var(--border-strong)"></div>`
          }
          <div class="sd-mp-art-scrim"></div>
          <span class="sd-mp-ram-float tabular-nums">~${fit.estGB} GB RAM</span>
        </div>

        <div class="sd-mp-card-body">
          <div class="sd-mp-head">
            <img src="${escapeHtml(iconUrl)}" alt="" width="42" height="42" class="sd-mp-icon" loading="lazy" decoding="async">
            <div class="sd-mp-title-wrap">
              <h3 class="sd-mp-title">${safeTitle}</h3>
              <div class="sd-mp-creator tabular-nums">by ${safeAuthor} · ${formatDownloads(m.downloads)} DLs</div>
            </div>
          </div>

          <p class="sd-mp-desc">${safeDesc}</p>

          <div class="sd-mp-fit-row">
            <span class="${fit.cls}">${fit.label}</span>
            <button type="button" class="sd-text-btn sd-text-btn--muted" data-inspect-slug="${escapeHtml(m.slug)}" style="min-height:36px;padding:4px 0;font-size:0.84rem">Details</button>
          </div>
        </div>

        <div class="sd-mp-actions">
          <a href="https://modrinth.com/modpack/${safeSlug}" target="_blank" rel="noopener noreferrer" class="sd-text-btn" style="min-height:38px;font-size:0.84rem">Modrinth <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg></a>
          <button type="button" class="sd-btn sd-btn--primary sd-btn--sm" data-install-slug="${escapeHtml(m.slug)}">Install in App</button>
        </div>
      </article>`;
      })
      .join('');

    // Ensure graceful fallback on any broken remote Modrinth CDN image
    grid.querySelectorAll<HTMLImageElement>('img.sd-mp-art-img').forEach((img) => {
      img.addEventListener(
        'error',
        () => {
          const parent = img.parentElement;
          img.remove();
          if (parent && !parent.querySelector('.sd-mp-art-fallback')) {
            const fb = document.createElement('div');
            fb.className = 'sd-mp-art-fallback';
            parent.prepend(fb);
          }
        },
        { once: true }
      );
    });
    grid.querySelectorAll<HTMLImageElement>('img.sd-mp-icon').forEach((img) => {
      img.addEventListener(
        'error',
        () => {
          if (!img.src.endsWith('/logo.svg')) img.src = './logo.svg';
        },
        { once: true }
      );
    });

    staggerChildren(grid, 'article', 36);
  };

  const fetchPacks = async () => {
    const styleTerms: Record<string, string> = {
      all: '',
      fps: 'optimization fps',
      shaders: 'shaders iris',
      heavy: 'adventure rpg cobblemon',
    };
    const combinedQuery = [searchQuery.trim(), styleTerms[activeStyle] || ''].filter(Boolean).join(' ');
    const apiIndex = sortMode === 'fit' ? 'downloads' : sortMode;
    const cacheKey = `${combinedQuery}::${apiIndex}`;

    if (requestCache.has(cacheKey)) {
      cachedHits = requestCache.get(cacheKey) || [];
      renderPacks();
      return;
    }

    if (searchAbort) searchAbort.abort();
    searchAbort = new AbortController();
    const { signal } = searchAbort;

    let skeletonTimer: number | null = window.setTimeout(() => {
      if (resultCount) resultCount.textContent = 'Querying Modrinth v2...';
      renderSkeletons();
    }, 180);

    try {
      const q = encodeURIComponent(combinedQuery);
      const facets = encodeURIComponent('[["project_type:modpack"]]');
      const res = await fetch(
        `https://api.modrinth.com/v2/search?query=${q}&facets=${facets}&limit=16&index=${apiIndex}`,
        { signal }
      );
      if (!res.ok) throw new Error(`Modrinth HTTP ${res.status}`);
      const json = (await res.json()) as { hits?: ModrinthHit[] };
      if (skeletonTimer) {
        clearTimeout(skeletonTimer);
        skeletonTimer = null;
      }
      cachedHits = json.hits || [];
      requestCache.set(cacheKey, cachedHits);
      renderPacks();
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        if (skeletonTimer) clearTimeout(skeletonTimer);
        return;
      }
      if (skeletonTimer) {
        clearTimeout(skeletonTimer);
        skeletonTimer = null;
      }
      if (resultCount) resultCount.textContent = 'Offline / API unreachable';
      grid.innerHTML = `
        <div class="sd-mp-state-box">
          <h3 class="sd-h3" style="color:var(--status-danger)">Could not reach api.modrinth.com</h3>
          <p class="sd-copy" style="max-width:52ch">Live Modrinth search failed (network offline, firewall block, or API timeout). Your Hardware Fit Advisor above continues working offline.</p>
          <div class="flex flex-wrap justify-center gap-3 mt-1">
            <button type="button" id="sdMpRetryBtn" class="sd-btn sd-btn--primary sd-btn--sm">Retry Live Search</button>
            <a href="/download" class="sd-btn sd-btn--secondary sd-btn--sm">Download Desktop App</a>
          </div>
        </div>`;
      document.getElementById('sdMpRetryBtn')?.addEventListener('click', () => void fetchPacks());
    }
  };

  // Delegate Card Actions (Details + Install Handoff)
  grid.addEventListener('click', (ev) => {
    const inspectBtn = (ev.target as HTMLElement).closest<HTMLElement>('[data-inspect-slug]');
    if (inspectBtn) {
      const slug = inspectBtn.getAttribute('data-inspect-slug');
      if (slug) openPackDialog(slug, false);
      return;
    }
    const installBtn = (ev.target as HTMLElement).closest<HTMLElement>('[data-install-slug]');
    if (installBtn) {
      const slug = installBtn.getAttribute('data-install-slug');
      if (slug) openPackDialog(slug, true);
    }
  });

  // Dialog Listeners
  dlgCloseBtn?.addEventListener('click', () => dialog?.close());
  dialog?.addEventListener('click', (ev) => {
    if (ev.target === dialog) dialog.close();
  });
  dlgAppInstallBtn?.addEventListener('click', () => {
    if (activeDialogPack) attemptDesktopHandoff(activeDialogPack.slug);
  });
  dlgCopySlugBtn?.addEventListener('click', async () => {
    if (!activeDialogPack) return;
    try {
      await navigator.clipboard.writeText(activeDialogPack.slug);
      showNotice(`Copied slug "${activeDialogPack.slug}"`, 'success');
    } catch {
      showNotice(`Modrinth slug: ${activeDialogPack.slug}`, 'info');
    }
  });

  // Borderless Horizontal Hardware Profile Tabs + Sliding Cyan Indicator
  const rigSlider = attachSlidingIndicator(rigWrap, {
    itemSelector: '[data-rig-key]',
    axis: 'horizontal',
  });
  const selectRig = (key: string, animate = true) => {
    if (!RIGS[key]) return;
    activeRig = key;
    try {
      localStorage.setItem('sd_mp_rig', key);
    } catch {
      // Ignore storage failures
    }
    rigWrap.querySelectorAll('[data-rig-key]').forEach((b) => {
      const active = b.getAttribute('data-rig-key') === key;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    rigSlider.sync(animate);
    renderHardwareAdvisor(animate);
    renderPacks();
  };
  bindRovingTabs(rigWrap, '[data-rig-key]', (b) => {
    const key = b.getAttribute('data-rig-key') || 'mid';
    selectRig(key, true);
  });
  rigWrap.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-rig-key]');
    if (!btn) return;
    selectRig(btn.getAttribute('data-rig-key') || 'mid', true);
  });

  // Restore saved hardware profile & optional minimized state
  try {
    const savedRig = localStorage.getItem('sd_mp_rig');
    if (savedRig && RIGS[savedRig]) {
      activeRig = savedRig;
      rigWrap.querySelectorAll('[data-rig-key]').forEach((b) => {
        const active = b.getAttribute('data-rig-key') === activeRig;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
    }
    if (localStorage.getItem('sd_mp_advisor_collapsed') === '1' && collapsedBar && expandedWrap) {
      collapsedBar.hidden = false;
      expandedWrap.hidden = true;
    }
  } catch {
    // Ignore storage access errors
  }

  // Collapse / expand advisor for returning users
  collapseBtn?.addEventListener('click', () => {
    if (!collapsedBar || !expandedWrap) return;
    expandedWrap.hidden = true;
    collapsedBar.hidden = false;
    try {
      localStorage.setItem('sd_mp_advisor_collapsed', '1');
    } catch {}
  });
  expandBtn?.addEventListener('click', () => {
    if (!collapsedBar || !expandedWrap) return;
    collapsedBar.hidden = true;
    expandedWrap.hidden = false;
    rigSlider.sync(false);
    try {
      localStorage.setItem('sd_mp_advisor_collapsed', '0');
    } catch {}
  });

  // Accessible hover & keyboard focus tooltips on DIMM memory segments
  const dimmBar = document.getElementById('sdDimmBar');
  if (dimmBar && dimmTooltip) {
    const showTip = (el: HTMLElement) => {
      const tip = el.getAttribute('data-tip');
      if (!tip) return;
      dimmTooltip.textContent = tip;
      dimmTooltip.hidden = false;
    };
    const hideTip = () => {
      dimmTooltip.hidden = true;
    };
    dimmBar.querySelectorAll<HTMLElement>('.sd-dimm-seg').forEach((seg) => {
      seg.addEventListener('mouseenter', () => showTip(seg));
      seg.addEventListener('focus', () => showTip(seg));
      seg.addEventListener('mouseleave', hideTip);
      seg.addEventListener('blur', hideTip);
    });
  }

  // Style Filter Tabs (Borderless UnderlineTabs)
  const packStyleSlider = attachSlidingIndicator(styleWrap ?? null, {
    itemSelector: '[data-pack-style]',
    measureLabel: true,
    axis: 'both',
  });
  const selectPackStyle = (btn: HTMLElement) => {
    activeStyle = btn.getAttribute('data-pack-style') || 'all';
    styleWrap?.querySelectorAll('[data-pack-style]').forEach((b) => {
      const active = b === btn;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    packStyleSlider.sync(true);
    void fetchPacks();
  };
  bindRovingTabs(styleWrap ?? null, '[data-pack-style]', selectPackStyle);
  styleWrap?.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-pack-style]');
    if (btn) selectPackStyle(btn);
  });

  // Sort Control
  sortSelect?.addEventListener('change', () => {
    const val = sortSelect.value as typeof sortMode;
    sortMode = val || 'fit';
    if (sortMode === 'fit') renderPacks();
    else void fetchPacks();
  });

  // Search Input & Form
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      const hasVal = searchInput.value.trim().length > 0;
      if (searchClear) searchClear.hidden = !hasVal;
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        searchQuery = searchInput.value;
        void fetchPacks();
      }, 320);
    });
  }
  searchForm?.addEventListener('submit', (ev) => {
    ev.preventDefault();
    if (debounceTimer) clearTimeout(debounceTimer);
    searchQuery = searchInput?.value || '';
    void fetchPacks();
  });
  searchClear?.addEventListener('click', () => {
    if (searchInput) {
      searchInput.value = '';
      searchInput.focus();
    }
    searchClear.hidden = true;
    searchQuery = '';
    void fetchPacks();
  });

  // Browser Hardware Hint Detector (Subtle Scanning Animation + Concise Disclosure)
  if (detectBtn && browserNote) {
    detectBtn.addEventListener('click', () => {
      detectBtn.classList.add('is-scanning');
      if (detectLabel) detectLabel.textContent = 'Estimating...';

      window.setTimeout(() => {
        detectBtn.classList.remove('is-scanning');
        if (detectLabel) detectLabel.textContent = 'Estimate my setup';

        const nav = navigator as Navigator & { deviceMemory?: number };
        const ramHint = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null;
        const cores = typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : null;

        browserNote.hidden = false;
        if (ramHint === null) {
          browserNote.innerHTML = `<div><strong style="color:var(--status-warning)">Estimate unavailable in this browser.</strong> Choose your RAM tier below manually${cores ? ` (detected ${cores} logical CPU threads)` : ''}.</div><details><summary>Why is this approximate?</summary><p>This browser withholds <code class="sd-mono">navigator.deviceMemory</code> for privacy and does not expose exact GPU names. Run SculkDock for Windows to read local RAM and WMI GPU details directly.</p></details>`;
          return;
        }

        let guessed = 'laptop';
        if (ramHint <= 4) guessed = 'potato';
        else if (ramHint >= 24 && cores && cores >= 12) guessed = 'ultra';
        else if (ramHint >= 8 && cores && cores >= 10) guessed = 'mid';
        selectRig(guessed, true);
        browserNote.innerHTML = `<div><strong style="color:var(--accent-primary)">Approximate browser estimate:</strong> ~${ramHint} GB RAM hint${cores ? ` &middot; ${cores} threads` : ''} &rarr; suggested <strong>${RIGS[guessed].label} (${RIGS[guessed].ramGB} GB)</strong>. You can adjust this manually below.</div><details><summary>Why is this approximate?</summary><p>Browsers commonly cap <code class="sd-mono">navigator.deviceMemory</code> at 8 GB on 16/32 GB PCs and omit exact GPU hardware strings. The desktop app reads local RAM and WMI GPU telemetry directly.</p></details>`;
      }, 340);
    });
  }

  renderHardwareAdvisor(false);
  rigSlider.sync(false);
  renderSkeletons();
  void loadModrinthModIcons();
  void fetchPacks();
}

/* ============================================================================
   TUTORIAL PAGE (7-Step Interactive Onboarding + Complete Plain Text Mode)
   ============================================================================ */
function initTutorialPage(): void {
  const navList = document.getElementById('sdTutStepList');
  const mobileList = document.getElementById('sdTutMobileList');
  const mobileNav = document.getElementById('sdTutMobileNav') as HTMLDetailsElement | null;
  const mobileLabel = document.getElementById('sdTutMobileLabel');
  const jumpDots = document.getElementById('sdTutJumpDots');
  const timelineFill = document.getElementById('sdTutTimelineFill');
  const workspace = document.getElementById('sdTutWorkspace');
  const completeCard = document.getElementById('sdTutCompleteCard');
  const restartBtn = document.getElementById('sdTutRestartBtn');

  const badgeNumEl = document.getElementById('sdTutBadgeNum');
  const navTitleEl = document.getElementById('sdTutNavTitle');
  const titleEl = document.getElementById('sdTutTitle');
  const summaryEl = document.getElementById('sdTutSummary');
  const bulletsEl = document.getElementById('sdTutBullets');
  const calloutsEl = document.getElementById('sdTutCallouts');
  const tipEl = document.getElementById('sdTutTip');
  const outcomeEl = document.getElementById('sdTutOutcome');
  const imgEl = document.getElementById('sdTutImg') as HTMLImageElement | null;
  const countEl = document.getElementById('sdTutCounter');
  const barEl = document.getElementById('sdTutProgress');

  const prevBtn = document.getElementById('sdTutPrev') as HTMLButtonElement | null;
  const nextBtn = document.getElementById('sdTutNext') as HTMLButtonElement | null;
  const prevFootBtn = document.getElementById('sdTutPrevFoot') as HTMLButtonElement | null;
  const nextFootBtn = document.getElementById('sdTutNextFoot') as HTMLButtonElement | null;

  const modeInteractiveBtn = document.getElementById('sdTutModeInteractive');
  const modePlainBtn = document.getElementById('sdTutReadingMode');
  const interactiveWrap = document.getElementById('sdTutInteractiveWrap');
  const plainWrap = document.getElementById('sdTutPlainWrap');
  const progressWrap = document.getElementById('sdTutProgressWrap');

  const shotZoomBtn = document.getElementById('sdTutShotZoomBtn');
  const zoomDialog = document.getElementById('sdTutZoomDialog') as HTMLDialogElement | null;
  const zoomImg = document.getElementById('sdTutZoomImg') as HTMLImageElement | null;
  const zoomTitle = document.getElementById('sdTutZoomTitle');
  const zoomClose = document.getElementById('sdTutZoomClose');

  if (!navList || !titleEl || !summaryEl || !bulletsEl || !imgEl || !countEl || !barEl) return;

  const STEPS = [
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
      callouts: ['Detect Installations button', 'Instance & loader selector', 'Zero-password binding'],
      tip: 'SculkDock never asks for Microsoft passwords or alters your launcher credentials.',
      outcome: 'Your active instance badge turns emerald-lit in the top cockpit bar and binds your target mod loader.',
      img: './assets/tutorial/step1_onboarding.jpg',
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
      callouts: ['WMI GPU & RAM readout', 'Auto-Tune Safe -Xmx bar', 'Fit badge scorer'],
      tip: 'Integrated GPU PCs automatically favor Sodium + Lithium + FerriteCore over heavy ray-traced shader packs.',
      outcome: 'Safe JVM -Xmx memory bounds are persisted per profile and modpacks score accurately against your real hardware.',
      img: './assets/tutorial/step2_hardware_modpacks.jpg',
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
      callouts: ['Loader & MC filter bar', '1-click Install queue', 'SHA-512 hash check'],
      tip: 'Need an OptiFine or Performance stack fast? Load a one-click optimization preset from Overview.',
      outcome: 'Mod JARs and transitive dependencies stage cleanly into mods/ without loader or version mismatches.',
      img: './assets/tutorial/step3_discover.jpg',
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
      callouts: ['Eclipse Temurin 8 / 17 / 21', 'AppData sandbox isolation', 'Vault checkpoint toggle'],
      tip: 'Portable Temurin runtimes live strictly inside user-space AppData with zero System PATH mutations or UAC prompts.',
      outcome: 'Java version mismatches stop triggering UnsupportedClassVersionError crashes, and bad mod edits roll back in one click.',
      img: './assets/tutorial/step5_runtime_java.jpg',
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
      callouts: ['latest.log fault list', 'Automated snapshot guard', 'One-click fix action'],
      tip: 'Every repair arms a reversible Vault checkpoint first so your saves/ and working mods remain protected.',
      outcome: 'Diagnosed root causes resolve before your next launch instead of looping through vague Exit Code 1 popups.',
      img: './assets/tutorial/step6_crash_doctor.jpg',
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
      callouts: ['Active LAN port detector', 'Pinggy TLS:443 / Bore tunnel', 'Public TCP copy bar'],
      tip: 'No router port forwarding required — Pinggy TLS:443 works over restrictive CGNAT and hostel/college Wi-Fi.',
      outcome: 'Your friends paste one public TCP endpoint in Multiplayer -> Direct Connection and join cleanly.',
      img: './assets/screens/coop.png',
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
      callouts: ['Target MC version picker', 'Non-destructive clone checkbox', 'Mod parity checklist'],
      tip: 'Test new major releases on a cloned profile first before updating primary survival saves.',
      outcome: 'Your updated profile runs with matched Modrinth builds while your original profile remains untouched.',
      img: './assets/tutorial/step7_migrator.jpg',
    },
  ];

  const STORAGE_KEY = 'sd_tut_progress_v1';
  let idx = 0;
  let completedSet = new Set<number>([0]);
  let isCompletedView = false;

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as { idx?: number; completed?: number[]; finished?: boolean };
      if (typeof parsed.idx === 'number' && parsed.idx >= 0 && parsed.idx < STEPS.length) {
        idx = parsed.idx;
      }
      if (Array.isArray(parsed.completed)) {
        completedSet = new Set(parsed.completed.filter((n) => typeof n === 'number' && n >= 0 && n < STEPS.length));
      }
      completedSet.add(idx);
      isCompletedView = Boolean(parsed.finished);
    }
  } catch {
    // Ignore storage quota / privacy errors
  }

  const persist = () => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ idx, completed: Array.from(completedSet), finished: isCompletedView })
      );
    } catch {
      // Ignore storage write errors
    }
  };

  const render = (direction: 'fwd' | 'back' | 'none' = 'none') => {
    completedSet.add(idx);
    persist();

    const s = STEPS[idx];
    const progressRatio = (idx + 1) / STEPS.length;
    countEl.textContent = isCompletedView
      ? 'Setup Complete · 07 / 07'
      : `Step ${s.num} of 0${STEPS.length}`;
    barEl.style.transform = `scaleX(${isCompletedView ? 1 : progressRatio.toFixed(3)})`;
    if (timelineFill) {
      timelineFill.style.transform = `scaleY(${(idx / Math.max(1, STEPS.length - 1)).toFixed(3)})`;
    }

    if (workspace) workspace.hidden = isCompletedView;
    if (completeCard) completeCard.hidden = !isCompletedView;

    if (!isCompletedView) {
      if (badgeNumEl) badgeNumEl.textContent = `Step ${s.num} / 07`;
      if (navTitleEl) navTitleEl.textContent = s.nav;
      if (mobileLabel) mobileLabel.textContent = `Step ${s.num} · ${s.nav}`;

      titleEl.textContent = s.title;
      summaryEl.textContent = s.summary;
      bulletsEl.innerHTML = s.instructions.map((b) => `<li>${b}</li>`).join('');
      if (calloutsEl) {
        calloutsEl.innerHTML = s.callouts
          .map((c) => `<span class="sd-meta-inline" style="font-size:0.82rem;color:var(--text-secondary)"><i class="sd-status-dot sd-status-dot--accent" aria-hidden="true"></i>${escapeHtml(c)}</span>`)
          .join('');
      }
      if (tipEl) tipEl.textContent = s.tip;
      if (outcomeEl) outcomeEl.textContent = s.outcome;

      imgEl.src = s.img;
      imgEl.alt = `${s.title} — SculkDock screenshot`;
      const isCoopPng = s.img.endsWith('coop.png');
      imgEl.width = isCoopPng ? 2560 : 1200;
      imgEl.height = isCoopPng ? 1600 : 760;
      if (zoomImg) {
        zoomImg.src = s.img;
        zoomImg.alt = `${s.title} — Full resolution capture`;
        zoomImg.width = imgEl.width;
        zoomImg.height = imgEl.height;
      }
      if (zoomTitle) zoomTitle.textContent = `Step ${s.num} · ${s.title}`;

      if (direction !== 'none') {
        animateSwap(titleEl, 'x');
        animateSwap(summaryEl, 'y');
        animateSwap(imgEl, 'fade');
        staggerChildren(bulletsEl, 'li', 35);
      }
    }

    // Sync timeline, mobile list, and top jump dots
    const syncButtons = (container: HTMLElement | null) => {
      container?.querySelectorAll<HTMLButtonElement>('[data-step-idx]').forEach((btn) => {
        const i = Number(btn.getAttribute('data-step-idx'));
        const active = !isCompletedView && i === idx;
        const done = completedSet.has(i) && (isCompletedView || i < idx);
        btn.classList.toggle('is-active', active);
        btn.classList.toggle('is-done', done);
        btn.setAttribute('aria-current', active ? 'step' : 'false');
        const nodeEl = btn.querySelector('.sd-tl-node');
        if (nodeEl) nodeEl.textContent = done ? '✓' : STEPS[i].num;
      });
    };
    syncButtons(navList);
    syncButtons(mobileList);

    jumpDots?.querySelectorAll<HTMLButtonElement>('[data-step-dot]').forEach((btn) => {
      const i = Number(btn.getAttribute('data-step-dot'));
      const active = !isCompletedView && i === idx;
      const done = completedSet.has(i) && (isCompletedView || i < idx);
      btn.classList.toggle('is-active', active);
      btn.classList.toggle('is-done', done);
      btn.textContent = done ? '✓' : STEPS[i].num;
    });

    const isFirst = idx === 0;
    const isLast = idx === STEPS.length - 1;
    if (prevBtn) prevBtn.disabled = isFirst;
    if (prevFootBtn) prevFootBtn.disabled = isFirst;

    const nextLabel = isLast ? 'Finish Setup ✓' : `Continue to Step ${STEPS[idx + 1].num} →`;
    if (nextBtn) nextBtn.textContent = nextLabel;
    if (nextFootBtn) nextFootBtn.textContent = nextLabel;
  };

  const goToStep = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(STEPS.length - 1, nextIdx));
    const dir = clamped > idx ? 'fwd' : clamped < idx ? 'back' : 'none';
    idx = clamped;
    isCompletedView = false;
    if (mobileNav && mobileNav.open) mobileNav.open = false;
    render(dir);
  };

  const advanceStep = () => {
    if (idx < STEPS.length - 1) {
      goToStep(idx + 1);
    } else {
      isCompletedView = true;
      completedSet.add(idx);
      render('fwd');
      completeCard?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const rewindStep = () => {
    if (isCompletedView) {
      isCompletedView = false;
      render('back');
      return;
    }
    if (idx > 0) goToStep(idx - 1);
  };

  navList.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-step-idx]');
    if (btn) goToStep(Number(btn.getAttribute('data-step-idx') || '0'));
  });
  mobileList?.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-step-idx]');
    if (btn) goToStep(Number(btn.getAttribute('data-step-idx') || '0'));
  });
  jumpDots?.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-step-dot]');
    if (btn) goToStep(Number(btn.getAttribute('data-step-dot') || '0'));
  });

  prevBtn?.addEventListener('click', rewindStep);
  prevFootBtn?.addEventListener('click', rewindStep);
  nextBtn?.addEventListener('click', advanceStep);
  nextFootBtn?.addEventListener('click', advanceStep);
  restartBtn?.addEventListener('click', () => goToStep(0));

  // Mode Toggle (Interactive Walkthrough <-> Plain Text Docs)
  const tutModeSlider = attachSlidingIndicator(document.getElementById('sdTutModeGroup'), {
    itemSelector: '.sd-sel-btn',
    indicatorSelector: '.sd-sel-thumb',
    axis: 'both',
  });
  const setReadingMode = (plain: boolean) => {
    document.documentElement.setAttribute('data-reading-mode', plain ? 'plain' : 'visual');
    if (interactiveWrap) interactiveWrap.hidden = plain;
    if (progressWrap) progressWrap.hidden = plain;
    if (plainWrap) plainWrap.hidden = !plain;
    modeInteractiveBtn?.classList.toggle('is-active', !plain);
    modeInteractiveBtn?.setAttribute('aria-pressed', plain ? 'false' : 'true');
    modePlainBtn?.classList.toggle('is-active', plain);
    modePlainBtn?.setAttribute('aria-pressed', plain ? 'true' : 'false');
    tutModeSlider.sync(true);
  };

  modeInteractiveBtn?.addEventListener('click', () => setReadingMode(false));
  modePlainBtn?.addEventListener('click', () => setReadingMode(true));

  // Click-to-zoom modal
  shotZoomBtn?.addEventListener('click', () => zoomDialog?.showModal());
  zoomClose?.addEventListener('click', () => zoomDialog?.close());
  zoomDialog?.addEventListener('click', (ev) => {
    if (ev.target === zoomDialog) zoomDialog.close();
  });

  // Safe Keyboard Navigation (ArrowLeft / ArrowRight when not focused inside form controls or dialogs)
  document.addEventListener('keydown', (ev) => {
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (zoomDialog?.open) return;
    if (interactiveWrap?.hidden) return;
    const tag = (ev.target as HTMLElement | null)?.tagName || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (ev.target as HTMLElement | null)?.isContentEditable) {
      return;
    }
    if (ev.key === 'ArrowRight') {
      ev.preventDefault();
      advanceStep();
    } else if (ev.key === 'ArrowLeft') {
      ev.preventDefault();
      rewindStep();
    }
  });

  render();
}

/* ============================================================================
   3D SKIN STUDIO PAGE (Showroom + Library + Upload + Camera HUD + Export)
   ============================================================================ */
function initSkinsPage(): void {
  const stage = document.getElementById('sdSkinStudioStage');
  if (!stage) return;

  const viewportWrap = document.getElementById('sdStudioViewportWrap');
  const input = document.getElementById('sdSkinUserInput') as HTMLInputElement | null;
  const searchBtn = document.getElementById('sdSkinSearchBtn');
  const fileInput = document.getElementById('sdSkinFileInput') as HTMLInputElement | null;
  const dropZone = document.getElementById('sdSkinDropZone');
  const presetsWrap = document.getElementById('sdSkinPresets');
  const statusEl = document.getElementById('sdSkinStatus');
  const activeNameEl = document.getElementById('sdActiveSkinName');
  const dlLink = document.getElementById('sdSkinDownloadLink') as HTMLAnchorElement | null;
  const controls = document.getElementById('sdSkinStudioControls');

  // Camera HUD & Layer Buttons
  const camFrontBtn = document.getElementById('sdCamFrontBtn');
  const camBackBtn = document.getElementById('sdCamBackBtn');
  const camAutoBtn = document.getElementById('sdCamAutoBtn');
  const stageGridBtn = document.getElementById('sdStageGridBtn');
  const zoomInBtn = document.getElementById('sdZoomInBtn');
  const zoomOutBtn = document.getElementById('sdZoomOutBtn');
  const camResetBtn = document.getElementById('sdCamResetBtn');
  const fullscreenBtn = document.getElementById('sdStageFullscreenBtn');
  const outerLayerBtn = document.getElementById('sdOuterLayerBtn');
  const rimLightBtn = document.getElementById('sdRimLightBtn');

  // Bottom Toolbar Telemetry
  const bottomModel = document.getElementById('sdBottomModel');
  const bottomPose = document.getElementById('sdBottomPose');
  const bottomDims = document.getElementById('sdBottomDims');

  // Mobile-first drawer collapse on small screens (< 1080px keeps 3D viewer dominant at top)
  if (window.innerWidth < 1080) {
    document.querySelectorAll<HTMLDetailsElement>('[data-skin-drawer]').forEach((d, idx) => {
      d.open = idx === 1;
    });
  }

  let ctrl: SkinStageController | null = null;
  let activeUrl = '';
  let activeLabel = 'sculk-knight';
  let activeDims = '64×64 px';
  let activeModel: 'default' | 'slim' = 'default';
  let activePose: 'idle' | 'walk' | 'run' = 'idle';
  let autoRotateOn = false;
  let gridVisible = true;
  let outerVisible = true;
  let rimVisible = true;
  let ownedObjectUrl: string | null = null;
  let stageLoadSeq = 0;

  const setStatus = (msg: string, isError = false) => {
    if (!statusEl) return;
    statusEl.textContent = msg;
    statusEl.style.color = isError ? 'var(--status-danger)' : 'var(--accent-primary)';
  };

  const skinModelGroup = document.getElementById('sdSkinModelGroup');
  const skinPoseGroup = document.getElementById('sdSkinPoseGroup');
  const skinModelSlider = attachSlidingIndicator(skinModelGroup, {
    itemSelector: '[data-skin-model]',
    indicatorSelector: '.sd-sel-thumb',
    axis: 'both',
  });
  const skinPoseSlider = attachSlidingIndicator(skinPoseGroup, {
    itemSelector: '[data-skin-pose]',
    indicatorSelector: '.sd-sel-thumb',
    axis: 'both',
  });

  const syncTelemetry = (animate = true) => {
    if (bottomModel) bottomModel.textContent = activeModel === 'slim' ? 'Slim 3px' : 'Classic 4px';
    if (bottomPose) {
      bottomPose.textContent = activePose === 'idle' ? 'Idle' : activePose === 'run' ? 'Run' : 'Walk';
    }
    if (bottomDims) bottomDims.textContent = activeDims;
    document.querySelectorAll<HTMLButtonElement>('[data-skin-model]').forEach((b) => {
      const on = b.getAttribute('data-skin-model') === activeModel;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    document.querySelectorAll<HTMLButtonElement>('[data-skin-pose]').forEach((b) => {
      const on = b.getAttribute('data-skin-pose') === activePose;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    skinModelSlider.sync(animate);
    skinPoseSlider.sync(animate);
  };

  const renderFallback2D = (url: string, label: string, reason: string) => {
    stage.innerHTML = `
      <div class="sd-studio-fallback">
        <img src="${url}" alt="${label} 2D skin texture sheet">
        <strong class="sd-h3" style="font-size:1rem">${label}</strong>
        <p class="sd-mono" style="margin:0;font-size:0.75rem;color:var(--text-secondary)">${reason}</p>
      </div>`;
  };

  const updateExportLink = (fallbackUrl: string, label: string) => {
    if (!dlLink) return;
    const safeName = `${label.replace(/[^a-z0-9_-]/gi, '_') || 'sculkdock-skin'}.png`;
    dlLink.download = safeName;
    const exported = ctrl?.exportPngDataUrl();
    dlLink.href = exported || fallbackUrl;
  };

  const loadIntoStage = async (url: string, label: string, mod: typeof import('./skinViewer')) => {
    const seq = ++stageLoadSeq;
    activeUrl = url;
    activeLabel = label;
    if (activeNameEl) activeNameEl.textContent = label;
    const tier = getQualityTier();

    if (tier === 'lightweight') {
      ctrl?.destroy();
      ctrl = null;
      renderFallback2D(url, label, 'Lightweight motion mode is active — showing crisp 2D sheet.');
      updateExportLink(url, label);
      syncTelemetry();
      return;
    }

    if (!ctrl) {
      const mounted = await mod.mountSkinStage(stage, url, activeModel, tier, {
        studioEnvironment: true,
        initialPose: activePose,
        initialAutoRotate: autoRotateOn,
      });
      if (seq !== stageLoadSeq || getQualityTier() === 'lightweight') {
        mounted?.destroy();
        return;
      }
      ctrl = mounted;
      if (!ctrl) {
        renderFallback2D(url, label, 'WebGL 3D context unavailable in this browser — showing 2D texture fallback.');
        updateExportLink(url, label);
        syncTelemetry();
        return;
      }
      ctrl.setPose(activePose);
      ctrl.setAutoRotate(autoRotateOn);
      ctrl.setGridVisible(gridVisible);
      ctrl.setOuterLayerVisible(outerVisible);
      ctrl.setRimLightVisible(rimVisible);
    } else {
      await ctrl.setSkinUrl(url, activeModel);
      if (seq !== stageLoadSeq || !ctrl || getQualityTier() === 'lightweight') return;
      ctrl.setOuterLayerVisible(outerVisible);
    }
    updateExportLink(url, label);
    syncTelemetry();
  };

  const validateAndLoadPngFile = async (file: File, mod: typeof import('./skinViewer')) => {
    const isPng = file.type === 'image/png' || /\.png$/i.test(file.name);
    if (!isPng) {
      setStatus('Rejected file: please upload a valid .png texture image.', true);
      showNotice('Only .png Minecraft skin sheets are supported.', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setStatus('File too large (> 5 MB). Standard skins are < 50 KB.', true);
      return;
    }

    const tempUrl = URL.createObjectURL(file);
    try {
      const dims = await new Promise<{ w: number; h: number }>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
        img.onerror = () => reject(new Error('Corrupt PNG'));
        img.src = tempUrl;
      });

      const validDims =
        (dims.w === 64 && (dims.h === 64 || dims.h === 32)) ||
        (dims.w === 128 && dims.h === 128);
      if (!validDims) {
        URL.revokeObjectURL(tempUrl);
        setStatus(`Invalid dimensions (${dims.w}×${dims.h}). Expected 64×64, 64×32, or 128×128 PNG.`, true);
        showNotice(`Invalid skin sheet size ${dims.w}×${dims.h}.`, 'error');
        return;
      }

      if (ownedObjectUrl) URL.revokeObjectURL(ownedObjectUrl);
      ownedObjectUrl = tempUrl;
      activeDims = `${dims.w}×${dims.h} px`;
      presetsWrap?.querySelectorAll('[data-skin-preset]').forEach((b) => {
        b.classList.remove('is-active');
        b.setAttribute('aria-pressed', 'false');
      });
      await loadIntoStage(tempUrl, file.name.replace(/\.png$/i, ''), mod);
      setStatus(`Loaded ${file.name} (${dims.w}×${dims.h} validated)`);
      showNotice(`Loaded ${file.name} into 3D viewport.`, 'success');
    } catch {
      URL.revokeObjectURL(tempUrl);
      setStatus('Could not decode PNG image file.', true);
    }
  };

  void (async () => {
    const mod = await import('./skinViewer');
    const PRESET_NAMES: Record<SkinPresetKey, string> = {
      'sculk-knight': 'Sculk Knight (Built-in)',
      'emerald-nomad': 'Emerald Nomad (Built-in)',
      'classic-steve': 'Classic Steve (Built-in)',
      'alex-slim': 'Alex Slim (Built-in)',
    };

    // Populate authentic pixelated face thumbnails for preset buttons
    const presetKeys: SkinPresetKey[] = ['sculk-knight', 'emerald-nomad', 'classic-steve', 'alex-slim'];
    await Promise.all(
      presetKeys.map(async (key) => {
        const sheet = mod.generateProceduralSkinDataUrl(key);
        const faceThumb = await mod.renderSkinFaceThumbnail(sheet);
        const thumbImg = document.querySelector<HTMLImageElement>(`[data-preset-thumb="${key}"]`);
        if (thumbImg && faceThumb) thumbImg.src = faceThumb;
      })
    );

    const starter = mod.generateProceduralSkinDataUrl('sculk-knight');
    void loadIntoStage(starter, PRESET_NAMES['sculk-knight'], mod);

    onQualityChange(async (next) => {
      if (next === 'lightweight') {
        ctrl?.destroy();
        ctrl = null;
      } else {
        ctrl?.setQuality(next);
      }
      await loadIntoStage(activeUrl || starter, activeLabel, mod);
    });

    // Preset clicks
    presetsWrap?.addEventListener('click', async (ev) => {
      const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-skin-preset]');
      if (!btn) return;
      const preset = btn.getAttribute('data-skin-preset') as SkinPresetKey | null;
      if (!preset) return;
      presetsWrap.querySelectorAll('[data-skin-preset]').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      if (preset === 'alex-slim') activeModel = 'slim';
      else if (preset === 'classic-steve') activeModel = 'default';
      activeDims = '64×64 px';
      await loadIntoStage(mod.generateProceduralSkinDataUrl(preset), PRESET_NAMES[preset], mod);
      setStatus(`Loaded studio preset: ${PRESET_NAMES[preset]}`);
    });

    // Right panel Model / Pose / Layer toggles
    controls?.addEventListener('click', (ev) => {
      const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('button');
      if (!btn) return;
      const model = btn.getAttribute('data-skin-model') as 'default' | 'slim' | null;
      const pose = btn.getAttribute('data-skin-pose') as 'idle' | 'walk' | 'run' | null;
      if (model) {
        activeModel = model;
        ctrl?.setModel(model);
        syncTelemetry();
      }
      if (pose) {
        activePose = pose;
        ctrl?.setPose(pose);
        syncTelemetry();
      }
    });

    outerLayerBtn?.addEventListener('click', () => {
      outerVisible = !outerVisible;
      outerLayerBtn.classList.toggle('is-active', outerVisible);
      outerLayerBtn.setAttribute('aria-pressed', outerVisible ? 'true' : 'false');
      outerLayerBtn.setAttribute('aria-checked', outerVisible ? 'true' : 'false');
      ctrl?.setOuterLayerVisible(outerVisible);
    });

    rimLightBtn?.addEventListener('click', () => {
      rimVisible = !rimVisible;
      rimLightBtn.classList.toggle('is-active', rimVisible);
      rimLightBtn.setAttribute('aria-pressed', rimVisible ? 'true' : 'false');
      rimLightBtn.setAttribute('aria-checked', rimVisible ? 'true' : 'false');
      ctrl?.setRimLightVisible(rimVisible);
    });

    bindRovingTabs(skinModelGroup, '[data-skin-model]', (b) => b.click());
    bindRovingTabs(skinPoseGroup, '[data-skin-pose]', (b) => b.click());

    // Viewport Camera HUD controls
    camFrontBtn?.addEventListener('click', () => ctrl?.setCameraPreset('front'));
    camBackBtn?.addEventListener('click', () => ctrl?.setCameraPreset('back'));
    camResetBtn?.addEventListener('click', () => ctrl?.resetCamera());
    stage.addEventListener('dblclick', () => ctrl?.resetCamera());
    zoomInBtn?.addEventListener('click', () => ctrl?.setZoomDelta(0.14));
    zoomOutBtn?.addEventListener('click', () => ctrl?.setZoomDelta(-0.14));

    camAutoBtn?.addEventListener('click', () => {
      autoRotateOn = !autoRotateOn;
      camAutoBtn.classList.toggle('is-active', autoRotateOn);
      camAutoBtn.setAttribute('aria-pressed', autoRotateOn ? 'true' : 'false');
      ctrl?.setAutoRotate(autoRotateOn);
    });

    stageGridBtn?.addEventListener('click', () => {
      gridVisible = !gridVisible;
      stageGridBtn.classList.toggle('is-active', gridVisible);
      stageGridBtn.setAttribute('aria-pressed', gridVisible ? 'true' : 'false');
      ctrl?.setGridVisible(gridVisible);
    });

    fullscreenBtn?.addEventListener('click', async () => {
      if (!viewportWrap) return;
      try {
        if (!document.fullscreenElement) await viewportWrap.requestFullscreen();
        else await document.exitFullscreen();
      } catch {
        showNotice('Fullscreen preview blocked by browser gesture permissions.', 'info');
      }
    });

    // Username Lookup (Ashcon API with automatic Minotar & MC-Heads CORS fallbacks)
    const lookupUser = async () => {
      const raw = (input?.value || '').trim();
      if (!raw) {
        setStatus('Enter a Minecraft Java username (e.g. Notch or Dream).', true);
        return;
      }
      if (!/^[a-zA-Z0-9_]{1,16}$/.test(raw)) {
        setStatus('Minecraft Java usernames are 1–16 letters, numbers, or underscores.', true);
        return;
      }
      setStatus(`Looking up Java skin for "${raw}"...`);

      let resolvedName = raw;
      let skinSrc: string | null = null;
      let detectedSlim: boolean | null = null;

      try {
        const res = await fetch(`https://api.ashcon.app/mojang/v2/user/${encodeURIComponent(raw)}`);
        if (res.ok) {
          const data = (await res.json()) as { username?: string; textures?: { slim?: boolean; skin?: { url?: string } } };
          if (data?.textures?.skin?.url) {
            resolvedName = data.username || raw;
            skinSrc = data.textures.skin.url;
            if (typeof data.textures.slim === 'boolean') detectedSlim = data.textures.slim;
          }
        }
      } catch {
        // Fall through to Minotar / MC-Heads CORS endpoints
      }

      if (!skinSrc) {
        const candidates = [
          `https://minotar.net/skin/${encodeURIComponent(raw)}`,
          `https://mc-heads.net/skin/${encodeURIComponent(raw)}`,
        ];
        for (const candidateUrl of candidates) {
          try {
            const imgRes = await fetch(candidateUrl, { mode: 'cors' });
            if (imgRes.ok) {
              const blob = await imgRes.blob();
              if (blob.size > 0 && blob.type.includes('image')) {
                const objUrl = URL.createObjectURL(blob);
                if (ownedObjectUrl) URL.revokeObjectURL(ownedObjectUrl);
                ownedObjectUrl = objUrl;
                skinSrc = objUrl;
                break;
              }
            }
          } catch {
            // Try next mirror
          }
        }
      }

      if (!skinSrc) {
        setStatus(`Could not load "${raw}". Check username or drop a local 64×64 PNG.`, true);
        return;
      }

      try {
        if (detectedSlim !== null) activeModel = detectedSlim ? 'slim' : 'default';
        const dims = await new Promise<{ w: number; h: number }>((resolve) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
          img.onerror = () => resolve({ w: 64, h: 64 });
          img.src = skinSrc as string;
        });
        activeDims = `${dims.w}×${dims.h} px`;
        presetsWrap?.querySelectorAll('[data-skin-preset]').forEach((b) => {
          b.classList.remove('is-active');
          b.setAttribute('aria-pressed', 'false');
        });
        await loadIntoStage(skinSrc, `${resolvedName} (Java)`, mod);
        setStatus(`Loaded ${resolvedName} (${activeModel === 'slim' ? 'Slim 3px' : 'Classic 4px'}).`);
      } catch {
        setStatus(`Could not load "${raw}" texture into 3D canvas. Try a local 64×64 PNG.`, true);
      }
    };

    searchBtn?.addEventListener('click', () => void lookupUser());
    input?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') void lookupUser();
    });

    // File Upload & Drag-and-Drop
    fileInput?.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (file) await validateAndLoadPngFile(file, mod);
    });

    if (dropZone) {
      dropZone.addEventListener('dragover', (ev) => {
        ev.preventDefault();
        dropZone.classList.add('is-dragover');
      });
      dropZone.addEventListener('dragleave', () => dropZone.classList.remove('is-dragover'));
      dropZone.addEventListener('drop', async (ev) => {
        ev.preventDefault();
        dropZone.classList.remove('is-dragover');
        const file = ev.dataTransfer?.files?.[0];
        if (file) await validateAndLoadPngFile(file, mod);
      });
    }
  })();
}

/* ============================================================================
   FEATURES LAB (Exploded Cube + 3-Pane Crash Doctor + Java Picker)
   ============================================================================ */
function initFeaturesPage(): void {
  // Section 1: Genuine 3D Exploded Mechanical Voxel Engine (Three.js + lightweight fallback)
  const cubeWrap = document.getElementById('sdFeatCube');
  const cubeInfo = document.getElementById('sdFeatCubeInfo');
  const viewport = document.getElementById('sdFeatEngineViewport');
  if (cubeWrap && cubeInfo) {
    const layerNotes: Record<string, string> = {
      ipc: 'Preload-bridged renderer with nodeIntegration: false and automatic SwiftShader --safe-gpu driver recovery.',
      crash: 'Parses latest.log faults before boot, quarantines duplicate JARs, and arms reversible mods/ + config/ snapshots.',
      deps: 'Queries Modrinth v2 recursively with SHA-512 checks and provisions portable Eclipse Temurin 8, 17, or 21 runtimes.',
      coop: 'Discovers listening LAN ports via tasklist + netstat and binds Pinggy TLS:443 or Bore with Ed25519 Friends Squad.',
    };

    const cubeSlider = attachSlidingIndicator(cubeWrap, {
      itemSelector: '[data-cube-layer]',
      measureLabel: true,
      axis: 'both',
    });

    const setActiveLayer = (key: string, animate = true) => {
      cubeInfo.textContent = layerNotes[key] || layerNotes.ipc;
      if (animate) animateSwap(cubeInfo, 'y');
      cubeWrap.querySelectorAll<HTMLButtonElement>('[data-cube-layer]').forEach((b) => {
        const active = b.getAttribute('data-cube-layer') === key;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      cubeSlider.sync(animate);
    };
    setActiveLayer('ipc', false);
    bindRovingTabs(cubeWrap, '[data-cube-layer]', (btn) => {
      const key = btn.getAttribute('data-cube-layer') || 'ipc';
      setActiveLayer(key, true);
      cubeCtrl?.selectLayer(key as import('./engineCube').EngineLayerKey);
    });

    let cubeCtrl: import('./engineCube').EngineCubeController | null = null;
    let isExploded = true;
    const fallbackHtml = viewport?.innerHTML || '';

    const bootCube3D = async () => {
      if (!viewport) return;
      const tier = getQualityTier();
      if (tier === 'lightweight') {
        cubeCtrl?.destroy();
        cubeCtrl = null;
        viewport.innerHTML = fallbackHtml;
        return;
      }
      if (cubeCtrl) {
        cubeCtrl.setQuality(tier);
        return;
      }
      try {
        const mod = await import('./engineCube');
        cubeCtrl = mod.mountEngineCube(viewport, tier, (layerKey) => {
          setActiveLayer(layerKey);
        });
        if (!cubeCtrl) viewport.innerHTML = fallbackHtml;
      } catch {
        viewport.innerHTML = fallbackHtml;
      }
    };

    void bootCube3D();
    onQualityChange(() => {
      void bootCube3D();
    });

    cubeWrap.addEventListener('click', (ev) => {
      const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-cube-layer]');
      if (!btn) return;
      const key = btn.getAttribute('data-cube-layer') || 'ipc';
      setActiveLayer(key);
      cubeCtrl?.selectLayer(key as import('./engineCube').EngineLayerKey);
    });

    const explodeBtn = document.getElementById('sdFeatExplodeBtn');
    explodeBtn?.addEventListener('click', () => {
      isExploded = !isExploded;
      cubeCtrl?.setExploded(isExploded);
      explodeBtn.setAttribute('aria-pressed', String(isExploded));
      explodeBtn.textContent = isExploded ? 'Assemble Cube' : 'Explode Layers';
    });
  }

  // Section 2: Unified 61.8% / 38.2% Crash Doctor Workspace + Repaired Pipeline
  const crashTabs = document.getElementById('sdFeatCrashTabs');
  const crashOut = document.getElementById('sdFeatCrashOut');
  const crashBadge = document.getElementById('sdFeatCrashBadge');
  const crashLogLines = document.getElementById('sdFeatLogLines');
  const crashScanBar = document.getElementById('sdFeatScanBar');
  const crashContext = document.getElementById('sdFeatCrashContext');
  if (crashTabs && crashOut && crashLogLines) {
    interface CrashCase {
      badge: string;
      badgeCls: string;
      context: string;
      pipe: [string, string, string];
      issue: string;
      explanation: string;
      recovery: string;
      repairMechanics: string;
      lines: { n: string; txt: string; sev?: 'error' | 'warn' }[];
    }
    const cases: Record<string, CrashCase> = {
      dep: {
        badge: 'Rule: Missing Dependency',
        badgeCls: 'sd-tech-label sd-tech-label--amber',
        context: 'Context: Fabric 1.21.4 loader bootstrap dependency check',
        pipe: ['iris -> fabric-api', 'snap-pre-fix armed', 'Fetch Fabric API'],
        issue: 'Iris Shaders requires fabric-api (>=0.100.0)',
        explanation: 'A required library is missing from mods/, stopping Fabric Loader before the title screen renders.',
        recovery: 'Install the matching Modrinth fabric-api build for the active MC version.',
        repairMechanics: 'Arms Vault Snapshot snap-pre-fix, validates SHA-512 digest, and stages atomically.',
        lines: [
          { n: '14', txt: '[main/INFO]: Loading Minecraft 1.21.4 with Fabric Loader 0.16.9' },
          { n: '15', txt: '[main/WARN]: Dependency graph incomplete for active mods/', sev: 'warn' },
          { n: '16', txt: '[main/ERROR]: Incompatible mods found! Missing library fabric-api (>=0.100.0)', sev: 'error' },
          { n: '17', txt: '  -> Mod \'Iris\' (iris) 1.8.0 cannot bootstrap until fabric-api is staged.', sev: 'error' },
        ],
      },
      conflict: {
        badge: 'Rule: Duplicate Mod ID',
        badgeCls: 'sd-tech-label sd-tech-label--amber',
        context: 'Context: ModDiscovery classpath scan in instance\\mods',
        pipe: ['duplicate sodium', 'Vault quarantine', 'Retain sodium 0.6.5'],
        issue: 'Duplicate mod ID "sodium" found in mods/',
        explanation: 'Two archives declaring the same mod ID cannot load simultaneously in the Java classpath.',
        recovery: 'Quarantine the superseded sodium-0.5.8 archive while retaining 0.6.5.',
        repairMechanics: 'Moves conflicting JAR to recoverable Vault quarantine without touching world saves/.',
        lines: [
          { n: '08', txt: '[main/INFO]: ModDiscovery scanning instance\\mods' },
          { n: '09', txt: '[main/FATAL]: Duplicate mod ID "sodium" detected in active classpath!', sev: 'error' },
          { n: '10', txt: '  - mods/sodium-fabric-0.5.8+mc1.20.4.jar (superseded)', sev: 'warn' },
          { n: '11', txt: '  - mods/sodium-fabric-0.6.5+mc1.21.4.jar (active profile match)' },
        ],
      },
      java: {
        badge: 'Rule: Java Mismatch',
        badgeCls: 'sd-tech-label sd-tech-label--cobalt',
        context: 'Context: JVM bytecode verification (major version 65 vs 52)',
        pipe: ['classfile v65 vs 52', 'Save profile config', 'Bind Temurin 21'],
        issue: 'UnsupportedClassVersionError (Classfile 65.0)',
        explanation: 'Minecraft 1.20.5+ requires Java 21 bytecode, while the active profile launched against Java 8.',
        recovery: 'Provision Eclipse Temurin Java 21 JRE inside AppData and rebind the instance.',
        repairMechanics: 'Downloads SHA-256 verified Adoptium archive cleanly with zero System PATH edits.',
        lines: [
          { n: '01', txt: '[main/INFO]: Spawning JVM client net.minecraft.client.main.Main' },
          { n: '02', txt: 'java.lang.UnsupportedClassVersionError: compiled by Java Runtime 65.0 (Java 21)', sev: 'error' },
          { n: '03', txt: '  active Java Runtime recognizes class files up to 52.0 (Java 8).', sev: 'warn' },
        ],
      },
      loader: {
        badge: 'Rule: Loader Mixup',
        badgeCls: 'sd-tech-label sd-tech-label--amber',
        context: 'Context: Loader compatibility gate during pre-launch audit',
        pipe: ['forge JAR on fabric', 'Snapshot mods/', 'Swap to Fabric build'],
        issue: 'Forge mod JAR placed inside Fabric profile',
        explanation: 'Mods compiled against Forge/NeoForge cannot initialize inside a Fabric Loader environment.',
        recovery: 'Replace with the Fabric-compatible build or quarantine the mismatched archive.',
        repairMechanics: 'Cross-checks loader tags during Crash Doctor pre-flight before launching the JVM.',
        lines: [
          { n: '21', txt: '[main/INFO]: Mod resolution check for Loader: fabricloader 0.16.9' },
          { n: '22', txt: '[main/ERROR]: Non-Fabric archive detected: sample-forge-only-mod.jar', sev: 'error' },
          { n: '23', txt: '  requires {forge @ >=49.0}, active instance loader is fabric.', sev: 'warn' },
        ],
      },
    };

    const featCrashSlider = attachSlidingIndicator(crashTabs, {
      itemSelector: '[data-feat-crash]',
      measureLabel: true,
      axis: 'both',
    });

    const render = (k: string, animate = true) => {
      const c = cases[k] || cases.dep;
      if (crashBadge) {
        crashBadge.textContent = c.badge;
        crashBadge.className = c.badgeCls;
      }
      if (crashContext) {
        crashContext.textContent = c.context;
      }
      if (crashScanBar) {
        crashScanBar.style.transform = 'scaleX(0.25)';
        requestAnimationFrame(() => {
          crashScanBar.style.transform = 'scaleX(1)';
        });
      }
      crashLogLines.innerHTML = c.lines
        .map(
          (l) =>
            `<div class="sd-log-line${l.sev === 'error' ? ' is-error' : l.sev === 'warn' ? ' is-warn' : ''}"><span class="sd-log-num">${l.n}</span><span>${l.txt}</span></div>`
        )
        .join('');
      crashOut.innerHTML = `
        <div class="sd-diag-steps" role="list" aria-label="Simulation recovery pipeline">
          <div class="sd-diag-step" role="listitem">
            <span class="sd-diag-node sd-diag-node--danger" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
            </span>
            <div class="sd-diag-title">Detect Fault</div>
            <div class="sd-diag-sub">${c.pipe[0]}</div>
          </div>
          <div class="sd-diag-step" role="listitem">
            <span class="sd-diag-node sd-diag-node--cobalt" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 12l2 2 4-4"/></svg>
            </span>
            <div class="sd-diag-title">Vault Snapshot</div>
            <div class="sd-diag-sub">${c.pipe[1]}</div>
          </div>
          <div class="sd-diag-step" role="listitem">
            <span class="sd-diag-node sd-diag-node--cyan" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
            </span>
            <div class="sd-diag-title" style="color:var(--accent-primary)">Recovery</div>
            <div class="sd-diag-sub">${c.pipe[2]}</div>
          </div>
        </div>
        <div class="sd-crash-solution-section">
          <span class="sd-kicker">Diagnosis</span>
          <h3 class="sd-h3" style="font-size:1.05rem">${c.issue}</h3>
          <p class="sd-copy" style="font-size:0.875rem">${c.explanation}</p>
        </div>
        <div class="sd-crash-solution-section">
          <span class="sd-kicker sd-kicker--accent">Recommended Solution</span>
          <p class="sd-copy" style="font-size:0.875rem;color:var(--text-primary)">${c.recovery}</p>
        </div>
        <div class="sd-crash-solution-section">
          <span class="sd-kicker sd-kicker--cobalt">Recovery Action (Simulated)</span>
          <p class="sd-copy" style="font-size:0.84rem">${c.repairMechanics}</p>
        </div>`;
      if (animate) {
        animateSwap(crashLogLines, 'fade');
        animateSwap(crashOut, 'y');
      }
      crashTabs.querySelectorAll<HTMLButtonElement>('[data-feat-crash]').forEach((b) => {
        const active = b.getAttribute('data-feat-crash') === k;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      featCrashSlider.sync(animate);
    };
    bindRovingTabs(crashTabs, '[data-feat-crash]', (b) => render(b.getAttribute('data-feat-crash') || 'dep', true));
    crashTabs.addEventListener('click', (ev) => {
      const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-feat-crash]');
      if (b) render(b.getAttribute('data-feat-crash') || 'dep', true);
    });
    render('dep', false);
  }

  // Section 3: Portable Temurin Java Version Picker & Core Architecture Card Interactions
  const sysJavaCard = document.getElementById('sdSysJava');
  const javaWrap = document.getElementById('sdFeatJavaPicker');
  const javaInfo = document.getElementById('sdFeatJavaInfo');
  const javaPathEl = document.getElementById('sdFeatJavaPath');
  const javaNumEl = document.getElementById('sdFeatJavaNum');
  const javaStageCaption = document.getElementById('sdFeatJavaStageCaption');
  if (javaWrap && javaInfo) {
    const javaSlider = attachSlidingIndicator(javaWrap, {
      itemSelector: '[data-java-ver]',
      measureLabel: true,
      axis: 'both',
    });
    const javaMeta: Record<string, { compat: string; path: string; caption: string }> = {
      '8': {
        compat: 'Temurin 8 JRE · Legacy modded Minecraft 1.8.9 – 1.16.5',
        path: '%LOCALAPPDATA%\\SculkDock\\java\\temurin-8 · Zero UAC',
        caption: 'Runtime 8 selected · Legacy Forge & classic modpack target',
      },
      '17': {
        compat: 'Temurin 17 JRE · Minecraft 1.17 – 1.20.4 profiles',
        path: '%LOCALAPPDATA%\\SculkDock\\java\\temurin-17 · Zero UAC',
        caption: 'Runtime 17 selected · Isolated JRE for 1.17–1.20.4 profiles',
      },
      '21': {
        compat: 'Temurin 21 JRE · Required for Minecraft 1.20.5 – 26.x',
        path: '%LOCALAPPDATA%\\SculkDock\\java\\temurin-21 · Zero UAC',
        caption: 'Runtime 21 selected · Active classfile target for modern Fabric and NeoForge',
      },
    };
    const selectJava = (btn: HTMLElement) => {
      const v = btn.getAttribute('data-java-ver') || '21';
      const entry = javaMeta[v] || javaMeta['21'];
      if (sysJavaCard) sysJavaCard.setAttribute('data-java-active', v);
      javaInfo.textContent = entry.compat;
      if (javaPathEl) javaPathEl.textContent = entry.path;
      if (javaNumEl) javaNumEl.textContent = v;
      if (javaStageCaption) javaStageCaption.textContent = entry.caption;
      animateSwap(javaInfo, 'fade');
      javaWrap.querySelectorAll('[data-java-ver]').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      javaSlider.sync(true);
    };
    bindRovingTabs(javaWrap, '[data-java-ver]', selectJava);
    javaWrap.addEventListener('click', (ev) => {
      const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-java-ver]');
      if (btn) selectJava(btn);
    });
  }

  // Interactive triggers for Verifier, Vault, Co-Op, Friends Squad, Safe-GPU
  const verifierCard = document.getElementById('sdSysVerifier');
  const verifierBtn = document.getElementById('sdVerifierScanBtn');
  const verifierStatus = document.getElementById('sdVerifierStatus');
  if (verifierCard && verifierBtn) {
    let scanTimer: number | null = null;
    verifierBtn.addEventListener('click', () => {
      verifierCard.classList.add('is-scanning');
      if (verifierStatus) verifierStatus.textContent = 'Streaming SHA-1 verification across asset blocks — Windows UI stays responsive';
      if (scanTimer) window.clearTimeout(scanTimer);
      scanTimer = window.setTimeout(() => {
        verifierCard.classList.remove('is-scanning');
        if (verifierStatus) verifierStatus.textContent = 'Hover or trigger scan to pass voxel asset blocks through the async check plane';
      }, 2400);
    });
  }

  const vaultCard = document.getElementById('sdSysVault');
  const vaultBtn = document.getElementById('sdVaultInspectBtn');
  const vaultStatus = document.getElementById('sdVaultStatus');
  if (vaultCard && vaultBtn) {
    vaultBtn.addEventListener('click', () => {
      const sep = !vaultCard.classList.contains('is-separated');
      vaultCard.classList.toggle('is-separated', sep);
      vaultBtn.setAttribute('aria-pressed', sep ? 'true' : 'false');
      vaultBtn.textContent = sep ? 'Collapse snapshot layers' : 'Separate snapshot layers';
      if (vaultStatus) {
        vaultStatus.textContent = sep
          ? 'mods/ and config/ checkpoints isolated cleanly above untouched world saves/'
          : 'Hover or toggle inspection to separate restorable config & mod layers above isolated saves';
      }
    });
  }

  const coopCard = document.getElementById('sdSysCoop');
  const coopBtn = document.getElementById('sdCoopPulseBtn');
  const coopCaption = document.getElementById('sdCoopRelayCaption');
  if (coopCard && coopBtn) {
    let pulseTimer: number | null = null;
    coopBtn.addEventListener('click', () => {
      coopCard.classList.add('is-pulsing');
      if (coopCaption) coopCaption.textContent = 'Dispatching encrypted TLS :443 signal from Open to LAN port across relay bridge';
      if (pulseTimer) window.clearTimeout(pulseTimer);
      pulseTimer = window.setTimeout(() => {
        coopCard.classList.remove('is-pulsing');
        if (coopCaption) coopCaption.textContent = 'Encrypted TLS :443 tunnel bridging Host LAN to remote friend clients';
      }, 2000);
    });
  }

  const squadCard = document.getElementById('sdSysFriends');
  const squadBtn = document.getElementById('sdSquadSyncBtn');
  const squadCaption = document.getElementById('sdSquadCaption');
  if (squadCard && squadBtn) {
    let squadTimer: number | null = null;
    squadBtn.addEventListener('click', () => {
      const on = !squadCard.classList.contains('is-linking');
      squadCard.classList.toggle('is-linking', on);
      if (squadCaption) {
        squadCaption.textContent = on
          ? 'Demonstrating Ed25519 identity presence handshake across paired squad members'
          : 'Illustrative squad layout · Live player status syncs inside Windows app';
      }
      if (on) {
        if (squadTimer) window.clearTimeout(squadTimer);
        squadTimer = window.setTimeout(() => {
          squadCard.classList.remove('is-linking');
          if (squadCaption) squadCaption.textContent = 'Illustrative squad layout · Live player status syncs inside Windows app';
        }, 2800);
      }
    });
  }

  const gpuCard = document.getElementById('sdSysGpu');
  const gpuBtn = document.getElementById('sdGpuToggleBtn');
  const gpuCaption = document.getElementById('sdGpuCaption');
  if (gpuCard && gpuBtn) {
    gpuBtn.addEventListener('click', () => {
      const current = gpuCard.getAttribute('data-gpu-state') || 'recovery';
      const next = current === 'recovery' ? 'fault' : 'recovery';
      gpuCard.setAttribute('data-gpu-state', next);
      if (next === 'fault') {
        gpuBtn.textContent = 'Switch to --safe-gpu recovery';
        if (gpuCaption) gpuCaption.textContent = 'Simulated WDDM GPU driver stall on legacy integrated graphics — triggering fallback';
      } else {
        gpuBtn.textContent = 'Preview WDDM fault → Safe-GPU';
        if (gpuCaption) gpuCaption.textContent = 'SwiftShader Safe-GPU active · Protects desktop launcher UI stability on legacy iGPUs';
      }
    });
  }
}

/* ============================================================================
   GUIDES HUB (Search + Topic Navigation) & REUSABLE DOCUMENTATION ARTICLE
   ============================================================================ */
function initGuidesPage(): void {
  // 1. Guides Hub Logic
  const filterWrap = document.getElementById('sdGuidesFilter');
  const cards = Array.from(document.querySelectorAll<HTMLElement>('[data-guide-topic]'));
  const qhLinks = Array.from(document.querySelectorAll<HTMLElement>('[data-qh-search]'));
  const searchInput = document.getElementById('sdGuidesSearchInput') as HTMLInputElement | null;
  const searchClear = document.getElementById('sdGuidesSearchClear') as HTMLButtonElement | null;
  const statusEl = document.getElementById('sdGuidesSearchStatus');
  const emptyBox = document.getElementById('sdGuidesEmpty');
  const resetBtn = document.getElementById('sdGuidesResetBtn');

  if (filterWrap && cards.length) {
    let activeTopic = 'all';
    let query = '';

    const topicSlider = attachSlidingIndicator(filterWrap, {
      itemSelector: '[data-topic]',
      measureLabel: true,
      axis: 'both',
    });

    const applyFilters = () => {
      const q = query.trim().toLowerCase();
      let visibleGuides = 0;
      let visibleQh = 0;

      cards.forEach((card) => {
        const topic = card.getAttribute('data-guide-topic') || '';
        const haystack = `${card.getAttribute('data-guide-search') || ''} ${card.textContent || ''}`.toLowerCase();
        const topicMatch = activeTopic === 'all' || topic === activeTopic;
        const queryMatch = !q || haystack.includes(q);
        const show = topicMatch && queryMatch;
        card.hidden = !show;
        if (show) visibleGuides += 1;
      });

      qhLinks.forEach((link) => {
        const haystack = `${link.getAttribute('data-qh-search') || ''} ${link.textContent || ''}`.toLowerCase();
        const show = !q || haystack.includes(q);
        link.hidden = !show;
        if (show) visibleQh += 1;
      });

      if (emptyBox) emptyBox.hidden = visibleGuides > 0;
      if (searchClear) searchClear.hidden = q.length === 0;
      if (statusEl) {
        statusEl.textContent = q
          ? `Found ${visibleGuides} guide${visibleGuides === 1 ? '' : 's'} and ${visibleQh} quick help topic${visibleQh === 1 ? '' : 's'} matching "${query.trim()}"`
          : `Showing ${visibleGuides} documentation guide${visibleGuides === 1 ? '' : 's'} & ${visibleQh} direct topics`;
      }
    };

    const selectTopicBtn = (btn: HTMLElement) => {
      activeTopic = btn.getAttribute('data-topic') || 'all';
      filterWrap.querySelectorAll<HTMLButtonElement>('[data-topic]').forEach((b) => {
        const on = b === btn;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      topicSlider.sync(true);
      applyFilters();
    };

    bindRovingTabs(filterWrap, '[data-topic]', selectTopicBtn);
    filterWrap.addEventListener('click', (ev) => {
      const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-topic]');
      if (btn) selectTopicBtn(btn);
    });

    searchInput?.addEventListener('input', () => {
      query = searchInput.value;
      applyFilters();
    });

    const resetAll = () => {
      query = '';
      activeTopic = 'all';
      if (searchInput) searchInput.value = '';
      const allBtn = filterWrap.querySelector<HTMLButtonElement>('[data-topic="all"]');
      filterWrap.querySelectorAll<HTMLButtonElement>('[data-topic]').forEach((b) => {
        const on = b === allBtn;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      topicSlider.sync(true);
      applyFilters();
    };

    searchClear?.addEventListener('click', () => {
      query = '';
      if (searchInput) {
        searchInput.value = '';
        searchInput.focus();
      }
      applyFilters();
    });
    resetBtn?.addEventListener('click', resetAll);

    // Keyboard shortcut "/" focuses search box cleanly
    document.addEventListener('keydown', (ev) => {
      if (ev.key !== '/' || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      const tag = (ev.target as HTMLElement | null)?.tagName || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (ev.target as HTMLElement | null)?.isContentEditable) {
        return;
      }
      ev.preventDefault();
      searchInput?.focus();
    });
  }

  // 2. Reusable Article Page Sticky ToC Active Tracking
  const docArticle = document.querySelector<HTMLElement>('[data-doc-article]');
  const tocLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-toc-link]'));
  if (docArticle && tocLinks.length) {
    const sections = tocLinks
      .map((a) => document.getElementById(a.getAttribute('data-toc-link') || ''))
      .filter((el): el is HTMLElement => Boolean(el));

    if (sections.length) {
      tocLinks[0].classList.add('is-active');
      const io = new IntersectionObserver(
        (entries) => {
          const visible = entries.find((e) => e.isIntersecting);
          if (!visible?.target?.id) return;
          tocLinks.forEach((a) => a.classList.toggle('is-active', a.getAttribute('data-toc-link') === visible.target.id));
        },
        { rootMargin: '-22% 0px -65% 0px' }
      );
      sections.forEach((s) => io.observe(s));
    }
  }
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
