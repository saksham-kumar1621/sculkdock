import fs from 'fs';
import path from 'path';
import AdmZip from 'adm-zip';
import { BrowserWindow, dialog } from 'electron';
import { SkinApplyResult, SkinEntry, SkinModelVariant, SkinTexturePayload } from '../../src/types';
import { LauncherDetector } from './launcherDetector';
import { backupConfigFile } from './pathSafety';

const ALLOWED_SKIN_HOSTS = new Set([
  'textures.minecraft.net',
  'mc-heads.net',
  'minotar.net',
  'crafatar.com',
  'api.mineskin.org',
  'mineskin.org',
]);

const SKIN_PACK_FILENAME = 'SculkDock-Active-Skin.zip';

const DEFAULT_PLAYER_VARIANTS = [
  'steve',
  'alex',
  'ari',
  'efe',
  'kai',
  'makena',
  'noor',
  'sunny',
  'zuri',
];

function assertValidPngBuffer(buf: Buffer) {
  if (buf.length < 32 || buf.length > 2 * 1024 * 1024) {
    throw new Error('Invalid PNG file size (must be between 32 B and 2 MB).');
  }
  const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  if (!isPng) {
    throw new Error('Selected resource is not a valid PNG image.');
  }
}

function bufferFromDataUrl(dataUrl: string): Buffer {
  const match = dataUrl.match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)$/);
  if (!match || !match[1]) {
    throw new Error('Expected a valid base64 PNG data URL.');
  }
  const buf = Buffer.from(match[1], 'base64');
  assertValidPngBuffer(buf);
  return buf;
}

export class SkinService {
  private launcherDetector: LauncherDetector;
  private textureCache = new Map<string, string>();

  constructor(launcherDetector: LauncherDetector) {
    this.launcherDetector = launcherDetector;
  }

