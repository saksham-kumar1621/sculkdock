import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { getQualityTier } from './core';

gsap.registerPlugin(ScrollTrigger);

let activeMm: gsap.MatchMedia | null = null;
let pointerCleanup: (() => void) | null = null;
let activeLenis: Lenis | null = null;
let lenisTicker: ((time: number) => void) | null = null;
let anchorCleanup: (() => void) | null = null;

function killScrollEngine(): void {
  if (anchorCleanup) {
    anchorCleanup();
    anchorCleanup = null;
  }
  if (lenisTicker) {
    gsap.ticker.remove(lenisTicker);
    lenisTicker = null;
  }
  if (activeLenis) {
    activeLenis.destroy();
    activeLenis = null;
    document.documentElement.classList.remove('lenis', 'lenis-smooth');
  }
  if (activeMm) {
    activeMm.revert();
    activeMm = null;
  }
  if (pointerCleanup) {
    pointerCleanup();
    pointerCleanup = null;
  }
  ScrollTrigger.getAll().forEach((st) => st.kill());
}

function setupSmoothScroll(): void {
  activeLenis = new Lenis({
    duration: 1.05,
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    smoothWheel: true,
    wheelMultiplier: 0.92,
    touchMultiplier: 1.4,
    autoRaf: false,
  });

  document.documentElement.classList.add('lenis', 'lenis-smooth');
  activeLenis.on('scroll', ScrollTrigger.update);

  lenisTicker = (time: number) => {
    activeLenis?.raf(time * 1000);
  };
  gsap.ticker.add(lenisTicker);
  gsap.ticker.lagSmoothing(0);

  const onAnchorClick = (ev: Event) => {
    const link = (ev.target as HTMLElement | null)?.closest<HTMLAnchorElement>('a[href^="#"]');
    if (!link || !activeLenis) return;
    const hash = link.getAttribute('href');
    if (!hash || hash === '#') return;
    const target = document.querySelector<HTMLElement>(hash);
    if (!target) return;
    ev.preventDefault();
    activeLenis.scrollTo(target, { offset: -74 });
  };

  document.addEventListener('click', onAnchorClick);
  anchorCleanup = () => document.removeEventListener('click', onAnchorClick);
}

/**
 * Spatial pointer-depth rig scoped cleanly to #sdHeroStage on fine pointers.
 * Moves foreground Z-chips and middle desktop window at different parallax ratios
 * while batching pointer coordinates on a single GSAP quickTo channel.
 */
function setupHeroPointerDepth(): (() => void) | null {
  const stage = document.getElementById('sdHeroStage');
  if (!stage) return null;
  if (window.matchMedia && !window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    return null;
  }

  // Rotate stage wrapper while ScrollTrigger scrubs window y/scale and chip y/z independently
  const rxTo = gsap.quickTo(stage, 'rotationX', { duration: 0.35, ease: 'power2.out' });
  const ryTo = gsap.quickTo(stage, 'rotationY', { duration: 0.35, ease: 'power2.out' });
  const chips = Array.from(stage.querySelectorAll<HTMLElement>('.sd-float-chip'));
  const chipMovers = chips.map((chip) => ({
    xTo: gsap.quickTo(chip, 'x', { duration: 0.4, ease: 'power2.out' }),
    depth: Number(chip.getAttribute('data-depth') || '1'),
  }));

  const onMove = (ev: PointerEvent) => {
    const r = stage.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const nx = (ev.clientX - r.left) / r.width - 0.5;
    const ny = (ev.clientY - r.top) / r.height - 0.5;
    rxTo(-ny * 5.5);
    ryTo(nx * 6.5);
    chipMovers.forEach(({ xTo, depth }) => {
      xTo(nx * 16 * depth);
    });
  };

  const onLeave = () => {
    rxTo(1.5);
    ryTo(-3);
    chipMovers.forEach(({ xTo }) => {
      xTo(0);
    });
  };

  stage.addEventListener('pointermove', onMove, { passive: true });
  stage.addEventListener('pointerleave', onLeave);

  return () => {
    stage.removeEventListener('pointermove', onMove);
    stage.removeEventListener('pointerleave', onLeave);
    gsap.set(stage, { clearProps: 'rotationX,rotationY' });
    chips.forEach((c) => gsap.set(c, { clearProps: 'x' }));
  };
}

