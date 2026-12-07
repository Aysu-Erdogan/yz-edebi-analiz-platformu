import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { AppError } from '../src/lib/errors.js';
import {
  createGenerationPreviewService,
  type GenerationPreviewService,
  type PreviewResult,
} from '../src/services/generation-preview.service.js';
import { buildTestApp } from './helpers.js';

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
  return { service, app: buildTestApp({ previews: service }) };
}

describe('POST /generations/preview', () => {
  it('gövdeyi servise verir ve sonucu zarfta döner', async () => {
    const { service, app: a } = app();
    const res = await request(a).post('/api/v1/generations/preview').send(body);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: result });
    expect(service.preview).toHaveBeenCalledWith(body);
  });

  it('geçersiz gövdede (hakem sağlayıcısı deepseek) 400 VALIDATION_ERROR döner, çağrı yapılmaz', async () => {
    const generateText = vi.fn();
    const service = createGenerationPreviewService({
      models: { findActiveByProvider: vi.fn() },
      templates: { getLatest: vi.fn() },
      providers: { get: vi.fn(() => ({ generateText }) as never) },
    });
    const res = await request(buildTestApp({ previews: service }))
      .post('/api/v1/generations/preview')
      .send({ ...body, provider: 'deepseek' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(generateText).not.toHaveBeenCalled();
  });

  it('servis 503 verirse hata zarfını aynen taşır', async () => {
    const { app: a } = app(() => Promise.reject(AppError.unavailable('Claude şu an yazamadı')));
    const res = await request(a).post('/api/v1/generations/preview').send(body);
    expect(res.status).toBe(503);
    expect(res.body.error).toMatchObject({
      code: 'SERVICE_UNAVAILABLE',
      message: 'Claude şu an yazamadı',
    });
  });

  it('servis tanımsızsa (veritabanı yok) uç açılmaz: 404', async () => {
    const res = await request(buildTestApp()).post('/api/v1/generations/preview').send(body);
    expect(res.status).toBe(404);
  });
});
