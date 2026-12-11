import './styles/main.css';

export type QualityTier = 'high' | 'balanced' | 'lightweight';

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

  if (!supportsWebGL() || mem <= 2 || cores <= 2) return 'lightweight';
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
}

function initScrollConduit(): void {
  const fill = document.getElementById('sdScrollFill');
  if (!fill) return;
  let rafPending = false;
  const update = () => {
    rafPending = false;
    const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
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
  update();
}

function initMobileDrawer(): void {
  const btn = document.getElementById('sdMobileBtn');
  const drawer = document.getElementById('sdMobileDrawer');
  if (!btn || !drawer) return;

  const setOpen = (open: boolean) => {
    drawer.hidden = !open;
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  };

  btn.addEventListener('click', () => {
    setOpen(drawer.hidden);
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

function initRevealChoreography(): void {
  const targets = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
  if (!targets.length) return;

  const tier = getQualityTier();
  if (tier === 'lightweight' || !('IntersectionObserver' in window)) {
    targets.forEach((el) => el.classList.add('is-revealed'));
    return;
  }

  document.documentElement.classList.add('js-motion');

  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target as HTMLElement;
        const delay = Number(el.getAttribute('data-delay') || '0');
        if (delay > 0) el.style.transitionDelay = `${Math.min(delay, 260)}ms`;
        el.classList.add('is-revealed');
        io.unobserve(el);
      });
    },
    { threshold: 0.08, rootMargin: '0px 0px -30px 0px' }
  );

  targets.forEach((el) => {
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.95) {
      el.classList.add('is-revealed');
    } else {
      io.observe(el);
    }
  });

  // Safety fallback so scrolled fast sections never remain invisible
  window.setTimeout(() => {
    targets.forEach((el) => el.classList.add('is-revealed'));
  }, 4500);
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
      } catch {
        btn.textContent = 'Copy manually';
      }
      window.setTimeout(() => {
        btn.textContent = orig;
      }, 1800);
    });
  });
}

function initCore(): void {
  const initial = detectDefaultQuality();
  document.documentElement.setAttribute('data-quality', initial);
  syncQualityControls(initial);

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
  initMobileDrawer();
  initRevealChoreography();
  bindCopyButtons();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initCore);
} else {
  initCore();
}
