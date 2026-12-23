import { getQualityTier, onQualityChange } from './core';

type ScrollStagesMod = typeof import('./scrollStages');
let scrollModPromise: Promise<ScrollStagesMod> | null = null;
function loadScrollStages(): Promise<ScrollStagesMod> {
  if (!scrollModPromise) scrollModPromise = import('./scrollStages');
  return scrollModPromise;
}

/**
 * Centralized Global Motion Engine for SculkDock Website
 * ---------------------------------------------------------------------------
 * Orchestrates compositor-safe animations across every route, respecting
 * QualityTier ('high' | 'balanced' | 'lightweight') and prefers-reduced-motion:
 *  - Expressive typography entrances (hero word-mask rise + H2 horizontal wipe)
 *  - Micro-scramble pixel tags on scene reveal
 *  - Staggered container, card, slot, table-row, and badge choreography
 *  - Interruptible WAAPI panel/tab swap animations (no double transforms)
 *  - Tactile FAQ accordion & icon hover transitions
 *  - Pointer-tracked 3D Hero Desktop Window tilt (High tier only)
 *  - Scroll-linked passive background parallax + SVG conduit drawing
 */

const SCRAMBLE_GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#@%';

function splitHeroWords(): void {
  // Hero headlines render immediately at full contrast & height to maintain zero CLS and fast LCP.
}

function scrambleTagText(el: HTMLElement): void {
  if (getQualityTier() !== 'high') return;
  const label = el.querySelector<HTMLElement>('span:last-child') || el;
  const target = (label.textContent || '').trim();
  if (!target || label.dataset.scrambled === '1') return;
  label.dataset.scrambled = '1';

  let frame = 0;
  const totalFrames = 8;
  const step = () => {
    if (getQualityTier() === 'lightweight') {
      label.textContent = target;
      return;
    }
    const progress = frame / totalFrames;
    const revealedChars = Math.floor(progress * target.length);
    let out = '';
    for (let i = 0; i < target.length; i++) {
      const ch = target[i];
      if (i < revealedChars || ch === ' ' || ch === '·') {
        out += ch;
      } else {
        out += SCRAMBLE_GLYPHS[(i * 7 + frame * 3) % SCRAMBLE_GLYPHS.length];
      }
    }
    label.textContent = out;
    frame++;
    if (frame <= totalFrames) {
      window.setTimeout(() => requestAnimationFrame(step), 18);
    } else {
      label.textContent = target;
    }
  };
  requestAnimationFrame(step);
}

/** Smooth WAAPI entrance on dynamically swapped content containers */
export function animateSwap(el: HTMLElement | null, direction: 'y' | 'x' | 'fade' = 'y'): void {
  if (!el || getQualityTier() === 'lightweight' || !el.animate) return;
  el.getAnimations().forEach((a) => a.cancel());

  const fromTransform =
    direction === 'x'
      ? 'translate3d(-12px, 0, 0)'
      : direction === 'y'
      ? 'translate3d(0, 10px, 0)'
      : 'scale(0.985)';

  el.animate(
    [
      { opacity: 0.25, transform: fromTransform },
      { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
    ],
    {
      duration: 280,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      fill: 'both',
    }
  );
}

/** Stagger list items or grid children cleanly via WAAPI */
export function staggerChildren(container: HTMLElement | null, selector: string, stepMs = 42): void {
  if (!container || getQualityTier() === 'lightweight') return;
  const items = Array.from(container.querySelectorAll<HTMLElement>(selector));
  items.forEach((item, idx) => {
    if (!item.animate) return;
    item.getAnimations().forEach((a) => a.cancel());
    item.animate(
      [
        { opacity: 0, transform: 'translate3d(0, 10px, 0)' },
        { opacity: 1, transform: 'translate3d(0, 0, 0)' },
      ],
      {
        duration: 320,
        delay: Math.min(idx * stepMs, 260),
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'backwards',
      }
    );
  });
}

function initElementRevealSystem(): void {
  const tier = getQualityTier();

  // Auto-mark sub-elements inside scenes cleanly without double-animating parents
  document.querySelectorAll<HTMLElement>('.sd-h2, .sd-lead, .sd-scene-tag').forEach((el) => {
    if (!el.hasAttribute('data-anim')) {
      if (el.classList.contains('sd-h2')) el.setAttribute('data-anim', 'wipe');
      else if (el.classList.contains('sd-scene-tag')) el.setAttribute('data-anim', 'tag');
      else el.setAttribute('data-anim', 'rise');
    }
  });

  // Stagger sibling panels, slots, and table rows automatically when not GSAP-owned
  document.querySelectorAll<HTMLElement>('.sd-grid-3, .sd-grid-2, .sd-stat-grid').forEach((grid) => {
    Array.from(grid.children).forEach((child, i) => {
      const el = child as HTMLElement;
      const isGsapOwned =
        el.hasAttribute('data-plane') ||
        el.hasAttribute('data-parallax') ||
        el.classList.contains('sd-closing-monolith') ||
        Boolean(el.closest('#sdShowcaseSection'));
      if (!isGsapOwned && el.matches('.mc-panel, .mc-slot, article, .sd-app-frame') && !el.hasAttribute('data-anim')) {
        el.setAttribute('data-anim', 'block');
        el.style.setProperty('--stagger-delay', `${Math.min(i * 40, 140)}ms`);
      }
    });
  });

  document.querySelectorAll<HTMLElement>('.sd-table tbody tr').forEach((row, i) => {
    row.setAttribute('data-anim', 'row');
    row.style.setProperty('--stagger-delay', `${Math.min(i * 35, 140)}ms`);
  });

  const animatedEls = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal], [data-anim], .sd-display'));
  if (!animatedEls.length) return;

  if (tier === 'lightweight' || !('IntersectionObserver' in window)) {
    animatedEls.forEach((el) => el.classList.add('is-revealed'));
    return;
  }

  document.documentElement.classList.add('js-motion');

  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target as HTMLElement;
        el.classList.add('is-revealed');
        if (el.getAttribute('data-anim') === 'tag') {
          scrambleTagText(el);
        }
        io.unobserve(el);
      });
    },
    { threshold: 0.12, rootMargin: '0px 0px -8% 0px' }
  );

  animatedEls.forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.top < window.innerHeight * 0.9) {
      el.classList.add('is-revealed');
      if (el.getAttribute('data-anim') === 'tag') scrambleTagText(el);
    } else {
      io.observe(el);
    }
  });
}

