import { appendFileSync, readFileSync, writeFileSync, existsSync } from 'node:fs';

export interface AccessLogEntry {
  id: string;
  token: string;
  linkId?: string;
  method: string;
  path: string;
  statusCode: number;
  latencyMs: number;
  remoteAddress?: string;
  timestamp: number;
}

export interface AccessLogFilter {
  token?: string;
  linkId?: string;
  method?: string;
  statusCode?: number;
  statusMin?: number;
  statusMax?: number;
  since?: number;
  until?: number;
  limit?: number;
}

let counter = 0;

export class AccessLog {
  private entries: AccessLogEntry[] = [];
  private filePath?: string;

  constructor(options: { filePath?: string } = {}) {
    this.filePath = options.filePath;
    if (this.filePath && existsSync(this.filePath)) {
      const raw = readFileSync(this.filePath, 'utf8');
      for (const line of raw.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try { this.entries.push(JSON.parse(trimmed) as AccessLogEntry); } catch { /* skip corrupt line */ }
      }
    }
  }

  record(entry: Omit<AccessLogEntry, 'id' | 'timestamp'> & { timestamp?: number }): AccessLogEntry {
    const full: AccessLogEntry = {
      id: `${Date.now().toString(36)}-${(counter++).toString(36)}`,
      timestamp: entry.timestamp ?? Date.now(),
      ...entry,
    };
    this.entries.push(full);
    if (this.filePath) appendFileSync(this.filePath, JSON.stringify(full) + '\n');
    return { ...full };
  }

  query(filter: AccessLogFilter = {}): AccessLogEntry[] {
    let out = this.entries;
    if (filter.token) out = out.filter(e => e.token === filter.token);
    if (filter.linkId) out = out.filter(e => e.linkId === filter.linkId);
    if (filter.method) out = out.filter(e => e.method.toUpperCase() === filter.method!.toUpperCase());
    if (filter.statusCode != null) out = out.filter(e => e.statusCode === filter.statusCode);
    if (filter.statusMin != null) out = out.filter(e => e.statusCode >= filter.statusMin!);
    if (filter.statusMax != null) out = out.filter(e => e.statusCode <= filter.statusMax!);
    if (filter.since != null) out = out.filter(e => e.timestamp >= filter.since!);
    if (filter.until != null) out = out.filter(e => e.timestamp <= filter.until!);
    const sorted = [...out].sort((a, b) => b.timestamp - a.timestamp);
    if (filter.limit != null) return sorted.slice(0, filter.limit);
    return sorted;
  }

  count(filter: AccessLogFilter = {}): number {
    return this.query(filter).length;
  }

  clear(): void {
    this.entries = [];
    if (this.filePath) writeFileSync(this.filePath, '');
  }

  get size(): number { return this.entries.length; }
}
