import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createRubricService, type RubricService } from '../src/services/rubric.service.js';
import { authFixture } from './auth-helpers.js';
import { sampleRubric } from './contracts/rubric-repository.contract.js';
import { InMemoryRubricRepository } from './fakes/in-memory-rubric.repository.js';
import { buildTestApp } from './helpers.js';

describe('rubrik okuma uçları', () => {
  let service: RubricService;
  let app: ReturnType<typeof buildTestApp>;

  beforeEach(() => {
    service = createRubricService(new InMemoryRubricRepository());
    app = buildTestApp({ rubrics: service });
  });

  it('GET /rubrics: boşken boş liste döner', async () => {
    const res = await request(app).get('/api/v1/rubrics');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: [] });
  });

  it('GET /rubrics: tür ve durum süzgeciyle daraltır', async () => {
    const siir = await service.importRubric(sampleRubric('siir', '1.0'));
    await service.importRubric(sampleRubric('hikaye', '1.0'));
    await service.activateRubric(siir.id);

    expect((await request(app).get('/api/v1/rubrics')).body.data).toHaveLength(2);
    const byGenre = await request(app).get('/api/v1/rubrics?genre=hikaye');
    expect(byGenre.body.data.map((r: { genre: string }) => r.genre)).toEqual(['hikaye']);
    const active = await request(app).get('/api/v1/rubrics?genre=siir&status=active');
    expect(active.body.data.map((r: { id: number }) => r.id)).toEqual([siir.id]);
  });

  it('GET /rubrics: geçersiz tür ya da durum 400 döner', async () => {
    for (const query of ['genre=roman', 'status=bilinmez', 'genre=a&genre=b']) {
      const res = await request(app).get(`/api/v1/rubrics?${query}`);
      expect(res.status, query).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('GET /rubrics/:id: kriterler ve düzeylerle birlikte döner', async () => {
    const saved = await service.importRubric(sampleRubric());
    const res = await request(app).get(`/api/v1/rubrics/${saved.id}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      id: saved.id,
      genre: 'siir',
      version: '0.1-taslak',
      status: 'draft',
      usedAt: null,
    });
    expect(res.body.data.criteria[0].levels).toEqual([
      { score: 1, descriptor: 'zayıf' },
      { score: 5, descriptor: 'çok iyi' },
    ]);
  });

  it('GET /rubrics/:id: olmayan rubrik 404 döner', async () => {
    const res = await request(app).get('/api/v1/rubrics/999');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('GET /rubrics/:id: sayı olmayan ya da pozitif olmayan kimlik 400 döner', async () => {
    for (const id of ['abc', '0', '-1', '1.5']) {
      const res = await request(app).get(`/api/v1/rubrics/${id}`);
      expect(res.status, id).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('giriş servisi verilmezse yazma uçları bağlanmaz (404): yöneticisiz yazma yolu yok', async () => {
    const saved = await service.importRubric(sampleRubric());
    expect((await request(app).post('/api/v1/admin/rubrics').send(sampleRubric())).status).toBe(
      404,
    );
    expect((await request(app).post(`/api/v1/admin/rubrics/${saved.id}/activate`)).status).toBe(
      404,
    );
    expect((await service.getRubric(saved.id)).status).toBe('draft'); // değişmedi
  });
});

describe('rubrik yazma uçları (yönetici)', () => {
  let fx: Awaited<ReturnType<typeof authFixture>>;
  beforeAll(async () => {
    fx = await authFixture();
  });

  let service: RubricService;
  let app: ReturnType<typeof buildTestApp>;
  beforeEach(() => {
    service = createRubricService(new InMemoryRubricRepository());
    app = buildTestApp({ auth: fx.auth, rubrics: service });
  });

  const post = (path: string, cookie: string | null, body?: unknown) => {
    const req = request(app).post(`/api/v1${path}`);
    return (cookie ? req.set('Cookie', cookie) : req).send(body as object);
  };

  it('T24: girişsiz 401, kullanıcı 403 alır; hiçbir şey kaydedilmez ya da etkinleşmez', async () => {
    const saved = await service.importRubric(sampleRubric('siir', '1.0'));
    for (const [path, body] of [
      ['/admin/rubrics', sampleRubric('hikaye')],
      [`/admin/rubrics/${saved.id}/activate`, undefined],
    ] as const) {
      expect((await post(path, null, body)).status, path).toBe(401);
      expect((await post(path, fx.memberCookie, body)).status, path).toBe(403);
    }
    expect((await service.listRubrics()).map((r) => r.version)).toEqual(['1.0']);
    expect((await service.getRubric(saved.id)).status).toBe('draft');
  });

  it('yönetici rubriği taslak olarak yükler; herkese açık listede görünür', async () => {
    const res = await post('/admin/rubrics', fx.adminCookie, sampleRubric('deneme', '2.0'));
    expect(res.status).toBe(201);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.data).toMatchObject({ genre: 'deneme', version: '2.0', status: 'draft' });

    const list = await request(app).get('/api/v1/rubrics?genre=deneme');
    expect(list.body.data.map((r: { id: number }) => r.id)).toEqual([res.body.data.id]);
  });

  it('geçersiz rubrik 400 alır ve hangi alanın neden hatalı olduğunu söyler; hiçbir şey kaydedilmez', async () => {
    const heavy = sampleRubric();
    heavy.criteria[0]!.weight = 0.9; // toplam 1,4
    const res = await post('/admin/rubrics', fx.adminCookie, heavy);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toEqual([
      { path: 'criteria', message: expect.stringContaining('Ağırlıkların toplamı 1 olmalı') },
    ]);

    for (const body of [{}, [], { ...sampleRubric(), genre: 'şiir' }]) {
      expect((await post('/admin/rubrics', fx.adminCookie, body)).status).toBe(400);
    }
    expect(await service.listRubrics()).toEqual([]);
  });

  it('bozuk JSON 400 alır', async () => {
    const res = await request(app)
      .post('/api/v1/admin/rubrics')
      .set('Cookie', fx.adminCookie)
      .set('Content-Type', 'application/json')
      .send('{bozuk');
    expect(res.status).toBe(400);
  });

  it('aynı tür ve sürüm ikinci kez yüklenemez (409)', async () => {
    expect((await post('/admin/rubrics', fx.adminCookie, sampleRubric())).status).toBe(201);
    const again = await post('/admin/rubrics', fx.adminCookie, sampleRubric());
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('CONFLICT');
    expect(await service.listRubrics()).toHaveLength(1);
  });

  it('etkinleştirme: rubrik etkin olur, aynı türdeki önceki etkin rubrik arşivlenir (T04)', async () => {
    const first = await service.importRubric(sampleRubric('siir', '1.0'));
    const second = await service.importRubric(sampleRubric('siir', '2.0'));
    await service.activateRubric(first.id);

    const res = await post(`/admin/rubrics/${second.id}/activate`, fx.adminCookie);
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.data).toMatchObject({ id: second.id, status: 'active' });
    expect((await service.getRubric(first.id)).status).toBe('archived');

    // Geri alma: arşivdeki rubrik yeniden etkinleştirilebilir, o zaman diğeri arşive gider.
    expect((await post(`/admin/rubrics/${first.id}/activate`, fx.adminCookie)).status).toBe(200);
    expect((await service.getRubric(first.id)).status).toBe('active');
    expect((await service.getRubric(second.id)).status).toBe('archived');
  });

  it('olmayan rubrik 404, geçersiz kimlik 400 alır', async () => {
    const missing = await post('/admin/rubrics/999/activate', fx.adminCookie);
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');
    for (const id of ['abc', '0', '-1', '1.5']) {
      expect((await post(`/admin/rubrics/${id}/activate`, fx.adminCookie)).status, id).toBe(400);
    }
  });

  describe('çöp kutusu (ADR 0016)', () => {
    const send = (method: 'get' | 'delete' | 'post', path: string, cookie: string | null) => {
      const req = request(app)[method](`/api/v1${path}`);
      return cookie ? req.set('Cookie', cookie) : req;
    };

    it('T24: girişsiz 401, kullanıcı 403 alır; hiçbir şey çöpe gitmez ya da geri gelmez', async () => {
      const saved = await service.importRubric(sampleRubric('siir', '1.0'));
      const other = await service.importRubric(sampleRubric('siir', '2.0'));
      await service.trashRubric(other.id);

      for (const [method, path] of [
        ['delete', `/admin/rubrics/${saved.id}`],
        ['post', `/admin/rubrics/${other.id}/restore`],
        ['get', '/admin/rubrics/trash'],
      ] as const) {
        expect((await send(method, path, null)).status, path).toBe(401);
        expect((await send(method, path, fx.memberCookie)).status, path).toBe(403);
      }
      expect((await service.listRubrics()).map((r) => r.id)).toEqual([saved.id]);
      expect((await service.listTrashedRubrics()).map((r) => r.id)).toEqual([other.id]);
    });

    it('yönetici çöpe atar: herkese açık okuma 404 verir, çöp listesinde kalıcı silinme anıyla görünür', async () => {
      const saved = await service.importRubric(sampleRubric('siir', '1.0'));

      const res = await send('delete', `/admin/rubrics/${saved.id}`, fx.adminCookie);
      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.body.data).toMatchObject({ id: saved.id });
      expect(res.body.data.trashedAt).toEqual(expect.any(String));
      expect(res.body.data.purgeAt).toEqual(expect.any(String));

      expect((await request(app).get(`/api/v1/rubrics/${saved.id}`)).status).toBe(404);
      expect((await request(app).get('/api/v1/rubrics')).body.data).toEqual([]);

      const trash = await send('get', '/admin/rubrics/trash', fx.adminCookie);
      expect(trash.status).toBe(200);
      expect(trash.headers['cache-control']).toBe('no-store');
      expect(trash.body.data.map((r: { id: number }) => r.id)).toEqual([saved.id]);
    });

    it('etkin rubrik çöpe atılamaz (409); yerinde kalır', async () => {
      const saved = await service.importRubric(sampleRubric('siir', '1.0'));
      await service.activateRubric(saved.id);
      const res = await send('delete', `/admin/rubrics/${saved.id}`, fx.adminCookie);
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('CONFLICT');
      expect((await service.getRubric(saved.id)).status).toBe('active');
    });

    it('geri alma: rubrik yeniden herkese görünür; çöpte olmayan 409 alır', async () => {
      const saved = await service.importRubric(sampleRubric('siir', '1.0'));
      expect(
        (await send('post', `/admin/rubrics/${saved.id}/restore`, fx.adminCookie)).status,
      ).toBe(409);
      await service.trashRubric(saved.id);

      const res = await send('post', `/admin/rubrics/${saved.id}/restore`, fx.adminCookie);
      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.body.data).toMatchObject({ id: saved.id, trashedAt: null, purgeAt: null });
      expect((await request(app).get(`/api/v1/rubrics/${saved.id}`)).status).toBe(200);
    });

    it('olmayan rubrik 404, geçersiz kimlik 400 alır', async () => {
      for (const [method, path] of [
        ['delete', '/admin/rubrics/999'],
        ['post', '/admin/rubrics/999/restore'],
      ] as const) {
        expect((await send(method, path, fx.adminCookie)).status, path).toBe(404);
      }
      for (const id of ['abc', '0', '-1', '1.5']) {
        expect((await send('delete', `/admin/rubrics/${id}`, fx.adminCookie)).status, id).toBe(400);
        expect(
          (await send('post', `/admin/rubrics/${id}/restore`, fx.adminCookie)).status,
          id,
        ).toBe(400);
      }
    });
  });
});
