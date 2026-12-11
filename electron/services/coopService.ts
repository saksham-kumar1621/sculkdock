import fs from 'fs';
import path from 'path';
import os from 'os';
import net from 'net';
import { execFile, spawn, ChildProcess } from 'child_process';
import { promisify } from 'util';
import { BrowserWindow } from 'electron';
import { Client as Ssh2Client } from 'ssh2';
import {
  CoopSystemToolsStatus,
  CoopTunnelProvider,
  CoopTunnelState,
  LanPortCandidate,
  MinecraftServerPing,
} from '../../src/types';
import { stripAnsiSequences } from '../../src/utils/coopHelpers';

const execFileAsync = promisify(execFile);

function encodeVarInt(value: number): Buffer {
  const bytes: number[] = [];
  let v = value >>> 0;
  do {
    let temp = v & 0x7f;
    v >>>= 7;
    if (v !== 0) temp |= 0x80;
    bytes.push(temp);
  } while (v !== 0);
  return Buffer.from(bytes);
}

function readVarInt(buf: Buffer, offset: number): { value: number; nextOffset: number } | null {
  let numRead = 0;
  let result = 0;
  let byte = 0;
  do {
    if (offset + numRead >= buf.length) return null;
    byte = buf[offset + numRead];
    result |= (byte & 0x7f) << (7 * numRead);
    numRead++;
    if (numRead > 5) throw new Error('VarInt too large');
  } while ((byte & 0x80) !== 0);
  return { value: result, nextOffset: offset + numRead };
}

function extractMotdText(description: any): string {
  if (!description) return '';
  if (typeof description === 'string') {
    return description.replace(/§[0-9A-FK-ORa-fk-or]/g, '').trim();
  }
  const base = typeof description.text === 'string' ? description.text : '';
  const extra = Array.isArray(description.extra)
    ? description.extra.map((part: any) => extractMotdText(part)).join('')
    : '';
  return `${base}${extra}`.replace(/§[0-9A-FK-ORa-fk-or]/g, '').trim();
}

export class CoopService {
  private sshClient: Ssh2Client | null = null;
  private cliProcess: ChildProcess | null = null;
  private sshAskpassPath: string | null = null;
  private activeSockets = new Set<net.Socket>();
  private state: CoopTunnelState = {
    status: 'idle',
    provider: 'pinggy',
    localPort: 25565,
    publicAddress: null,
    startedAt: null,
    expiresInMinutes: null,
    activeConnections: 0,
    totalConnections: 0,
    error: null,
    logs: [],
  };

