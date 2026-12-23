import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { getQualityTier } from './core';

gsap.registerPlugin(ScrollTrigger);

let activeMm: gsap.MatchMedia | null = null;
let pointerCleanup: (() => void) | null = null;
let anchorCleanup: (() => void) | null = null;

function killScrollEngine(): void {
  if (anchorCleanup) {
    anchorCleanup();
    anchorCleanup = null;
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
  const onAnchorClick = (ev: Event) => {
    const link = (ev.target as HTMLElement | null)?.closest<HTMLAnchorElement>('a[href^="#"]');
    if (!link) return;
    const hash = link.getAttribute('href');
    if (!hash || hash === '#') return;
    const target = document.querySelector<HTMLElement>(hash);
    if (!target) return;
    ev.preventDefault();
    const top = Math.max(0, target.getBoundingClientRect().top + window.scrollY - 84);
    window.scrollTo({ top, behavior: 'smooth' });
  };

  document.addEventListener('click', onAnchorClick);
  anchorCleanup = () => document.removeEventListener('click', onAnchorClick);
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

  try {
    activeMm = gsap.matchMedia();

    activeMm.add(
      {
        isDesktop: '(min-width: 1024px)',
        isMobile: '(max-width: 1023px)',
        reduceMotion: '(prefers-reduced-motion: reduce)',
      },
      (context) => {
        const { isDesktop, reduceMotion } = context.conditions as {
          isDesktop: boolean;
          isMobile: boolean;
          reduceMotion: boolean;
        };

        if (reduceMotion) return;

        setupSmoothScroll();

        // Background Grid Parallax
        const grid = document.querySelector<HTMLElement>('.sd-ambient-grid');
        if (grid) {
          gsap.to(grid, {
            y: -120,
            ease: 'none',
            scrollTrigger: {
              trigger: document.body,
              start: 'top top',
              end: 'bottom bottom',
              scrub: 0.4,
            },
          });
        }

        // Section 1 -> Hero Emerging Window Perspective Transition
        const heroFrame = document.getElementById('sdHeroEmergeFrame');
        const heroHorizon = document.querySelector<HTMLElement>('.sd-hero-voxel-horizon');
        if (heroFrame) {
          gsap.fromTo(
            heroFrame,
            { rotationX: isDesktop ? 6 : 2, scale: 0.96, y: 0 },
            {
              rotationX: 0,
              scale: 1,
              y: isDesktop ? -20 : -8,
              ease: 'none',
              scrollTrigger: {
                trigger: '#sdHeroSection',
                start: 'top top',
                end: 'bottom 25%',
                scrub: 0.45,
              },
            }
          );
        }
        if (heroHorizon) {
          gsap.to(heroHorizon, {
            y: isDesktop ? 42 : 18,
            ease: 'none',
            scrollTrigger: {
              trigger: '#sdHeroSection',
              start: 'top top',
              end: 'bottom top',
              scrub: 0.45,
            },
          });
        }

        // Section 2 -> Front-Facing Product Showcase Transition
        const showcaseStageFrame = document.getElementById('sdShowcaseStageFrame');
        if (showcaseStageFrame) {
          gsap.fromTo(
            showcaseStageFrame,
            { y: isDesktop ? 36 : 18, scale: 0.95, rotationX: isDesktop ? 4 : 0 },
            {
              y: 0,
              scale: 1,
              rotationX: 0,
              ease: 'none',
              scrollTrigger: {
                trigger: '#sdShowcaseSection',
                start: 'top 92%',
                end: 'center 55%',
                scrub: 0.45,
              },
            }
          );
        }

        // Section 3 -> Mod Dependency Graph Nodes
        const depSection = document.getElementById('sdDepSection');
        if (depSection) {
          const depNodes = depSection.querySelectorAll('.sd-graph-node-box');
          gsap.from(depNodes, {
            x: isDesktop ? 20 : 8,
            stagger: 0.08,
            ease: 'power3.out',
            duration: 0.55,
            clearProps: 'transform',
            scrollTrigger: {
              trigger: depSection,
              start: 'top 85%',
              toggleActions: 'play none none none',
            },
          });
        }

        // Section 4 -> Crash Doctor Diagnostic Scan Progress
        const crashSection = document.getElementById('sdCrashSection');
        const crashXpBar = document.getElementById('sdCrashXpFill');
        if (crashSection && crashXpBar) {
          gsap.fromTo(
            crashXpBar,
            { scaleX: 0.16 },
            {
              scaleX: 1,
              ease: 'none',
              scrollTrigger: {
                trigger: crashSection,
                start: 'top 78%',
                end: 'center 42%',
                scrub: 0.45,
              },
            }
          );
        }

        // Section 6 -> Co-Op Relay Conduit Scrub
        const coopSection = document.getElementById('sdCoopSection');
        const coopBridge = document.getElementById('sdCoopBridgeLine');
        if (coopSection && coopBridge) {
          gsap.fromTo(
            coopBridge,
            { scaleX: 0.2 },
            {
              scaleX: 1,
              ease: 'none',
              scrollTrigger: {
                trigger: coopSection,
                start: 'top 80%',
                end: 'center 48%',
                scrub: 0.4,
              },
            }
          );
        }

        // Section 8 -> Closing Horizon Elevation
        const closingCard = document.querySelector<HTMLElement>('.sd-closing-monolith');
        if (closingCard) {
          gsap.fromTo(
            closingCard,
            { y: 28, scale: 0.96 },
            {
              y: 0,
              scale: 1,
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

        // Ambient Parallax Artworks across sections
        document.querySelectorAll<HTMLElement>('[data-parallax-art]').forEach((art) => {
          gsap.fromTo(
            art,
            { y: isDesktop ? 24 : 10 },
            {
              y: isDesktop ? -20 : -8,
              ease: 'none',
              scrollTrigger: {
                trigger: art,
                start: 'top 95%',
                end: 'bottom 15%',
                scrub: 0.45,
              },
            }
          );
        });

        // General Elevated Panels across non-static sections (only when scrolled below fold)
        document.querySelectorAll<HTMLElement>('.sd-scene').forEach((sec) => {
          if (sec.classList.contains('sd-scene--hero')) return;
          const panels = Array.from(sec.querySelectorAll<HTMLElement>('[data-plane="4"]')).filter(
            (p) => !p.closest('#sdShowcaseSection') && !p.hasAttribute('data-parallax')
          );
          if (!panels.length) return;
          gsap.from(panels, {
            y: isDesktop ? 22 : 12,
            stagger: 0.07,
            duration: 0.55,
            ease: 'power3.out',
            clearProps: 'transform',
            scrollTrigger: {
              trigger: sec,
              start: 'top 88%',
              toggleActions: 'play none none none',
            },
          });
        });

        let refreshed = false;
        document.fonts?.ready.then(() => {
          if (!refreshed) {
            refreshed = true;
            ScrollTrigger.refresh();
          }
        });
      }
    );
  } catch {
    killScrollEngine();
  }
}

export function refreshScrollTriggerSystem(): void {
  initScrollTriggerSystem();
  ScrollTrigger.refresh();
}
