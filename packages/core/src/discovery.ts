import net from 'node:net';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export const COMMON_DEV_PORTS = [
  3000, 3001, 4000, 4200, 5000, 5173, 8000, 8080, 8081, 8888, 9000, 1234, 1420, 19006
];

export interface DiscoveredServer {
  host: string;
  port: number;
  pid?: number;
  processName?: string;
}

export interface DiscoveryOptions {
  ports?: number[];
  host?: string;
  timeoutMs?: number;
  portChecker?: (host: string, port: number, timeoutMs: number) => Promise<boolean>;
  processDetector?: (port: number) => Promise<{ pid?: number; processName?: string }>;
}

export function defaultPortChecker(host: string, port: number, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let done = false;
    const finish = (result: boolean) => {
      if (done) return;
      done = true;
      socket.destroy();
      resolve(result);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
    socket.connect(port, host);
  });
}

export async function defaultProcessDetector(port: number): Promise<{ pid?: number; processName?: string }> {
  try {
    const { stdout } = await execFileAsync('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-t']);
    const pid = parseInt(stdout.trim().split('\n')[0] ?? '', 10);
    if (!Number.isFinite(pid)) return {};
    let processName: string | undefined;
    try {
      const { stdout: psOut } = await execFileAsync('ps', ['-p', String(pid), '-o', 'comm=']);
      processName = psOut.trim().split('/').pop() || undefined;
    } catch {
      // process may have exited; keep pid only
    }
    return { pid, processName };
  } catch {
    return {};
  }
}

export async function discoverServers(options: DiscoveryOptions = {}): Promise<DiscoveredServer[]> {
  const ports = options.ports ?? COMMON_DEV_PORTS;
  const host = options.host ?? '127.0.0.1';
  const timeoutMs = options.timeoutMs ?? 500;
  const portChecker = options.portChecker ?? defaultPortChecker;
  const processDetector = options.processDetector ?? defaultProcessDetector;

  const results = await Promise.all(ports.map(async (port) => {
    const open = await portChecker(host, port, timeoutMs);
    if (!open) return null;
    const proc: { pid?: number; processName?: string } = await processDetector(port).catch(() => ({}));
    return { host, port, pid: proc.pid, processName: proc.processName } as DiscoveredServer;
  }));

  return results.filter((r): r is DiscoveredServer => r !== null).sort((a, b) => a.port - b.port);
}
