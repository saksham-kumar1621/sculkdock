import os from 'os';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { app } from 'electron';
import {
  ModLoader,
  ModSearchResult,
  ModpackAdvisorResult,
  ModpackPlaystyle,
  SystemHardwareProfile,
} from '../../src/types';
import { ModrinthClient } from './modrinthClient';
import {
  buildCuratedRecommendations,
  buildHardwareProfile,
  scoreLiveModpacks,
} from '../../src/utils/hardwareAdvisor';

const execFileAsync = promisify(execFile);

interface DetectedGpuInfo {
  name: string;
  vendor?: string;
  vramGB?: number;
}

export class HardwareProfilerService {
  private modrinthClient: ModrinthClient;
  private cachedProfile: SystemHardwareProfile | null = null;
  private cacheExpiresAt = 0;

  constructor(modrinthClient: ModrinthClient) {
    this.modrinthClient = modrinthClient;
  }

  private pickBestGpu(candidates: DetectedGpuInfo[]): DetectedGpuInfo {
    const valid = candidates.filter(
      (c) =>
        c.name &&
        !/microsoft basic|remote|parsec|virtual|meta/i.test(c.name)
    );
    const pool = valid.length > 0 ? valid : candidates;
    if (pool.length === 0) {
      return { name: 'Standard Display Adapter', vendor: 'System' };
    }

    const scoreGpu = (g: DetectedGpuInfo): number => {
      const n = g.name.toLowerCase();
      if (/nvidia|geforce|rtx|gtx|quadro/.test(n)) return 100 + (g.vramGB || 0);
      if (/radeon rx|radeon pro|rx\s*\d/.test(n)) return 90 + (g.vramGB || 0);
      if (/arc\s*a\d+/.test(n)) return 80 + (g.vramGB || 0);
      if (/apple\s*m\d+/.test(n)) return 75;
      if (/radeon|vega|iris/.test(n)) return 40;
      if (/intel/.test(n)) return 25;
      return 10;
    };

    return [...pool].sort((a, b) => scoreGpu(b) - scoreGpu(a))[0];
  }

  private async detectGpuHardware(): Promise<DetectedGpuInfo> {
    const found: DetectedGpuInfo[] = [];

    // 1. Primary Windows WMI adapter query (fast & captures real discrete GPUs on Optimus laptops)
    if (process.platform === 'win32') {
      try {
        const { stdout } = await execFileAsync(
          'powershell.exe',
          [
            '-NoProfile',
            '-NonInteractive',
            '-Command',
            'Get-CimInstance Win32_VideoController | Select-Object Name,AdapterCompatibility,AdapterRAM | ConvertTo-Json -Compress',
          ],
          { timeout: 3000, windowsHide: true }
        );
        const raw = stdout?.trim();
        if (raw) {
          const parsed = JSON.parse(raw);
          const list = Array.isArray(parsed) ? parsed : [parsed];
          for (const item of list) {
            if (item?.Name) {
              const rawBytes = Number(item.AdapterRAM || 0);
              const vramGB =
                rawBytes > 0 ? Math.round((rawBytes / (1024 * 1024 * 1024)) * 10) / 10 : undefined;
              found.push({
                name: String(item.Name).trim(),
                vendor: item.AdapterCompatibility ? String(item.AdapterCompatibility).trim() : undefined,
                vramGB,
              });
            }
          }
        }
      } catch {
        // Fall through to Electron GPU info
      }
    }

    // 2. Electron app.getGPUInfo('basic') fallback (works cross-platform & inside Node if mocked)
    if (found.length === 0 && typeof app?.getGPUInfo === 'function') {
      try {
        const gpuInfo = (await app.getGPUInfo('basic')) as {
          gpuDevice?: Array<{ vendorString?: string; deviceString?: string; description?: string }>;
        };
        for (const dev of gpuInfo?.gpuDevice || []) {
          const name = dev.deviceString || dev.description;
          if (name) {
            found.push({
              name: String(name).trim(),
              vendor: dev.vendorString ? String(dev.vendorString).trim() : undefined,
            });
          }
        }
      } catch {
        // Fallback cleanly below
      }
    }

    return this.pickBestGpu(found);
  }

