import request from 'supertest';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { AppError } from '../src/lib/errors.js';
import type { ComparisonResult, ComparisonService } from '../src/services/comparison.service.js';
import type { AuthService } from '../src/services/auth.service.js';
import type { CreditService } from '../src/services/credit.service.js';
import { authFixture } from './auth-helpers.js';
import { buildTestApp } from './helpers.js';

let auth: AuthService;
let credit: CreditService;
let cookie: string;
let adminCookie: string;
beforeAll(async () => {
  const fx = await authFixture();
  auth = fx.auth;
  credit = fx.credit;
  cookie = fx.memberCookie;
  adminCookie = fx.adminCookie;
});

const result: ComparisonResult = {
  genre: 'siir',
  theme: 'Doğa',
  judge: 'deepseek/deepseek-flash',
  rubric: {
    id: 1,
    version: '0.1-taslak',
    scale: { min: 1, max: 5 },
    criteria: [{ key: 'imge', label: 'İmge gücü', weight: 100 }],
  },
  items: [
    {
      label: 'ChatGPT',
      textId: 1,
      status: 'succeeded',
      totalScore: 80,
      scores: [{ key: 'imge', score: 4, normalized: 75, comment: 'iyi' }],
      inputTokens: 1000,
      outputTokens: 200,
      costUsd: 0.001,
    },
  ],
  totalCostUsd: 0.001,
};

function app(compare: ComparisonService['compare'] = async () => result) {
  const service = { compare: vi.fn(compare) };
  return { service, app: buildTestApp({ auth, credit, comparisons: service }) };
}

describe('POST /comparisons', () => {
  it('gövdeyi servise verir ve sonucu zarfta döner', async () => {
    const { service, app: a } = app();
    const body = { genre: 'siir', theme: 'Doğa', items: [{ body: 'a' }, { body: 'b' }] };
    const res = await request(a).post('/api/v1/comparisons').set('Cookie', cookie).send(body);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: result });
    expect(service.compare).toHaveBeenCalledWith(body, expect.any(Function)); // ikinci argüman: kredi kapısı
  });

  it('doğrulama hatasında 400 VALIDATION_ERROR döner', async () => {
    const real = await import('../src/services/comparison.service.js');
    const service = real.createComparisonService({
      texts: { createManual: vi.fn() },
      evaluation: { evaluate: vi.fn() },
      models: { findByIds: vi.fn(), findByModelIds: vi.fn(), findActiveByProvider: vi.fn() },
      rubrics: {} as never,
      providers: { get: vi.fn() },
      judgeModel: 'x',
    });
    const res = await request(buildTestApp({ auth, credit, comparisons: service }))
      .post('/api/v1/comparisons')
      .set('Cookie', cookie)
      .send({ genre: 'siir', theme: 'Doğa', items: [{ body: 'tek' }] });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('hakem kullanılamıyorsa 503 ve açık mesaj döner', async () => {
    const { app: a } = app(() =>
      Promise.reject(AppError.unavailable('Hakem model kullanılamıyor')),
    );
    const res = await request(a)
      .post('/api/v1/comparisons')
      .set('Cookie', cookie)
      .send({ genre: 'siir', theme: 'Doğa', items: [{ body: 'a' }, { body: 'b' }] });
    expect(res.status).toBe(503);
    expect(res.body.error).toMatchObject({
      code: 'SERVICE_UNAVAILABLE',
      message: 'Hakem model kullanılamıyor',
    });
  });

  it('beklenmeyen hata 500 döner ve iç ayrıntıyı sızdırmaz', async () => {
    const { app: a } = app(() => Promise.reject(new Error('GİZLİ-AYRINTI sk-123')));
    const res = await request(a)
      .post('/api/v1/comparisons')
      .set('Cookie', cookie)
      .send({ genre: 'siir', theme: 'Doğa', items: [{ body: 'a' }, { body: 'b' }] });
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain('GİZLİ-AYRINTI');
  });

  it('bozuk JSON 400 döner, servise gitmez', async () => {
    const { service, app: a } = app();
    const res = await request(a)
      .post('/api/v1/comparisons')
      .set('Cookie', cookie)
      .set('Content-Type', 'application/json')
      .send('{bozuk');
    expect(res.status).toBe(400);
    expect(service.compare).not.toHaveBeenCalled();
  });

  it('servis yoksa (veritabanı yok) uç açılmaz: 404', async () => {
    const res = await request(buildTestApp())
      .post('/api/v1/comparisons')
      .set('Cookie', cookie)
      .send({});
    expect(res.status).toBe(404);
  });
});

describe('POST /comparisons: giriş zorunlu', () => {
  it('T24: çerezsiz ve bozuk çerezle 401 UNAUTHORIZED verir, servis çağrılmaz', async () => {
    const { service, app: a } = app();
    const body = { genre: 'siir', theme: 'Doğa', items: [{ body: 'a' }, { body: 'b' }] };
    const anonymous = await request(a).post('/api/v1/comparisons').send(body);
    expect(anonymous.status).toBe(401);
    expect(anonymous.body.error.code).toBe('UNAUTHORIZED');
    const bad = await request(a)
      .post('/api/v1/comparisons')
      .set('Cookie', 'session=bozuk')
      .send(body);
    expect(bad.status).toBe(401);
    expect(service.compare).not.toHaveBeenCalled();
  });

  it('yönetici de kullanıcı da geçer', async () => {
    const { service, app: a } = app();
    const body = { genre: 'siir', theme: 'Doğa', items: [{ body: 'a' }, { body: 'b' }] };
    for (const who of [cookie, adminCookie]) {
      const res = await request(a).post('/api/v1/comparisons').set('Cookie', who).send(body);
      expect(res.status).toBe(200);
    }
    expect(service.compare).toHaveBeenCalledTimes(2);
  });

  it('kimlik servisi olmadan ücretli uç açılmaz: uygulama kurulamaz (kapalı hata)', () => {
    expect(() => buildTestApp({ comparisons: { compare: vi.fn() } })).toThrow(/kimlik/i);
  });

  it('kredi servisi olmadan ücretli uç açılmaz: sınırsız harcama olmasın, uygulama kurulamaz', () => {
    expect(() => buildTestApp({ auth, comparisons: { compare: vi.fn() } })).toThrow(/kredi/i);
  });
});
