import request from 'supertest';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { AppError } from '../src/lib/errors.js';
import {
  createGenerationPreviewService,
  type GenerationPreviewService,
  type PreviewResult,
} from '../src/services/generation-preview.service.js';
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

const result: PreviewResult = {
  provider: 'anthropic',
  model: 'Claude Sonnet 5.5',
  text: 'Yaprak düşer.',
  inputTokens: 100,
  outputTokens: 50,
  costUsd: 0.0007,
};
const body = { genre: 'siir', theme: 'Doğa', provider: 'anthropic' };

function app(preview: GenerationPreviewService['preview'] = async () => result) {
  const service = { preview: vi.fn(preview) };
  return { service, app: buildTestApp({ auth, credit, previews: service }) };
}

describe('POST /generations/preview', () => {
  it('gövdeyi servise verir ve sonucu zarfta döner', async () => {
    const { service, app: a } = app();
    const res = await request(a)
      .post('/api/v1/generations/preview')
      .set('Cookie', cookie)
      .send(body);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: result });
    expect(service.preview).toHaveBeenCalledWith(body, expect.any(Function)); // ikinci argüman: kredi kapısı
  });

  it('geçersiz gövdede (hakem sağlayıcısı deepseek) 400 VALIDATION_ERROR döner, çağrı yapılmaz', async () => {
    const generateText = vi.fn();
    const service = createGenerationPreviewService({
      models: { findActiveByProvider: vi.fn() },
      templates: { getLatest: vi.fn() },
      providers: { get: vi.fn(() => ({ generateText }) as never) },
    });
    const res = await request(buildTestApp({ auth, credit, previews: service }))
      .post('/api/v1/generations/preview')
      .set('Cookie', cookie)
      .send({ ...body, provider: 'deepseek' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(generateText).not.toHaveBeenCalled();
  });

  it('servis 503 verirse hata zarfını aynen taşır', async () => {
    const { app: a } = app(() => Promise.reject(AppError.unavailable('Claude şu an yazamadı')));
    const res = await request(a)
      .post('/api/v1/generations/preview')
      .set('Cookie', cookie)
      .send(body);
    expect(res.status).toBe(503);
    expect(res.body.error).toMatchObject({
      code: 'SERVICE_UNAVAILABLE',
      message: 'Claude şu an yazamadı',
    });
  });

  it('servis tanımsızsa (veritabanı yok) uç açılmaz: 404', async () => {
    const res = await request(buildTestApp())
      .post('/api/v1/generations/preview')
      .set('Cookie', cookie)
      .send(body);
    expect(res.status).toBe(404);
  });
});

describe('POST /generations/preview: giriş zorunlu', () => {
  it('T24: çerezsiz ve bozuk çerezle 401 UNAUTHORIZED verir, servis çağrılmaz', async () => {
    const { service, app: a } = app();
    const anonymous = await request(a).post('/api/v1/generations/preview').send(body);
    expect(anonymous.status).toBe(401);
    expect(anonymous.body.error.code).toBe('UNAUTHORIZED');
    const bad = await request(a)
      .post('/api/v1/generations/preview')
      .set('Cookie', 'session=bozuk')
      .send(body);
    expect(bad.status).toBe(401);
    expect(service.preview).not.toHaveBeenCalled();
  });

  it('yönetici de kullanıcı da geçer', async () => {
    const { service, app: a } = app();
    for (const who of [cookie, adminCookie]) {
      const res = await request(a)
        .post('/api/v1/generations/preview')
        .set('Cookie', who)
        .send(body);
      expect(res.status).toBe(200);
    }
    expect(service.preview).toHaveBeenCalledTimes(2);
  });

  it('kimlik servisi olmadan ücretli uç açılmaz: uygulama kurulamaz (kapalı hata)', () => {
    expect(() => buildTestApp({ previews: { preview: vi.fn() } })).toThrow(/kimlik/i);
  });

  it('kredi servisi olmadan ücretli uç açılmaz: sınırsız harcama olmasın, uygulama kurulamaz', () => {
    expect(() => buildTestApp({ auth, previews: { preview: vi.fn() } })).toThrow(/kredi/i);
  });
});
