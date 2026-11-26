import { randomBytes, createHash, scryptSync, timingSafeEqual } from 'node:crypto';

export interface Link {
  id: string;
  token: string;
  label?: string;
  targetHost: string;
  targetPort: number;
  createdAt: number;
  expiresAt: number | null;
  revokedAt: number | null;
  passwordHash: string | null;
}

export interface CreateLinkOptions {
  targetHost?: string;
  targetPort: number;
  label?: string;
  password?: string;
  ttlMs?: number;
  now?: number;
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 32).toString('hex');
  return `scrypt:${salt}:${hash}`;
}

/** Legacy sha256 hash (kept for backward compatibility with older links). */
export function hashPasswordLegacy(password: string): string {
  return createHash('sha256').update(password).digest('hex');
}

export function verifyPasswordHash(password: string, stored: string): boolean {
  if (stored.startsWith('scrypt:')) {
    const [, salt, hash] = stored.split(':');
    const candidate = scryptSync(password, salt, 32).toString('hex');
    const a = Buffer.from(candidate, 'hex');
    const b = Buffer.from(hash, 'hex');
    return a.length === b.length && timingSafeEqual(a, b);
  }
  // legacy sha256
  const candidate = hashPasswordLegacy(password);
  const a = Buffer.from(candidate);
  const b = Buffer.from(stored);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function generateToken(): string {
  return randomBytes(24).toString('base64url');
}

export class LinkManager {
  private links = new Map<string, Link>();

  create(options: CreateLinkOptions): Link {
    if (!Number.isInteger(options.targetPort) || options.targetPort < 1 || options.targetPort > 65535) {
      throw new Error(`Invalid target port: ${options.targetPort}`);
    }
    const now = options.now ?? Date.now();
    const link: Link = {
      id: randomBytes(8).toString('hex'),
      token: generateToken(),
      label: options.label,
      targetHost: options.targetHost ?? '127.0.0.1',
      targetPort: options.targetPort,
      createdAt: now,
      expiresAt: options.ttlMs != null ? now + options.ttlMs : null,
      revokedAt: null,
      passwordHash: options.password ? hashPassword(options.password) : null,
    };
    this.links.set(link.id, link);
    return { ...link };
  }

  get(idOrToken: string): Link | null {
    for (const link of this.links.values()) {
      if (link.id === idOrToken || link.token === idOrToken) return { ...link };
    }
    return null;
  }

  list(options: { includeExpired?: boolean; includeRevoked?: boolean; now?: number } = {}): Link[] {
    const now = options.now ?? Date.now();
    return [...this.links.values()]
      .filter(l => options.includeRevoked || l.revokedAt == null)
      .filter(l => options.includeExpired || (l.expiresAt == null || l.expiresAt > now))
      .map(l => ({ ...l }));
  }

  revoke(idOrToken: string, now: number = Date.now()): Link {
    const link = this.links.get(idOrToken) ?? [...this.links.values()].find(l => l.token === idOrToken);
    if (!link) throw new Error(`Link not found: ${idOrToken}`);
    if (link.revokedAt != null) throw new Error(`Link already revoked: ${link.id}`);
    link.revokedAt = now;
    return { ...link };
  }

  isExpired(link: Link, now: number = Date.now()): boolean {
    return link.expiresAt != null && link.expiresAt <= now;
  }

  isActive(link: Link, now: number = Date.now()): boolean {
    return link.revokedAt == null && !this.isExpired(link, now);
  }

  verifyPassword(link: Link, password: string): boolean {
    if (link.passwordHash == null) return true;
    return verifyPasswordHash(password, link.passwordHash);
  }

  /** Remove expired links; returns count removed. */
  purgeExpired(now: number = Date.now()): number {
    let count = 0;
    for (const [id, link] of this.links) {
      if (this.isExpired(link, now) || link.revokedAt != null) {
        this.links.delete(id);
        count++;
      }
    }
    return count;
  }
}
