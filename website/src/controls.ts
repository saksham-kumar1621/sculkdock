import gsap from 'gsap';
import { getQualityTier, prefersReducedMotion } from './core';

export interface IndicatorOptions {
  /** Selector for interactive buttons inside the container */
  itemSelector: string;
  /** Selector or class for the sliding indicator element */
  indicatorSelector?: string;
  /** Orientation of travel */
  axis?: 'horizontal' | 'both' | 'vertical';
  /** Measure text span width instead of full button box width */
  measureLabel?: boolean;
  /** Optional class marking active item */
  activeClass?: string;
}

function isReduced(): boolean {
  return prefersReducedMotion() || getQualityTier() === 'lightweight';
}

function resolveMeasureTarget(el: HTMLElement, measureLabel: boolean): HTMLElement {
  if (!measureLabel) return el;
  return (
    el.querySelector<HTMLElement>('[data-tab-label], .sd-tab-label, span:not(.sd-tab-icon)') ||
    el
  );
}

/**
 * Shared sliding indicator controller for UnderlineTabs and SelectionGroups.
 * Uses GSAP for unified physics (280–350ms ease) with ResizeObserver,
 * document.fonts.ready, and automatic fallback for prefers-reduced-motion.
 */
export function attachSlidingIndicator(
  container: HTMLElement | null,
  options: IndicatorOptions
): { sync: (animate?: boolean) => void; moveTo: (el: HTMLElement | null, animate?: boolean) => void } {
  const noop = { sync: () => undefined, moveTo: () => undefined };
  if (!container) return noop;

  const {
    itemSelector,
    indicatorSelector = '.sd-underline-indicator, .sd-sel-thumb',
    axis = 'both',
    measureLabel = false,
    activeClass = 'is-active',
  } = options;

  let indicator = container.querySelector<HTMLElement>(indicatorSelector);
  if (!indicator) {
    indicator = document.createElement('span');
    indicator.className = 'sd-underline-indicator';
    indicator.setAttribute('aria-hidden', 'true');
    container.prepend(indicator);
  }

  let currentTarget: HTMLElement | null = null;

  const getActive = (): HTMLElement | null =>
    container.querySelector<HTMLElement>(
      `${itemSelector}.${activeClass}, ${itemSelector}[aria-selected="true"], ${itemSelector}[aria-pressed="true"], ${itemSelector}[aria-current="page"]`
    );

  const moveTo = (btn: HTMLElement | null, animate = true) => {
    currentTarget = btn;
    if (!btn || container.offsetWidth === 0) {
      gsap.set(indicator, { opacity: 0 });
      return;
    }

    const cRect = container.getBoundingClientRect();
    const targetRect = resolveMeasureTarget(btn, measureLabel).getBoundingClientRect();
    const btnRect = btn.getBoundingClientRect();

    const scrollLeft = container.scrollLeft || 0;
    const x = Math.round(targetRect.left - cRect.left + scrollLeft);
    const width = Math.max(12, Math.round(targetRect.width));

    const props: gsap.TweenVars = { opacity: 1 };
    const isUnderline = indicator.classList.contains('sd-underline-indicator');

    if (isUnderline) {
      props.x = x;
      props.width = width;
      props.y = Math.round(btnRect.bottom - cRect.top - 2);
    } else if (axis === 'vertical') {
      props.y = Math.round(btnRect.top - cRect.top);
      props.height = Math.max(16, Math.round(btnRect.height));
    } else {
      props.x = Math.round(btnRect.left - cRect.left + scrollLeft);
      props.y = Math.round(btnRect.top - cRect.top);
      props.width = Math.round(btnRect.width);
      props.height = Math.round(btnRect.height);
    }

    gsap.killTweensOf(indicator);
    if (!animate || isReduced()) {
      gsap.set(indicator, props);
    } else {
      gsap.to(indicator, {
        ...props,
        duration: 0.31,
        ease: 'power3.out',
        overwrite: 'auto',
      });
    }
  };

  const sync = (animate = false) => moveTo(getActive(), animate);

  sync(false);
  document.fonts?.ready.then(() => sync(false));

  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => sync(false));
    ro.observe(container);
  }
  window.addEventListener('resize', () => sync(false), { passive: true });
  container.addEventListener('scroll', () => {
    if (currentTarget) moveTo(currentTarget, false);
  }, { passive: true });

  return { sync, moveTo };
}

/**
 * Keyboard roving support (ArrowLeft/Right/Home/End) for horizontal UnderlineTabs and SelectionGroups.
 */
export function bindRovingTabs(
  container: HTMLElement | null,
  itemSelector: string,
  onSelect: (btn: HTMLElement) => void
): void {
  if (!container) return;
  container.addEventListener('keydown', (ev) => {
    const items = Array.from(container.querySelectorAll<HTMLElement>(itemSelector)).filter(
      (el) => !el.hasAttribute('disabled') && !el.hidden
    );
    if (items.length < 2) return;
    const current = document.activeElement as HTMLElement | null;
    const curIdx = current ? items.indexOf(current) : -1;
    if (curIdx < 0) return;

    let nextIdx = curIdx;
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') nextIdx = (curIdx + 1) % items.length;
    else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') nextIdx = (curIdx - 1 + items.length) % items.length;
    else if (ev.key === 'Home') nextIdx = 0;
    else if (ev.key === 'End') nextIdx = items.length - 1;
    else return;

    ev.preventDefault();
    const target = items[nextIdx];
    target.focus();
    target.scrollIntoView({ behavior: isReduced() ? 'auto' : 'smooth', block: 'nearest', inline: 'nearest' });
    onSelect(target);
  });
}
