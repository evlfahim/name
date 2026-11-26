import http from 'node:http';
import https from 'node:https';
import type { AddressInfo } from 'node:net';

export interface TunnelRoute {
  token: string;
  targetHost: string;
  targetPort: number;
  label?: string;
  useTls?: boolean;
  /** Set false to accept self-signed upstream certificates. Defaults to true. */
  tlsRejectUnauthorized?: boolean;
}

export interface TlsOptions {
  key: string | Buffer;
  cert: string | Buffer;
}

export interface TunnelServerOptions {
  host?: string;
  port?: number;
  routes?: TunnelRoute[];
  tls?: TlsOptions;
  requestTimeoutMs?: number;
  onRequest?: (info: TunnelRequestInfo) => void;
}

export interface TunnelRequestInfo {
  token: string;
  method: string;
  path: string;
  statusCode: number;
  latencyMs: number;
  remoteAddress?: string;
}

export interface TunnelServer {
  ready: Promise<void>;
  port: number;
  host: string;
  addRoute(route: TunnelRoute): void;
  removeRoute(token: string): boolean;
  updateRoute(route: TunnelRoute): void;
  close(): Promise<void>;
}

const HOP_BY_HOP = new Set([
  'connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization',
  'te', 'trailer', 'transfer-encoding', 'upgrade', 'host'
]);

function filterHeaders(headers: http.IncomingHttpHeaders): Record<string, string | string[] | undefined> {
  const out: Record<string, string | string[] | undefined> = {};
  for (const [k, v] of Object.entries(headers)) {
    if (!HOP_BY_HOP.has(k.toLowerCase())) out[k] = v;
  }
  return out;
}

export function createTunnelServer(options: TunnelServerOptions = {}): TunnelServer {
  const host = options.host ?? '127.0.0.1';
  const requestedPort = options.port ?? 0;
  const requestTimeoutMs = options.requestTimeoutMs ?? 30000;
  const routes = new Map<string, TunnelRoute>();
  for (const r of options.routes ?? []) routes.set(r.token, r);

  const server = options.tls
    ? https.createServer({ key: options.tls.key, cert: options.tls.cert }, handler)
    : http.createServer(handler);

  function handler(req: http.IncomingMessage, res: http.ServerResponse): void {
    const started = Date.now();
    const url = new URL(req.url ?? '/', 'http://localhost');
    const match = url.pathname.match(/^\/t\/([^/]+)(\/.*)?$/);
    const token = match?.[1];
    const route = token ? routes.get(decodeURIComponent(token)) : undefined;

    if (!route) {
      res.writeHead(404, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'unknown tunnel token' }));
      options.onRequest?.({ token: token ?? '', method: req.method ?? 'GET', path: url.pathname, statusCode: 404, latencyMs: Date.now() - started, remoteAddress: req.socket.remoteAddress });
      return;
    }

    const rest = match?.[2] ?? '/';
    const targetPath = rest + (url.search ?? '');
    const target = route.useTls ? https : http;

    const proxyReq = target.request({
      host: route.targetHost,
      port: route.targetPort,
      path: targetPath,
      method: req.method,
      headers: { ...filterHeaders(req.headers), host: `${route.targetHost}:${route.targetPort}` },
      timeout: requestTimeoutMs,
      ...(route.useTls ? { rejectUnauthorized: route.tlsRejectUnauthorized !== false } : {})
    }, (proxyRes) => {
      const headers = filterHeaders(proxyRes.headers);
      res.writeHead(proxyRes.statusCode ?? 502, headers);
      proxyRes.pipe(res);
      proxyRes.on('end', () => {
        options.onRequest?.({ token: route.token, method: req.method ?? 'GET', path: targetPath, statusCode: proxyRes.statusCode ?? 502, latencyMs: Date.now() - started, remoteAddress: req.socket.remoteAddress });
      });
    });

    proxyReq.on('timeout', () => {
      proxyReq.destroy();
      if (!res.headersSent) res.writeHead(504, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'upstream timeout' }));
      options.onRequest?.({ token: route.token, method: req.method ?? 'GET', path: targetPath, statusCode: 504, latencyMs: Date.now() - started, remoteAddress: req.socket.remoteAddress });
    });

    proxyReq.on('error', (err) => {
      if (!res.headersSent) res.writeHead(502, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'upstream unreachable', detail: err.message }));
      options.onRequest?.({ token: route.token, method: req.method ?? 'GET', path: targetPath, statusCode: 502, latencyMs: Date.now() - started, remoteAddress: req.socket.remoteAddress });
    });

    req.pipe(proxyReq);
  }

  const ready = new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(requestedPort, host, () => {
      server.removeListener('error', reject);
      resolve();
    });
  });

  return {
    ready,
    get port() {
      const addr = server.address() as AddressInfo | null;
      return addr?.port ?? requestedPort;
    },
    get host() { return host; },
    addRoute(route) { routes.set(route.token, route); },
    removeRoute(token) { return routes.delete(token); },
    updateRoute(route) { routes.set(route.token, route); },
    async close() {
      await ready.catch(() => {});
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  };
}
