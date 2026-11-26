import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { Link } from '@portpilot/core';

export function stateDir(): string {
  return process.env.PORT_PILOT_HOME ?? join(homedir(), '.portpilot');
}

export function linksFile(): string { return join(stateDir(), 'links.json'); }

export function loadLinks(): Link[] {
  const f = linksFile();
  if (!existsSync(f)) return [];
  try { return JSON.parse(readFileSync(f, 'utf8')) as Link[]; } catch { return []; }
}

export function saveLinks(links: Link[]): void {
  mkdirSync(stateDir(), { recursive: true });
  writeFileSync(linksFile(), JSON.stringify(links, null, 2));
}

export function addLink(link: Link): void {
  const links = loadLinks();
  links.push(link);
  saveLinks(links);
}

export function updateLink(idOrToken: string, patch: Partial<Link>): Link | null {
  const links = loadLinks();
  const idx = links.findIndex(l => l.id === idOrToken || l.token === idOrToken);
  if (idx === -1) return null;
  links[idx] = { ...links[idx], ...patch };
  saveLinks(links);
  return links[idx];
}

export function accessLogFile(): string { return join(stateDir(), 'access-log.jsonl'); }
