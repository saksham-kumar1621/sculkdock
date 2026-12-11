import { MC_ICONS } from './mcIcons.mjs';

export const RELEASE = {
  version: '1.1.3',
  sizeMB: '90.30 MB',
  sizeBytes: '94,685,290 bytes',
  sha256: 'DF77ECAE68CB24D23EC45165707560B013A90C6AB8096D1A3EC28FCC4632FDC1',
  exeName: 'SculkDock-Setup-1.1.3.exe',
  downloadUrl: 'https://github.com/saksham-kumar1621/sculkdock/releases/download/v1.1.3/SculkDock-Setup-1.1.3.exe',
  releaseUrl: 'https://github.com/saksham-kumar1621/sculkdock/releases/tag/v1.1.3',
  repoUrl: 'https://github.com/saksham-kumar1621/sculkdock',
  scanRepoUrl: 'https://www.scanrepo.dev/scan/github/saksham-kumar1621/sculkdock',
  siteUrl: 'https://sculkdock.vercel.app',
};

export const ICONS = {
  ...MC_ICONS,
  download: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" aria-hidden="true"><path d="M21 15v4H3v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
  github: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z"/></svg>',
  arrow: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>',
  menu: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" aria-hidden="true"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/></svg>',
  chevron: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>',
};

const NAV_ITEMS = [
  { key: 'home', href: '/', label: 'Overview' },
  { key: 'features', href: '/features', label: 'Features' },
  { key: 'modpacks', href: '/modpacks', label: 'Modpacks' },
  { key: 'skins', href: '/minecraft-skin-library', label: 'Skins' },
  { key: 'tutorial', href: '/tutorial', label: 'Tutorial' },
  { key: 'guides', href: '/guides', label: 'Guides' },
];

