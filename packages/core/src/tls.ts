import type { TlsOptions } from './tunnel.js';

export interface SelfSignedCertOptions {
  /** Subject alternative names / hosts to include. Defaults to localhost + 127.0.0.1 */
  hosts?: string[];
  /** Validity in days. Defaults to 365. */
  days?: number;
  /** Key size in bits. Defaults to 2048. */
  keySize?: number;
}

export interface SelfSignedCert {
  key: string;
  cert: string;
  expiresAt: Date;
}

/** Generate a self-signed TLS certificate for the tunnel endpoint. */
export async function generateSelfSignedCert(options: SelfSignedCertOptions = {}): Promise<SelfSignedCert> {
  // Lazy-load selfsigned: importing it at module top-level can hang in some environments.
  const { default: selfsigned } = await import('selfsigned');
  const hosts = options.hosts ?? ['localhost', '127.0.0.1'];
  const days = options.days ?? 365;
  const attrs = [{ name: 'commonName', value: hosts[0] }];
  const altNames = hosts.map(h =>
    h.includes('.') || h === 'localhost'
      ? { type: 2 as const, value: h }
      : { type: 7 as const, ip: h }
  );
  const pems = await selfsigned.generate(attrs, {
    notAfterDate: new Date(Date.now() + days * 86_400_000),
    keySize: options.keySize ?? 2048,
    extensions: [{ name: 'subjectAltName', altNames }],
  });
  return { key: pems.private, cert: pems.cert, expiresAt: new Date(Date.now() + days * 86_400_000) };
}

/** Build TLS options for createTunnelServer from a self-signed cert. */
export function tlsOptionsFromCert(cert: SelfSignedCert): TlsOptions {
  return { key: cert.key, cert: cert.cert };
}
