import { defaultPortChecker } from './discovery.js';

export interface RegisteredLink {
  id: string;
  port: number;
  label?: string;
}

export type ConflictReason = 'listener' | 'link';

export interface PortConflict {
  port: number;
  reason: ConflictReason;
  detail?: string;
}

export interface ConflictCheckOptions {
  host?: string;
  portChecker?: (host: string, port: number, timeoutMs: number) => Promise<boolean>;
  links?: RegisteredLink[];
  timeoutMs?: number;
}

export interface RemapOptions extends ConflictCheckOptions {
  maxAttempts?: number;
}

export interface RemapResult {
  requestedPort: number;
  port: number;
  remapped: boolean;
  conflicts: PortConflict[];
}

export async function checkPortConflict(port: number, options: ConflictCheckOptions = {}): Promise<PortConflict | null> {
  const host = options.host ?? '127.0.0.1';
  const portChecker = options.portChecker ?? defaultPortChecker;
  const timeoutMs = options.timeoutMs ?? 500;

  const link = (options.links ?? []).find(l => l.port === port);
  if (link) {
    return { port, reason: 'link', detail: `link "${link.id}"${link.label ? ` (${link.label})` : ''} already uses this port` };
  }

  const listening = await portChecker(host, port, timeoutMs);
  if (listening) {
    return { port, reason: 'listener', detail: `port ${port} is already in use by a local process` };
  }
  return null;
}

export async function findAvailablePort(startPort: number, options: RemapOptions = {}): Promise<RemapResult> {
  const maxAttempts = options.maxAttempts ?? 50;
  const conflicts: PortConflict[] = [];
  for (let i = 0; i < maxAttempts; i++) {
    const port = startPort + i;
    const conflict = await checkPortConflict(port, options);
    if (!conflict) {
      return { requestedPort: startPort, port, remapped: port !== startPort, conflicts };
    }
    conflicts.push(conflict);
  }
  throw new Error(`No available port found within ${maxAttempts} attempts starting at ${startPort}`);
}