export function initScrollTriggerSystem(): void {
  killScrollEngine();

  const tier = getQualityTier();
  if (tier === 'lightweight') {
    document.querySelectorAll<HTMLElement>('[data-reveal],[data-anim],.sd-display').forEach((el) => {
      el.classList.add('is-revealed');
    });
    return;
  }

  activeMm = gsap.matchMedia();

  activeMm.add(
    {
      isDesktop: '(min-width: 1024px)',
      canPin: '(min-width: 1024px) and (min-height: 620px)',
      isMobile: '(max-width: 1023px)',
      reduceMotion: '(prefers-reduced-motion: reduce)',
    },
    (context) => {
      const { isDesktop, canPin, reduceMotion } = context.conditions as {
        isDesktop: boolean;
        canPin: boolean;
        isMobile: boolean;
        reduceMotion: boolean;
      };

      if (reduceMotion) return;

      const isHigh = getQualityTier() === 'high';
      setupSmoothScroll();

      // ---------------------------------------------------------------------
      // PLANE 01-05 MULTI-LAYER PARALLAX (Scroll-Scrubbed)
      // ---------------------------------------------------------------------
      const grid = document.querySelector<HTMLElement>('.sd-ambient-grid');
      if (grid) {
        gsap.to(grid, {
          y: -140,
          ease: 'none',
          scrollTrigger: {
            trigger: document.body,
            start: 'top top',
            end: 'bottom bottom',
            scrub: 0.4,
          },
        });
      }

      document.querySelectorAll<HTMLElement>('[data-parallax]').forEach((el) => {
        const speed = Number(el.getAttribute('data-parallax') || '0.15');
        const dist = isDesktop ? speed * 90 : speed * 36;
        gsap.fromTo(
          el,
          { y: dist * -0.5 },
          {
            y: dist * 0.5,
            ease: 'none',
            scrollTrigger: {
              trigger: el.closest('section') || el,
              start: 'top bottom',
              end: 'bottom top',
              scrub: 0.5,
            },
          }
        );
      });

      // ---------------------------------------------------------------------
      // HERO SPATIAL SCROLL SEPARATION (Desktop + Mobile Scaled)
      // ---------------------------------------------------------------------
      const heroStage = document.getElementById('sdHeroStage');
      const heroWin = heroStage?.querySelector<HTMLElement>('.sd-hero-window');
      const heroChips = heroStage ? Array.from(heroStage.querySelectorAll<HTMLElement>('.sd-float-chip')) : [];

      if (heroStage && heroWin) {
        if (isHigh) pointerCleanup = setupHeroPointerDepth();

        const heroScroll = gsap.timeline({
          scrollTrigger: {
            trigger: '.sd-scene--hero',
            start: 'top top',
            end: 'bottom top',
            scrub: 0.55,
          },
        });

        heroScroll.fromTo(
          heroWin,
          { y: 0, z: 20, scale: 0.985, rotationX: 1 },
          {
            y: isDesktop ? -34 : -14,
            z: 20,
            rotationX: isDesktop ? 5 : 2,
            scale: 0.96,
            ease: 'none',
          },
          0
        );

        heroChips.forEach((chip, idx) => {
          heroScroll.fromTo(
            chip,
            { y: 0, z: 48 },
            {
              y: (idx % 2 === 0 ? -52 : -28) * (isDesktop ? 1 : 0.45),
              z: 76,
              ease: 'none',
            },
            0
          );
        });
      }

      // ---------------------------------------------------------------------
      // SCENE 03 — BOUNDED PINNED COCKPIT WALKTHROUGH (Desktop + All Viewports)
      // ---------------------------------------------------------------------
      const showcaseSection = document.getElementById('sdShowcaseSection');
      const showcaseImgs = ['overview', 'discover', 'crash', 'modpacks', 'coop', 'friends', 'skins'];
      const showcasePinXp = document.getElementById('sdShowcasePinXp');
      const showcaseFrame = showcaseSection?.querySelector<HTMLElement>('.sd-app-frame');

      if (showcaseSection && showcaseFrame) {
        let lastStageIdx = -1;
        const syncShowcaseStage = (p: number) => {
          const clamped = Math.max(0.06, Math.min(1, p));
          if (showcasePinXp) {
            showcasePinXp.style.transform = `scaleX(${clamped.toFixed(3)})`;
          }
          const idx = Math.min(showcaseImgs.length - 1, Math.floor(p * showcaseImgs.length));
          if (idx !== lastStageIdx) {
            lastStageIdx = idx;
            const targetBtn = document.querySelector<HTMLButtonElement>(`#sdShowcaseTabs [data-view="${showcaseImgs[idx]}"]`);
            targetBtn?.click();
          }
        };

        // Preload cockpit views cleanly so fast scrolling never stalls on blank images
        ['discover', 'crash-doctor', 'modpacks', 'coop', 'friends-squad', 'skins'].forEach((name) => {
          const im = new Image();
          im.src = `./assets/screens/${name}.png`;
        });

        window.addEventListener(
          'sculkdock:home-ready',
          () => {
            if (lastStageIdx >= 0) {
              const btn = document.querySelector<HTMLButtonElement>(`#sdShowcaseTabs [data-view="${showcaseImgs[lastStageIdx]}"]`);
              btn?.click();
            }
          },
          { once: true }
        );

        if (canPin && isHigh) {
          const pinTl = gsap.timeline({
            scrollTrigger: {
              trigger: showcaseSection,
              start: 'top 72px',
              end: '+=1200',
              pin: true,
              pinSpacing: true,
              scrub: 0.35,
              anticipatePin: 1,
              onUpdate(self) {
                syncShowcaseStage(self.progress);
              },
            },
          });

          pinTl.fromTo(
            showcaseFrame,
            { scale: 0.965, rotationX: 3 },
            { scale: 1, rotationX: 0, ease: 'none' },
            0
          );
        } else {
          gsap.from(showcaseFrame, {
            y: 28,
            scale: 0.97,
            opacity: 0.75,
            ease: 'power2.out',
            duration: 0.55,
            scrollTrigger: {
              trigger: showcaseSection,
              start: 'top 80%',
              end: 'bottom 25%',
              scrub: false,
              toggleActions: 'play none none reverse',
              onUpdate(self) {
                syncShowcaseStage(self.progress);
              },
            },
          });
        }
      }

      // ---------------------------------------------------------------------
      // SCENE 04 — MODRINTH DEPENDENCY GRAPH SCROLL CHOREOGRAPHY
      // ---------------------------------------------------------------------
      const depSection = document.getElementById('sdDepSection');
      if (depSection) {
        const depNodes = depSection.querySelectorAll('.sd-graph-node-box');
        gsap.from(depNodes, {
          x: isDesktop ? 28 : 14,
          opacity: 0.15,
          stagger: 0.08,
          ease: 'power2.out',
          duration: 0.52,
          scrollTrigger: {
            trigger: depSection,
            start: 'top 74%',
            toggleActions: 'play none none reverse',
          },
        });
      }

      // ---------------------------------------------------------------------
      // SCENE 05 — SCRUBBED CRASH DOCTOR DIAGNOSTIC PROGRESSION
      // ---------------------------------------------------------------------
      const crashSection = document.getElementById('sdCrashSection');
      const crashXpBar = document.getElementById('sdCrashXpFill');
      if (crashSection && crashXpBar) {
        gsap.fromTo(
          crashXpBar,
          { scaleX: 0.12 },
          {
            scaleX: 1,
            ease: 'none',
            scrollTrigger: {
              trigger: crashSection,
              start: 'top 76%',
              end: 'center 40%',
              scrub: 0.45,
            },
          }
        );
      }

      // ---------------------------------------------------------------------
      // SCENE 08 — CO-OP RELAY CONDUIT SCRUB + LIVE PACKET SIGNAL
      // ---------------------------------------------------------------------
      const coopSection = document.getElementById('sdCoopSection');
      const coopBridge = document.getElementById('sdCoopBridgeLine');
      if (coopSection && coopBridge) {
        gsap.fromTo(
          coopBridge,
          { scaleX: 0.15 },
          {
            scaleX: 1,
            ease: 'none',
            scrollTrigger: {
              trigger: coopSection,
              start: 'top 76%',
              end: 'center 44%',
              scrub: 0.4,
            },
          }
        );
      }

      // ---------------------------------------------------------------------
      // SCENE 11 — CLOSING VAULT ELEVATION MONOLITH
      // ---------------------------------------------------------------------
      const closingCard = document.querySelector<HTMLElement>('.sd-closing-monolith');
      if (closingCard) {
        gsap.fromTo(
          closingCard,
          { y: 36, scale: 0.96, rotationX: 4 },
          {
            y: 0,
            scale: 1,
            rotationX: 0,
            ease: 'none',
            scrollTrigger: {
              trigger: closingCard,
              start: 'top 92%',
              end: 'center 62%',
              scrub: 0.45,
            },
          }
        );
      }

      // ---------------------------------------------------------------------
      // GLOBAL SECTION BOUNDARY DIVIDERS & SUBPAGE ELEVATED PANELS
      // ---------------------------------------------------------------------
      document.querySelectorAll<HTMLElement>('.sd-scene').forEach((sec) => {
        const panels = Array.from(sec.querySelectorAll<HTMLElement>('[data-plane="4"]')).filter(
          (p) => !p.closest('#sdShowcaseSection') && !p.classList.contains('sd-closing-monolith') && !p.classList.contains('sd-hero-window') && !p.hasAttribute('data-parallax')
        );
        if (!panels.length) return;
        const isHeroScene = sec.classList.contains('sd-scene--hero');
        if (isHeroScene) {
          gsap.from(panels, {
            y: isDesktop ? 16 : 10,
            opacity: 0.8,
            stagger: 0.06,
            duration: 0.45,
            ease: 'power2.out',
            clearProps: 'y,opacity',
          });
        } else {
          gsap.from(panels, {
            y: isDesktop ? 32 : 16,
            opacity: 0.08,
            rotationX: isDesktop ? 3 : 0,
            stagger: 0.08,
            duration: 0.56,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: sec,
              start: 'top 76%',
              toggleActions: 'play none none reverse',
            },
          });
        }
      });
    }
  );
}

export function refreshScrollTriggerSystem(): void {
  initScrollTriggerSystem();
  ScrollTrigger.refresh();
}
