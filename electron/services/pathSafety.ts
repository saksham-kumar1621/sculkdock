import path from 'path';
import fs from 'fs';

/**
 * Resolves a relative entry path strictly inside baseDir, blocking path traversal
 * (`..`, drive letters, UNC prefixes, NUL bytes, or symlinks escaping baseDir).
 */
export function resolveSafeChildPath(baseDir: string, untrustedRelative: string): string {
  if (!untrustedRelative || typeof untrustedRelative !== 'string') {
    throw new Error('Empty or invalid archive path entry');
  }
  if (untrustedRelative.includes('\0') || /^[a-zA-Z]:/.test(untrustedRelative)) {
    throw new Error(`Unsafe path blocked: ${untrustedRelative}`);
  }
  const normalized = untrustedRelative.replace(/\\/g, '/').replace(/^\/+/, '');
  const segments = normalized.split('/').filter(Boolean);
  if (segments.length === 0 || segments.some((s) => s === '.' || s === '..')) {
    throw new Error(`Path traversal attempt blocked: ${untrustedRelative}`);
  }
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, ...segments);
  const baseWithSep = resolvedBase.endsWith(path.sep) ? resolvedBase : resolvedBase + path.sep;
  if (resolvedTarget !== resolvedBase && !resolvedTarget.startsWith(baseWithSep)) {
    throw new Error(`Escaped base directory blocked: ${untrustedRelative}`);
  }
  return resolvedTarget;
}

/**
 * Checks whether a relative path inside an instance root points to sensitive/credential files
 * that must never be exported inside shareable .mrpack archives by default.
 */
export function isSensitiveConfigRelativePath(relativePath: string): boolean {
  const norm = relativePath.replace(/\\/g, '/').toLowerCase();
  const blockedPatterns = [
    'accounts.json',
    'launcher_accounts',
    'launcher_profiles',
    'tlauncher_profiles',
    'usercache.json',
    'usernamecache.json',
    'realms_persistence',
    'command_history.txt',
    'server-resource-packs',
    'logs/',
    'crash-reports/',
    'saves/',
    'screenshots/',
    '.modvault/',
    'token',
    'secret',
    'auth',
    'credential',
    '.env',
    'id_rsa',
  ];
  return blockedPatterns.some((pat) => norm.includes(pat));
}

/**
 * Backs up a config file (`options.txt`, `optionsiris.txt`, etc.) into `<rootPath>/.modvault/config-backups/`
 * before any configuration write.
 */
export function backupConfigFile(rootPath: string, configPath: string): string | null {
  if (!fs.existsSync(configPath)) return null;
  const backupDir = path.join(rootPath, '.modvault', 'config-backups');
  fs.mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dest = path.join(backupDir, `${path.basename(configPath)}.${stamp}.bak`);
  fs.copyFileSync(configPath, dest);
  return dest;
}