  private emitState(mainWindow: BrowserWindow | null) {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('coop:tunnel-state', this.getTunnelState());
    }
  }

  private pushLog(line: string, mainWindow: BrowserWindow | null) {
    const clean = line.trim();
    if (!clean) return;
    this.state.logs = [...this.state.logs.slice(-39), `[${new Date().toLocaleTimeString()}] ${clean}`];
    this.emitState(mainWindow);
  }

  public getTunnelState(): CoopTunnelState {
    return {
      ...this.state,
      logs: [...this.state.logs],
    };
  }

  /**
   * Queries any Minecraft Java server over standard binary Server List Ping (`0x00` + `0x01`).
   */
  public async pingMinecraftServer(host: string, port = 25565, timeoutMs = 4500): Promise<MinecraftServerPing> {
    const cleanHost = String(host || '').trim();
    const safePort = Math.max(1, Math.min(65535, Math.floor(Number(port) || 25565)));
    if (!cleanHost || !/^[A-Za-z0-9.-]{1,253}$/.test(cleanHost)) {
      return { host: cleanHost, port: safePort, online: false, latencyMs: null, error: 'Invalid host.' };
    }

    return new Promise((resolve) => {
      const started = Date.now();
      const socket = new net.Socket();
      let settled = false;
      let chunks = Buffer.alloc(0);

      const finish = (res: MinecraftServerPing) => {
        if (settled) return;
        settled = true;
        socket.destroy();
        resolve(res);
      };

      socket.setTimeout(timeoutMs);
      socket.on('timeout', () =>
        finish({ host: cleanHost, port: safePort, online: false, latencyMs: null, error: 'Connection timed out' })
      );
      socket.on('error', (err) =>
        finish({
          host: cleanHost,
          port: safePort,
          online: false,
          latencyMs: null,
          error: err.message || 'Unreachable',
        })
      );

      socket.connect(safePort, cleanHost, () => {
        const hostBuf = Buffer.from(cleanHost, 'utf8');
        const portBuf = Buffer.allocUnsafe(2);
        portBuf.writeUInt16BE(safePort, 0);

        const handshakePayload = Buffer.concat([
          encodeVarInt(0x00),
          encodeVarInt(765),
          encodeVarInt(hostBuf.length),
          hostBuf,
          portBuf,
          encodeVarInt(1), // Next state: status
        ]);
        const handshakePacket = Buffer.concat([encodeVarInt(handshakePayload.length), handshakePayload]);
        const statusRequestPacket = Buffer.from([0x01, 0x00]);
        socket.write(Buffer.concat([handshakePacket, statusRequestPacket]));
      });

      socket.on('data', (chunk) => {
        chunks = Buffer.concat([chunks, chunk]);
        try {
          const pktLen = readVarInt(chunks, 0);
          if (!pktLen || chunks.length < pktLen.nextOffset + pktLen.value) return;

          const pktId = readVarInt(chunks, pktLen.nextOffset);
          if (!pktId || pktId.value !== 0x00) {
            finish({ host: cleanHost, port: safePort, online: false, latencyMs: null, error: 'Unexpected status packet' });
            return;
          }

          const jsonLen = readVarInt(chunks, pktId.nextOffset);
          if (!jsonLen || chunks.length < jsonLen.nextOffset + jsonLen.value) return;

          const jsonStr = chunks.slice(jsonLen.nextOffset, jsonLen.nextOffset + jsonLen.value).toString('utf8');
          const parsed = JSON.parse(jsonStr);
          const latencyMs = Math.max(1, Date.now() - started);

          finish({
            host: cleanHost,
            port: safePort,
            online: true,
            latencyMs,
            versionName: parsed?.version?.name ? String(parsed.version.name) : undefined,
            protocol: typeof parsed?.version?.protocol === 'number' ? parsed.version.protocol : undefined,
            playersOnline: typeof parsed?.players?.online === 'number' ? parsed.players.online : undefined,
            playersMax: typeof parsed?.players?.max === 'number' ? parsed.players.max : undefined,
            motd: extractMotdText(parsed?.description),
          });
        } catch (err: any) {
          finish({
            host: cleanHost,
            port: safePort,
            online: false,
            latencyMs: null,
            error: err?.message || 'Failed parsing server status',
          });
        }
      });
    });
  }

  private async detectJavaListeningPorts(): Promise<number[]> {
    if (process.platform !== 'win32') return [];
    try {
      const [{ stdout: taskCsv }, { stdout: netstatOut }] = await Promise.all([
        execFileAsync('tasklist', ['/FO', 'CSV', '/NH'], { timeout: 2500 }),
        execFileAsync('netstat', ['-ano', '-p', 'TCP'], { timeout: 2500 }),
      ]);

      const javaPids = new Set<string>();
      for (const line of taskCsv.split(/\r?\n/)) {
        const m = line.match(/^"([^"]+)","(\d+)"/);
        if (!m) continue;
        const img = m[1].toLowerCase();
        if (img === 'javaw.exe' || img === 'java.exe') {
          javaPids.add(m[2]);
        }
      }
      if (javaPids.size === 0) return [];

      const ports = new Set<number>();
      for (const line of netstatOut.split(/\r?\n/)) {
        if (!line.includes('LISTENING')) continue;
        const parts = line.trim().split(/\s+/);
        if (parts.length < 5) continue;
        const pid = parts[parts.length - 1];
        if (!javaPids.has(pid)) continue;
        const localAddr = parts[1] || '';
        const colonIdx = localAddr.lastIndexOf(':');
        if (colonIdx < 0) continue;
        const port = Number(localAddr.slice(colonIdx + 1));
        if (Number.isInteger(port) && port >= 1024 && port <= 65535) {
          ports.add(port);
        }
      }
      return Array.from(ports);
    } catch {
      return [];
    }
  }

  private collectLogPortsFromRoot(
    rootPath: string,
    portSources: Map<number, { source: LanPortCandidate['source']; label: string }>,
    maxAgeMs?: number
  ): void {
    const logPath = path.join(path.resolve(rootPath), 'logs', 'latest.log');
    if (!fs.existsSync(logPath)) return;
    try {
      const stat = fs.statSync(logPath);
      if (maxAgeMs && Date.now() - stat.mtimeMs > maxAgeMs) return;
      const readBytes = Math.min(stat.size, 65536);
      const fd = fs.openSync(logPath, 'r');
      const buf = Buffer.alloc(readBytes);
      fs.readSync(fd, buf, 0, readBytes, Math.max(0, stat.size - readBytes));
      fs.closeSync(fd);

      const text = buf.toString('utf8');
      const regex = /(?:Started serving on|Local game hosted on port|Starting Minecraft server on \*?:)\s*(\d{2,5})/gi;
      let m: RegExpExecArray | null;
      while ((m = regex.exec(text)) !== null) {
        const p = Number(m[1]);
        if (p >= 1024 && p <= 65535) {
          portSources.set(p, {
            source: p === 25565 ? 'local_server' : 'latest_log',
            label: p === 25565 ? 'Dedicated Local Server' : 'Open to LAN (latest.log)',
          });
        }
      }
    } catch {
      // Ignore locked log reads
    }
  }

  /**
   * Scans `logs/latest.log` across instances plus live listening `java.exe`/`javaw.exe`
   * sockets (`1212`, random `Open to LAN` ports, and `25565`) via SLP.
   */
  public async detectLocalGamePorts(instanceRoot?: string): Promise<LanPortCandidate[]> {
    const portSources = new Map<number, { source: LanPortCandidate['source']; label: string }>();

    if (instanceRoot) {
      this.collectLogPortsFromRoot(instanceRoot, portSources);
    }

    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    const sharedLogRoots = [
      path.join(appData, '.tlauncher', 'legacy', 'Minecraft', 'game'),
      path.join(appData, '.minecraft'),
    ];
    for (const root of sharedLogRoots) {
      this.collectLogPortsFromRoot(root, portSources, 3 * 60 * 60 * 1000);
    }

    const liveJavaPorts = await this.detectJavaListeningPorts();
    for (const port of liveJavaPorts) {
      if (!portSources.has(port)) {
        portSources.set(port, {
          source: port === 25565 ? 'local_server' : 'latest_log',
          label: port === 25565 ? 'Dedicated Local Server' : 'Live Java LAN/Server',
        });
      }
    }

    if (!portSources.has(25565)) {
      portSources.set(25565, {
        source: 'local_server',
        label: 'Default MC Server Port',
      });
    }

    const candidates = await Promise.all(
      Array.from(portSources.entries()).map(async ([port, meta]) => {
        const ping = await this.pingMinecraftServer('127.0.0.1', port, 900);
        return {
          port,
          source: meta.source,
          label: meta.label,
          online: ping.online,
          motd: ping.motd,
          versionName: ping.versionName,
        };
      })
    );

    candidates.sort((a, b) => Number(b.online) - Number(a.online) || a.port - b.port);
    return candidates;
  }

  private async findExecutableOnPath(cmdName: string): Promise<string | null> {
    try {
      const { stdout } = await execFileAsync('where.exe', [cmdName], { timeout: 3000 });
      const firstLine = stdout.split(/\r?\n/).find((l) => l.trim().length > 0);
      return firstLine ? firstLine.trim() : null;
    } catch {
      return null;
    }
  }

  public async probeSystemTools(): Promise<CoopSystemToolsStatus> {
    const [borePath, playitOnPath] = await Promise.all([
      this.findExecutableOnPath('bore.exe'),
      this.findExecutableOnPath('playit.exe'),
    ]);

    const commonPlayitPaths = [
      playitOnPath,
      path.join(process.env.ProgramFiles || 'C:\\Program Files', 'playit_gg', 'bin', 'playit.exe'),
      path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'playit_gg', 'bin', 'playit.exe'),
    ].filter(Boolean) as string[];

    const resolvedPlayit = commonPlayitPaths.find((p) => fs.existsSync(p)) || null;

    return {
      pinggyBuiltinReady: true,
      boreInstalled: Boolean(borePath),
      borePath,
      playitInstalled: Boolean(resolvedPlayit),
      playitPath: resolvedPlayit,
    };
  }

  /**
   * Starts a live TCP tunnel (`pinggy` built-in pure JS SSH2 or installed `bore` CLI)
   * pointing to `127.0.0.1:<localPort>`.
   */
  public async startTunnel(
    provider: CoopTunnelProvider,
    localPort: number,
    pinggyToken: string | undefined,
    mainWindow: BrowserWindow | null
  ): Promise<CoopTunnelState> {
    const safePort = Math.floor(Number(localPort));
    if (!Number.isInteger(safePort) || safePort < 1 || safePort > 65535) {
      throw new Error('Local port must be between 1 and 65535.');
    }

    await this.stopTunnel(mainWindow);

    this.state = {
      status: 'connecting',
      provider,
      localPort: safePort,
      publicAddress: null,
      startedAt: new Date().toISOString(),
      expiresInMinutes: null,
      activeConnections: 0,
      totalConnections: 0,
      error: null,
      logs: [`Connecting ${provider.toUpperCase()} tunnel -> 127.0.0.1:${safePort}...`],
    };
    this.emitState(mainWindow);

    if (provider === 'bore') {
      return this.startBoreTunnel(safePort, mainWindow);
    }
    return this.startPinggyTunnel(safePort, pinggyToken, mainWindow);
  }

  private cleanupAskpassFile(): void {
    if (!this.sshAskpassPath) return;
    try {
      if (fs.existsSync(this.sshAskpassPath)) {
        fs.unlinkSync(this.sshAskpassPath);
      }
    } catch {
      // ignore temp cleanup failure
    }
    this.sshAskpassPath = null;
  }

  private async resolveWindowsOpenSshExe(): Promise<string | null> {
    if (process.platform === 'win32') {
      const sys32Ssh = path.join(
        process.env.SystemRoot || 'C:\\Windows',
        'System32',
        'OpenSSH',
        'ssh.exe'
      );
      if (fs.existsSync(sys32Ssh)) return sys32Ssh;
      return this.findExecutableOnPath('ssh.exe');
    }
    return this.findExecutableOnPath('ssh');
  }

  private async startPinggyTunnel(
    localPort: number,
    pinggyToken: string | undefined,
    mainWindow: BrowserWindow | null
  ): Promise<CoopTunnelState> {
    const cleanToken = pinggyToken?.replace(/[^A-Za-z0-9_-]/g, '').trim();
    const localProbe = await this.pingMinecraftServer('127.0.0.1', localPort, 500);
    if (!localProbe.online) {
      this.pushLog(
        `Warning: 127.0.0.1:${localPort} did not answer Minecraft ping yet (${localProbe.error || 'offline'}). Ensure Open to LAN or server is running on :${localPort}.`,
        mainWindow
      );
    } else {
      this.pushLog(
        `Verified local Minecraft server on 127.0.0.1:${localPort} (${localProbe.versionName || 'Online'}).`,
        mainWindow
      );
    }

    const sshExe = await this.resolveWindowsOpenSshExe();
    if (sshExe) {
      try {
        return await this.startPinggyOpenSsh(sshExe, localPort, cleanToken, mainWindow);
      } catch (cliErr: any) {
        this.pushLog(
          `Native OpenSSH fallback triggered (${cliErr?.message || 'error'}); trying pure-JS SSH2...`,
          mainWindow
        );
      }
    }

    return this.startPinggySsh2Fallback(localPort, cleanToken, mainWindow);
  }

  private startPinggyOpenSsh(
    sshExe: string,
    localPort: number,
    cleanToken: string | undefined,
    mainWindow: BrowserWindow | null
  ): Promise<CoopTunnelState> {
    const targetHost = cleanToken ? 'a.pinggy.io' : 'free.pinggy.io';
    const targetUser = cleanToken ? `${cleanToken}+tcp` : 'qr+tcp';

    const askpassFile = path.join(os.tmpdir(), `sculkdock-ssh-askpass-${process.pid}-${Date.now()}.cmd`);
    fs.writeFileSync(askpassFile, '@echo off\r\necho.\r\n', 'ascii');
    this.sshAskpassPath = askpassFile;

    return new Promise((resolve, reject) => {
      const args = [
        '-tt',
        '-p',
        '443',
        '-o',
        'StrictHostKeyChecking=no',
        '-o',
        process.platform === 'win32' ? 'UserKnownHostsFile=NUL' : 'UserKnownHostsFile=/dev/null',
        '-o',
        'PubkeyAuthentication=no',
        '-o',
        'PreferredAuthentications=keyboard-interactive,password',
        '-o',
        'ServerAliveInterval=15',
        '-o',
        'ServerAliveCountMax=3',
        '-o',
        'ExitOnForwardFailure=yes',
        '-R',
        `0:127.0.0.1:${localPort}`,
        `${targetUser}@${targetHost}`,
      ];

      this.pushLog(`Connecting via native OpenSSH (${targetUser}@${targetHost}:443)...`, mainWindow);

      const proc = spawn(sshExe, args, {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
        shell: false,
        env: {
          ...process.env,
          SSH_ASKPASS: askpassFile,
          SSH_ASKPASS_REQUIRE: 'force',
          DISPLAY: 'none:0',
        },
      });
      this.cliProcess = proc;

      let settled = false;
      let textBuffer = '';

      const timeout = setTimeout(() => {
        if (!settled && this.state.status !== 'online') {
          const msg = 'Timed out waiting for OpenSSH Pinggy public address.';
          this.state.status = 'error';
          this.state.error = msg;
          this.pushLog(msg, mainWindow);
          proc.kill();
          this.cleanupAskpassFile();
          settled = true;
          reject(new Error(msg));
        }
      }, 14000);

      const handleChunk = (buf: Buffer) => {
        const clean = stripAnsiSequences(buf.toString('utf8'));
        textBuffer += clean;
        const match = textBuffer.match(/tcp:\/\/([a-zA-Z0-9.-]+:\d{2,5})/);
        if (match && match[1]) {
          const publicAddr = match[1];
          if (this.state.publicAddress !== publicAddr) {
            this.state.status = 'online';
            this.state.publicAddress = publicAddr;
            this.state.expiresInMinutes = cleanToken ? null : 60;
            this.pushLog(`LIVE PUBLIC IP (OpenSSH -> 127.0.0.1:${localPort}): ${publicAddr}`, mainWindow);
            if (!settled) {
              settled = true;
              clearTimeout(timeout);
              resolve(this.getTunnelState());
            }
          }
        }
        if (textBuffer.length > 8192) {
          textBuffer = textBuffer.slice(-4096);
        }
      };

      proc.stdout?.on('data', handleChunk);
      proc.stderr?.on('data', handleChunk);
      proc.on('error', (err) => {
        this.cleanupAskpassFile();
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          reject(err);
        }
      });
      proc.on('exit', (code) => {
        this.cleanupAskpassFile();
        if (this.cliProcess === proc) {
          this.cliProcess = null;
          if (!settled) {
            settled = true;
            clearTimeout(timeout);
            reject(new Error(`OpenSSH exited early with code ${code ?? 1}`));
            return;
          }
          if (this.state.status !== 'idle') {
            this.state.status = 'idle';
            this.state.publicAddress = null;
            this.state.activeConnections = 0;
            this.pushLog(`Pinggy OpenSSH tunnel closed (exit ${code ?? 0}).`, mainWindow);
          }
        }
      });
    });
  }

  private async startPinggySsh2Fallback(
    localPort: number,
    cleanToken: string | undefined,
    mainWindow: BrowserWindow | null
  ): Promise<CoopTunnelState> {
    const sshHost = cleanToken ? 'a.pinggy.io' : 'free.pinggy.io';
    const sshUser = cleanToken ? `${cleanToken}+tcp` : 'tcp';

    return new Promise((resolve, reject) => {
      const conn = new Ssh2Client();
      this.sshClient = conn;
      let resolved = false;
      let textBuffer = '';

      const timeout = setTimeout(() => {
        if (!resolved && this.state.status !== 'online') {
          const msg = 'Timed out waiting for Pinggy public address.';
          this.state.status = 'error';
          this.state.error = msg;
          this.pushLog(msg, mainWindow);
          conn.end();
          resolved = true;
          reject(new Error(msg));
        }
      }, 15000);

      conn
        .on('ready', () => {
          this.pushLog(`Authenticated with Pinggy relay (${sshHost}:443).`, mainWindow);
          conn.forwardIn('', 0, (err) => {
            if (err) {
              this.pushLog(`Reverse forward failed: ${err.message}`, mainWindow);
            }
          });

          conn.shell({ term: 'xterm-256color', cols: 120, rows: 24 }, (err, stream) => {
            if (err) {
              this.pushLog(`Shell UI stream error: ${err.message}`, mainWindow);
              return;
            }
            stream.on('data', (chunk: Buffer) => {
              textBuffer += stripAnsiSequences(chunk.toString('utf8'));
              const match = textBuffer.match(/tcp:\/\/([a-zA-Z0-9.-]+:\d{2,5})/);
              if (match && match[1]) {
                const publicAddr = match[1];
                if (this.state.publicAddress !== publicAddr) {
                  this.state.status = 'online';
                  this.state.publicAddress = publicAddr;
                  this.state.expiresInMinutes = cleanToken ? null : 60;
                  this.pushLog(`LIVE PUBLIC IP (JS SSH2 -> 127.0.0.1:${localPort}): ${publicAddr}`, mainWindow);
                  if (!resolved) {
                    resolved = true;
                    clearTimeout(timeout);
                    resolve(this.getTunnelState());
                  }
                }
              }
              if (textBuffer.length > 8192) {
                textBuffer = textBuffer.slice(-4096);
              }
            });
          });
        })
        .on('tcp connection', (_info, accept, rejectConn) => {
          const remote = accept();
          if (!remote) {
            rejectConn();
            return;
          }
          const local = net.connect(localPort, '127.0.0.1');
          local.setNoDelay(true);
          this.activeSockets.add(local);
          this.state.activeConnections += 1;
          this.state.totalConnections += 1;
          this.emitState(mainWindow);

          let cleaned = false;
          const cleanupPair = () => {
            if (cleaned) return;
            cleaned = true;
            if (this.activeSockets.has(local)) {
              this.activeSockets.delete(local);
              this.state.activeConnections = Math.max(0, this.state.activeConnections - 1);
              this.emitState(mainWindow);
            }
            remote.destroy();
            local.destroy();
          };

          local.once('error', (err) => {
            this.pushLog(`Local forward 127.0.0.1:${localPort} error: ${err.message}`, mainWindow);
            cleanupPair();
          });
          remote.once('error', () => {
            cleanupPair();
          });
          local.once('close', cleanupPair);
          remote.once('close', cleanupPair);
          remote.pipe(local);
          local.pipe(remote);
        })
        .on('keyboard-interactive', (_n, _i, _l, _p, finish) => finish(['']))
        .on('error', (err) => {
          const msg = err?.message || 'Pinggy SSH tunnel error.';
          this.state.status = 'error';
          this.state.error = msg;
          this.pushLog(msg, mainWindow);
          if (!resolved) {
            resolved = true;
            clearTimeout(timeout);
            reject(new Error(msg));
          }
        })
        .on('close', () => {
          if (this.sshClient === conn) {
            this.sshClient = null;
            if (this.state.status !== 'idle') {
              this.state.status = 'idle';
              this.state.publicAddress = null;
              this.state.activeConnections = 0;
              this.pushLog('Pinggy tunnel closed.', mainWindow);
            }
          }
        })
        .connect({
          host: sshHost,
          port: 443,
          username: sshUser,
          password: '',
          tryKeyboard: true,
          keepaliveInterval: 15000,
          readyTimeout: 12000,
        });
    });
  }

  private async startBoreTunnel(localPort: number, mainWindow: BrowserWindow | null): Promise<CoopTunnelState> {
    const tools = await this.probeSystemTools();
    if (!tools.boreInstalled || !tools.borePath) {
      const msg = 'bore.exe not found on PATH. Install Bore CLI or use Pinggy (Built-in).';
      this.state.status = 'error';
      this.state.error = msg;
      this.emitState(mainWindow);
      throw new Error(msg);
    }

    return new Promise((resolve, reject) => {
      const proc = spawn(tools.borePath!, ['local', String(localPort), '--to', 'bore.pub'], {
        shell: false,
      });
      this.cliProcess = proc;
      let resolved = false;

      const timeout = setTimeout(() => {
        if (!resolved && this.state.status !== 'online') {
          const msg = 'Timed out waiting for bore.pub port assignment.';
          this.state.status = 'error';
          this.state.error = msg;
          this.pushLog(msg, mainWindow);
          proc.kill();
          resolved = true;
          reject(new Error(msg));
        }
      }, 15000);

      const handleChunk = (buf: Buffer) => {
        const line = stripAnsiSequences(buf.toString('utf8'));
        const m = line.match(/listening at ([a-zA-Z0-9.-]+:\d{2,5})/i);
        if (m && m[1]) {
          this.state.status = 'online';
          this.state.publicAddress = m[1];
          this.pushLog(`LIVE PUBLIC IP: ${m[1]}`, mainWindow);
          if (!resolved) {
            resolved = true;
            clearTimeout(timeout);
            resolve(this.getTunnelState());
          }
        } else {
          this.pushLog(line, mainWindow);
        }
      };

      proc.stdout?.on('data', handleChunk);
      proc.stderr?.on('data', handleChunk);
      proc.on('error', (err) => {
        this.state.status = 'error';
        this.state.error = err.message;
        this.pushLog(err.message, mainWindow);
        if (!resolved) {
          resolved = true;
          clearTimeout(timeout);
          reject(err);
        }
      });
      proc.on('exit', () => {
        if (this.cliProcess === proc) {
          this.cliProcess = null;
          if (this.state.status !== 'idle') {
            this.state.status = 'idle';
            this.state.publicAddress = null;
            this.pushLog('Bore tunnel exited.', mainWindow);
          }
        }
      });
    });
  }

  public async stopTunnel(mainWindow: BrowserWindow | null = null): Promise<CoopTunnelState> {
    for (const sock of this.activeSockets) {
      sock.destroy();
    }
    this.activeSockets.clear();

    if (this.sshClient) {
      const client = this.sshClient;
      this.sshClient = null;
      try {
        client.end();
      } catch {
        // ignore close failure
      }
    }

    if (this.cliProcess) {
      const proc = this.cliProcess;
      this.cliProcess = null;
      try {
        proc.kill();
      } catch {
        // ignore kill failure
      }
    }

    this.cleanupAskpassFile();

    this.state = {
      ...this.state,
      status: 'idle',
      publicAddress: null,
      startedAt: null,
      expiresInMinutes: null,
      activeConnections: 0,
      error: null,
    };
    this.emitState(mainWindow);
    return this.getTunnelState();
  }
}
