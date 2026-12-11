import { app } from 'electron';
import { AppUpdateInfo } from '../../src/types';
import { parseGitHubReleasePayload } from '../../src/utils/semver';

const LATEST_RELEASE_API = 'https://api.github.com/repos/saksham-kumar1621/sculkdock/releases/latest';
const CACHE_TTL_MS = 10 * 60 * 1000;

export class AppUpdateService {
  private cachedResult: { info: AppUpdateInfo; fetchedAt: number } | null = null;

  public getCurrentVersion(): string {
    try {
      const v = app.getVersion();
      if (v && /^\d+\.\d+\.\d+/.test(v)) return v;
    } catch {
      // Fallback if invoked outside Electron app lifecycle
    }
    return '1.1.3';
  }

  /**
   * Checks official GitHub Releases (`/releases/latest`) for a newer SculkDock release without auto-executing anything.
   */
  public async checkForUpdates(forceRefresh = false): Promise<AppUpdateInfo> {
    const currentVersion = this.getCurrentVersion();
    const now = Date.now();
    if (!forceRefresh && this.cachedResult && now - this.cachedResult.fetchedAt < CACHE_TTL_MS) {
      return this.cachedResult.info;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(LATEST_RELEASE_API, {
        signal: controller.signal,
        headers: {
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': `SculkDock/${currentVersion}`,
        },
      });
      if (!res.ok) {
        throw new Error(`GitHub Releases check returned HTTP ${res.status}`);
      }
      const data = await res.json();
      const info = parseGitHubReleasePayload(data, currentVersion);
      this.cachedResult = { info, fetchedAt: now };
      return info;
    } finally {
      clearTimeout(timer);
    }
  }
}
