import { describe, it, expect } from 'vitest';
import { hello, CORE_VERSION } from './index.js';

describe('core smoke test', () => {
  it('exports hello()', () => {
    expect(hello()).toBe('portpilot-core');
  });
  it('exposes a version', () => {
    expect(CORE_VERSION).toBe('0.1.0');
  });
});
