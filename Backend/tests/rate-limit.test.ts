import request from 'supertest';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { parseEnv } from '../src/config/env.js';
import { PAID_CALL_LIMIT } from '../src/middleware/rate-limit.js';
import type { AuthService } from '../src/services/auth.service.js';
import type { CreditService } from '../src/services/credit.service.js';
import { authFixture } from './auth-helpers.js';
import { buildTestApp } from './helpers.js';

let auth: AuthService;
let credit: CreditService;
let cookie: string;
beforeAll(async () => {
  const fx = await authFixture();
  auth = fx.auth;
  credit = fx.credit;
  cookie = fx.memberCookie;
});

const compareBody = { genre: 'siir', theme: 'Doğa', items: [{ body: 'a' }, { body: 'b' }] };
const previewBody = { genre: 'siir', theme: 'Doğa', provider: 'anthropic' };

function paidApp(env = parseEnv({ NODE_ENV: 'test' })) {
  const compare = vi.fn(async () => ({ items: [] }));
  const preview = vi.fn(async () => ({}));
  const app = buildTestApp({
    env,
    auth,
    credit,
    comparisons: { compare } as never,
    previews: { preview } as never,
  });
  return { app, compare, preview };
}

describe('ücretli uçlarda hız sınırı (T25)', () => {
  it('sınır dolunca 429 RATE_LIMITED döner, servis çağrılmaz ve Retry-After verilir', async () => {
    const { app, compare } = paidApp();
    for (let i = 0; i < PAID_CALL_LIMIT; i++) {
      const ok = await request(app)
        .post('/api/v1/comparisons')
        .set('Cookie', cookie)
        .send(compareBody);
      expect(ok.status).toBe(200);
    }
    const res = await request(app)
      .post('/api/v1/comparisons')
      .set('Cookie', cookie)
      .send(compareBody);
    expect(res.status).toBe(429);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('RATE_LIMITED');
    expect(res.headers['retry-after']).toBeDefined();
    expect(compare).toHaveBeenCalledTimes(PAID_CALL_LIMIT);
  });

  it('Karşılaştır ve yazdır aynı bütçeyi paylaşır', async () => {
    const { app, preview } = paidApp();
    for (let i = 0; i < PAID_CALL_LIMIT; i++) {
      await request(app).post('/api/v1/comparisons').set('Cookie', cookie).send(compareBody);
    }
    const res = await request(app)
      .post('/api/v1/generations/preview')
      .set('Cookie', cookie)
      .send(previewBody);
    expect(res.status).toBe(429);
    expect(preview).not.toHaveBeenCalled();
  });

  it('girişsiz istekler 401 alır ve bütçeyi tüketmez (aynı adresteki giriş yapmış kullanıcı engellenmez)', async () => {
    const { app, compare } = paidApp();
    for (let i = 0; i < PAID_CALL_LIMIT + 5; i++) {
      const res = await request(app).post('/api/v1/comparisons').send(compareBody);
      expect(res.status).toBe(401);
    }
    const ok = await request(app)
      .post('/api/v1/comparisons')
      .set('Cookie', cookie)
      .send(compareBody);
    expect(ok.status).toBe(200);
    expect(compare).toHaveBeenCalledTimes(1);
  });

  it('okuma uçları (sağlık kontrolü) sınırlanmaz', async () => {
    const { app } = paidApp();
    for (let i = 0; i < PAID_CALL_LIMIT + 5; i++) {
      const res = await request(app).get('/api/v1/health');
      expect(res.status).not.toBe(429);
    }
  });

  it('TRUST_PROXY=1 iken her istemci (X-Forwarded-For) kendi bütçesini kullanır', async () => {
    const { app } = paidApp(parseEnv({ NODE_ENV: 'test', TRUST_PROXY: '1' }));
    for (let i = 0; i < PAID_CALL_LIMIT; i++) {
      await request(app)
        .post('/api/v1/comparisons')
        .set('Cookie', cookie)
        .set('X-Forwarded-For', '203.0.113.1')
        .send(compareBody);
    }
    const dolu = await request(app)
      .post('/api/v1/comparisons')
      .set('Cookie', cookie)
      .set('X-Forwarded-For', '203.0.113.1')
      .send(compareBody);
    const baska = await request(app)
      .post('/api/v1/comparisons')
      .set('Cookie', cookie)
      .set('X-Forwarded-For', '203.0.113.2')
      .send(compareBody);
    expect(dolu.status).toBe(429);
    expect(baska.status).toBe(200);
  });
});

describe('TRUST_PROXY ortam değişkeni', () => {
  it('varsayılan 0 (ters vekil güvenilmez)', () => {
    expect(parseEnv({ NODE_ENV: 'test' }).TRUST_PROXY).toBe(0);
  });

  it('sayı olarak okunur', () => {
    expect(parseEnv({ NODE_ENV: 'test', TRUST_PROXY: '1' }).TRUST_PROXY).toBe(1);
  });

  it('negatif ya da sayı olmayan değeri reddeder', () => {
    expect(() => parseEnv({ NODE_ENV: 'test', TRUST_PROXY: '-1' })).toThrow();
    expect(() => parseEnv({ NODE_ENV: 'test', TRUST_PROXY: 'evet' })).toThrow();
  });
});