  private async fetchPngAsDataUrl(rawUrl: string): Promise<string> {
    const parsed = new URL(rawUrl.replace(/^http:\/\//i, 'https://'));
    if (parsed.protocol !== 'https:' || !ALLOWED_SKIN_HOSTS.has(parsed.hostname.toLowerCase())) {
      throw new Error(`Untrusted skin texture host blocked: ${parsed.hostname}`);
    }

    const cacheKey = parsed.toString();
    const cached = this.textureCache.get(cacheKey);
    if (cached) return cached;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch(cacheKey, {
        signal: controller.signal,
        headers: { 'User-Agent': 'SculkDock/1.0.1' },
      });
      if (!res.ok) {
        throw new Error(`Skin fetch failed (HTTP ${res.status})`);
      }
      const arr = await res.arrayBuffer();
      const buf = Buffer.from(arr);
      assertValidPngBuffer(buf);

      const dataUrl = `data:image/png;base64,${buf.toString('base64')}`;
      if (this.textureCache.size >= 150) {
        const oldest = this.textureCache.keys().next().value;
        if (oldest) this.textureCache.delete(oldest);
      }
      this.textureCache.set(cacheKey, dataUrl);
      return dataUrl;
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Fetches any allowed public skin PNG into a CORS/CSP-safe `data:image/png;base64,...` string.
   */
  public async fetchSkinDataUrl(textureUrl: string): Promise<string> {
    if (textureUrl.startsWith('data:image/png;base64,')) {
      bufferFromDataUrl(textureUrl);
      return textureUrl;
    }
    return this.fetchPngAsDataUrl(textureUrl);
  }

  /**
   * Looks up any Java Edition username using official Mojang profile APIs with MC-Heads/Minotar fallback.
   */
  public async lookupByUsername(rawUsername: string): Promise<SkinTexturePayload> {
    const clean = rawUsername.trim();
    if (!/^[A-Za-z0-9_]{1,16}$/.test(clean)) {
      throw new Error('Enter a valid Minecraft Java username (1–16 letters, numbers, or _).');
    }

    let resolvedName = clean;
    let variant: SkinModelVariant = 'classic';
    let sourceUrl = `https://mc-heads.net/skin/${encodeURIComponent(clean)}`;

    try {
      const profileRes = await fetch(
        `https://api.mojang.com/users/profiles/minecraft/${encodeURIComponent(clean)}`,
        { headers: { 'User-Agent': 'SculkDock/1.0.1' } }
      );
      if (profileRes.ok) {
        const profile = (await profileRes.json()) as { id?: string; name?: string };
        if (profile.id) {
          resolvedName = profile.name || clean;
          const sessionRes = await fetch(
            `https://sessionserver.mojang.com/session/minecraft/profile/${encodeURIComponent(profile.id)}`,
            { headers: { 'User-Agent': 'SculkDock/1.0.1' } }
          );
          if (sessionRes.ok) {
            const sess = (await sessionRes.json()) as {
              properties?: { name: string; value: string }[];
            };
            const texProp = sess.properties?.find((p) => p.name === 'textures');
            if (texProp?.value) {
              const decoded = JSON.parse(Buffer.from(texProp.value, 'base64').toString('utf8'));
              const skinObj = decoded?.textures?.SKIN;
              if (skinObj?.url) {
                sourceUrl = String(skinObj.url).replace(/^http:\/\//i, 'https://');
                if (skinObj?.metadata?.model === 'slim') {
                  variant = 'slim';
                }
              }
            }
          }
        }
      }
    } catch {
      // Fall back cleanly to mc-heads / minotar below
    }

    let dataUrl: string;
    try {
      dataUrl = await this.fetchPngAsDataUrl(sourceUrl);
    } catch {
      const fallbackUrl = `https://minotar.net/skin/${encodeURIComponent(clean)}`;
      sourceUrl = fallbackUrl;
      dataUrl = await this.fetchPngAsDataUrl(fallbackUrl);
    }

    return {
      id: `player-${resolvedName.toLowerCase()}`,
      name: resolvedName,
      variant,
      dataUrl,
      sourceUrl,
    };
  }

  /**
   * Fetches paginated public community skins from MineSkin (free, no API key required).
   */
  public async getCommunitySkins(page = 1): Promise<SkinEntry[]> {
    const safePage = Math.max(1, Math.min(50, Math.floor(Number(page) || 1)));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch(`https://api.mineskin.org/get/list/${safePage}`, {
        signal: controller.signal,
        headers: { 'User-Agent': 'SculkDock/1.0.1' },
      });
      if (!res.ok) {
        throw new Error(`MineSkin community feed returned HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        skins?: {
          id?: number;
          uuid?: string;
          skinUuid?: string;
          name?: string;
          url?: string;
          variant?: string;
        }[];
      };
      const rawList = Array.isArray(data.skins) ? data.skins : [];
      const entries: SkinEntry[] = [];

      for (const item of rawList.slice(0, 18)) {
        if (!item.url) continue;
        const httpsUrl = String(item.url).replace(/^http:\/\//i, 'https://');
        const idStr = String(item.uuid || item.skinUuid || item.id || entries.length);
        const cleanTitle =
          item.name && item.name.trim()
            ? item.name.trim().slice(0, 32)
            : `Community #${idStr.slice(0, 6)}`;
        entries.push({
          id: `mineskin-${idStr}`,
          name: cleanTitle,
          author: 'MineSkin Public',
          category: 'community',
          variant: item.variant === 'slim' ? 'slim' : 'classic',
          textureUrl: httpsUrl,
          tags: ['community', 'mineskin', cleanTitle.toLowerCase()],
          source: 'mineskin',
        });
      }

      return entries;
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Opens a native `.png` dialog to import a custom local skin file.
   */
  public async importLocalSkin(mainWindow: BrowserWindow | null): Promise<SkinTexturePayload | null> {
    const result = await dialog.showOpenDialog(mainWindow || undefined!, {
      title: 'Import Custom Minecraft Skin (.png)',
      properties: ['openFile'],
      filters: [{ name: 'Minecraft Skin PNG', extensions: ['png'] }],
    });
    if (result.canceled || result.filePaths.length === 0) return null;

    const chosen = result.filePaths[0];
    const buf = fs.readFileSync(chosen);
    assertValidPngBuffer(buf);

    const baseName = path.basename(chosen, path.extname(chosen)).replace(/[-_]/g, ' ').trim();
    const dataUrl = `data:image/png;base64,${buf.toString('base64')}`;
    return {
      id: `local-${Date.now()}`,
      name: baseName || 'Custom Skin',
      variant: 'classic',
      dataUrl,
      sourceUrl: dataUrl,
    };
  }

  /**
   * Saves a raw `.png` skin texture to disk via native save dialog.
   */
  public async saveSkinPng(
    mainWindow: BrowserWindow | null,
    dataUrl: string,
    suggestedName: string
  ): Promise<string | null> {
    const pngBuf = bufferFromDataUrl(dataUrl);
    const safeFileName =
      suggestedName
        .replace(/[^A-Za-z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 40) || 'sculkdock_skin';

    const saveRes = await dialog.showSaveDialog(mainWindow || undefined!, {
      title: 'Save Minecraft Skin Texture (.png)',
      defaultPath: `${safeFileName}.png`,
      filters: [{ name: 'PNG Image', extensions: ['png'] }],
    });
    if (saveRes.canceled || !saveRes.filePath) return null;

    fs.writeFileSync(saveRes.filePath, pngBuf);
    return saveRes.filePath;
  }

  /**
   * Packages the skin `.png` into a universal Resource Pack (`SculkDock-Active-Skin.zip`) inside
   * `resourcepacks/` (covering MC 1.8 legacy `entity/steve.png` & MC 1.19.3+ `wide/`/`slim/` defaults)
   * and places it at top priority in `options.txt`.
   */
  public async applySkinResourcePack(
    rootPath: string,
    dataUrl: string,
    skinName: string,
    variant: SkinModelVariant
  ): Promise<SkinApplyResult> {
    const resolvedRoot = path.resolve(rootPath);
    if (await this.launcherDetector.isGameRunningForRoot(resolvedRoot)) {
      throw new Error(
        'Minecraft is currently running. Close the game first so options.txt and resourcepacks are not locked.'
      );
    }

    const pngBuf = bufferFromDataUrl(dataUrl);
    const rpDir = path.join(resolvedRoot, 'resourcepacks');
    fs.mkdirSync(rpDir, { recursive: true });

    const packPath = path.join(rpDir, SKIN_PACK_FILENAME);
    const zip = new AdmZip();

    const cleanDesc = skinName.replace(/[\r\n"]/g, '').trim() || 'Custom Skin';
    const mcmeta = {
      pack: {
        pack_format: 34,
        supported_formats: { min_inclusive: 4, max_inclusive: 64 },
        description: `SculkDock Active Skin: ${cleanDesc} (${variant})`,
      },
    };
    zip.addFile('pack.mcmeta', Buffer.from(JSON.stringify(mcmeta, null, 2), 'utf8'));
    zip.addFile('pack.png', pngBuf);

    // Legacy MC 1.8 - 1.19.2 paths
    zip.addFile('assets/minecraft/textures/entity/steve.png', pngBuf);
    zip.addFile('assets/minecraft/textures/entity/alex.png', pngBuf);

    // Modern MC 1.19.3 - 1.21.5+ default player variants (ensures offline UUIDs also get the chosen skin)
    for (const modelDir of ['wide', 'slim']) {
      for (const charName of DEFAULT_PLAYER_VARIANTS) {
        zip.addFile(
          `assets/minecraft/textures/entity/player/${modelDir}/${charName}.png`,
          pngBuf
        );
      }
    }

    const tmpZip = `${packPath}.${Date.now()}.tmp`;
    zip.writeZip(tmpZip);
    fs.renameSync(tmpZip, packPath);

    // Activate cleanly in options.txt preserving existing enabled packs
    const optionsPath = path.join(resolvedRoot, 'options.txt');
    let lines: string[] = [];
    if (fs.existsSync(optionsPath)) {
      backupConfigFile(resolvedRoot, optionsPath);
      lines = fs.readFileSync(optionsPath, 'utf8').split(/\r?\n/);
    }

    let currentList: string[] = ['vanilla'];
    const rpLineIdx = lines.findIndex((l) => l.startsWith('resourcePacks:'));
    if (rpLineIdx !== -1) {
      const rawJson = lines[rpLineIdx].slice('resourcePacks:'.length).trim();
      try {
        const parsed = JSON.parse(rawJson);
        if (Array.isArray(parsed)) {
          currentList = parsed.map(String);
        }
      } catch {
        currentList = ['vanilla'];
      }
    }

    const packEntry = `file/${SKIN_PACK_FILENAME}`;
    const filtered = currentList.filter((item) => item !== packEntry);
    if (!filtered.includes('vanilla')) {
      filtered.unshift('vanilla');
    }
    filtered.push(packEntry); // Last entry renders on top priority in Minecraft resourcePacks list

    const serialized = `resourcePacks:${JSON.stringify(filtered)}`;
    if (rpLineIdx !== -1) {
      lines[rpLineIdx] = serialized;
    } else {
      lines.push(serialized);
    }

    const tmpOpts = `${optionsPath}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpOpts, lines.join('\n'), 'utf8');
    fs.renameSync(tmpOpts, optionsPath);

    return {
      success: true,
      packFileName: SKIN_PACK_FILENAME,
      packPath,
      optionsUpdated: true,
      message: `Applied "${cleanDesc}" via ${SKIN_PACK_FILENAME} in resourcepacks/. Ready for offline & modded play!`,
    };
  }

  /**
   * Checks whether `SculkDock-Active-Skin.zip` is installed/active in this instance.
   */
  public getAppliedSkinPackStatus(rootPath: string): { installed: boolean; active: boolean } {
    const resolvedRoot = path.resolve(rootPath);
    const packPath = path.join(resolvedRoot, 'resourcepacks', SKIN_PACK_FILENAME);
    const installed = fs.existsSync(packPath);
    let active = false;

    if (installed) {
      const optionsPath = path.join(resolvedRoot, 'options.txt');
      if (fs.existsSync(optionsPath)) {
        try {
          const text = fs.readFileSync(optionsPath, 'utf8');
          active = text.includes(`file/${SKIN_PACK_FILENAME}`);
        } catch {
          active = false;
        }
      }
    }

    return { installed, active };
  }

  /**
   * Removes `SculkDock-Active-Skin.zip` and cleans it from `options.txt`.
   */
  public async removeAppliedSkinPack(rootPath: string): Promise<boolean> {
    const resolvedRoot = path.resolve(rootPath);
    if (await this.launcherDetector.isGameRunningForRoot(resolvedRoot)) {
      throw new Error('Minecraft is currently running. Close the game before removing skin packs.');
    }
    const packPath = path.join(resolvedRoot, 'resourcepacks', SKIN_PACK_FILENAME);
    if (fs.existsSync(packPath)) {
      fs.unlinkSync(packPath);
    }

    const optionsPath = path.join(resolvedRoot, 'options.txt');
    if (fs.existsSync(optionsPath)) {
      backupConfigFile(resolvedRoot, optionsPath);
      const lines = fs.readFileSync(optionsPath, 'utf8').split(/\r?\n/);
      const nextLines = lines.map((line) => {
        if (!line.startsWith('resourcePacks:')) return line;
        try {
          const parsed = JSON.parse(line.slice('resourcePacks:'.length).trim());
          if (Array.isArray(parsed)) {
            return `resourcePacks:${JSON.stringify(
              parsed.filter((entry) => entry !== `file/${SKIN_PACK_FILENAME}`)
            )}`;
          }
        } catch {
          // keep original if malformed
        }
        return line;
      });
      const tmp = `${optionsPath}.${Date.now()}.tmp`;
      fs.writeFileSync(tmp, nextLines.join('\n'), 'utf8');
      fs.renameSync(tmp, optionsPath);
    }
    return true;
  }
}