export function renderPage({
  pageKey,
  title,
  description,
  canonicalPath,
  jsonLd = [],
  bodyHtml,
  includeHomeScript = false,
  includePagesScript = false,
}) {
  const canonicalUrl = `${RELEASE.siteUrl}${canonicalPath === '/' ? '/' : canonicalPath}`;
  const navHtml = NAV_ITEMS.map(
    (item) =>
      `<a href="${item.href}" class="sd-nav-link"${item.key === pageKey ? ' aria-current="page"' : ''}>${item.label}</a>`
  ).join('\n        ');

  const mobileLinksHtml = [
    ...NAV_ITEMS,
    { key: 'download', href: '/download', label: `Download v${RELEASE.version} (.exe)` },
  ]
    .map(
      (item) =>
        `<a href="${item.href}" class="sd-nav-link"${item.key === pageKey ? ' aria-current="page"' : ''}>${item.label}</a>`
    )
    .join('\n      ');

  const ldScripts = jsonLd
    .map((obj) => `<script type="application/ld+json">${JSON.stringify(obj)}</script>`)
    .join('\n  ');

  return `<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <meta name="description" content="${description}">
  <meta name="author" content="Saksham">
  <meta name="robots" content="index, follow, max-image-preview:large">
  <link rel="canonical" href="${canonicalUrl}">
  <link rel="icon" type="image/svg+xml" href="./favicon.svg">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="SculkDock">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${description}">
  <meta property="og:url" content="${canonicalUrl}">
  <meta property="og:image" content="${RELEASE.siteUrl}/assets/screens/overview.png">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${title}">
  <meta name="twitter:description" content="${description}">
  <meta name="twitter:image" content="${RELEASE.siteUrl}/assets/screens/overview.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=Silkscreen:wght@400;700&family=VT323&display=swap">
  <link rel="stylesheet" href="./assets/v2/sculkdock.css">
  ${ldScripts}
</head>
<body data-page="${pageKey}">
  <a href="#main-content" class="sd-skip-link mc-btn-green mc-btn--sm">Skip to content</a>
  <div class="sd-progress-rail" aria-hidden="true"><div class="sd-progress-fill" id="sdScrollFill"></div><div class="mc-xp-notches"></div></div>
  <div class="sd-ambient-field" aria-hidden="true"></div>
  <div class="sd-ambient-grid" aria-hidden="true"></div>

  <header class="sd-nav-wrap">
    <div class="sd-shell sd-nav-inner">
      <a href="/" class="sd-brand" aria-label="SculkDock Home">
        <span class="sd-brand-mark"><img src="./logo.svg" alt="" width="24" height="24"></span>
        <span>
          <span class="sd-brand-name">SCULKDOCK</span>
          <span class="sd-brand-sub">v${RELEASE.version} · Deepslate Engine</span>
        </span>
      </a>

      <nav class="sd-nav-links" aria-label="Primary navigation">
        ${navHtml}
      </nav>

      <div class="sd-nav-actions">
        <button type="button" class="sd-quality-btn" data-cycle-quality title="Cycle visual motion quality (High, Balanced, Lightweight)">
          <span class="sd-quality-dot" aria-hidden="true"></span>
          <span data-quality-label>Motion: High</span>
        </button>
        <a href="${RELEASE.repoUrl}" target="_blank" rel="noopener noreferrer" class="mc-btn mc-btn--sm sd-hide-xs" aria-label="SculkDock on GitHub">
          ${ICONS.github}
          <span>GitHub</span>
        </a>
        <a href="/download" class="mc-btn-green mc-btn--sm">
          ${ICONS.download}
          <span>Download</span>
        </a>
        <button type="button" id="sdMobileBtn" class="sd-hamburger" aria-expanded="false" aria-controls="sdMobileDrawer" aria-label="Toggle navigation menu">
          ${ICONS.menu}
        </button>
      </div>
    </div>
  </header>

  <nav id="sdMobileDrawer" class="sd-mobile-drawer" aria-label="Mobile navigation" hidden>
    ${mobileLinksHtml}
    <div class="pt-3 mt-2 flex flex-wrap gap-2" style="border-top:2px solid #08090c">
      <button type="button" class="mc-btn mc-btn--sm w-full" data-cycle-quality>
        <span data-quality-label>Motion: High</span>
      </button>
    </div>
  </nav>

  <main id="main-content" class="sd-main">
    ${bodyHtml}
  </main>

  <footer class="sd-footer">
    <div class="sd-shell">
      <div class="sd-footer-grid">
        <div>
          <a href="/" class="sd-brand">
            <span class="sd-brand-mark"><img src="./logo.svg" alt="" width="22" height="22"></span>
            <span class="sd-brand-name">SCULKDOCK</span>
          </a>
          <p class="sd-copy mt-3" style="font-size:0.9rem;max-width:34ch">
            Open-source Windows Minecraft mod engine, Crash Doctor diagnostics, optimization launcher, and Co-Op LAN relay suite.
          </p>
          <div class="flex flex-wrap gap-2 mt-4">
            <button type="button" class="sd-tab" style="font-size:0.68rem;padding:5px 9px" data-set-quality="high" aria-pressed="false">High</button>
            <button type="button" class="sd-tab" style="font-size:0.68rem;padding:5px 9px" data-set-quality="balanced" aria-pressed="false">Balanced</button>
            <button type="button" class="sd-tab" style="font-size:0.68rem;padding:5px 9px" data-set-quality="lightweight" aria-pressed="false">Light</button>
          </div>
        </div>

        <div>
          <h3 class="sd-footer-title">Platform</h3>
          <ul class="sd-footer-list">
            <li><a href="/">Overview</a></li>
            <li><a href="/features">Features Lab</a></li>
            <li><a href="/modpacks">Modpacks Advisor</a></li>
            <li><a href="/minecraft-skin-library">3D Skin Studio</a></li>
            <li><a href="/download">Download v${RELEASE.version}</a></li>
          </ul>
        </div>

        <div>
          <h3 class="sd-footer-title">Guides</h3>
          <ul class="sd-footer-list">
            <li><a href="/tutorial">Interactive 7-Step Tutorial</a></li>
            <li><a href="/guides">Documentation & Guides Hub</a></li>
            <li><a href="/fps-booster-minecraft">FPS Optimization Guide</a></li>
            <li><a href="/tlauncher-mod-installer">TLauncher & TL Legacy Setup</a></li>
          </ul>
        </div>

        <div>
          <h3 class="sd-footer-title">Open Source</h3>
          <ul class="sd-footer-list">
            <li><a href="${RELEASE.repoUrl}" target="_blank" rel="noopener noreferrer">GitHub Repository</a></li>
            <li><a href="${RELEASE.releaseUrl}" target="_blank" rel="noopener noreferrer">Release v${RELEASE.version}</a></li>
            <li><a href="${RELEASE.repoUrl}/blob/main/SECURITY.md" target="_blank" rel="noopener noreferrer">Security Policy</a></li>
            <li><a href="${RELEASE.repoUrl}/issues" target="_blank" rel="noopener noreferrer">Report an Issue</a></li>
          </ul>
        </div>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-4 mt-8 pt-6 sd-mono" style="border-top:2px solid #08090c;font-size:0.8rem;color:var(--mc-ink-muted)">
        <span>SculkDock v${RELEASE.version} · Built by ~One Saksham · MIT License</span>
        <span>Not affiliated with Mojang Studios or Microsoft.</span>
      </div>
    </div>
  </footer>

  <script type="module" src="./assets/v2/core.js"></script>
  ${includeHomeScript ? '<script type="module" src="./assets/v2/home.js"></script>' : ''}
  ${includePagesScript ? '<script type="module" src="./assets/v2/pages.js"></script>' : ''}
</body>
</html>
`;
}
