import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { app, safeStorage } from 'electron';
import {
  FriendContact,
  FriendPresenceHeartbeat,
  FriendPresenceStatus,
  FriendRequestItem,
  FriendsState,
} from '../../src/types';
import { CoopService } from './coopService';
import { parseCoopInviteText } from '../../src/utils/coopHelpers';

export interface SignedFriendCard {
  v: 1;
  friendCode: string;
  displayName: string;
  publicKeySpki: string;
  liveAddress?: string;
  syncCode?: string;
  mcVersion?: string;
  loader?: string;
  issuedAt: string;
  sig: string;
}

interface PersistedFriendsStore {
  friendCode: string;
  displayName: string;
  publicKeySpki: string;
  encryptedPrivateKeyB64?: string;
  sharePresence: boolean;
  relayUrl: string;
  relayCustomized?: boolean;
  friends: FriendContact[];
  incomingRequests: FriendRequestItem[];
  outgoingRequests: string[];
  blockedCodes: string[];
}

export const DEFAULT_FRIENDS_RELAY_URL =
  'https://sculkdock-friends-relay.sakshamkumar1621.workers.dev';

function toBase64Url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(raw: string): Buffer {
  let b64 = raw.replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4 !== 0) b64 += '=';
  return Buffer.from(b64, 'base64');
}

function canonicalCardBody(card: Omit<SignedFriendCard, 'sig'>): string {
  return JSON.stringify({
    v: card.v,
    friendCode: card.friendCode,
    displayName: card.displayName,
    publicKeySpki: card.publicKeySpki,
    liveAddress: card.liveAddress || undefined,
    syncCode: card.syncCode || undefined,
    mcVersion: card.mcVersion || undefined,
    loader: card.loader || undefined,
    issuedAt: card.issuedAt,
  });
}

function assertValidHttpsRelayUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Relay URL must be a valid https:// endpoint.');
  }
  const isLocalHttp =
    parsed.protocol === 'http:' &&
    (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost');
  if (parsed.protocol !== 'https:' && !isLocalHttp) {
    throw new Error('Relay endpoint must use HTTPS.');
  }
  return trimmed;
}

export class FriendsService {
  private filePath: string;
  private coopService: CoopService;
  private sessionPrivateKeyDer: Buffer | null = null;
  private relayConnected = false;
  private lastSyncAt: string | null = null;
  private lastSyncError: string | null = null;
  private currentPresence: FriendPresenceHeartbeat = { status: 'online' };

  constructor(coopService: CoopService, storagePath?: string) {
    this.coopService = coopService;
    this.filePath = storagePath || path.join(app.getPath('userData'), 'sculkdock-friends.json');
  }

