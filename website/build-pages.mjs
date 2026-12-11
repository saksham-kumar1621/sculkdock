import fs from 'fs';
import path from 'path';
import { RELEASE } from './layout.mjs';
import { buildHomeHtml } from './pages/home.mjs';
import {
  buildFeaturesHtml,
  buildModpacksHtml,
  buildDownloadHtml,
  buildTutorialHtml,
} from './pages/subpages-a.mjs';
import {
  buildSkinsHtml,
  buildGuidesHtml,
  buildFpsBoosterHtml,
  buildTlauncherHtml,
} from './pages/subpages-b.mjs';

const outDir = path.resolve(process.cwd(), 'landing');

const pages = [
  ['index.html', buildHomeHtml()],
  ['features.html', buildFeaturesHtml()],
  ['modpacks.html', buildModpacksHtml()],
  ['download.html', buildDownloadHtml()],
  ['tutorial.html', buildTutorialHtml()],
  ['minecraft-skin-library.html', buildSkinsHtml()],
  ['skins.html', buildSkinsHtml()],
  ['guides.html', buildGuidesHtml()],
  ['fps-booster-minecraft.html', buildFpsBoosterHtml()],
  ['fps-booster.html', buildFpsBoosterHtml()],
  ['tlauncher-mod-installer.html', buildTlauncherHtml()],
  ['tlauncher.html', buildTlauncherHtml()],
];

for (const [filename, html] of pages) {
  fs.writeFileSync(path.join(outDir, filename), html, 'utf8');
  console.log('Generated landing/' + filename);
}

const today = new Date().toISOString().slice(0, 10);
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${RELEASE.siteUrl}/</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>1.0</priority></url>
  <url><loc>${RELEASE.siteUrl}/download</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>0.95</priority></url>
  <url><loc>${RELEASE.siteUrl}/features</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>0.9</priority></url>
  <url><loc>${RELEASE.siteUrl}/modpacks</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>0.9</priority></url>
  <url><loc>${RELEASE.siteUrl}/minecraft-skin-library</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>0.9</priority></url>
  <url><loc>${RELEASE.siteUrl}/tutorial</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>0.9</priority></url>
  <url><loc>${RELEASE.siteUrl}/guides</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>0.85</priority></url>
  <url><loc>${RELEASE.siteUrl}/fps-booster-minecraft</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>0.85</priority></url>
  <url><loc>${RELEASE.siteUrl}/tlauncher-mod-installer</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>0.85</priority></url>
</urlset>
`;
fs.writeFileSync(path.join(outDir, 'sitemap.xml'), sitemap, 'utf8');

const llms = `# SculkDock

> Open-source Windows Minecraft mod engine, Crash Doctor diagnostics lab, hardware-aware modpack advisor, 3D Skin Studio, and Co-Op LAN TCP relay suite.

## Key Facts
- Author: ~One Saksham (https://github.com/OneSaksham)
- Repository: ${RELEASE.repoUrl}
- Website: ${RELEASE.siteUrl}/
- Latest Release: v${RELEASE.version} (${RELEASE.releaseUrl})
- Platform: Windows 10 & Windows 11 (64-bit x64), zero administrator rights required
- Automated Repository Scan: ${RELEASE.scanRepoUrl}

## Primary Pages
- Home: ${RELEASE.siteUrl}/
- Download (Windows .exe + SHA-256): ${RELEASE.siteUrl}/download
- Features Lab: ${RELEASE.siteUrl}/features
- Modpacks Advisor: ${RELEASE.siteUrl}/modpacks
- 3D Skin Studio: ${RELEASE.siteUrl}/minecraft-skin-library
- Interactive 7-Step Tutorial: ${RELEASE.siteUrl}/tutorial
- Guides Hub: ${RELEASE.siteUrl}/guides
- FPS Optimization Guide: ${RELEASE.siteUrl}/fps-booster-minecraft
- TLauncher & TL Legacy Setup Guide: ${RELEASE.siteUrl}/tlauncher-mod-installer
`;
fs.writeFileSync(path.join(outDir, 'llms.txt'), llms, 'utf8');
console.log('Updated landing/sitemap.xml & landing/llms.txt');
