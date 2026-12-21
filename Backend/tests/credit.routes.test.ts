import request from 'supertest';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { ComparisonResult } from '../src/services/comparison.service.js';
import { createCreditService, type CreditGate } from '../src/services/credit.service.js';
import type { PreviewResult } from '../src/services/generation-preview.service.js';
import { createUsageService, summarizeUsage } from '../src/services/usage.service.js';
import { authFixture } from './auth-helpers.js';
import { creditedRepo } from './credit-helpers.js';
import { buildTestApp } from './helpers.js';
import { fakeUsageRepo } from './usage-helpers.js';

let fx: Awaited<ReturnType<typeof authFixture>>;
beforeAll(async () => {
  fx = await authFixture();
});

const compareResult: ComparisonResult = {
  genre: 'siir',
  theme: 'Doğa',
  judge: 'deepseek/deepseek-flash',
  rubric: { id: 1, version: '0.1-taslak', scale: { min: 1, max: 5 }, criteria: [] },
  items: [],
  totalCostUsd: 0.004,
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

/** Sahte servisler kapıyı gerçek servislerin yaptığı gibi çağırır: önce rezerv, sonra gerçek maliyetle settle. */
function setup(grants: Record<number, number>) {
  const repo = creditedRepo(grants);
  const credit = createCreditService({ credit: repo, users: fx.users });
  const usageRepo = fakeUsageRepo();
  const usage = createUsageService({ users: fx.users, usage: usageRepo, credit });
  const comparisons = {
    compare: vi.fn(async (_raw: unknown, gate?: CreditGate) => {
      await (await gate!(0.01)).settle(0.004);
      return compareResult;
    }),
  };
  const previews = {
    preview: vi.fn(async (_raw: unknown, gate?: CreditGate) => {
      await (await gate!(0.25)).settle(0.0049);
      return previewResult;
    }),
  };
  const app = buildTestApp({ auth: fx.auth, credit, comparisons, previews, usage });
  return { app, repo, credit, usageRepo, comparisons, previews };
}

describe('kredi kapısı: ücretli uçlar', () => {
  it('Karşılaştır: giriş yapan kullanıcının kredisinden rezerv ayrılır, gerçek maliyet düşülür', async () => {
    const { app, repo } = setup({ 2: 1 });
    const res = await request(app)
      .post('/api/v1/comparisons')
      .set('Cookie', fx.memberCookie)
      .send(compareBody);
    expect(res.status).toBe(200);
    expect(await repo.balance(2)).toBe(1_000_000 - 4_000);
  });

  it('Yazdır: aynı şekilde kullanıcının kredisinden düşülür', async () => {
    const { app, repo } = setup({ 2: 1 });
    const res = await request(app)
      .post('/api/v1/generations/preview')
      .set('Cookie', fx.memberCookie)
      .send(previewBody);
    expect(res.status).toBe(200);
    expect(await repo.balance(2)).toBe(1_000_000 - 4_900);
  });

  it('kredisi olmayan kullanıcı 402 INSUFFICIENT_CREDIT alır; ayrıntıda bakiye ve gereken tutar vardır', async () => {
    const { app } = setup({});
    const compare = await request(app)
      .post('/api/v1/comparisons')
      .set('Cookie', fx.memberCookie)
      .send(compareBody);
    expect(compare.status).toBe(402);
    expect(compare.body.success).toBe(false);
    expect(compare.body.error.code).toBe('INSUFFICIENT_CREDIT');
    expect(compare.body.error.details).toEqual({ balanceUsd: 0, neededUsd: 0.01 });
    const preview = await request(app)
      .post('/api/v1/generations/preview')
      .set('Cookie', fx.memberCookie)
      .send(previewBody);
    expect(preview.status).toBe(402);
    expect(preview.body.error.details).toEqual({ balanceUsd: 0, neededUsd: 0.25 });
  });

  it('402 olunca kullanım defterine satır yazılmaz', async () => {
    const { app, usageRepo } = setup({});
    await request(app).post('/api/v1/comparisons').set('Cookie', fx.memberCookie).send(compareBody);
    expect(usageRepo.events).toHaveLength(0);
  });

  it('yönetici de kredi harcar: kendi kredisi yoksa 402 alır, kullanıcının kredisine dokunamaz', async () => {
    const { app, repo } = setup({ 2: 5 });
    const res = await request(app)
      .post('/api/v1/comparisons')
      .set('Cookie', fx.adminCookie)
      .send(compareBody);
    expect(res.status).toBe(402);
    expect(await repo.balance(2)).toBe(5_000_000);
  });

  it('kullanıcı başkasının kredisini harcayamaz', async () => {
    const { app, repo } = setup({ 1: 5 });
    const res = await request(app)
      .post('/api/v1/generations/preview')
      .set('Cookie', fx.memberCookie)
      .send(previewBody);
    expect(res.status).toBe(402);
    expect(await repo.balance(1)).toBe(5_000_000);
  });

  it('düşüm ya da iade yazılamazsa kullanıcı sonucunu yine alır (para harcandı, sonuç kaybolmaz)', async () => {
    const { app, repo } = setup({ 2: 1 });
    const post = repo.post.bind(repo);
    repo.post = (entry, guard) =>
      guard ? post(entry, guard) : Promise.reject(new Error('db yok'));
    const res = await request(app)
      .post('/api/v1/generations/preview')
      .set('Cookie', fx.memberCookie)
      .send(previewBody);
    expect(res.status).toBe(200);
    expect(res.body.data.text).toBe('Bir şiir.');
  });

  it('T24: girişsiz istek 401 alır; servis çağrılmaz, kredi dokunulmaz', async () => {
    const { app, repo, comparisons } = setup({ 2: 1 });
    const res = await request(app).post('/api/v1/comparisons').send(compareBody);
    expect(res.status).toBe(401);
    expect(comparisons.compare).not.toHaveBeenCalled();
    expect(await repo.balance(2)).toBe(1_000_000);
  });
});

describe('POST /admin/users/:id/credit', () => {
  const grant = (
    app: ReturnType<typeof setup>['app'],
    cookie: string,
    id: number | string,
    body: unknown,
  ) =>
    request(app)
      .post(`/api/v1/admin/users/${id}/credit`)
      .set('Cookie', cookie)
      .send(body as object);

  it('T24: girişsiz 401, kullanıcı 403 alır ve bakiye değişmez', async () => {
    const { app, repo } = setup({});
    const anonymous = await request(app)
      .post('/api/v1/admin/users/2/credit')
      .send({ amountUsd: 5, reason: 'x' });
    expect(anonymous.status).toBe(401);
    const member = await grant(app, fx.memberCookie, 2, { amountUsd: 5, reason: 'kendime' });
    expect(member.status).toBe(403);
    expect(await repo.balance(2)).toBe(0);
  });

  it('yönetici kredi verir ve geri alır; yeni bakiye dönülür, önbelleğe alınmaz', async () => {
    const { app } = setup({});
    const given = await grant(app, fx.adminCookie, 2, { amountUsd: 5, reason: 'Deneme kredisi' });
    expect(given.status).toBe(200);
    expect(given.body).toEqual({ success: true, data: { balanceUsd: 5 } });
    expect(given.headers['cache-control']).toBe('no-store');
    const taken = await grant(app, fx.adminCookie, 2, { amountUsd: -1.5, reason: 'Düzeltme' });
    expect(taken.body.data).toEqual({ balanceUsd: 3.5 });
  });

  it('verilen kredi hemen harcanabilir: 402 olan kullanıcı kredi alınca çağrı geçer', async () => {
    const { app } = setup({});
    const before = await request(app)
      .post('/api/v1/generations/preview')
      .set('Cookie', fx.memberCookie)
      .send(previewBody);
    expect(before.status).toBe(402);
    await grant(app, fx.adminCookie, 2, { amountUsd: 1, reason: 'Deneme kredisi' });
    const after = await request(app)
      .post('/api/v1/generations/preview')
      .set('Cookie', fx.memberCookie)
      .send(previewBody);
    expect(after.status).toBe(200);
  });

  it('bakiyeden fazlasını geri almak 409 CONFLICT verir, olmayan kullanıcı 404', async () => {
    const { app, repo } = setup({ 2: 1 });
    const over = await grant(app, fx.adminCookie, 2, { amountUsd: -2, reason: 'fazla' });
    expect(over.status).toBe(409);
    expect(over.body.error.code).toBe('CONFLICT');
    expect(await repo.balance(2)).toBe(1_000_000);
    const missing = await grant(app, fx.adminCookie, 99, { amountUsd: 1, reason: 'x' });
    expect(missing.status).toBe(404);
  });

  it('geçersiz gövde ve geçersiz kullanıcı numarası 400 VALIDATION_ERROR verir', async () => {
    const { app, repo } = setup({});
    for (const body of [
      {},
      { amountUsd: 0, reason: 'x' },
      { amountUsd: 1001, reason: 'x' },
      { amountUsd: '5', reason: 'x' },
      { amountUsd: 1, reason: '' },
      { amountUsd: 1, reason: 'x', fazla: true },
    ]) {
      const res = await grant(app, fx.adminCookie, 2, body);
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
    const badId = await grant(app, fx.adminCookie, 'abc', { amountUsd: 1, reason: 'x' });
    expect(badId.status).toBe(400);
    expect(await repo.balance(2)).toBe(0);
  });
});

describe('kullanım özeti: bakiye', () => {
  it('summarizeUsage kullanıcı satırına kalan krediyi (dolar) ekler; kredisi olmayan hesap 0 görünür', () => {
    const users = [
      { id: 1, email: 'a@example.com', passwordHash: 'x', role: 'admin' as const },
      { id: 2, email: 'b@example.com', passwordHash: 'x', role: 'member' as const },
    ];
    const withCredit = summarizeUsage(users, [], new Map([[2, 1.5]]));
    expect(withCredit.users.map((u) => [u.userId, u.balanceUsd])).toEqual([
      [1, 0],
      [2, 1.5],
    ]);
    expect(summarizeUsage(users, []).users.every((u) => u.balanceUsd === 0)).toBe(true);
  });

  it('GET /admin/usage her kullanıcı satırında bakiyeyi verir', async () => {
    const { app } = setup({ 2: 1.25 });
    const res = await request(app).get('/api/v1/admin/usage').set('Cookie', fx.adminCookie);
    expect(res.status).toBe(200);
    const row = (id: number) =>
      res.body.data.users.find((u: { userId: number }) => u.userId === id);
    expect(row(2).balanceUsd).toBe(1.25);
    expect(row(1).balanceUsd).toBe(0);
  });
});