  /**
   * Detects real CPU, RAM, and GPU specifications and classifies optimal Minecraft hardware profile.
   */
  public async getHardwareProfile(forceRefresh = false): Promise<SystemHardwareProfile> {
    if (!forceRefresh && this.cachedProfile && Date.now() < this.cacheExpiresAt) {
      return {
        ...this.cachedProfile,
        freeRamGB: Math.max(0.5, Math.round((os.freemem() / (1024 * 1024 * 1024)) * 10) / 10),
      };
    }

    const cpus = os.cpus();
    const cpuModel = (cpus[0]?.model || 'Desktop Processor').replace(/\s+/g, ' ').trim();
    const cpuThreads = Math.max(1, cpus.length);
    const cpuCores = Math.max(1, Math.round(cpuThreads / 2));
    const gpu = await this.detectGpuHardware();

    const profile = buildHardwareProfile({
      totalRamBytes: os.totalmem(),
      freeRamBytes: os.freemem(),
      cpuModel,
      cpuCores,
      cpuThreads,
      gpuName: gpu.name,
      gpuVendor: gpu.vendor,
      estimatedVramGB: gpu.vramGB,
      osPlatform: os.platform(),
      arch: os.arch(),
    });

    this.cachedProfile = profile;
    this.cacheExpiresAt = Date.now() + 60_000;
    return profile;
  }

  /**
   * Returns system-ranked curated bundles + live Modrinth modpacks scored against this user's hardware.
   */
  public async getModpackRecommendations(
    loader: ModLoader,
    gameVersion: string,
    playstyle?: ModpackPlaystyle,
    forceRefreshHardware = false
  ): Promise<ModpackAdvisorResult> {
    const hardware = await this.getHardwareProfile(forceRefreshHardware);
    const curatedBundles = buildCuratedRecommendations(hardware, loader);

    const effectiveLoader: ModLoader = loader === 'all' ? 'fabric' : loader;
    const playstyleQuery =
      playstyle === 'fps' || hardware.tier === 'potato'
        ? 'optimization'
        : playstyle === 'shaders'
        ? 'shaders'
        : playstyle === 'heavy_modded'
        ? 'rpg adventure'
        : '';

    const searchCategory =
      playstyle === 'fps' || hardware.tier === 'potato'
        ? 'optimization'
        : playstyle === 'heavy_modded'
        ? 'adventure'
        : 'all';

    let liveHits: ModSearchResult[] = [];
    try {
      const res = await this.modrinthClient.searchMods({
        query: playstyleQuery,
        loader: effectiveLoader,
        version: gameVersion,
        category: searchCategory,
        projectType: 'modpack',
        sort: 'downloads',
        offset: 0,
        limit: 12,
      });
      liveHits = res.hits || [];
    } catch {
      liveHits = [];
    }

    // Broaden search if specific playstyle query was too narrow for a very new MC snapshot/version
    if (liveHits.length === 0) {
      try {
        const resBroad = await this.modrinthClient.searchMods({
          query: '',
          loader: effectiveLoader,
          version: gameVersion,
          category: 'all',
          projectType: 'modpack',
          sort: 'downloads',
          offset: 0,
          limit: 12,
        });
        liveHits = resBroad.hits || [];
      } catch {
        liveHits = [];
      }
    }

    let liveModpacks = scoreLiveModpacks(hardware, liveHits);
    if (playstyle) {
      const matching = liveModpacks.filter((p) => p.playstyleTag === playstyle);
      const rest = liveModpacks.filter((p) => p.playstyleTag !== playstyle);
      liveModpacks = [...matching, ...rest];
    }

    return {
      hardware,
      curatedBundles,
      liveModpacks: liveModpacks.slice(0, 9),
    };
  }
}
