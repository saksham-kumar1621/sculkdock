import { getQualityTier, onQualityChange, type QualityTier } from './core';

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
  const tier = getQualityTier();
  if (tier === 'lightweight') return;

  document.querySelectorAll<HTMLElement>('.sd-display').forEach((heading) => {
    if (heading.dataset.motionPrepared === '1') return;
    heading.dataset.motionPrepared = '1';

    // Preserve semantic accessibility while wrapping visual text nodes per word
    const fullText = (heading.textContent || '').replace(/\s+/g, ' ').trim();
    if (!fullText) return;
    heading.setAttribute('aria-label', fullText);

    let wordIndex = 0;
    const walkAndWrap = (node: Node): void => {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent || '';
        const parts = text.split(/(\s+)/);
        const frag = document.createDocumentFragment();
        parts.forEach((part) => {
          if (!part) return;
          if (/^\s+$/.test(part)) {
            frag.appendChild(document.createTextNode(part));
          } else {
            const mask = document.createElement('span');
            mask.className = 'sd-word-mask';
            mask.setAttribute('aria-hidden', 'true');
            const inner = document.createElement('span');
            inner.className = 'sd-word';
            inner.style.setProperty('--word-delay', `${Math.min(wordIndex * 24, 150)}ms`);
            inner.textContent = part;
            wordIndex++;
            mask.appendChild(inner);
            frag.appendChild(mask);
          }
        });
        node.parentNode?.replaceChild(frag, node);
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node as HTMLElement;
        if (el.tagName !== 'BR') {
          Array.from(el.childNodes).forEach(walkAndWrap);
        }
      }
    };

    Array.from(heading.childNodes).forEach(walkAndWrap);
  });
}

function scrambleTagText(el: HTMLElement): void {
  if (getQualityTier() !== 'high') return;
  const label = el.querySelector<HTMLElement>('span:last-child') || el;
  const target = (label.textContent || '').trim();
  if (!target || label.dataset.scrambled === '1') return;
  label.dataset.scrambled = '1';

  let frame = 0;
  const totalFrames = 14;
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
      window.setTimeout(() => requestAnimationFrame(step), 26);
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

  // Stagger sibling panels, slots, and table rows automatically
  document.querySelectorAll<HTMLElement>('.sd-grid-3, .sd-grid-2, .sd-stat-grid').forEach((grid) => {
    Array.from(grid.children).forEach((child, i) => {
      const el = child as HTMLElement;
      if (el.matches('.mc-panel, .mc-slot, article, .sd-app-frame') && !el.hasAttribute('data-anim')) {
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
    { threshold: 0.08, rootMargin: '0px 0px -24px 0px' }
  );

  const aboveFold: HTMLElement[] = [];
  animatedEls.forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.top < window.innerHeight * 0.94) {
      aboveFold.push(el);
    } else {
      io.observe(el);
    }
  });

  if (aboveFold.length) {
    aboveFold.forEach((el) => {
      el.classList.add('is-revealed');
      if (el.getAttribute('data-anim') === 'tag') scrambleTagText(el);
    });
  }

  // Guarantee no element remains hidden even under fast programmatic jumps
  window.setTimeout(() => {
    animatedEls.forEach((el) => el.classList.add('is-revealed'));
  }, 4200);
}

function initHeroTiltParallax(): void {
  const stage = document.getElementById('sdHeroStage');
  const win = stage?.querySelector<HTMLElement>('.sd-hero-window');
  if (!stage || !win) return;

  let curRx = 1.5;
  let curRy = -2.5;
  let tgtRx = 1.5;
  let tgtRy = -2.5;
  let raf = 0;

  const tick = () => {
    raf = 0;
    if (getQualityTier() === 'lightweight') {
      win.style.transform = '';
      return;
    }
    curRx += (tgtRx - curRx) * 0.12;
    curRy += (tgtRy - curRy) * 0.12;
    win.style.transform = `scale(0.985) rotateX(${curRx.toFixed(2)}deg) rotateY(${curRy.toFixed(2)}deg)`;
    if (Math.abs(tgtRx - curRx) > 0.03 || Math.abs(tgtRy - curRy) > 0.03) {
      raf = requestAnimationFrame(tick);
    }
  };

  stage.addEventListener(
    'pointermove',
    (ev) => {
      if (getQualityTier() !== 'high') return;
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = (ev.clientX - rect.left) / rect.width - 0.5;
      const ny = (ev.clientY - rect.top) / rect.height - 0.5;
      tgtRy = nx * 6.5;
      tgtRx = -ny * 5.0;
      if (!raf) raf = requestAnimationFrame(tick);
    },
    { passive: true }
  );

  stage.addEventListener('pointerleave', () => {
    tgtRx = 1.5;
    tgtRy = -2.5;
    if (!raf && getQualityTier() === 'high') raf = requestAnimationFrame(tick);
  });
}

function initAmbientScrollParallax(): void {
  const grid = document.querySelector<HTMLElement>('.sd-ambient-grid');
  if (!grid) return;

  let pending = false;
  const update = () => {
    pending = false;
    if (getQualityTier() === 'lightweight') {
      grid.style.transform = '';
      return;
    }
    const y = (window.scrollY || 0) * -0.04;
    grid.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
  };

  window.addEventListener(
    'scroll',
    () => {
      if (!pending && getQualityTier() !== 'lightweight') {
        pending = true;
        requestAnimationFrame(update);
      }
    },
    { passive: true }
  );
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

export function initGlobalMotion(): void {
  splitHeroWords();
  initElementRevealSystem();
  initHeroTiltParallax();
  initAmbientScrollParallax();
  initAccordionMotion();

  onQualityChange((tier) => {
    if (tier === 'lightweight') {
      document.querySelectorAll<HTMLElement>('[data-reveal], [data-anim], .sd-display').forEach((el) => {
        el.classList.add('is-revealed');
      });
      const win = document.querySelector<HTMLElement>('.sd-hero-window');
      if (win) win.style.transform = '';
    }
  });
}
