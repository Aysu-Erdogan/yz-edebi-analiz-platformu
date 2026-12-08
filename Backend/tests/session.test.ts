import { describe, expect, it } from 'vitest';
import { signSession, verifySession } from '../src/lib/session.js';

const secret = 'a'.repeat(40);
const now = 1_800_000_000;

describe('oturum belirteci (HMAC imzalı)', () => {
  it('geçerli belirteci çözer', () => {
    const token = signSession({ uid: 7, exp: now + 60 }, secret);
    expect(verifySession(token, secret, now)).toEqual({ uid: 7, exp: now + 60 });
  });

  it('süresi geçmiş belirteci reddeder', () => {
    const token = signSession({ uid: 7, exp: now - 1 }, secret);
    expect(verifySession(token, secret, now)).toBeNull();
  });

  it('başka bir anahtarla imzalanmışı reddeder', () => {
    const token = signSession({ uid: 7, exp: now + 60 }, 'b'.repeat(40));
    expect(verifySession(token, secret, now)).toBeNull();
  });

  it('yükü değiştirilmiş belirteci reddeder (uid yükseltme)', () => {
    const token = signSession({ uid: 7, exp: now + 60 }, secret);
    const [, signature] = token.split('.');
    const forged = Buffer.from(JSON.stringify({ uid: 1, exp: now + 60 })).toString('base64url');
    expect(verifySession(`${forged}.${signature}`, secret, now)).toBeNull();
  });

  it('imzası kırpılmış ya da bozuk belirteçleri reddeder, hata fırlatmaz', () => {
    const token = signSession({ uid: 7, exp: now + 60 }, secret);
    for (const bad of ['', 'abc', '.', 'a.b.c', token.slice(0, -4), `${token}x`]) {
      expect(verifySession(bad, secret, now)).toBeNull();
    }
  });

  it('doğru imzalı ama yükü bozuk belirteci reddeder (uid sayı değil)', () => {
    const token = signSession({ uid: '7', exp: now + 60 } as never, secret);
    expect(verifySession(token, secret, now)).toBeNull();
  });
});
