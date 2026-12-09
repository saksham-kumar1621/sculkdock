/**
 * SculkDock Friends Presence Relay — Cloudflare Worker + Durable Object
 * Free-tier ephemeral relay for live Co-Op friend status, Pinggy addresses, and requests.
 * Security: Every request is verified via Ed25519 signature & FriendCode public-key binding.
 */

interface PresenceRecord {
  friendCode: string;
  displayName: string;
  publicKeySpki: string;
  status: 'offline' | 'online' | 'playing' | 'hosting';
  liveAddress?: string;
  syncCode?: string;
  mcVersion?: string;
  loader?: string;
  mutualList?: string[];
  updatedAt: number;
}

interface PendingReq {
  friendCode: string;
  displayName: string;
  publicKeySpki: string;
  receivedAt: string;
}

const PRESENCE_TTL_MS = 65_000;
const TIMESTAMP_WINDOW_MS = 120_000;

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function base64UrlToBytes(raw: string): Uint8Array {
  let b64 = raw.replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4 !== 0) b64 += '=';
  return base64ToBytes(b64);
}

async function verifySignedBody(rawBody: string, sigHeader: string | null): Promise<any | null> {
  if (!sigHeader) return null;
  let parsed: any;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return null;
  }

  const { friendCode, publicKeySpki, timestamp } = parsed || {};
  if (!friendCode || !publicKeySpki || typeof timestamp !== 'number') return null;
  if (Math.abs(Date.now() - timestamp) > TIMESTAMP_WINDOW_MS) return null;

  try {
    const spkiBytes = base64ToBytes(publicKeySpki);
    const hashBuf = await crypto.subtle.digest('SHA-256', spkiBytes);
    const suffix = Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 4)
      .toUpperCase();

    const codeParts = String(friendCode).split('#');
    if (codeParts.length !== 2 || codeParts[1].toUpperCase() !== suffix) return null;

    const cryptoKey = await crypto.subtle.importKey('spki', spkiBytes, { name: 'Ed25519' }, false, [
      'verify',
    ]);
    const valid = await crypto.subtle.verify(
      'Ed25519',
      cryptoKey,
      base64UrlToBytes(sigHeader),
      new TextEncoder().encode(rawBody)
    );
    return valid ? parsed : null;
  } catch {
    return null;
  }
}

export class SculkDockPresenceRoom {
  private state: any;

  constructor(state: any) {
    this.state = state;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method !== 'POST') {
      return new Response('SculkDock Friends Relay Ready', { status: 200 });
    }

    const rawBody = await request.text();
    const verified = await verifySignedBody(rawBody, request.headers.get('X-Sculk-Signature'));
    if (!verified) {
      return new Response('Invalid signature or expired timestamp', { status: 401 });
    }

    const codeKey = String(verified.friendCode).toLowerCase();
    const now = Date.now();

    if (url.pathname === '/api/presence/sync') {
      const hb = verified.heartbeat || {};
      const mutualFriends: string[] = Array.isArray(verified.friendCodes)
        ? verified.friendCodes.slice(0, 100).map((c: string) => String(c).toLowerCase())
        : [];
      const record: PresenceRecord = {
        friendCode: verified.friendCode,
        displayName: String(verified.displayName || 'Player').slice(0, 16),
        publicKeySpki: verified.publicKeySpki,
        status: hb.status || 'online',
        liveAddress: hb.liveAddress ? String(hb.liveAddress).slice(0, 140) : undefined,
        syncCode: hb.syncCode ? String(hb.syncCode).slice(0, 4000) : undefined,
        mcVersion: hb.mcVersion ? String(hb.mcVersion).slice(0, 24) : undefined,
        loader: hb.loader ? String(hb.loader).slice(0, 20) : undefined,
        mutualList: mutualFriends,
        updatedAt: now,
      };
      await this.state.storage.put(`presence:${codeKey}`, record);

      const friendsOut: any[] = [];

      for (const targetKey of mutualFriends) {
        const rec = (await this.state.storage.get(`presence:${targetKey}`)) as PresenceRecord | undefined;
        // Enforce strict mutual consent: only share live IP if target also includes caller
        if (!rec || !(rec.mutualList || []).includes(codeKey)) continue;
        const alive = now - rec.updatedAt <= PRESENCE_TTL_MS && rec.status !== 'offline';
        friendsOut.push({
          friendCode: rec.friendCode,
          displayName: rec.displayName,
          status: alive ? rec.status : 'offline',
          liveAddress: alive ? rec.liveAddress : undefined,
          syncCode: alive ? rec.syncCode : undefined,
          mcVersion: rec.mcVersion,
          loader: rec.loader,
          lastSeenAt: new Date(rec.updatedAt).toISOString(),
        });
      }

      const incomingRequests =
        ((await this.state.storage.get(`requests:${codeKey}`)) as PendingReq[] | undefined) || [];

      return Response.json({ friends: friendsOut, incomingRequests });
    }

    if (url.pathname === '/api/friends/request') {
      const targetCode = String(verified.targetFriendCode || '').trim().toLowerCase();
      if (!targetCode) return new Response('Missing targetFriendCode', { status: 400 });

      const existing =
        ((await this.state.storage.get(`requests:${targetCode}`)) as PendingReq[] | undefined) || [];
      if (!existing.some((r) => r.friendCode.toLowerCase() === codeKey)) {
        existing.unshift({
          friendCode: verified.friendCode,
          displayName: String(verified.displayName || 'Player').slice(0, 16),
          publicKeySpki: verified.publicKeySpki,
          receivedAt: new Date().toISOString(),
        });
        await this.state.storage.put(`requests:${targetCode}`, existing.slice(0, 50));
      }
      return Response.json({ ok: true });
    }

    if (url.pathname === '/api/friends/accept') {
      const targetCode = String(verified.targetFriendCode || '').trim().toLowerCase();
      const existing =
        ((await this.state.storage.get(`requests:${codeKey}`)) as PendingReq[] | undefined) || [];
      const filtered = existing.filter((r) => r.friendCode.toLowerCase() !== targetCode);
      await this.state.storage.put(`requests:${codeKey}`, filtered);
      return Response.json({ ok: true });
    }

    return new Response('Not found', { status: 404 });
  }
}

export default {
  async fetch(request: Request, env: any): Promise<Response> {
    const id = env.PRESENCE_ROOM.idFromName('global-v1');
    const room = env.PRESENCE_ROOM.get(id);
    return room.fetch(request);
  },
};