function initAccordionMotion(): void {
  document.querySelectorAll<HTMLDetailsElement>('.sd-faq-item').forEach((details) => {
    const body = details.querySelector<HTMLElement>('p');
    details.addEventListener('toggle', () => {
      if (details.open && body && getQualityTier() !== 'lightweight') {
        animateSwap(body, 'y');
      }
    });
  });
}

function initMagneticButtons(): void {
  if (!window.matchMedia('(pointer: fine)').matches) return;
  document.querySelectorAll<HTMLElement>('.sd-btn--primary').forEach((btn) => {
    let rect: DOMRect | null = null;
    btn.addEventListener('pointerenter', () => {
      if (getQualityTier() === 'lightweight') return;
      rect = btn.getBoundingClientRect();
    });
    btn.addEventListener('pointermove', (ev) => {
      if (getQualityTier() === 'lightweight' || !rect || !rect.width) return;
      const dx = (ev.clientX - (rect.left + rect.width * 0.5)) * 0.14;
      const dy = (ev.clientY - (rect.top + rect.height * 0.5)) * 0.2;
      btn.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
    });
    btn.addEventListener('pointerleave', () => {
      rect = null;
      btn.style.transform = '';
    });
  });
}

export function initGlobalMotion(): void {
  splitHeroWords();
  initElementRevealSystem();
  initAccordionMotion();
  initMagneticButtons();

  // Boot GSAP ScrollTrigger engine once the user starts scrolling or after first paint settles,
  // keeping TBT and main-thread boot work minimal across documentation/utility routes.
  let scrollBooted = false;
  const bootScrollOnce = () => {
    if (scrollBooted || getQualityTier() === 'lightweight') return;
    scrollBooted = true;
    window.removeEventListener('scroll', bootScrollOnce);
    window.removeEventListener('wheel', bootScrollOnce);
    window.removeEventListener('touchstart', bootScrollOnce);
    void loadScrollStages().then((m) => m.initScrollTriggerSystem());
  };

  window.addEventListener('scroll', bootScrollOnce, { passive: true, once: true });
  window.addEventListener('wheel', bootScrollOnce, { passive: true, once: true });
  window.addEventListener('touchstart', bootScrollOnce, { passive: true, once: true });

  onQualityChange((tier) => {
    if (tier === 'lightweight') {
      document.querySelectorAll<HTMLElement>('[data-reveal], [data-anim], .sd-display').forEach((el) => {
        el.classList.add('is-revealed');
      });
    }
    if (scrollBooted) {
      void loadScrollStages().then((m) => m.refreshScrollTriggerSystem());
    }
  });
}
