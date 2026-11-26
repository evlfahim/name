import { describe, it, expect } from 'vitest';
import { LinkManager, hashPassword, hashPasswordLegacy, verifyPasswordHash, generateToken } from './links.js';

describe('LinkManager', () => {
  it('creates links with unique tokens', () => {
    const m = new LinkManager();
    const a = m.create({ targetPort: 3000 });
    const b = m.create({ targetPort: 3001 });
    expect(a.token).not.toBe(b.token);
    expect(a.id).not.toBe(b.id);
    expect(a.targetHost).toBe('127.0.0.1');
    expect(a.expiresAt).toBeNull();
    expect(a.passwordHash).toBeNull();
  });

  it('rejects invalid ports', () => {
    const m = new LinkManager();
    expect(() => m.create({ targetPort: 0 })).toThrow();
    expect(() => m.create({ targetPort: 70000 })).toThrow();
  });

  it('expires links after TTL', () => {
    const m = new LinkManager();
    const now = 1_000_000;
    const link = m.create({ targetPort: 3000, ttlMs: 1000, now });
    expect(m.isActive(link, now + 500)).toBe(true);
    expect(m.isActive(link, now + 1000)).toBe(false);
    expect(m.list({ now: now + 1001 })).toHaveLength(0);
    expect(m.list({ now: now + 1001, includeExpired: true })).toHaveLength(1);
  });

  it('revokes links and prevents double revoke', () => {
    const m = new LinkManager();
    const link = m.create({ targetPort: 3000 });
    const revoked = m.revoke(link.id, 123);
    expect(revoked.revokedAt).toBe(123);
    expect(m.list()).toHaveLength(0);
    expect(() => m.revoke(link.id)).toThrow(/already revoked/);
  });

  it('revokes by token', () => {
    const m = new LinkManager();
    const link = m.create({ targetPort: 3000 });
    m.revoke(link.token);
    expect(m.get(link.id)?.revokedAt).not.toBeNull();
  });

  it('verifies passwords', () => {
    const m = new LinkManager();
    const link = m.create({ targetPort: 3000, password: 'secret' });
    expect(link.passwordHash).toMatch(/^scrypt:/);
    expect(m.verifyPassword(link, 'secret')).toBe(true);
    expect(m.verifyPassword(link, 'wrong')).toBe(false);
  });

  it('purges expired and revoked links', () => {
    const m = new LinkManager();
    const now = 1_000_000;
    m.create({ targetPort: 3000, ttlMs: 100, now });
    const keep = m.create({ targetPort: 3001, ttlMs: 10_000, now });
    m.revoke(keep.id, now);
    expect(m.purgeExpired(now + 1000)).toBe(2);
    expect(m.list({ includeExpired: true, includeRevoked: true })).toHaveLength(0);
  });

  it('verifies legacy sha256 hashes', () => {
    const legacy = hashPasswordLegacy('secret');
    expect(verifyPasswordHash('secret', legacy)).toBe(true);
    expect(verifyPasswordHash('nope', legacy)).toBe(false);
  });

  it('produces unique password hashes for the same password', () => {
    expect(hashPassword('same')).not.toBe(hashPassword('same'));
  });

  it('generates unique tokens', () => {
    const tokens = new Set(Array.from({ length: 100 }, () => generateToken()));
    expect(tokens.size).toBe(100);
  });
});
