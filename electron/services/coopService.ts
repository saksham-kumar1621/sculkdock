import fs from 'fs';
import path from 'path';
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

  /**
   * Scans `logs/latest.log` for dynamic `Open to LAN` ports (`Started serving on XXXXX`)
   * and probes standard local ports (`25565` + detected ports) via SLP.
   */
  public async detectLocalGamePorts(instanceRoot?: string): Promise<LanPortCandidate[]> {
    const portSources = new Map<number, { source: LanPortCandidate['source']; label: string }>();

    if (instanceRoot) {
      const logPath = path.join(path.resolve(instanceRoot), 'logs', 'latest.log');
      if (fs.existsSync(logPath)) {
        try {
          const stat = fs.statSync(logPath);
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

  private async startPinggyTunnel(
    localPort: number,
    pinggyToken: string | undefined,
    mainWindow: BrowserWindow | null
  ): Promise<CoopTunnelState> {
    const cleanToken = pinggyToken?.replace(/[^A-Za-z0-9_-]/g, '').trim();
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
          this.pushLog('Authenticated with Pinggy relay (a.pinggy.io:443).', mainWindow);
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
                  this.pushLog(`LIVE PUBLIC IP: ${publicAddr}`, mainWindow);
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
          const local = net.connect(localPort, '127.0.0.1');
          this.activeSockets.add(local);
          this.state.activeConnections += 1;
          this.state.totalConnections += 1;
          this.emitState(mainWindow);

          const cleanupPair = () => {
            if (this.activeSockets.has(local)) {
              this.activeSockets.delete(local);
              this.state.activeConnections = Math.max(0, this.state.activeConnections - 1);
              this.emitState(mainWindow);
            }
            remote.destroy();
            local.destroy();
          };

          local.on('error', () => {
            cleanupPair();
          });
          remote.on('error', () => {
            cleanupPair();
          });
          local.on('close', cleanupPair);
          remote.on('close', cleanupPair);
          remote.pipe(local);
          local.pipe(remote);

          if (!remote) rejectConn();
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
          host: 'a.pinggy.io',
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
