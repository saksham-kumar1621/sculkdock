import './styles/main.css';
import { initGlobalMotion, animateSwap } from './motion';
import { attachSlidingIndicator } from './controls';

export type QualityTier = 'high' | 'balanced' | 'lightweight';
export type NoticeTone = 'info' | 'success' | 'warning' | 'error';

const QUALITY_KEY = 'sculkdock-motion-quality';
const QUALITY_ORDER: QualityTier[] = ['high', 'balanced', 'lightweight'];
const listeners = new Set<(tier: QualityTier) => void>();

export function prefersReducedMotion(): boolean {
  return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

export function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

export function detectDefaultQuality(): QualityTier {
  if (prefersReducedMotion()) return 'lightweight';
  try {
    const saved = window.localStorage.getItem(QUALITY_KEY) as QualityTier | null;
    if (saved && QUALITY_ORDER.includes(saved)) return saved;
  } catch {
    // ignore storage errors
  }

  const nav = navigator as Navigator & { deviceMemory?: number };
  const mem = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : 8;
  const cores = typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : 6;

  // Avoid creating a synchronous WebGL context on initial boot across non-3D routes;
  // 3D components (heroScene / skinViewer) already handle WebGL init failures gracefully.
  if (!window.WebGLRenderingContext || mem <= 2 || cores <= 2) return 'lightweight';
  if (mem <= 4 || cores <= 4) return 'balanced';
  return 'high';
}

export function getQualityTier(): QualityTier {
  const attr = document.documentElement.getAttribute('data-quality') as QualityTier | null;
  if (attr && QUALITY_ORDER.includes(attr)) return attr;
  return detectDefaultQuality();
}

export function setQualityTier(tier: QualityTier, persist = true): void {
  document.documentElement.setAttribute('data-quality', tier);
  if (persist) {
    try {
      window.localStorage.setItem(QUALITY_KEY, tier);
    } catch {
      // ignore
    }
  }
  syncQualityControls(tier);
  listeners.forEach((fn) => fn(tier));
}

export function cycleQualityTier(): QualityTier {
  const current = getQualityTier();
  const next = QUALITY_ORDER[(QUALITY_ORDER.indexOf(current) + 1) % QUALITY_ORDER.length];
  setQualityTier(next, true);
  return next;
}

export function onQualityChange(cb: (tier: QualityTier) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

let footerMotionSlider: { sync: (animate?: boolean) => void } | null = null;

function syncQualityControls(tier: QualityTier): void {
  const labels: Record<QualityTier, string> = {
    high: 'Motion: High',
    balanced: 'Motion: Balanced',
    lightweight: 'Motion: Light',
  };
  document.querySelectorAll<HTMLElement>('[data-quality-label]').forEach((el) => {
    el.textContent = labels[tier];
  });
  document.querySelectorAll<HTMLButtonElement>('[data-set-quality]').forEach((btn) => {
    const active = btn.getAttribute('data-set-quality') === tier;
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    btn.classList.toggle('is-active', active);
  });
  footerMotionSlider?.sync(true);
}

function initScrollConduit(): void {
  const fill = document.getElementById('sdScrollFill');
  if (!fill) return;
  let rafPending = false;
  const update = () => {
    rafPending = false;
    const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
    if (scrollTop <= 0) {
      fill.style.transform = 'scaleX(0)';
      return;
    }
    const max = Math.max(1, document.documentElement.scrollHeight - document.documentElement.clientHeight);
    const ratio = Math.min(1, Math.max(0, scrollTop / max));
    fill.style.transform = `scaleX(${ratio.toFixed(4)})`;
  };
  window.addEventListener(
    'scroll',
    () => {
      if (!rafPending) {
        rafPending = true;
        requestAnimationFrame(update);
      }
    },
    { passive: true }
  );
  if ((window.scrollY || 0) > 0) requestAnimationFrame(update);
}

function initNavIndicator(): void {
  const nav = document.getElementById('sdNavLinks');
  const indicator = document.getElementById('sdNavIndicator');
  if (!nav || !indicator) return;

  const activeLink = nav.querySelector<HTMLAnchorElement>('.sd-nav-link[aria-current="page"]');
  const positionTo = (el: HTMLElement | null) => {
    if (!el || nav.offsetWidth === 0) {
      indicator.style.opacity = '0';
      return;
    }
    const navRect = nav.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    const x = elRect.left - navRect.left;
    indicator.style.width = `${Math.round(elRect.width)}px`;
    indicator.style.transform = `translate3d(${Math.round(x)}px, 0, 0)`;
    indicator.style.opacity = '1';
  };

  const sync = () => requestAnimationFrame(() => positionTo(activeLink));
  sync();
  document.fonts?.ready.then(sync);

  nav.querySelectorAll<HTMLAnchorElement>('.sd-nav-link').forEach((link) => {
    link.addEventListener('pointerenter', () => positionTo(link));
    link.addEventListener('focus', () => positionTo(link));
  });
  nav.addEventListener('pointerleave', sync);
  nav.addEventListener('focusout', (ev) => {
    const related = ev.relatedTarget as Node | null;
    if (!related || !nav.contains(related)) sync();
  });
  window.addEventListener('resize', sync, { passive: true });
}

function initMobileDrawer(): void {
  const btn = document.getElementById('sdMobileBtn');
  const closeBtn = document.getElementById('sdMobileClose');
  const drawer = document.getElementById('sdMobileDrawer');
  const backdrop = document.getElementById('sdMobileBackdrop');
  if (!btn || !drawer) return;

  const setOpen = (open: boolean) => {
    drawer.hidden = !open;
    if (backdrop) {
      backdrop.hidden = !open;
      backdrop.setAttribute('aria-hidden', open ? 'false' : 'true');
    }
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    document.documentElement.classList.toggle('sd-nav-open', open);
    if (open) {
      const firstLink = drawer.querySelector<HTMLElement>('a, button');
      firstLink?.focus();
    }
  };

  btn.addEventListener('click', () => setOpen(drawer.hidden));
  closeBtn?.addEventListener('click', () => {
    setOpen(false);
    btn.focus();
  });
  backdrop?.addEventListener('click', () => {
    setOpen(false);
    btn.focus();
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && !drawer.hidden) {
      setOpen(false);
      btn.focus();
    }
  });

  drawer.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => setOpen(false));
  });
}

