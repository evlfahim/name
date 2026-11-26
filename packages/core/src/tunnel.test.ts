import { describe, it, expect, afterEach } from 'vitest';
import http from 'node:http';
import { createTunnelServer, type TunnelServer } from './tunnel.js';

let servers: TunnelServer[] = [];
let upstreams: http.Server[] = [];

afterEach(async () => {
  await Promise.all(servers.map(s => s.close()));
  servers = [];
  await Promise.all(upstreams.map(s => new Promise<void>(r => s.close(() => r()))));
  upstreams = [];
});

async function startUpstream(handler: http.RequestListener): Promise<number> {
  const srv = http.createServer(handler);
  await new Promise<void>(r => srv.listen(0, '127.0.0.1', r));
  upstreams.push(srv);
  return (srv.address() as any).port;
}

function get(url: string): Promise<{ status: number; body: string; headers: http.IncomingHttpHeaders }> {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let body = '';
      res.on('data', c => body += c);
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body, headers: res.headers }));
    }).on('error', reject);
  });
}

describe('createTunnelServer', () => {
  it('proxies requests to the target server', async () => {
    const upPort = await startUpstream((req, res) => {
      res.writeHead(200, { 'content-type': 'text/plain' });
      res.end(`hello ${req.url}`);
    });
    const tunnel = createTunnelServer({ port: 0, routes: [{ token: 'tok1', targetHost: '127.0.0.1', targetPort: upPort }] });
    servers.push(tunnel);
    await tunnel.ready;
    const res = await get(`http://127.0.0.1:${tunnel.port}/t/tok1/some/path?q=1`);
    expect(res.status).toBe(200);
    expect(res.body).toBe('hello /some/path?q=1');
  });

  it('returns 404 for unknown tokens', async () => {
    const tunnel = createTunnelServer({ port: 0 });
    servers.push(tunnel);
    await tunnel.ready;
    const res = await get(`http://127.0.0.1:${tunnel.port}/t/nope/`);
    expect(res.status).toBe(404);
  });

  it('returns 502 when upstream is unreachable', async () => {
    const tunnel = createTunnelServer({ port: 0, routes: [{ token: 'tok2', targetHost: '127.0.0.1', targetPort: 1 }] });
    servers.push(tunnel);
    await tunnel.ready;
    const res = await get(`http://127.0.0.1:${tunnel.port}/t/tok2/`);
    expect(res.status).toBe(502);
  });

  it('supports addRoute/removeRoute and reports request info', async () => {
    const upPort = await startUpstream((req, res) => { res.writeHead(200); res.end('ok'); });
    const infos: any[] = [];
    const tunnel = createTunnelServer({ port: 0, onRequest: i => infos.push(i) });
    servers.push(tunnel);
    await tunnel.ready;
    tunnel.addRoute({ token: 'dyn', targetHost: '127.0.0.1', targetPort: upPort });
    const res = await get(`http://127.0.0.1:${tunnel.port}/t/dyn/`);
    expect(res.status).toBe(200);
    tunnel.removeRoute('dyn');
    const res2 = await get(`http://127.0.0.1:${tunnel.port}/t/dyn/`);
    expect(res2.status).toBe(404);
    expect(infos.length).toBeGreaterThanOrEqual(2);
    expect(infos[0]).toMatchObject({ token: 'dyn', statusCode: 200 });
  });
});
