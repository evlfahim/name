import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AccessLog } from './access-log.js';

describe('AccessLog', () => {
  let dir: string;
  beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'portpilot-log-')); });
  afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

  it('records entries with id and timestamp', () => {
    const log = new AccessLog();
    const e = log.record({ token: 't1', method: 'GET', path: '/', statusCode: 200, latencyMs: 5 });
    expect(e.id).toBeTruthy();
    expect(e.timestamp).toBeGreaterThan(0);
    expect(log.size).toBe(1);
  });

  it('persists to file and reloads', () => {
    const file = join(dir, 'access.log');
    const log = new AccessLog({ filePath: file });
    log.record({ token: 't1', method: 'POST', path: '/a', statusCode: 201, latencyMs: 3 });
    log.record({ token: 't2', method: 'GET', path: '/b', statusCode: 404, latencyMs: 2 });
    const raw = readFileSync(file, 'utf8').trim().split('\n');
    expect(raw.length).toBe(2);
    const reloaded = new AccessLog({ filePath: file });
    expect(reloaded.size).toBe(2);
  });

  it('filters by token, method, status, time range and limit', () => {
    const log = new AccessLog();
    log.record({ token: 'a', method: 'GET', path: '/', statusCode: 200, latencyMs: 1, timestamp: 100 });
    log.record({ token: 'a', method: 'POST', path: '/', statusCode: 500, latencyMs: 1, timestamp: 200 });
    log.record({ token: 'b', method: 'GET', path: '/', statusCode: 200, latencyMs: 1, timestamp: 300 });
    expect(log.query({ token: 'a' }).length).toBe(2);
    expect(log.query({ method: 'post' }).length).toBe(1);
    expect(log.query({ statusCode: 200 }).length).toBe(2);
    expect(log.query({ statusMin: 400 }).length).toBe(1);
    expect(log.query({ since: 150, until: 250 }).length).toBe(1);
    expect(log.query({ limit: 1 }).length).toBe(1);
    expect(log.count({ token: 'b' })).toBe(1);
  });

  it('clear empties entries and file', () => {
    const file = join(dir, 'access.log');
    const log = new AccessLog({ filePath: file });
    log.record({ token: 'a', method: 'GET', path: '/', statusCode: 200, latencyMs: 1 });
    log.clear();
    expect(log.size).toBe(0);
    expect(readFileSync(file, 'utf8')).toBe('');
  });
});
