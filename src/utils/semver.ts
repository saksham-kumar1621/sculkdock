/**
 * Parses a semantic version string like `v1.0.2` or `1.0.2-beta` into numeric `[major, minor, patch]`.
 */
export function parseSemver(raw: string): [number, number, number] {
  const clean = String(raw || '')
    .trim()
    .replace(/^v/i, '')
    .split('-')[0];
  const parts = clean.split('.').map((n) => parseInt(n, 10));
  return [
    Number.isFinite(parts[0]) ? parts[0] : 0,
    Number.isFinite(parts[1]) ? parts[1] : 0,
    Number.isFinite(parts[2]) ? parts[2] : 0,
  ];
}

/**
 * Returns `true` when `candidate` is strictly newer than `current` (e.g. `1.0.3` > `1.0.2`).
 */
export function isNewerVersion(candidate: string, current: string): boolean {
  const a = parseSemver(candidate);
  const b = parseSemver(current);
  for (let i = 0; i < 3; i++) {
    if (a[i] > b[i]) return true;
    if (a[i] < b[i]) return false;
  }
  return false;
}

/**
 * Builds an `AppUpdateInfo`-compatible payload from a GitHub `/releases/latest` JSON response.
 */
export function parseGitHubReleasePayload(data: any, currentVersion: string) {
  const rawTag = String(data?.tag_name || currentVersion);
  const latestVersion = rawTag.replace(/^v/i, '').trim() || currentVersion;
  const fallbackReleaseUrl = 'https://github.com/saksham-kumar1621/sculkdock/releases/latest';
  const rawHtmlUrl = String(data?.html_url || fallbackReleaseUrl);
  const releaseUrl = rawHtmlUrl.startsWith('https://github.com/saksham-kumar1621/sculkdock')
    ? rawHtmlUrl
    : fallbackReleaseUrl;

  const assets = Array.isArray(data?.assets) ? data.assets : [];
  const exeAsset = assets.find((a: any) =>
    String(a?.name || '')
      .toLowerCase()
      .endsWith('.exe')
  );
  const rawDownloadUrl = String(exeAsset?.browser_download_url || releaseUrl);
  const downloadUrl = rawDownloadUrl.startsWith('https://github.com/saksham-kumar1621/sculkdock')
    ? rawDownloadUrl
    : releaseUrl;

  const releaseNotes = String(data?.body || '').trim();
  const shaMatch = releaseNotes.match(/\b([A-Fa-f0-9]{64})\b/);

  return {
    currentVersion,
    latestVersion,
    hasUpdate: isNewerVersion(latestVersion, currentVersion),
    releaseName: String(data?.name || `SculkDock ${rawTag}`).trim(),
    releaseTag: rawTag,
    releaseUrl,
    downloadUrl,
    assetName: exeAsset?.name ? String(exeAsset.name) : undefined,
    assetSizeBytes: typeof exeAsset?.size === 'number' ? exeAsset.size : undefined,
    publishedAt: data?.published_at ? String(data.published_at) : undefined,
    releaseNotes,
    sha256: shaMatch ? shaMatch[1].toUpperCase() : undefined,
    checkedAt: new Date().toISOString(),
  };
}
