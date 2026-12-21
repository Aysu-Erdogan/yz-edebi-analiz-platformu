import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createSettingsService } from '../src/services/settings.service.js';
import { authFixture } from './auth-helpers.js';
import { buildTestApp } from './helpers.js';
import { fakeSettingsRepo } from './settings-helpers.js';

let fx: Awaited<ReturnType<typeof authFixture>>;
beforeAll(async () => {
  fx = await authFixture();
});

function setup(initial = {}) {
  const repo = fakeSettingsRepo(initial);
  const settings = createSettingsService({ settings: repo });
  const app = buildTestApp({ auth: fx.auth, settings });
  return { app, repo };
}

describe('GET /settings (herkese açık)', () => {
  it('girişsiz okunur; ayar yoksa boş nesne; her seferinde doğrulanır (önbellek tutmaz)', async () => {
    const { app } = setup();
    const res = await request(app).get('/api/v1/settings');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: { settings: {} } });
    expect(res.headers['cache-control']).toBe('no-cache');
  });

  it('kaydedilmiş ayarları verir', async () => {
    const { app } = setup({ baslik: 'Dört kalem,', dugmeRengi: '#b4561a' });
    const res = await request(app).get('/api/v1/settings');
    expect(res.body.data.settings).toEqual({ baslik: 'Dört kalem,', dugmeRengi: '#b4561a' });
  });
});

describe('PUT /admin/settings', () => {
  const put = (app: ReturnType<typeof setup>['app'], cookie: string | null, body: unknown) => {
    const req = request(app).put('/api/v1/admin/settings');
    return (cookie ? req.set('Cookie', cookie) : req).send(body as object);
  };

  it('T24: girişsiz 401, kullanıcı 403 alır ve ayar değişmez', async () => {
    const { app, repo } = setup();
    expect((await put(app, null, { baslik: 'x' })).status).toBe(401);
    expect((await put(app, fx.memberCookie, { baslik: 'x' })).status).toBe(403);
    expect(repo.stored).toEqual({});
  });

  it('yönetici kaydeder; yanıt ve herkese açık okuma yeni ayarları gösterir', async () => {
    const { app } = setup();
    const res = await put(app, fx.adminCookie, { baslik: 'Dört kalem,', dugmeRengi: '#B4561A' });
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.data.settings).toEqual({ baslik: 'Dört kalem,', dugmeRengi: '#b4561a' });
    const read = await request(app).get('/api/v1/settings');
    expect(read.body.data.settings).toEqual(res.body.data.settings);
  });

  it('geçersiz istek 400 alır ve hiçbir şey yazılmaz: izin verilmeyen anahtar, kötü renk, düşük kontrast, boş gövde', async () => {
    const { app, repo } = setup({ baslik: 'Eski' });
    for (const body of [
      { css: 'body{display:none}' },
      { dugmeRengi: 'kırmızı' },
      { dugmeRengi: '#ffcc00' },
      { baslik: 'a'.repeat(81) },
      {},
    ]) {
      const res = await put(app, fx.adminCookie, body);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
    expect(repo.stored).toEqual({ baslik: 'Eski' });
  });

  it('bozuk JSON 400 alır', async () => {
    const { app } = setup();
    const res = await request(app)
      .put('/api/v1/admin/settings')
      .set('Cookie', fx.adminCookie)
      .set('Content-Type', 'application/json')
      .send('{bozuk');
    expect(res.status).toBe(400);
  });
});

describe('DELETE /admin/settings', () => {
  it('T24: girişsiz 401, kullanıcı 403; yönetici hepsini varsayılana döndürür', async () => {
    const { app, repo } = setup({ baslik: 'A', dugmeRengi: '#b4561a' });
    expect((await request(app).delete('/api/v1/admin/settings')).status).toBe(401);
    expect(
      (await request(app).delete('/api/v1/admin/settings').set('Cookie', fx.memberCookie)).status,
    ).toBe(403);
    expect(repo.stored).toEqual({ baslik: 'A', dugmeRengi: '#b4561a' });

    const res = await request(app).delete('/api/v1/admin/settings').set('Cookie', fx.adminCookie);
    expect(res.status).toBe(200);
    expect(res.body.data.settings).toEqual({});
    expect(repo.stored).toEqual({});
  });
});

describe('ayar servisi verilmezse', () => {
  it('uçlar bağlanmaz (404); uygulama yine kurulur', async () => {
    const app = buildTestApp({ auth: fx.auth });
    expect((await request(app).get('/api/v1/settings')).status).toBe(404);
  });
});
