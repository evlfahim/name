import { describe, it, expect } from 'vitest';
import https from 'node:https';
import { generateSelfSignedCert, tlsOptionsFromCert } from './tls.js';
import { createTunnelServer, type TunnelServer } from './tunnel.js';

describe('TLS', () => {
  it('generates a self-signed cert with key and cert PEM', { timeout: 30000 }, async () => {
    const cert = await generateSelfSignedCert();
    expect(cert.key).toContain('BEGIN PRIVATE KEY');
    expect(cert.cert).toContain('BEGIN CERTIFICATE');
    expect(cert.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('generates unique certs', { timeout: 30000 }, async () => {
    const a = await generateSelfSignedCert();
    const b = await generateSelfSignedCert();
    expect(a.cert).not.toBe(b.cert);
    expect(a.key).not.toBe(b.key);
  });

  it('serves HTTPS through the tunnel', { timeout: 30000 }, async () => {
    const cert = await generateSelfSignedCert();
    const upstream = https.createServer({ key: cert.key, cert: cert.cert }, (req, res) => {
      res.writeHead(200, { 'content-type': 'text/plain' });
      res.end('secure-upstream');
    });
    await new Promise<void>(r => upstream.listen(0, '127.0.0.1', r));
    const upPort = (upstream.address() as any).port;

    const tunnel = createTunnelServer({
      port: 0,
      tls: tlsOptionsFromCert(cert),
      routes: [{ token: 'tls-tok', targetHost: '127.0.0.1', targetPort: upPort, useTls: true, tlsRejectUnauthorized: false }],
    });
    await tunnel.ready;
    try {
      const body = await new Promise<string>((resolve, reject) => {
        https.get({ host: '127.0.0.1', port: tunnel.port, path: '/t/tls-tok/', rejectUnauthorized: false }, (res) => {
          let b = '';
          res.on('data', c => b += c);
          res.on('end', () => resolve(b));
        }).on('error', reject);
      });
      expect(body).toBe('secure-upstream');
    } finally {
      await tunnel.close();
      await new Promise<void>(r => upstream.close(() => r()));
    }
  });
});
