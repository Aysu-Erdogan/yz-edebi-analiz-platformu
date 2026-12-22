import type { Express } from 'express';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { authFixture } from './auth-helpers.js';
import { buildTestApp } from './helpers.js';
import { routesInCode } from './route-list.js';

/**
 * T24 bekçisi: yeni bir yazma ucu korumasız kalırsa bu test kırılır. `/admin/` altındaki her uç yöneticiye
 * özeldir; onun dışındaki her yazma ucu aşağıdaki iki listeden birine bilerek yazılmalıdır.
 */
const LOGIN_WRITES = ['POST /comparisons', 'POST /generations/preview'];
const PUBLIC_WRITES = ['POST /auth/login', 'POST /auth/logout'];

const routes = [...routesInCode()];
const admin = routes.filter((r) => r.split(' ')[1]!.startsWith('/admin/'));
const otherWrites = routes.filter((r) => !r.startsWith('GET ') && !admin.includes(r));

// Yalnızca koruma denenir: istek korumadan geri döner, servislere ulaşmaz; boş yer tutucular yeter.
// Yeni bir bağımlılık isteyen uç burada verilmezse 401 yerine 404 döner ve test yine kırılır.
const stub = {} as never;

let app: Express;
let memberCookie: string;
beforeAll(async () => {
  const fx = await authFixture();
  memberCookie = fx.memberCookie;
  app = buildTestApp({
    auth: fx.auth,
    credit: fx.credit,
    usage: stub,
    settings: stub,
    jobs: stub,
    rubrics: stub,
    comparisons: stub,
    previews: stub,
  });
});

async function statusOf(route: string, cookie = ''): Promise<number> {
  const [method, path] = route.split(' ') as [string, string];
  const url = `/api/v1${path.replace(/\{[^}]+\}/g, '1')}`;
  const verb = method.toLowerCase() as 'get' | 'post' | 'put' | 'patch' | 'delete';
  return (await request(app)[verb](url).set('Cookie', cookie)).status;
}

describe('uçların yetki koruması', () => {
  it('uçlar gerçekten okunabildi (boş kümeyle sahte geçiş yok)', () => {
    expect(admin.length).toBeGreaterThan(10);
  });

  it('/admin/ dışındaki her yazma ucu bilerek sınıflandırılmış', () => {
    expect(otherWrites.sort()).toEqual([...LOGIN_WRITES, ...PUBLIC_WRITES].sort());
  });

  it('her yönetici ucu girişsiz 401, kullanıcıyla 403 döner', async () => {
    const wrong: string[] = [];
    for (const route of admin) {
      const anonymous = await statusOf(route);
      const member = await statusOf(route, memberCookie);
      if (anonymous !== 401 || member !== 403) {
        wrong.push(`${route}: girişsiz ${anonymous}, kullanıcı ${member}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('giriş isteyen yazma uçları girişsiz 401 döner', async () => {
    for (const route of LOGIN_WRITES) expect(await statusOf(route), route).toBe(401);
  });
});