export function showNotice(message: string, tone: NoticeTone = 'info', durationMs = 2800): void {
  const region = document.getElementById('sdToastRegion');
  if (!region) return;
  const item = document.createElement('div');
  item.className = `sd-notice sd-notice--${tone}`;
  item.setAttribute('role', tone === 'error' ? 'alert' : 'status');
  item.textContent = message;
  region.appendChild(item);
  animateSwap(item, 'y');

  window.setTimeout(() => {
    item.classList.add('is-leaving');
    window.setTimeout(() => item.remove(), 220);
  }, durationMs);
}

export function bindDialogs(): void {
  document.querySelectorAll<HTMLElement>('[data-dialog-open]').forEach((trigger) => {
    trigger.addEventListener('click', () => {
      const id = trigger.getAttribute('data-dialog-open');
      const dlg = id ? (document.getElementById(id) as HTMLDialogElement | null) : null;
      if (dlg && typeof dlg.showModal === 'function' && !dlg.open) {
        dlg.showModal();
      }
    });
  });
  document.querySelectorAll<HTMLDialogElement>('dialog.sd-dialog').forEach((dlg) => {
    dlg.querySelectorAll('[data-dialog-close]').forEach((closer) => {
      closer.addEventListener('click', () => dlg.close());
    });
    dlg.addEventListener('click', (ev) => {
      if (ev.target === dlg) dlg.close();
    });
  });
}

export function bindCopyButtons(): void {
  document.querySelectorAll<HTMLButtonElement>('[data-copy-text]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const text = btn.getAttribute('data-copy-text') || '';
      if (!text) return;
      const orig = btn.textContent || 'Copy';
      try {
        await navigator.clipboard.writeText(text);
        btn.textContent = btn.getAttribute('data-copied-label') || 'Copied';
        btn.classList.add('is-copied');
        animateSwap(btn, 'fade');
        showNotice('Copied command to clipboard', 'success', 2000);
      } catch {
        btn.textContent = 'Copy manually';
        showNotice('Clipboard unavailable — please copy manually', 'warning', 2400);
      }
      window.setTimeout(() => {
        btn.textContent = orig;
        btn.classList.remove('is-copied');
      }, 1800);
    });
  });
}

function initCore(): void {
  const initial = detectDefaultQuality();
  document.documentElement.setAttribute('data-quality', initial);
  const footerGroup = document.getElementById('sdFooterMotionGroup');
  if (footerGroup) {
    footerMotionSlider = attachSlidingIndicator(footerGroup, {
      itemSelector: '[data-set-quality]',
      indicatorSelector: '.sd-sel-thumb',
      axis: 'both',
    });
  }
  syncQualityControls(initial);
  footerMotionSlider?.sync(false);

  document.querySelectorAll<HTMLButtonElement>('[data-cycle-quality]').forEach((btn) => {
    btn.addEventListener('click', () => cycleQualityTier());
  });
  document.querySelectorAll<HTMLButtonElement>('[data-set-quality]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-set-quality') as QualityTier;
      if (target) setQualityTier(target, true);
    });
  });

  if (window.matchMedia) {
    window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', (ev) => {
      if (ev.matches) setQualityTier('lightweight', false);
    });
  }

  initScrollConduit();
  initNavIndicator();
  initMobileDrawer();
  initGlobalMotion();
  bindDialogs();
  bindCopyButtons();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initCore);
} else {
  initCore();
}
