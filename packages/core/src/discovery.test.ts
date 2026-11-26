import { describe, it, expect } from 'vitest';
import { discoverServers, COMMON_DEV_PORTS } from './discovery.js';

describe('discoverServers', () => {
  it('returns only open ports with detected process info', async () => {
    const open = new Set([3000, 5173]);
    const servers = await discoverServers({
      ports: [3000, 3001, 5173],
      portChecker: async (_h, p) => open.has(p),
      processDetector: async (p) => ({ pid: p * 10, processName: p === 3000 ? 'node' : 'vite' })
    });
    expect(servers).toHaveLength(2);
    expect(servers.map(s => s.port)).toEqual([3000, 5173]);
    expect(servers[0]).toMatchObject({ port: 3000, pid: 30000, processName: 'node' });
    expect(servers[1]).toMatchObject({ port: 5173, pid: 51730, processName: 'vite' });
  });

  it('returns empty array when nothing is open', async () => {
    const servers = await discoverServers({
      ports: [3000, 8080],
      portChecker: async () => false,
      processDetector: async () => ({ pid: 1 })
    });
    expect(servers).toEqual([]);
  });

  it('handles process detection failure gracefully', async () => {
    const servers = await discoverServers({
      ports: [8080],
      portChecker: async () => true,
      processDetector: async () => { throw new Error('lsof missing'); }
    });
    expect(servers).toHaveLength(1);
    expect(servers[0].pid).toBeUndefined();
  });

  it('uses default port list', () => {
    expect(COMMON_DEV_PORTS).toContain(3000);
    expect(COMMON_DEV_PORTS).toContain(5173);
  });
});
