import { describe, it, expect } from 'vitest';
import { checkPortConflict, findAvailablePort } from './conflict.js';

describe('checkPortConflict', () => {
  it('returns null when port is free', async () => {
    const c = await checkPortConflict(8080, { portChecker: async () => false, links: [] });
    expect(c).toBeNull();
  });

  it('detects a listener conflict', async () => {
    const c = await checkPortConflict(8080, { portChecker: async () => true, links: [] });
    expect(c).toMatchObject({ port: 8080, reason: 'listener' });
  });

  it('detects a registered-link conflict', async () => {
    const c = await checkPortConflict(8080, {
      portChecker: async () => false,
      links: [{ id: 'link-1', port: 8080, label: 'api' }]
    });
    expect(c).toMatchObject({ port: 8080, reason: 'link' });
    expect(c?.detail).toContain('link-1');
  });

  it('prefers link conflict over listener', async () => {
    const c = await checkPortConflict(8080, {
      portChecker: async () => true,
      links: [{ id: 'link-1', port: 8080 }]
    });
    expect(c?.reason).toBe('link');
  });
});

describe('findAvailablePort', () => {
  it('returns requested port when free', async () => {
    const r = await findAvailablePort(8080, { portChecker: async () => false, links: [] });
    expect(r).toMatchObject({ requestedPort: 8080, port: 8080, remapped: false, conflicts: [] });
  });

  it('remaps past listeners and links', async () => {
    const busy = new Set([8080, 8081]);
    const r = await findAvailablePort(8080, {
      portChecker: async (_h, p) => busy.has(p),
      links: [{ id: 'link-x', port: 8082 }]
    });
    expect(r.port).toBe(8083);
    expect(r.remapped).toBe(true);
    expect(r.conflicts.map(c => c.port)).toEqual([8080, 8081, 8082]);
  });

  it('throws when no port available within attempts', async () => {
    await expect(findAvailablePort(8080, {
      portChecker: async () => true,
      links: [],
      maxAttempts: 3
    })).rejects.toThrow(/No available port/);
  });
});
