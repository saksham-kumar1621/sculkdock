import type { CoopInviteParsed } from '../types';

/**
 * Parses any `host`, `host:port`, or `tcp://host:port` string into validated `{ host, port }`.
 */
export function parseHostPort(rawInput: string, defaultPort = 25565): { host: string; port: number } {
  const cleaned = String(rawInput || '')
    .trim()
    .replace(/^(tcp|http|https):\/\//i, '')
    .replace(/\/.*$/, '')
    .trim();

  if (!cleaned) {
    throw new Error('Enter a valid Minecraft server hostname or IP:Port.');
  }

  const lastColon = cleaned.lastIndexOf(':');
  let host = cleaned;
  let port = defaultPort;

  if (lastColon > 0 && lastColon < cleaned.length - 1) {
    const maybePort = Number(cleaned.slice(lastColon + 1));
    if (Number.isInteger(maybePort) && maybePort >= 1 && maybePort <= 65535) {
      host = cleaned.slice(0, lastColon).trim();
      port = maybePort;
    }
  }

  if (!/^[A-Za-z0-9.-]{1,253}$/.test(host)) {
    throw new Error('Hostname contains unsupported characters.');
  }

  return { host, port };
}

/**
 * Strips ANSI escape sequences from interactive SSH terminal frames cleanly.
 */
export function stripAnsiSequences(raw: string): string {
  // eslint-disable-next-line no-control-regex
  return raw.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/\x1b\][^\x07]*\x07/g, '');
}

/**
 * Formats a Discord-ready Co-Op invite containing both the live Server IP and optional `SD1:` modpack sync code.
 */
export function formatCoopInviteMessage(opts: {
  address: string;
  loader?: string;
  mcVersion?: string;
  syncCode?: string | null;
}): string {
  const lines = [
    '⚔️ Join my Minecraft World via SculkDock Co-Op!',
    `🌐 Server IP: ${opts.address}`,
  ];
  if (opts.loader || opts.mcVersion) {
    lines.push(
      `🎮 Setup: ${(opts.loader || 'fabric').toUpperCase()} · MC ${opts.mcVersion || '1.21.4'}`
    );
  }
  if (opts.syncCode && opts.syncCode.trim()) {
    lines.push(`📦 Mod Sync Code: ${opts.syncCode.trim()}`);
    lines.push('👉 Open SculkDock -> Co-Op Hub -> Paste Invite to auto-sync mods & check live ping!');
  } else {
    lines.push('👉 Copy the Server IP into Multiplayer -> Direct Connection or Add Server.');
  }
  return lines.join('\n');
}

/**
 * Extracts Server IP:Port + optional `SD1:` / `MV1:` mod sync code from a pasted invite message.
 */
export function parseCoopInviteText(rawText: string): CoopInviteParsed | null {
  const text = String(rawText || '').trim();
  if (!text) return null;

  const ipLineMatch =
    text.match(/Server IP:\s*([^\s\r\n]+)/i) ||
    text.match(/([a-zA-Z0-9.-]+\.(?:pinggy(?:-free)?\.link|pinggy\.io|joinmc\.link|bore\.pub|e4mc\.link)(?::\d{2,5})?)/i) ||
    text.match(/([a-zA-Z0-9.-]+:\d{2,5})/);

  const rawAddress = ipLineMatch?.[1]?.trim();
  if (!rawAddress) return null;
  let parsed: { host: string; port: number };
  try {
    parsed = parseHostPort(rawAddress);
  } catch {
    return null;
  }
  const looksLikeHost =
    parsed.host.toLowerCase() === 'localhost' || parsed.host.includes('.');
  if (!looksLikeHost) return null;

  const syncMatch = text.match(/((?:SD1|MV1):[A-Za-z0-9+/=_-]+)/);
  const mcMatch = text.match(/MC\s+([0-9.]+)/i);
  const loaderMatch = text.match(/(FABRIC|NEOFORGE|FORGE|QUILT)/i);

  return {
    address: `${parsed.host}:${parsed.port}`,
    host: parsed.host,
    port: parsed.port,
    syncCode: syncMatch?.[1],
    mcVersion: mcMatch?.[1],
    loader: loaderMatch?.[1]?.toLowerCase(),
  };
}
