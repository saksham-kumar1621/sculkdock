import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { app, BrowserWindow, safeStorage } from 'electron';
import { AccountsState, MinecraftAccount } from '../../src/types';

const MS_CLIENT_ID = '00000000402b5328';
const MS_REDIRECT_URI = 'https://login.live.com/oauth20_desktop.srf';
const MS_AUTH_URL =
  `https://login.live.com/oauth20_authorize.srf` +
  `?client_id=${MS_CLIENT_ID}` +
  `&response_type=code` +
  `&redirect_uri=${encodeURIComponent(MS_REDIRECT_URI)}` +
  `&scope=${encodeURIComponent('service::user.auth.xboxlive.com::MBI_SSL')}`;

interface StoredSecretBundle {
  encryptedBase64?: string;
}

interface AccountSecrets {
  mcAccessToken: string;
  msRefreshToken?: string;
}

interface PersistedAccountsFile {
  activeAccountId: string | null;
  accounts: MinecraftAccount[];
  secrets: Record<string, StoredSecretBundle>;
}

/**
 * Generates Mojang/Bukkit standard deterministic Version-3 Offline UUID (`OfflinePlayer:<username>`).
 */
export function computeOfflineMinecraftUuid(username: string): string {
  const hash = crypto.createHash('md5').update(`OfflinePlayer:${username}`, 'utf8').digest();
  hash[6] = (hash[6] & 0x0f) | 0x30;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export class AccountService {
  private filePath: string;
  private sessionSecrets = new Map<string, AccountSecrets>();

  constructor(storagePath?: string) {
    if (storagePath) {
      this.filePath = storagePath;
    } else {
      this.filePath = path.join(app.getPath('userData'), 'sculkdock-accounts.json');
    }
  }

  private readStore(): PersistedAccountsFile {
    try {
      if (fs.existsSync(this.filePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
        return {
          activeAccountId: typeof parsed?.activeAccountId === 'string' ? parsed.activeAccountId : null,
          accounts: Array.isArray(parsed?.accounts) ? parsed.accounts : [],
          secrets: parsed?.secrets && typeof parsed.secrets === 'object' ? parsed.secrets : {},
        };
      }
    } catch {
      // Fallback to clean store
    }
    return { activeAccountId: null, accounts: [], secrets: {} };
  }

  private writeStore(store: PersistedAccountsFile): void {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    fs.writeFileSync(this.filePath, JSON.stringify(store, null, 2), 'utf8');
  }

  private saveAccountSecret(store: PersistedAccountsFile, accountId: string, secret: AccountSecrets): void {
    this.sessionSecrets.set(accountId, secret);
    try {
      if (safeStorage && safeStorage.isEncryptionAvailable()) {
        const encrypted = safeStorage.encryptString(JSON.stringify(secret));
        store.secrets[accountId] = { encryptedBase64: encrypted.toString('base64') };
      }
    } catch {
      // If OS keyring/DPAPI is unavailable, keep token strictly in RAM for this session
    }
  }

  private loadAccountSecret(store: PersistedAccountsFile, accountId: string): AccountSecrets | null {
    const inMem = this.sessionSecrets.get(accountId);
    if (inMem) return inMem;

    const bundle = store.secrets[accountId];
    if (!bundle?.encryptedBase64) return null;

    try {
      if (safeStorage && safeStorage.isEncryptionAvailable()) {
        const decrypted = safeStorage.decryptString(Buffer.from(bundle.encryptedBase64, 'base64'));
        const parsed = JSON.parse(decrypted) as AccountSecrets;
        this.sessionSecrets.set(accountId, parsed);
        return parsed;
      }
    } catch {
      return null;
    }
    return null;
  }

  public getAccountsState(): AccountsState {
    const store = this.readStore();
    if (store.accounts.length === 0) {
      return this.addOfflineAccount('Player');
    }
    return {
      activeAccountId: store.activeAccountId || store.accounts[0]?.id || null,
      accounts: store.accounts,
    };
  }

  /**
   * Zero-login instant offline player switcher used directly from the Bottom Play Bar.
   */
  public setQuickOfflineUsername(rawUsername: string): AccountsState {
    return this.addOfflineAccount(rawUsername);
  }

  public selectAccount(accountId: string): AccountsState {
    const store = this.readStore();
    const target = store.accounts.find((a) => a.id === accountId);
    if (!target) {
      throw new Error('Selected Minecraft account no longer exists.');
    }
    target.lastUsedAt = new Date().toISOString();
    store.activeAccountId = accountId;
    this.writeStore(store);
    return { activeAccountId: store.activeAccountId, accounts: store.accounts };
  }

  public removeAccount(accountId: string): AccountsState {
    const store = this.readStore();
    store.accounts = store.accounts.filter((a) => a.id !== accountId);
    delete store.secrets[accountId];
    this.sessionSecrets.delete(accountId);
    if (store.activeAccountId === accountId) {
      store.activeAccountId = store.accounts[0]?.id ?? null;
    }
    this.writeStore(store);
    return { activeAccountId: store.activeAccountId, accounts: store.accounts };
  }

  public addOfflineAccount(rawUsername: string): AccountsState {
    const username = String(rawUsername || '').trim();
    if (!/^[A-Za-z0-9_]{3,16}$/.test(username)) {
      throw new Error('Username must be 3–16 characters (letters, numbers, or underscore only).');
    }

    const store = this.readStore();
    const existing = store.accounts.find(
      (a) => a.type === 'offline' && a.username.toLowerCase() === username.toLowerCase()
    );
    const now = new Date().toISOString();

    if (existing) {
      existing.lastUsedAt = now;
      store.activeAccountId = existing.id;
      this.writeStore(store);
      return { activeAccountId: store.activeAccountId, accounts: store.accounts };
    }

    const uuid = computeOfflineMinecraftUuid(username);
    const newAccount: MinecraftAccount = {
      id: `offline_${uuid}`,
      type: 'offline',
      username,
      uuid,
      avatarUrl: `https://minotar.net/helm/${encodeURIComponent(username)}/64.png`,
      addedAt: now,
      lastUsedAt: now,
    };

    store.accounts.push(newAccount);
    store.activeAccountId = newAccount.id;
    this.writeStore(store);
    return { activeAccountId: store.activeAccountId, accounts: store.accounts };
  }

  /**
   * Opens a sandboxed Microsoft Live OAuth sign-in popup and completes Xbox Live -> XSTS -> Minecraft token exchange.
   */
  public async signInWithMicrosoft(parentWindow: BrowserWindow | null): Promise<AccountsState> {
    const authCode = await this.openMicrosoftAuthWindow(parentWindow);
    const msTokens = await this.exchangeMicrosoftCode(authCode);
    const mcSession = await this.authenticateMinecraftWithMsToken(msTokens.access_token);

    const store = this.readStore();
    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + Math.max(300, mcSession.expiresIn - 120) * 1000).toISOString();
    const id = `ms_${mcSession.uuid}`;

    const account: MinecraftAccount = {
      id,
      type: 'microsoft',
      username: mcSession.username,
      uuid: mcSession.uuid,
      avatarUrl: `https://crafatar.com/avatars/${mcSession.uuid.replace(/-/g, '')}?size=64&overlay`,
      addedAt: now,
      lastUsedAt: now,
      expiresAt,
    };

    const idx = store.accounts.findIndex((a) => a.id === id);
    if (idx >= 0) {
      store.accounts[idx] = { ...store.accounts[idx], ...account };
    } else {
      store.accounts.push(account);
    }

    store.activeAccountId = id;
    this.saveAccountSecret(store, id, {
      mcAccessToken: mcSession.mcAccessToken,
      msRefreshToken: msTokens.refresh_token,
    });
    this.writeStore(store);
    return { activeAccountId: store.activeAccountId, accounts: store.accounts };
  }

  private openMicrosoftAuthWindow(parentWindow: BrowserWindow | null): Promise<string> {
    return new Promise((resolve, reject) => {
      let settled = false;
      const win = new BrowserWindow({
        width: 520,
        height: 680,
        parent: parentWindow && !parentWindow.isDestroyed() ? parentWindow : undefined,
        modal: Boolean(parentWindow && !parentWindow.isDestroyed()),
        title: 'Sign in with Microsoft — SculkDock',
        autoHideMenuBar: true,
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true,
          sandbox: true,
          partition: 'sculkdock-ms-auth',
        },
      });

      const handleRedirectUrl = (urlStr: string) => {
        if (settled || !urlStr.startsWith(MS_REDIRECT_URI)) return;
        try {
          const parsed = new URL(urlStr);
          const code = parsed.searchParams.get('code');
          const err = parsed.searchParams.get('error');
          const errDesc = parsed.searchParams.get('error_description');
          if (err) {
            settled = true;
            win.close();
            reject(new Error(errDesc || `Microsoft sign-in error: ${err}`));
            return;
          }
          if (code) {
            settled = true;
            win.close();
            resolve(code);
          }
        } catch {
          // ignore malformed intermediate navigation
        }
      };

      win.webContents.on('will-redirect', (_e, url) => handleRedirectUrl(url));
      win.webContents.on('did-navigate', (_e, url) => handleRedirectUrl(url));
      win.on('closed', () => {
        if (!settled) {
          settled = true;
          reject(new Error('Microsoft sign-in window was closed before completing authentication.'));
        }
      });

      win.loadURL(MS_AUTH_URL).catch((err) => {
        if (!settled) {
          settled = true;
          win.close();
          reject(err);
        }
      });
    });
  }

  private async exchangeMicrosoftCode(code: string): Promise<{ access_token: string; refresh_token?: string }> {
    const body = new URLSearchParams({
      client_id: MS_CLIENT_ID,
      code,
      grant_type: 'authorization_code',
      redirect_uri: MS_REDIRECT_URI,
      scope: 'service::user.auth.xboxlive.com::MBI_SSL',
    });

    const res = await fetch('https://login.live.com/oauth20_token.srf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (!res.ok) {
      throw new Error(`Microsoft token exchange failed (HTTP ${res.status})`);
    }
    return (await res.json()) as { access_token: string; refresh_token?: string };
  }

  private async refreshMicrosoftToken(refreshToken: string): Promise<{ access_token: string; refresh_token?: string }> {
    const body = new URLSearchParams({
      client_id: MS_CLIENT_ID,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
      redirect_uri: MS_REDIRECT_URI,
      scope: 'service::user.auth.xboxlive.com::MBI_SSL',
    });

    const res = await fetch('https://login.live.com/oauth20_token.srf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (!res.ok) {
      throw new Error(`Microsoft session expired (HTTP ${res.status}). Please sign in again.`);
    }
    return (await res.json()) as { access_token: string; refresh_token?: string };
  }

  private async authenticateMinecraftWithMsToken(msAccessToken: string): Promise<{
    username: string;
    uuid: string;
    mcAccessToken: string;
    expiresIn: number;
  }> {
    // 1. Xbox Live User Authenticate
    const xblRes = await fetch('https://user.auth.xboxlive.com/user/authenticate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        Properties: {
          AuthMethod: 'RPS',
          SiteName: 'user.auth.xboxlive.com',
          RpsTicket: msAccessToken,
        },
        RelyingParty: 'http://auth.xboxlive.com',
        TokenType: 'JWT',
      }),
    });
    if (!xblRes.ok) {
      throw new Error(`Xbox Live authentication failed (HTTP ${xblRes.status})`);
    }
    const xblData: any = await xblRes.json();
    const xblToken = xblData?.Token;
    const userHash = xblData?.DisplayClaims?.xui?.[0]?.uhs;
    if (!xblToken || !userHash) {
      throw new Error('Xbox Live returned an incomplete token response.');
    }

    // 2. XSTS Authorize for Minecraft Services
    const xstsRes = await fetch('https://xsts.auth.xboxlive.com/xsts/authorize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        Properties: {
          SandboxId: 'RETAIL',
          UserTokens: [xblToken],
        },
        RelyingParty: 'rp://api.minecraftservices.com/',
        TokenType: 'JWT',
      }),
    });
    if (!xstsRes.ok) {
      const errBody: any = await xstsRes.json().catch(() => ({}));
      if (errBody?.XErr === 2148916233) {
        throw new Error('This Microsoft account does not have an Xbox Live profile yet.');
      }
      if (errBody?.XErr === 2148916238) {
        throw new Error('Child accounts must be added to a Microsoft Family before playing Minecraft.');
      }
      throw new Error(`XSTS authorization failed (HTTP ${xstsRes.status})`);
    }
    const xstsData: any = await xstsRes.json();
    const xstsToken = xstsData?.Token;
    if (!xstsToken) {
      throw new Error('XSTS did not return a valid session token.');
    }

    // 3. Minecraft Services Login with Xbox
    const mcAuthRes = await fetch('https://api.minecraftservices.com/authentication/login_with_xbox', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        identityToken: `XBL3.0 x=${userHash};${xstsToken}`,
      }),
    });
    if (!mcAuthRes.ok) {
      throw new Error(`Minecraft authentication failed (HTTP ${mcAuthRes.status})`);
    }
    const mcAuthData: any = await mcAuthRes.json();
    const mcAccessToken = mcAuthData?.access_token;
    const expiresIn = Number(mcAuthData?.expires_in) || 86400;
    if (!mcAccessToken) {
      throw new Error('Minecraft services rejected login.');
    }

    // 4. Fetch Owned Minecraft Java Profile (verifies ownership)
    const profRes = await fetch('https://api.minecraftservices.com/minecraft/profile', {
      headers: { Authorization: `Bearer ${mcAccessToken}` },
    });
    if (profRes.status === 404) {
      throw new Error('This Microsoft account does not own Minecraft: Java Edition. Use Offline Local mode for LAN/testing.');
    }
    if (!profRes.ok) {
      throw new Error(`Could not fetch Minecraft profile (HTTP ${profRes.status})`);
    }
    const profile: any = await profRes.json();
    const rawId = String(profile?.id || '').replace(/-/g, '');
    const formattedUuid =
      rawId.length === 32
        ? `${rawId.slice(0, 8)}-${rawId.slice(8, 12)}-${rawId.slice(12, 16)}-${rawId.slice(16, 20)}-${rawId.slice(20, 32)}`
        : String(profile?.id || '');

    return {
      username: String(profile?.name || 'Player'),
      uuid: formattedUuid,
      mcAccessToken,
      expiresIn,
    };
  }

  /**
   * Resolves runtime CLI credentials (`username`, `uuid`, `accessToken`, `userType`) for launching Minecraft,
   * automatically refreshing expired Microsoft tokens cleanly if possible.
   */
  public async getLaunchCredentials(): Promise<{
    account: MinecraftAccount;
    username: string;
    uuid: string;
    accessToken: string;
    userType: 'msa' | 'legacy';
  }> {
    let store = this.readStore();
    if (store.accounts.length === 0) {
      this.addOfflineAccount('Player');
      store = this.readStore();
    }
    const active =
      store.accounts.find((a) => a.id === store.activeAccountId) || store.accounts[0];

    if (!active) {
      throw new Error('Could not initialize local player profile.');
    }

    if (active.type === 'offline') {
      return {
        account: active,
        username: active.username,
        uuid: active.uuid,
        accessToken: '0',
        userType: 'legacy',
      };
    }

    const secrets = this.loadAccountSecret(store, active.id);
    if (!secrets) {
      throw new Error(`Session for ${active.username} could not be decrypted. Please sign in with Microsoft again.`);
    }

    const isExpired =
      !active.expiresAt || new Date(active.expiresAt).getTime() <= Date.now();

    if (isExpired && secrets.msRefreshToken) {
      const refreshed = await this.refreshMicrosoftToken(secrets.msRefreshToken);
      const mcSession = await this.authenticateMinecraftWithMsToken(refreshed.access_token);
      active.expiresAt = new Date(
        Date.now() + Math.max(300, mcSession.expiresIn - 120) * 1000
      ).toISOString();
      active.lastUsedAt = new Date().toISOString();
      this.saveAccountSecret(store, active.id, {
        mcAccessToken: mcSession.mcAccessToken,
        msRefreshToken: refreshed.refresh_token || secrets.msRefreshToken,
      });
      this.writeStore(store);

      return {
        account: active,
        username: mcSession.username,
        uuid: mcSession.uuid,
        accessToken: mcSession.mcAccessToken,
        userType: 'msa',
      };
    }

    if (!secrets.mcAccessToken) {
      throw new Error(`Session expired for ${active.username}. Please sign in again.`);
    }

    return {
      account: active,
      username: active.username,
      uuid: active.uuid,
      accessToken: secrets.mcAccessToken,
      userType: 'msa',
    };
  }
}
