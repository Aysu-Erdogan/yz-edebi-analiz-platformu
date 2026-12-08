import { describe, expect, it } from 'vitest';
import { parseEnv } from '../src/config/env.js';

describe('SESSION_SECRET ortam değişkeni', () => {
  it('tanımsız ya da boşsa tanımsız sayılır (sunucu rastgele üretir)', () => {
    expect(parseEnv({ NODE_ENV: 'test' }).SESSION_SECRET).toBeUndefined();
    expect(parseEnv({ NODE_ENV: 'test', SESSION_SECRET: '  ' }).SESSION_SECRET).toBeUndefined();
  });

  it('32 karakterden kısa değeri reddeder ve alan adını söyler', () => {
    expect(() => parseEnv({ NODE_ENV: 'test', SESSION_SECRET: 'kisa' })).toThrow(/SESSION_SECRET/);
  });

  it('en az 32 karakterlik değeri kabul eder', () => {
    const secret = 'k'.repeat(32);
    expect(parseEnv({ NODE_ENV: 'test', SESSION_SECRET: secret }).SESSION_SECRET).toBe(secret);
  });
});
