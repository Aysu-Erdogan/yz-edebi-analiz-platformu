import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '../src/lib/password.js';

describe('parola özeti (scrypt)', () => {
  it('doğru parolayı kabul eder, yanlışı reddeder', async () => {
    const stored = await hashPassword('doğru-at-pil-ataç-12');
    expect(await verifyPassword('doğru-at-pil-ataç-12', stored)).toBe(true);
    expect(await verifyPassword('doğru-at-pil-ataç-13', stored)).toBe(false);
  });

  it('özet düz parolayı içermez ve her seferinde farklı tuz kullanır', async () => {
    const [a, b] = await Promise.all([
      hashPassword('aynı-parola-123'),
      hashPassword('aynı-parola-123'),
    ]);
    expect(a).not.toContain('aynı-parola-123');
    expect(a).not.toBe(b);
    expect(a.startsWith('scrypt$')).toBe(true);
  });

  it('bozuk ya da tanınmayan kayıt biçiminde hata fırlatmaz, false döner', async () => {
    expect(await verifyPassword('x', '')).toBe(false);
    expect(await verifyPassword('x', 'md5$abc$def')).toBe(false);
    expect(await verifyPassword('x', 'scrypt$yok$yok$yok$yok$yok')).toBe(false);
  });

  it('kaydın hash kısmı değiştirilirse reddeder', async () => {
    const stored = await hashPassword('doğru-at-pil-ataç-12');
    const parts = stored.split('$');
    parts[5] = Buffer.alloc(64).toString('base64');
    expect(await verifyPassword('doğru-at-pil-ataç-12', parts.join('$'))).toBe(false);
  });
});
