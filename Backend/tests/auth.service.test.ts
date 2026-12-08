import { beforeAll, describe, expect, it } from 'vitest';
import { AppError } from '../src/lib/errors.js';
import { verifySession } from '../src/lib/session.js';
import { createAuthService } from '../src/services/auth.service.js';
import { ADMIN, SECRET, fakeUsers } from './auth-helpers.js';

let users: Awaited<ReturnType<typeof fakeUsers>>;
beforeAll(async () => {
  users = await fakeUsers();
});

const T0 = 1_800_000_000_000;

describe('AuthService.login', () => {
  it('doğru bilgilerle imzalı belirteç verir; kullanıcıda parola özeti yoktur', async () => {
    const auth = createAuthService({ users, secret: SECRET, now: () => T0 });
    const result = await auth.login({ email: ADMIN.email, password: ADMIN.password });
    expect(result.user).toEqual({ id: 1, email: ADMIN.email, role: 'admin' });
    expect(result.maxAgeSec).toBe(8 * 3600);
    expect(verifySession(result.token, SECRET, T0 / 1000)).toEqual({
      uid: 1,
      exp: T0 / 1000 + 8 * 3600,
    });
  });

  it('e-postayı büyük harf ve boşluktan bağımsız eşler', async () => {
    const auth = createAuthService({ users, secret: SECRET });
    const result = await auth.login({
      email: `  ${ADMIN.email.toUpperCase()} `,
      password: ADMIN.password,
    });
    expect(result.user.id).toBe(1);
  });

  it('yanlış parola ve bilinmeyen e-posta aynı 401 hatasını verir', async () => {
    const auth = createAuthService({ users, secret: SECRET });
    const wrongPassword = await auth
      .login({ email: ADMIN.email, password: 'yanlis-parola-123' })
      .catch((e: unknown) => e);
    const unknownEmail = await auth
      .login({ email: 'yok@example.com', password: 'yanlis-parola-123' })
      .catch((e: unknown) => e);
    for (const error of [wrongPassword, unknownEmail]) {
      expect(error).toBeInstanceOf(AppError);
      expect(error).toMatchObject({ status: 401, code: 'UNAUTHORIZED' });
    }
    expect((wrongPassword as AppError).message).toBe((unknownEmail as AppError).message);
  });

  it('bilinmeyen e-postada da parola özeti hesaplanır (hızlı dönüp kullanıcı sızdırmaz)', async () => {
    const auth = createAuthService({ users, secret: SECRET });
    const started = performance.now();
    await auth.login({ email: 'yok@example.com', password: 'yanlis-parola-123' }).catch(() => {});
    expect(performance.now() - started).toBeGreaterThan(30);
  });

  it('eksik ya da çok uzun girdiyi doğrulama hatasıyla reddeder', async () => {
    const auth = createAuthService({ users, secret: SECRET });
    await expect(auth.login({ email: 'degil', password: 'x' })).rejects.toThrow();
    await expect(auth.login({ email: ADMIN.email })).rejects.toThrow();
    await expect(auth.login({ email: ADMIN.email, password: 'x'.repeat(257) })).rejects.toThrow();
    await expect(auth.login(undefined)).rejects.toThrow();
  });
});

describe('AuthService.authenticate', () => {
  it('geçerli belirteçte kullanıcıyı verir', async () => {
    const auth = createAuthService({ users, secret: SECRET });
    const { token } = await auth.login({ email: ADMIN.email, password: ADMIN.password });
    expect(await auth.authenticate(token)).toEqual({ id: 1, email: ADMIN.email, role: 'admin' });
  });

  it('belirteç yoksa, bozuksa ya da başka anahtarla imzalıysa null verir', async () => {
    const auth = createAuthService({ users, secret: SECRET });
    const other = createAuthService({ users, secret: 'x'.repeat(40) });
    const { token } = await other.login({ email: ADMIN.email, password: ADMIN.password });
    expect(await auth.authenticate(undefined)).toBeNull();
    expect(await auth.authenticate('bozuk')).toBeNull();
    expect(await auth.authenticate(token)).toBeNull();
  });

  it('süresi dolunca null verir', async () => {
    let now = T0;
    const auth = createAuthService({ users, secret: SECRET, now: () => now });
    const { token } = await auth.login({ email: ADMIN.email, password: ADMIN.password });
    now = T0 + 8 * 3600 * 1000 + 1000;
    expect(await auth.authenticate(token)).toBeNull();
  });

  it('kullanıcı silindiyse geçerli imzalı belirteç de işe yaramaz', async () => {
    const own = await fakeUsers();
    const auth = createAuthService({ users: own, secret: SECRET });
    const { token } = await auth.login({ email: ADMIN.email, password: ADMIN.password });
    own.list.length = 0;
    expect(await auth.authenticate(token)).toBeNull();
  });
});
