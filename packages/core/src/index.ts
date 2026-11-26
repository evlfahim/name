export const CORE_VERSION = '0.1.0';

export function hello(): string {
  return 'portpilot-core';
}

export * from './discovery.js';
export * from './conflict.js';
export * from './tunnel.js';
export * from './links.js';
export * from './access-log.js';
export * from './tls.js';
