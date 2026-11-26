import { describe, it, expect, afterEach } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createTunnelServer, type TunnelServer } from './tunnel.js';
import { LinkManager } from './links.js';
import { AccessLog } from './access-log.js';
import { checkPortConflict, findAvailablePort } from './conflict.js';

const servers: Array<{ close(): Promise<void> }> = [];
afterEach(async () => {
  while (servers.length) await servers.pop()!.close();
});

function startTestServer(): Promise<{ port: number; close(): Promise<void> }> {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, path: req.url }));
    });
    srv.listen(0, '127.0.0.1', () => {
      const port = (srv.address() as AddressInfo).port;
      servers.push({ close: () => new Promise<void>(r => srv.close(() => r())) });
      resolve({ port, close: () => new Promise<void>(r => srv.close(() => r())) });
    });
  });
}

function get(url: string): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body: data }));
    }).on('error', reject);
  });
}

describe('end-to-end: expose a server via tunnel', () => {
  it('exposes a test server, proxies requests, logs access, and handles port conflicts', async () => {
    const target = await startTestServer();
    const links = new LinkManager();
    const link = links.create({ targetPort: target.port, label: 'e2e-test', ttlMs: 60_000 });
    const accessLog = new AccessLog();

    const tunnel: TunnelServer = createTunnelServer({
      port: 0,
      routes: [{ token: link.token, targetHost: '127.0.0.1', targetPort: target.port }],
      onRequest: (info) => accessLog.record({ token: info.token, linkId: link.id, method: info.method, path: info.path, statusCode: info.statusCode, latencyMs: info.latencyMs, remoteAddress: info.remoteAddress }),
    });
    await tunnel.ready;
    servers.push({ close: () => tunnel.close() });

    const url = `http://127.0.0.1:${tunnel.port}/t/${link.token}/hello?x=1`;
    const res = await get(url);
    expect(res.status).toBe(200);
    expect(JSON.parse(res.body)).toMatchObject({ ok: true, path: '/hello?x=1' });

    // unknown token -> 404 and logged
    const bad = await get(`http://127.0.0.1:${tunnel.port}/t/does-not-exist/`);
    expect(bad.status).toBe(404);

    // access log entries
    const entries = accessLog.query({ token: link.token });
    expect(entries.length).toBeGreaterThanOrEqual(1);
    const ok = entries.find(e => e.statusCode === 200);
    expect(ok).toBeDefined();
    expect(ok!.path).toBe('/hello?x=1');
    expect(ok!.linkId).toBe(link.id);
    expect(ok!.latencyMs).toBeGreaterThanOrEqual(0);

    // revocation: remove route, request now 404s
    links.revoke(link.id);
    tunnel.removeRoute(link.token);
    const revoked = await get(url);
    expect(revoked.status).toBe(404);

    // conflict handling: tunnel port is in use -> conflict detected, remap finds free port
    const conflict = await checkPortConflict(tunnel.port, { host: '127.0.0.1' });
    expect(conflict).not.toBeNull();
    expect(conflict!.reason).toBe('listener');

    const remap = await findAvailablePort(tunnel.port, { host: '127.0.0.1', maxAttempts: 5 });
    expect(remap.remapped).toBe(true);
    expect(remap.port).toBeGreaterThan(tunnel.port);

    // link-registered port conflict
    const linkConflict = await checkPortConflict(12345, { links: [{ id: 'x', port: 12345 }] });
    expect(linkConflict?.reason).toBe('link');
  });
});
