import express from 'express';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { parseEnv } from '../src/config/env.js';
import { errorHandler } from '../src/middleware/error-handler.js';
import { requireAdmin, requireLogin } from '../src/middleware/auth.js';
import { createAuthService, type AuthService } from '../src/services/auth.service.js';
import { ADMIN, MEMBER, SECRET, fakeUsers } from './auth-helpers.js';
import { buildTestApp } from './helpers.js';

let users: Awaited<ReturnType<typeof fakeUsers>>;
let auth: AuthService;
beforeAll(async () => {
  users = await fakeUsers();
  auth = createAuthService({ users, secret: SECRET });
});

const credentials = { email: ADMIN.email, password: ADMIN.password };
const sessionCookie = (res: request.Response) =>
  (res.headers['set-cookie'] as unknown as string[] | undefined)?.find((c) =>
    c.startsWith('session='),
  );

describe('POST /auth/login', () => {
  it('kullanıcı (member) hesabıyla da girilir; yanıtta rolü member görünür', async () => {
    const res = await request(buildTestApp({ auth }))
      .post('/api/v1/auth/login')
      .send({ email: MEMBER.email, password: MEMBER.password });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ id: 2, email: MEMBER.email, role: 'member' });
  });

  it('çerezi httpOnly, SameSite=Strict ve /api yoluyla verir; gövdede parola ya da belirteç yoktur', async () => {
    const res = await request(buildTestApp({ auth })).post('/api/v1/auth/login').send(credentials);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      data: { id: 1, email: ADMIN.email, role: 'admin' },
    });
    const cookie = sessionCookie(res)!;
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
    expect(cookie).toContain('Path=/api');
    expect(cookie).toContain('Max-Age=28800');
    expect(cookie).not.toContain('Secure');
    expect(JSON.stringify(res.body)).not.toContain(ADMIN.password);
  });

  it('TLS arkasında (X-Forwarded-For/Proto ve TRUST_PROXY=1) Secure ekler', async () => {
    const env = parseEnv({ NODE_ENV: 'test', TRUST_PROXY: '1' });
    const res = await request(buildTestApp({ auth, env }))
      .post('/api/v1/auth/login')
      .set('X-Forwarded-Proto', 'https')
      .send(credentials);
    expect(sessionCookie(res)).toContain('Secure');
  });

  it('yanlış parolada 401 verir ve çerez ayarlamaz', async () => {
    const res = await request(buildTestApp({ auth }))
      .post('/api/v1/auth/login')
      .send({ ...credentials, password: 'yanlis-parola-123' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
    expect(sessionCookie(res)).toBeUndefined();
  });

  it('geçersiz gövdede 400 VALIDATION_ERROR verir', async () => {
    const res = await request(buildTestApp({ auth }))
      .post('/api/v1/auth/login')
      .send({ email: 'x' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('servis tanımsızsa (veritabanı yok) uç açılmaz: 404', async () => {
    const res = await request(buildTestApp()).post('/api/v1/auth/login').send(credentials);
    expect(res.status).toBe(404);
  });

  it('başarısız denemeler sınırlanır: 10 hatadan sonra 429, doğru parola da engellenir', async () => {
    const app = buildTestApp({ auth });
    for (let i = 0; i < 10; i++) {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({ ...credentials, password: 'yanlis-parola-123' });
      expect(res.status).toBe(401);
    }
    const blocked = await request(app).post('/api/v1/auth/login').send(credentials);
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
  });

  it('başarılı girişler sayaca girmez', async () => {
    const app = buildTestApp({ auth });
    for (let i = 0; i < 12; i++) {
      const res = await request(app).post('/api/v1/auth/login').send(credentials);
      expect(res.status).toBe(200);
    }
  });
});

describe('GET /auth/me ve POST /auth/logout', () => {
  it('çerezle kullanıcıyı verir, çerezsiz 401 verir', async () => {
    const app = buildTestApp({ auth });
    const login = await request(app).post('/api/v1/auth/login').send(credentials);
    const cookie = sessionCookie(login)!.split(';')[0]!;

    const me = await request(app).get('/api/v1/auth/me').set('Cookie', cookie);
    expect(me.status).toBe(200);
    expect(me.body.data).toEqual({ id: 1, email: ADMIN.email, role: 'admin' });

    const anonymous = await request(app).get('/api/v1/auth/me');
    expect(anonymous.status).toBe(401);
    expect(anonymous.body.error.code).toBe('UNAUTHORIZED');
  });

  it('çıkış çerezi siler', async () => {
    const res = await request(buildTestApp({ auth })).post('/api/v1/auth/logout');
    expect(res.status).toBe(200);
    expect(sessionCookie(res)).toMatch(/^session=;/);
    expect(sessionCookie(res)).toContain('Path=/api');
  });
});

describe('requireAdmin', () => {
  const probe = () =>
    express()
      .get('/gizli', requireAdmin(auth), (_req, res) => {
        res.json({ email: (res.locals.user as { email: string }).email });
      })
      .use(errorHandler);

  it('çerez yokken ya da bozukken 401 verir', async () => {
    expect((await request(probe()).get('/gizli')).status).toBe(401);
    const bad = await request(probe()).get('/gizli').set('Cookie', 'session=bozuk');
    expect(bad.status).toBe(401);
  });

  it('kullanıcı (member) oturumunda 403 FORBIDDEN verir', async () => {
    const { token } = await auth.login({ email: MEMBER.email, password: MEMBER.password });
    const res = await request(probe()).get('/gizli').set('Cookie', `session=${token}`);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('geçerli oturumla geçer ve kullanıcıyı res.locals.user içine koyar', async () => {
    const { token } = await auth.login(credentials);
    const res = await request(probe())
      .get('/gizli')
      .set('Cookie', `diger=1; session=${token}; baska=2`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ email: ADMIN.email });
  });
});

describe('requireLogin', () => {
  const probe = () =>
    express()
      .get('/ozel', requireLogin(auth), (_req, res) => {
        res.json(res.locals.user);
      })
      .use(errorHandler);

  it('çerez yokken ya da bozukken 401 verir', async () => {
    expect((await request(probe()).get('/ozel')).status).toBe(401);
    expect((await request(probe()).get('/ozel').set('Cookie', 'session=bozuk')).status).toBe(401);
  });

  it('yönetici ve kullanıcı oturumuyla geçer, kullanıcıyı (rolüyle) res.locals.user içine koyar', async () => {
    for (const [who, role] of [
      [ADMIN, 'admin'],
      [MEMBER, 'member'],
    ] as const) {
      const { token } = await auth.login({ email: who.email, password: who.password });
      const res = await request(probe()).get('/ozel').set('Cookie', `session=${token}`);
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ email: who.email, role });
    }
  });
});
