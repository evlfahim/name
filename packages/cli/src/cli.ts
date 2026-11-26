#!/usr/bin/env node
import { Command } from 'commander';
import {
  discoverServers, checkPortConflict, findAvailablePort,
  LinkManager, AccessLog, createTunnelServer,
} from '@portpilot/core';
import { loadLinks, addLink, updateLink, accessLogFile } from './store.js';
import { CLI_VERSION } from './index.js';

const program = new Command();
program.name('portpilot').description('Local-first tunnel manager').version(CLI_VERSION);

function parseTtl(s: string): number {
  const m = /^(\d+)([smhd])?$/.exec(s.trim());
  if (!m) throw new Error(`Invalid TTL: ${s} (use e.g. 30m, 2h, 1d)`);
  const n = parseInt(m[1], 10);
  const unit = m[2] ?? 'm';
  const mult = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[unit]!;
  return n * mult;
}

program.command('list')
  .description('List running dev servers')
  .option('--ports <ports>', 'comma-separated ports to scan')
  .action(async (opts) => {
  const ports = opts.ports ? opts.ports.split(',').map((x: string) => parseInt(x.trim(), 10)).filter((n: number) => Number.isFinite(n)) : undefined;
  const servers = await discoverServers({ ports });
  if (servers.length === 0) { console.log('No dev servers detected.'); return; }
  for (const s of servers) {
    const proc = s.processName ? ` (${s.processName}${s.pid ? ` pid=${s.pid}` : ''})` : '';
    console.log(`${s.host}:${s.port}${proc}`);
  }
});

program.command('expose')
  .description('Expose a local server via a secure link')
  .requiredOption('-p, --port <port>', 'local port to expose', (v: string) => parseInt(v, 10))
  .option('-l, --label <label>', 'label for the link')
  .option('-t, --ttl <ttl>', 'time-to-live (e.g. 30m, 2h, 1d)')
  .option('-P, --password <password>', 'password to protect the link')
  .option('--host <host>', 'target host', '127.0.0.1')
  .option('--tunnel-port <port>', 'tunnel endpoint port to check for conflicts', (v: string) => parseInt(v, 10), 8787)
  .option('--no-conflict-check', 'skip conflict check')
  .action(async (opts) => {
    if (opts.conflictCheck !== false) {
      const links = loadLinks();
      const registered = links.map(l => ({ id: l.id, port: l.targetPort, label: l.label }));
      const conflict = await checkPortConflict(opts.tunnelPort, { links: registered });
      if (conflict) {
        console.error(`Tunnel port conflict: ${conflict.detail}`);
        const remap = await findAvailablePort(opts.tunnelPort + 1, { links: registered }).catch(() => null);
        if (remap) console.error(`Suggested alternative tunnel port: ${remap.port}`);
        process.exitCode = 1;
        return;
      }
    }
    const mgr = new LinkManager();
    const link = mgr.create({
      targetHost: opts.host,
      targetPort: opts.port,
      label: opts.label,
      password: opts.password,
      ttlMs: opts.ttl ? parseTtl(opts.ttl) : undefined,
    });
    addLink(link);
    console.log(`Link created: ${link.id}`);
    console.log(`Token: ${link.token}`);
    console.log(`Target: ${link.targetHost}:${link.targetPort}`);
    if (link.expiresAt) console.log(`Expires: ${new Date(link.expiresAt).toISOString()}`);
    console.log(`\nShare URL path: /t/${link.token}/`);
  });

program.command('revoke')
  .description('Revoke a link by id or token')
  .argument('<idOrToken>', 'link id or token')
  .action((idOrToken) => {
    const links = loadLinks();
    const existing = links.find(l => l.id === idOrToken || l.token === idOrToken);
    if (!existing) { console.error(`Link not found: ${idOrToken}`); process.exitCode = 1; return; }
    if (existing.revokedAt != null) { console.log(`Link ${existing.id} is already revoked.`); return; }
    const updated = updateLink(idOrToken, { revokedAt: Date.now() });
    console.log(`Revoked link ${updated!.id}`);
  });

program.command('logs')
  .description('Show access logs')
  .option('-t, --token <token>', 'filter by token')
  .option('-n, --limit <n>', 'max entries', (v: string) => parseInt(v, 10), 20)
  .action((opts) => {
    const log = new AccessLog({ filePath: accessLogFile() });
    const entries = log.query({ token: opts.token, limit: opts.limit });
    if (entries.length === 0) { console.log('No access log entries.'); return; }
    for (const e of entries) {
      console.log(`${new Date(e.timestamp).toISOString()} ${e.method} ${e.path} -> ${e.statusCode} (${e.latencyMs}ms) ${e.remoteAddress ?? ''}`);
    }
  });

program.command('conflicts')
  .description('Check port conflicts for a port')
  .requiredOption('-p, --port <port>', 'port to check', (v: string) => parseInt(v, 10))
  .action(async (opts) => {
    const links = loadLinks().map(l => ({ id: l.id, port: l.targetPort, label: l.label }));
    const conflict = await checkPortConflict(opts.port, { links });
    if (!conflict) { console.log(`Port ${opts.port} is free.`); return; }
    console.log(`Port ${opts.port} conflict: ${conflict.reason} - ${conflict.detail}`);
    const remap = await findAvailablePort(opts.port, { links }).catch(() => null);
    if (remap) console.log(`Available alternative: ${remap.port}`);
  });

program.command('serve')
  .description('Run the local tunnel endpoint')
  .option('-p, --port <port>', 'listen port', (v: string) => parseInt(v, 10), 8787)
  .option('--host <host>', 'listen host', '127.0.0.1')
  .action(async (opts) => {
    const links = loadLinks().filter(l => l.revokedAt == null && (l.expiresAt == null || l.expiresAt > Date.now()));
    const routes = links.map(l => ({ token: l.token, targetHost: l.targetHost, targetPort: l.targetPort, label: l.label }));
    const log = new AccessLog({ filePath: accessLogFile() });
    const server = createTunnelServer({
      host: opts.host,
      port: opts.port,
      routes,
      onRequest: (info) => {
        const link = links.find(l => l.token === info.token);
        log.record({ token: info.token, linkId: link?.id, method: info.method, path: info.path, statusCode: info.statusCode, latencyMs: info.latencyMs, remoteAddress: info.remoteAddress });
      },
    });
    await server.ready;
    console.log(`Tunnel endpoint listening on http://${opts.host}:${server.port}`);
    console.log(`Serving ${routes.length} active link(s). Ctrl+C to stop.`);
    process.on('SIGINT', async () => { await server.close(); process.exit(0); });
  });

program.parseAsync().catch(err => { console.error(err.message ?? err); process.exit(1); });
