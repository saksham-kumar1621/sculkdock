/**
* SculkDock Multi-Page Website Runtime:
* - Persistent Dark Deepslate / Classic Stone theme switcher
* - Top XP scroll progress bar
* - GPU IntersectionObserver scroll reveal + stagger + count-up counters
* - Interactive spotlight hover tilt
* - Subtle ambient Sculk spore particles canvas
* - Shared Mobile Navigation Drawer toggle
*/
(function initSculkDockSite() {
  const prefersReduced =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 1. Theme Persistence & Toggle
  function syncThemeBtn(theme) {
    const label = document.getElementById('landingThemeLabel');
    const swatch = document.getElementById('landingThemeSwatch');
    if (label) label.textContent = theme === 'classic' ? 'Classic GUI' : 'Dark GUI';
    if (swatch) {
      swatch.className =
        theme === 'classic'
          ? 'w-2.5 h-2.5 bg-[#c6c6c6] border border-black inline-block'
          : 'w-2.5 h-2.5 bg-[#2a2e38] border border-black inline-block';
    }
  }

  try {
    const saved =
      (window.localStorage.getItem('sculkdock-mc-theme') ||
        window.localStorage.getItem('modvault-mc-theme')) === 'classic'
        ? 'classic'
        : 'dark';
    document.documentElement.setAttribute('data-mc-theme', saved);
    syncThemeBtn(saved);
  } catch {
    syncThemeBtn('dark');
  }

  window.toggleLandingTheme = function toggleLandingTheme() {
    const current =
      document.documentElement.getAttribute('data-mc-theme') === 'classic' ? 'classic' : 'dark';
    const next = current === 'classic' ? 'dark' : 'classic';
    document.documentElement.setAttribute('data-mc-theme', next);
    try {
      window.localStorage.setItem('sculkdock-mc-theme', next);
    } catch { }
    syncThemeBtn(next);
  };

  // 2. Mobile Nav Drawer
  window.toggleMobileMenu = function toggleMobileMenu() {
    const drawer = document.getElementById('sdMobileDrawer');
    const btn = document.getElementById('sdMobileMenuBtn');
    if (!drawer) return;
    const isHidden = drawer.classList.contains('hidden');
    if (isHidden) {
      drawer.classList.remove('hidden');
      if (btn) btn.setAttribute('aria-expanded', 'true');
    } else {
      drawer.classList.add('hidden');
      if (btn) btn.setAttribute('aria-expanded', 'false');
    }
  };

  // 3. Top XP Scroll Progress Bar
  function setupScrollXp() {
    let track = document.querySelector('.sd-scroll-xp-track');
    if (!track) {
      track = document.createElement('div');
      track.className = 'sd-scroll-xp-track';
      track.innerHTML = '<div class="sd-scroll-xp-fill" id="sdScrollXpFill"></div>';
      document.body.prepend(track);
    }
    const fill = document.getElementById('sdScrollXpFill');
    if (!fill) return;

    const update = () => {
      const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
      const docHeight =
        document.documentElement.scrollHeight - document.documentElement.clientHeight;
      const pct = docHeight > 0 ? Math.min(100, Math.max(0, (scrollTop / docHeight) * 100)) : 0;
      fill.style.width = `${pct.toFixed(1)}%`;
    };
    window.addEventListener('scroll', update, { passive: true });
    update();
  }

  // 4. Scroll Reveal Stagger & Animated Count-Up Counters
  function animateCounter(el) {
    const target = Number(el.getAttribute('data-count'));
    if (!Number.isFinite(target)) return;
    const suffix = el.getAttribute('data-suffix') || '';
    const prefix = el.getAttribute('data-prefix') || '';
    const duration = 900;
    const startTime = performance.now();

    const step = (now) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const val = Math.round(target * eased);
      el.textContent = `${prefix}${val.toLocaleString()}${suffix}`;
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function setupReveals() {
    const items = Array.from(document.querySelectorAll('[data-reveal]'));
    const counters = Array.from(document.querySelectorAll('[data-count]'));

    if (prefersReduced || !('IntersectionObserver' in window)) {
      items.forEach((el) => el.classList.add('is-revealed'));
      counters.forEach((el) => {
        const suffix = el.getAttribute('data-suffix') || '';
        const prefix = el.getAttribute('data-prefix') || '';
        el.textContent = `${prefix}${Number(el.getAttribute('data-count')).toLocaleString()}${suffix}`;
      });
      return;
    }

    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const delay = Number(entry.target.getAttribute('data-delay') || 0);
            setTimeout(() => {
              entry.target.classList.add('is-revealed');
            }, delay);
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -30px 0px' }
    );
    items.forEach((el) => obs.observe(el));

    const counterObs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            animateCounter(entry.target);
            counterObs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.2 }
    );
    counters.forEach((el) => counterObs.observe(el));
  }

  // 5. Interactive Spotlight Cards
  function setupSpotlights() {
    if (prefersReduced) return;
    document.querySelectorAll('.mc-spotlight').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const rect = card.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width) * 100;
        const y = ((e.clientY - rect.top) / rect.height) * 100;
        card.style.setProperty('--spot-x', `${x.toFixed(1)}%`);
        card.style.setProperty('--spot-y', `${y.toFixed(1)}%`);
      });
    });
  }

  // 6. Ambient Sculk Spore Floating Particles
  function setupSculkSpores() {
    if (prefersReduced) return;
    let canvas = document.getElementById('sculkSporesCanvas');
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.id = 'sculkSporesCanvas';
      canvas.setAttribute('aria-hidden', 'true');
      document.body.prepend(canvas);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });

    const count = Math.min(28, Math.max(14, Math.floor(window.innerWidth / 55)));
    const spores = Array.from({ length: count }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      size: Math.random() > 0.65 ? 3 : 2,
      vy: -(0.18 + Math.random() * 0.35),
      vx: (Math.random() - 0.5) * 0.16,
      alpha: 0.18 + Math.random() * 0.4,
      color: Math.random() > 0.45 ? '#55ffff' : '#55ff55',
    }));

    let rafId = null;
    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const s of spores) {
        s.x += s.vx;
        s.y += s.vy;
        if (s.y < -10) {
          s.y = canvas.height + 10;
          s.x = Math.random() * canvas.width;
        }
        if (s.x < -10) s.x = canvas.width + 10;
        if (s.x > canvas.width + 10) s.x = -10;

        ctx.globalAlpha = s.alpha;
        ctx.fillStyle = s.color;
        ctx.fillRect(Math.round(s.x), Math.round(s.y), s.size, s.size);
      }
      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      } else if (!document.hidden && !rafId) {
        rafId = requestAnimationFrame(tick);
      }
    });
  }

  // Highlight active desktop/mobile nav link automatically from pathname
  function highlightActiveNav() {
    const file = (window.location.pathname.split('/').pop() || 'index.html').toLowerCase();
    document.querySelectorAll('.sd-nav-link').forEach((link) => {
      const href = (link.getAttribute('href') || '').replace('./', '').toLowerCase();
      if (href === file || (file === '' && href === 'index.html')) {
        link.classList.add('is-active');
        link.setAttribute('aria-current', 'page');
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    setupScrollXp();
    setupReveals();
    setupSpotlights();
    setupSculkSpores();
    highlightActiveNav();
  });
})();