  private generateKeyPair(displayName: string): {
    friendCode: string;
    publicKeySpki: string;
    privateKeyDer: Buffer;
  } {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', {
      publicKeyEncoding: { type: 'spki', format: 'der' },
      privateKeyEncoding: { type: 'pkcs8', format: 'der' },
    });
    const cleanName = this.sanitizeDisplayName(displayName);
    const suffix = crypto
      .createHash('sha256')
      .update(publicKey)
      .digest('hex')
      .slice(0, 4)
      .toUpperCase();

    return {
      friendCode: `${cleanName}#${suffix}`,
      publicKeySpki: Buffer.from(publicKey).toString('base64'),
      privateKeyDer: Buffer.from(privateKey),
    };
  }

  private sanitizeDisplayName(name: string): string {
    const clean = String(name || '')
      .trim()
      .replace(/[^A-Za-z0-9_]/g, '')
      .slice(0, 16);
    return clean.length >= 3 ? clean : 'Player';
  }

  private encryptPrivateKey(der: Buffer): string | undefined {
    this.sessionPrivateKeyDer = der;
    try {
      if (safeStorage && safeStorage.isEncryptionAvailable()) {
        return safeStorage.encryptString(der.toString('base64')).toString('base64');
      }
    } catch {
      // Fallback to session-only memory when DPAPI unavailable
    }
    return undefined;
  }

  private decryptPrivateKey(store: PersistedFriendsStore): Buffer {
    if (this.sessionPrivateKeyDer) return this.sessionPrivateKeyDer;
    if (store.encryptedPrivateKeyB64) {
      try {
        if (safeStorage && safeStorage.isEncryptionAvailable()) {
          const decoded = safeStorage.decryptString(Buffer.from(store.encryptedPrivateKeyB64, 'base64'));
          const der = Buffer.from(decoded, 'base64');
          this.sessionPrivateKeyDer = der;
          return der;
        }
      } catch {
        // Re-key safely below if DPAPI blob changed machine context
      }
    }

    const regenerated = this.generateKeyPair(store.displayName || 'Player');
    store.friendCode = regenerated.friendCode;
    store.publicKeySpki = regenerated.publicKeySpki;
    store.encryptedPrivateKeyB64 = this.encryptPrivateKey(regenerated.privateKeyDer);
    this.writeStore(store);
    return regenerated.privateKeyDer;
  }

  private readStore(): PersistedFriendsStore {
    try {
      if (fs.existsSync(this.filePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
        if (parsed?.friendCode && parsed?.publicKeySpki) {
          return {
            friendCode: String(parsed.friendCode),
            displayName: this.sanitizeDisplayName(parsed.displayName || 'Player'),
            publicKeySpki: String(parsed.publicKeySpki),
            encryptedPrivateKeyB64: parsed.encryptedPrivateKeyB64,
            sharePresence: parsed.sharePresence !== false,
            relayUrl:
              typeof parsed.relayUrl === 'string' && (parsed.relayCustomized || parsed.relayUrl)
                ? parsed.relayUrl
                : DEFAULT_FRIENDS_RELAY_URL,
            relayCustomized: Boolean(parsed.relayCustomized),
            friends: Array.isArray(parsed.friends) ? parsed.friends : [],
            incomingRequests: Array.isArray(parsed.incomingRequests) ? parsed.incomingRequests : [],
            outgoingRequests: Array.isArray(parsed.outgoingRequests) ? parsed.outgoingRequests : [],
            blockedCodes: Array.isArray(parsed.blockedCodes) ? parsed.blockedCodes : [],
          };
        }
      }
    } catch {
      // Fall through to clean identity initialization
    }

    const keys = this.generateKeyPair('Player');
    const fresh: PersistedFriendsStore = {
      friendCode: keys.friendCode,
      displayName: 'Player',
      publicKeySpki: keys.publicKeySpki,
      encryptedPrivateKeyB64: this.encryptPrivateKey(keys.privateKeyDer),
      sharePresence: true,
      relayUrl: DEFAULT_FRIENDS_RELAY_URL,
      relayCustomized: false,
      friends: [],
      incomingRequests: [],
      outgoingRequests: [],
      blockedCodes: [],
    };
    this.writeStore(fresh);
    return fresh;
  }

  private writeStore(store: PersistedFriendsStore): void {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    fs.writeFileSync(this.filePath, JSON.stringify(store, null, 2), 'utf8');
  }

  private toPublicState(store: PersistedFriendsStore): FriendsState {
    return {
      identity: {
        friendCode: store.friendCode,
        displayName: store.displayName,
        publicKeySpki: store.publicKeySpki,
        sharePresence: store.sharePresence,
        relayUrl: store.relayUrl,
      },
      friends: store.friends,
      incomingRequests: store.incomingRequests,
      outgoingRequests: store.outgoingRequests,
      blockedCodes: store.blockedCodes,
      relayConnected: Boolean(store.relayUrl) && this.relayConnected,
      lastSyncAt: this.lastSyncAt,
      lastSyncError: this.lastSyncError,
    };
  }

  private signPayload(store: PersistedFriendsStore, messageText: string): string {
    const privDer = this.decryptPrivateKey(store);
    const keyObj = crypto.createPrivateKey({ key: privDer, format: 'der', type: 'pkcs8' });
    const sig = crypto.sign(null, Buffer.from(messageText, 'utf8'), keyObj);
    return toBase64Url(sig);
  }

  public verifyFriendCardSignature(card: SignedFriendCard): boolean {
    try {
      if (!card || card.v !== 1 || !card.publicKeySpki || !card.sig) return false;
      const pubDer = Buffer.from(card.publicKeySpki, 'base64');
      const expectedSuffix = crypto
        .createHash('sha256')
        .update(pubDer)
        .digest('hex')
        .slice(0, 4)
        .toUpperCase();
      const parts = card.friendCode.split('#');
      if (parts.length !== 2 || parts[1].toUpperCase() !== expectedSuffix) {
        return false;
      }
      const keyObj = crypto.createPublicKey({ key: pubDer, format: 'der', type: 'spki' });
      const { sig, ...rest } = card;
      const canonical = canonicalCardBody(rest);
      return crypto.verify(null, Buffer.from(canonical, 'utf8'), keyObj, fromBase64Url(sig));
    } catch {
      return false;
    }
  }

  public getState(): FriendsState {
    return this.toPublicState(this.readStore());
  }

  public updateProfile(updates: { displayName?: string; sharePresence?: boolean }): FriendsState {
    const store = this.readStore();
    if (typeof updates.displayName === 'string') {
      const cleanName = this.sanitizeDisplayName(updates.displayName);
      store.displayName = cleanName;
      const suffix = store.friendCode.split('#')[1] || '0000';
      store.friendCode = `${cleanName}#${suffix}`;
    }
    if (typeof updates.sharePresence === 'boolean') {
      store.sharePresence = updates.sharePresence;
    }
    this.writeStore(store);
    return this.toPublicState(store);
  }

  public configureRelay(rawRelayUrl: string): FriendsState {
    const store = this.readStore();
    store.relayUrl = assertValidHttpsRelayUrl(rawRelayUrl);
    store.relayCustomized = true;
    if (!store.relayUrl) {
      this.relayConnected = false;
      this.lastSyncError = null;
    }
    this.writeStore(store);
    return this.toPublicState(store);
  }

  /**
   * Exports a cryptographically signed Friend Card (`SD-FR1:...`), optionally embedding live Co-Op tunnel + SD1 mod sync.
   */
  public exportMyFriendCard(liveBundle?: {
    liveAddress?: string;
    syncCode?: string;
    mcVersion?: string;
    loader?: string;
  }): string {
    const store = this.readStore();
    const unsigned: Omit<SignedFriendCard, 'sig'> = {
      v: 1,
      friendCode: store.friendCode,
      displayName: store.displayName,
      publicKeySpki: store.publicKeySpki,
      liveAddress: liveBundle?.liveAddress || undefined,
      syncCode: liveBundle?.syncCode || undefined,
      mcVersion: liveBundle?.mcVersion || undefined,
      loader: liveBundle?.loader || undefined,
      issuedAt: new Date().toISOString(),
    };
    const sig = this.signPayload(store, canonicalCardBody(unsigned));
    const fullCard: SignedFriendCard = { ...unsigned, sig };
    return `SD-FR1:${toBase64Url(Buffer.from(JSON.stringify(fullCard), 'utf8'))}`;
  }

  /**
   * Parses and verifies an imported `SD-FR1:...` Friend Card OR falls back cleanly to plain Co-Op invite / Name#TAG text.
   */
  public addFriendFromInput(rawInput: string): {
    state: FriendsState;
    mode: 'card' | 'relay_request' | 'invite_contact';
  } {
    const text = String(rawInput || '').trim();
    if (!text) {
      throw new Error('Paste a Friend Card (SD-FR1:...), Friend Code (Name#XXXX), or Co-Op invite.');
    }

    const store = this.readStore();
    const now = new Date().toISOString();

    const cardMatch = text.match(/SD-FR1:([A-Za-z0-9_-]+)/);
    if (cardMatch) {
      let card: SignedFriendCard;
      try {
        card = JSON.parse(fromBase64Url(cardMatch[1]).toString('utf8')) as SignedFriendCard;
      } catch {
        throw new Error('Corrupted Friend Card payload.');
      }

      if (!this.verifyFriendCardSignature(card)) {
        throw new Error('Friend Card signature invalid — card may have been modified.');
      }
      if (card.friendCode === store.friendCode) {
        throw new Error('You cannot add yourself as a friend.');
      }
      if (store.blockedCodes.includes(card.friendCode)) {
        throw new Error(`${card.friendCode} is currently blocked.`);
      }

      const existingIdx = store.friends.findIndex(
        (f) => f.friendCode.toLowerCase() === card.friendCode.toLowerCase()
      );

      const nextContact: FriendContact = {
        friendCode: card.friendCode,
        displayName: card.displayName,
        publicKeySpki: card.publicKeySpki,
        status: card.liveAddress ? 'hosting' : 'online',
        liveAddress: card.liveAddress,
        syncCode: card.syncCode,
        mcVersion: card.mcVersion,
        loader: card.loader,
        lastSeenAt: now,
        addedAt: existingIdx >= 0 ? store.friends[existingIdx].addedAt : now,
      };

      if (existingIdx >= 0) {
        store.friends[existingIdx] = nextContact;
      } else {
        store.friends.unshift(nextContact);
      }

      store.incomingRequests = store.incomingRequests.filter(
        (r) => r.friendCode.toLowerCase() !== card.friendCode.toLowerCase()
      );
      this.writeStore(store);
      return { state: this.toPublicState(store), mode: 'card' };
    }

    // Fallback: Co-Op invite text or plain Server IP saved as a quick Squad Friend contact
    const invite = parseCoopInviteText(text);
    if (invite) {
      const code = `Squad@${invite.host.slice(0, 10)}#${String(invite.port).slice(-4).padStart(4, '0')}`;
      const existingIdx = store.friends.findIndex((f) => f.liveAddress === invite.address);
      const nextContact: FriendContact = {
        friendCode: code,
        displayName: invite.host.split('.')[0].slice(0, 16) || 'Co-Op Friend',
        status: 'hosting',
        liveAddress: invite.address,
        syncCode: invite.syncCode,
        mcVersion: invite.mcVersion,
        loader: invite.loader,
        lastSeenAt: now,
        addedAt: existingIdx >= 0 ? store.friends[existingIdx].addedAt : now,
      };
      if (existingIdx >= 0) {
        store.friends[existingIdx] = nextContact;
      } else {
        store.friends.unshift(nextContact);
      }
      this.writeStore(store);
      return { state: this.toPublicState(store), mode: 'invite_contact' };
    }

    throw new Error(
      'Unrecognized input. Paste a Friend Card (SD-FR1:...), Name#XXXX (with Relay connected), or a Server IP:Port.'
    );
  }

  public removeFriend(friendCode: string, alsoBlock = false): FriendsState {
    const store = this.readStore();
    store.friends = store.friends.filter(
      (f) => f.friendCode.toLowerCase() !== friendCode.toLowerCase()
    );
    store.incomingRequests = store.incomingRequests.filter(
      (r) => r.friendCode.toLowerCase() !== friendCode.toLowerCase()
    );
    store.outgoingRequests = store.outgoingRequests.filter(
      (c) => c.toLowerCase() !== friendCode.toLowerCase()
    );
    if (alsoBlock && !store.blockedCodes.includes(friendCode)) {
      store.blockedCodes.push(friendCode);
    }
    this.writeStore(store);
    return this.toPublicState(store);
  }

  public async pingFriendServer(friendCode: string): Promise<FriendsState> {
    const store = this.readStore();
    const target = store.friends.find(
      (f) => f.friendCode.toLowerCase() === friendCode.toLowerCase()
    );
    if (!target || !target.liveAddress) {
      return this.toPublicState(store);
    }

    const parts = target.liveAddress.split(':');
    const host = parts[0];
    const port = Number(parts[1] || 25565);
    const ping = await this.coopService.pingMinecraftServer(host, port, 3000);

    target.latencyMs = ping.latencyMs;
    target.playersOnline = ping.playersOnline;
    target.playersMax = ping.playersMax;
    if (ping.versionName && !target.mcVersion) {
      target.mcVersion = ping.versionName;
    }
    target.status = ping.online ? 'hosting' : 'offline';
    if (ping.online) {
      target.lastSeenAt = new Date().toISOString();
    }

    this.writeStore(store);
    return this.toPublicState(store);
  }

  public setLocalPresence(heartbeat: FriendPresenceHeartbeat): void {
    this.currentPresence = { ...heartbeat };
  }

  /**
   * Sends a signed POST request to the user's configured Cloudflare Worker Relay.
   */
  private async callSignedRelay<T>(
    store: PersistedFriendsStore,
    endpointPath: string,
    bodyObj: Record<string, unknown>
  ): Promise<T> {
    if (!store.relayUrl) {
      throw new Error('No Relay Server URL configured. Running in Zero-Server Friend Card mode.');
    }

    const timestamp = Date.now();
    const bodyString = JSON.stringify({
      ...bodyObj,
      friendCode: store.friendCode,
      publicKeySpki: store.publicKeySpki,
      timestamp,
    });
    const sig = this.signPayload(store, bodyString);

    const res = await fetch(`${store.relayUrl}${endpointPath}`, {
      method: 'POST',
      signal: AbortSignal.timeout(7000),
      headers: {
        'Content-Type': 'application/json',
        'X-Sculk-Signature': sig,
      },
      body: bodyString,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(errText || `Relay returned HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  }

  public async sendRelayFriendRequest(targetFriendCode: string): Promise<FriendsState> {
    const clean = String(targetFriendCode || '').trim();
    if (!/^[A-Za-z0-9_]{3,16}#[A-Za-z0-9]{4}$/.test(clean)) {
      throw new Error('Enter a valid Friend Code like Player#4A2F');
    }

    const store = this.readStore();
    if (clean.toLowerCase() === store.friendCode.toLowerCase()) {
      throw new Error('You cannot add yourself.');
    }
    if (!store.relayUrl) {
      throw new Error(
        'Cloudflare Relay URL is not configured yet — exchange a Friend Card (SD-FR1:...) instead, or add your Relay URL in Friends -> Relay Setup!'
      );
    }

    await this.callSignedRelay(store, '/api/friends/request', {
      targetFriendCode: clean,
      displayName: store.displayName,
    });

    if (!store.outgoingRequests.includes(clean)) {
      store.outgoingRequests.push(clean);
      this.writeStore(store);
    }
    return this.syncWithRelay();
  }

  public async acceptRelayRequest(fromFriendCode: string): Promise<FriendsState> {
    const store = this.readStore();
    const reqItem = store.incomingRequests.find(
      (r) => r.friendCode.toLowerCase() === fromFriendCode.toLowerCase()
    );
    if (!reqItem) {
      throw new Error('Friend request no longer exists.');
    }

    if (store.relayUrl) {
      await this.callSignedRelay(store, '/api/friends/accept', {
        targetFriendCode: reqItem.friendCode,
        displayName: store.displayName,
      });
    }

    const now = new Date().toISOString();
    if (!store.friends.some((f) => f.friendCode.toLowerCase() === reqItem.friendCode.toLowerCase())) {
      store.friends.unshift({
        friendCode: reqItem.friendCode,
        displayName: reqItem.displayName,
        publicKeySpki: reqItem.publicKeySpki,
        status: 'online',
        lastSeenAt: now,
        addedAt: now,
      });
    }
    store.incomingRequests = store.incomingRequests.filter(
      (r) => r.friendCode.toLowerCase() !== reqItem.friendCode.toLowerCase()
    );
    this.writeStore(store);
    return store.relayUrl ? this.syncWithRelay() : this.toPublicState(store);
  }

  public async syncWithRelay(overrideHeartbeat?: FriendPresenceHeartbeat): Promise<FriendsState> {
    const store = this.readStore();
    if (!store.relayUrl) {
      return this.toPublicState(store);
    }

    const hb: FriendPresenceHeartbeat = store.sharePresence
      ? overrideHeartbeat || this.currentPresence
      : { status: 'offline', liveAddress: null, syncCode: null };

    try {
      const response = await this.callSignedRelay<{
        friends?: Array<{
          friendCode: string;
          displayName: string;
          status: FriendPresenceStatus;
          liveAddress?: string;
          syncCode?: string;
          mcVersion?: string;
          loader?: string;
          lastSeenAt?: string;
        }>;
        incomingRequests?: FriendRequestItem[];
      }>(store, '/api/presence/sync', {
        displayName: store.displayName,
        friendCodes: store.friends.map((f) => f.friendCode),
        heartbeat: hb,
      });

      const now = new Date().toISOString();
      if (Array.isArray(response.friends)) {
        const remoteMap = new Map(
          response.friends.map((rf) => [rf.friendCode.toLowerCase(), rf])
        );
        store.friends = store.friends.map((localF) => {
          const rf = remoteMap.get(localF.friendCode.toLowerCase());
          if (!rf) return localF;
          return {
            ...localF,
            displayName: rf.displayName || localF.displayName,
            status: rf.status || 'offline',
            liveAddress: rf.liveAddress || undefined,
            syncCode: rf.syncCode || localF.syncCode,
            mcVersion: rf.mcVersion || localF.mcVersion,
            loader: rf.loader || localF.loader,
            lastSeenAt: rf.lastSeenAt || now,
          };
        });
      }

      if (Array.isArray(response.incomingRequests)) {
        store.incomingRequests = response.incomingRequests.filter(
          (r) => !store.blockedCodes.includes(r.friendCode)
        );
      }

      this.relayConnected = true;
      this.lastSyncAt = now;
      this.lastSyncError = null;
      this.writeStore(store);
    } catch (err: any) {
      this.relayConnected = false;
      this.lastSyncError = err?.message || 'Could not reach Relay server.';
    }

    return this.toPublicState(store);
  }
}
