import request from 'supertest';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { AppError } from '../src/lib/errors.js';
import type { ComparisonResult } from '../src/services/comparison.service.js';
import type { PreviewResult } from '../src/services/generation-preview.service.js';
import { createUsageService } from '../src/services/usage.service.js';
import { authFixture } from './auth-helpers.js';
import { buildTestApp } from './helpers.js';
import { fakeUsageRepo } from './usage-helpers.js';

let fx: Awaited<ReturnType<typeof authFixture>>;
beforeAll(async () => {
  fx = await authFixture();
});

const rubric = {
  id: 1,
  version: '0.1-taslak',
  scale: { min: 1, max: 5 },
  criteria: [{ key: 'imge', label: 'İmge gücü', weight: 100 }],
};
const score = [{ key: 'imge', score: 4, normalized: 75, comment: 'iyi' }];

const compareResult: ComparisonResult = {
  genre: 'siir',
  theme: 'Doğa',
  judge: 'deepseek/deepseek-flash',
  rubric,
  items: [
    {
      label: 'A',
      textId: 1,
      status: 'succeeded',
      totalScore: 80,
      scores: score,
      inputTokens: 1000,
      outputTokens: 200,
      costUsd: 0.001,
    },
    {
      label: 'B',
      textId: 2,
      status: 'succeeded',
      totalScore: 60,
      scores: score,
      inputTokens: 900,
      outputTokens: 100,
      costUsd: 0.002,
    },
    { label: 'C', textId: 3, status: 'failed', error: 'hakem yanıt vermedi' },
  ],
  totalCostUsd: 0.003,
};

const previewResult: PreviewResult = {
  provider: 'anthropic',
  model: 'Claude Sonnet 5.5',
  text: 'Bir şiir.',
  inputTokens: 80,
  outputTokens: 300,
  costUsd: 0.0049,
};

const compareBody = { genre: 'siir', theme: 'Doğa', items: [{ body: 'a' }, { body: 'b' }] };
const previewBody = { genre: 'hikaye', theme: 'Aşk', provider: 'anthropic' };

function setup(
  over: {
    compare?: () => Promise<ComparisonResult>;
    preview?: () => Promise<PreviewResult>;
  } = {},
) {
  const repo = fakeUsageRepo();
  const usage = createUsageService({ users: fx.users, usage: repo, credit: fx.credit });
  const comparisons = { compare: vi.fn(over.compare ?? (async () => compareResult)) };
  const previews = { preview: vi.fn(over.preview ?? (async () => previewResult)) };
  const app = buildTestApp({ auth: fx.auth, credit: fx.credit, comparisons, previews, usage });
  return { app, repo };
}

describe('kullanım defteri: ücretli çağrılar deftere yazılır', () => {
  it('Karşılaştır: istek başına tek satır; token ve maliyet başarılı metinlerin toplamı', async () => {
    const { app, repo } = setup();
    const res = await request(app)
      .post('/api/v1/comparisons')
      .set('Cookie', fx.memberCookie)
      .send(compareBody);
    expect(res.status).toBe(200);
    expect(repo.events).toHaveLength(1);
    expect(repo.events[0]).toMatchObject({
      userId: 2,
      kind: 'compare',
      genre: 'siir',
      model: 'deepseek/deepseek-flash',
      inputTokens: 1900,
      outputTokens: 300,
      costUsd: 0.003,
    });
  });

  it('Karşılaştır: hiçbir metin puanlanamadıysa da çağrı yazılır, token ve maliyet boştur', async () => {
    const failedOnly: ComparisonResult = {
      ...compareResult,
      items: [{ label: 'A', textId: 1, status: 'failed', error: 'x' }],
      totalCostUsd: null,
    };
    const { app, repo } = setup({ compare: async () => failedOnly });
    await request(app).post('/api/v1/comparisons').set('Cookie', fx.memberCookie).send(compareBody);
    expect(repo.events[0]).toMatchObject({ inputTokens: null, outputTokens: null, costUsd: null });
  });

  it('Yazdır: kullanıcı, tür (istekten), "sağlayıcı/model", token ve maliyet yazılır', async () => {
    const { app, repo } = setup();
    const res = await request(app)
      .post('/api/v1/generations/preview')
      .set('Cookie', fx.adminCookie)
      .send(previewBody);
    expect(res.status).toBe(200);
    expect(repo.events).toEqual([
      expect.objectContaining({
        userId: 1,
        kind: 'preview',
        genre: 'hikaye',
        model: 'anthropic/Claude Sonnet 5.5',
        inputTokens: 80,
        outputTokens: 300,
        costUsd: 0.0049,
      }),
    ]);
  });

  it('servis hata verirse (çağrı sonuç vermedi) satır yazılmaz ve hata aynen döner', async () => {
    const { app, repo } = setup({
      compare: () => Promise.reject(AppError.unavailable('Hakem model kullanılamıyor')),
      preview: () => Promise.reject(AppError.validation('geçersiz')),
    });
    const a = await request(app)
      .post('/api/v1/comparisons')
      .set('Cookie', fx.memberCookie)
      .send(compareBody);
    const b = await request(app)
      .post('/api/v1/generations/preview')
      .set('Cookie', fx.memberCookie)
      .send(previewBody);
    expect([a.status, b.status]).toEqual([503, 400]);
    expect(repo.events).toHaveLength(0);
  });

  it('girişsiz istek 401 alır ve deftere hiçbir şey yazılmaz', async () => {
    const { app, repo } = setup();
    const res = await request(app).post('/api/v1/comparisons').send(compareBody);
    expect(res.status).toBe(401);
    expect(repo.events).toHaveLength(0);
  });

  it('defter yazılamazsa kullanıcı sonucunu yine alır (para harcandı, sonuç kaybolmaz)', async () => {
    const { app, repo } = setup();
    repo.add = () => Promise.reject(new Error('veritabanı yok'));
    const res = await request(app)
      .post('/api/v1/generations/preview')
      .set('Cookie', fx.memberCookie)
      .send(previewBody);
    expect(res.status).toBe(200);
    expect(res.body.data.text).toBe('Bir şiir.');
  });
});

describe('GET /admin/usage', () => {
  it('girişsiz 401, kullanıcı 403: başkasının kaydını göremez', async () => {
    const { app } = setup();
    expect((await request(app).get('/api/v1/admin/usage')).status).toBe(401);
    const member = await request(app).get('/api/v1/admin/usage').set('Cookie', fx.memberCookie);
    expect(member.status).toBe(403);
    expect(member.body.success).toBe(false);
  });

  it('yönetici özeti görür; parola özeti içermez, önbelleğe alınmaz', async () => {
    const { app } = setup();
    await request(app).post('/api/v1/comparisons').set('Cookie', fx.memberCookie).send(compareBody);
    await request(app)
      .post('/api/v1/generations/preview')
      .set('Cookie', fx.memberCookie)
      .send(previewBody);

    const res = await request(app).get('/api/v1/admin/usage').set('Cookie', fx.adminCookie);
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    const { data } = res.body;
    expect(data.totals.calls).toBe(2);
    expect(data.users.find((u: { userId: number }) => u.userId === 2)).toMatchObject({
      email: 'kullanici@example.com',
      calls: 2,
    });
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|password_hash/);
  });
});
