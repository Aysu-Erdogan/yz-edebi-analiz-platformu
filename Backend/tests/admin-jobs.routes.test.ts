import request from 'supertest';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { AppError } from '../src/lib/errors.js';
import type { JobPlan, JobService, PublicJob } from '../src/services/job.service.js';
import { authFixture } from './auth-helpers.js';
import { buildTestApp } from './helpers.js';

let fx: Awaited<ReturnType<typeof authFixture>>;
beforeAll(async () => {
  fx = await authFixture();
});

const plan: JobPlan = {
  total: 8,
  templateVersion: 'v1',
  lanes: [],
  durationMs: null,
  expectedUsd: null,
  worstUsd: 0.5,
  maxCostUsd: 1,
  blockers: [],
};
const job: PublicJob = {
  id: 2,
  type: 'generate_batch',
  status: 'running',
  total: 8,
  done: 3,
  failed: 1,
  result: null,
  error: null,
  attempts: 1,
  createdAt: new Date('2026-12-20T10:00:00Z'),
  startedAt: new Date('2026-12-20T10:00:01Z'),
  finishedAt: null,
};

function setup() {
  const jobs = {
    options: vi.fn(async () => ({ genres: ['siir'], models: [] })),
    planGenerate: vi.fn(async () => plan),
    startGenerate: vi.fn(async () => job),
    list: vi.fn(async () => [job]),
    get: vi.fn(async () => job),
  } satisfies JobService;
  return { app: buildTestApp({ auth: fx.auth, jobs }), jobs };
}

const body = { topics: [{ genre: 'siir', theme: 'Sonbahar' }], modelIds: [1], maxCostUsd: 1 };
const endpoints = [
  ['get', '/api/v1/admin/jobs/options'],
  ['post', '/api/v1/admin/jobs/generate/plan'],
  ['post', '/api/v1/admin/jobs/generate'],
  ['get', '/api/v1/admin/jobs'],
  ['get', '/api/v1/admin/jobs/2'],
] as const;

describe('yönetici iş uçları: yetki', () => {
  it.each(endpoints)(
    'T24: %s %s: girişsiz 401, kullanıcı 403, servise hiç gidilmez',
    async (method, path) => {
      const { app, jobs } = setup();
      expect((await request(app)[method](path).send(body)).status).toBe(401);
      expect(
        (await request(app)[method](path).set('Cookie', fx.memberCookie).send(body)).status,
      ).toBe(403);
      for (const fn of Object.values(jobs)) expect(fn).not.toHaveBeenCalled();
    },
  );
});

describe('yönetici iş uçları', () => {
  it('seçenekleri verir ve önbelleğe almaz', async () => {
    const { app } = setup();
    const res = await request(app).get('/api/v1/admin/jobs/options').set('Cookie', fx.adminCookie);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ genres: ['siir'], models: [] });
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('planı hesaplatır: gövde servise aynen gider, 200 döner', async () => {
    const { app, jobs } = setup();
    const res = await request(app)
      .post('/api/v1/admin/jobs/generate/plan')
      .set('Cookie', fx.adminCookie)
      .send(body);
    expect(res.status).toBe(200);
    expect(res.body.data.total).toBe(8);
    expect(jobs.planGenerate).toHaveBeenCalledWith(body);
    expect(jobs.startGenerate).not.toHaveBeenCalled();
  });

  it('işi başlatır: 201 ve işin durumu', async () => {
    const { app, jobs } = setup();
    const res = await request(app)
      .post('/api/v1/admin/jobs/generate')
      .set('Cookie', fx.adminCookie)
      .send(body);
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ id: 2, status: 'running', done: 3, total: 8 });
    expect(jobs.startGenerate).toHaveBeenCalledWith(body);
  });

  it('servis hatasını (bitmemiş iş) 409 olarak iletir', async () => {
    const { app, jobs } = setup();
    jobs.startGenerate.mockRejectedValueOnce(AppError.conflict('Kuyrukta bitmemiş iş var'));
    const res = await request(app)
      .post('/api/v1/admin/jobs/generate')
      .set('Cookie', fx.adminCookie)
      .send(body);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  it('işleri listeler ve tek işi getirir; kimlik sayı olmalı', async () => {
    const { app, jobs } = setup();
    const list = await request(app).get('/api/v1/admin/jobs').set('Cookie', fx.adminCookie);
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.headers['cache-control']).toBe('no-store');

    const one = await request(app).get('/api/v1/admin/jobs/2').set('Cookie', fx.adminCookie);
    expect(one.status).toBe(200);
    expect(jobs.get).toHaveBeenCalledWith(2);

    const bad = await request(app).get('/api/v1/admin/jobs/abc').set('Cookie', fx.adminCookie);
    expect(bad.status).toBe(400);
  });

  it('iş servisi yoksa (veritabanı yok) uçlar açılmaz', async () => {
    const app = buildTestApp({ auth: fx.auth });
    const res = await request(app).get('/api/v1/admin/jobs').set('Cookie', fx.adminCookie);
    expect(res.status).toBe(404);
  });
});
