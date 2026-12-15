import { hashPassword } from '../src/lib/password.js';
import type { StoredUser, UserRepository } from '../src/repositories/user.repository.js';
import { createAuthService } from '../src/services/auth.service.js';
import { createCreditService } from '../src/services/credit.service.js';
import { creditedRepo } from './credit-helpers.js';

/** Testlerde kullanılan uydurma hesap bilgileri (gerçek bir hesap değildir). */
export const ADMIN = { email: 'yonetici@example.com', password: 'bu-bir-test-parolasi-42' };
export const MEMBER = { email: 'kullanici@example.com', password: 'bu-da-bir-test-parolasi-43' };
export const SECRET = 's'.repeat(40);

/** Bellekte çalışan kullanıcı deposu; bir yönetici (1) ve bir kullanıcı (2) ile başlar. Özetler scrypt ile hesaplanır (yavaş). */
export async function fakeUsers(): Promise<UserRepository & { list: StoredUser[] }> {
  const [adminHash, memberHash] = await Promise.all([
    hashPassword(ADMIN.password),
    hashPassword(MEMBER.password),
  ]);
  const list: StoredUser[] = [
    { id: 1, email: ADMIN.email, passwordHash: adminHash, role: 'admin' },
    { id: 2, email: MEMBER.email, passwordHash: memberHash, role: 'member' },
  ];
  return {
    list,
    findByEmail: async (email) => list.find((u) => u.email === email) ?? null,
    findById: async (id) => list.find((u) => u.id === id) ?? null,
    findAll: async () => [...list],
    create: async ({ email, passwordHash, role }) => {
      const user: StoredUser = { id: list.length + 1, email, passwordHash, role };
      list.push(user);
      return user;
    },
  };
}

/**
 * Girişli istek denemeleri için: kullanıcılar, kimlik servisi, her iki rolün `Cookie` başlığı değeri ve kredi
 * (iki hesaba da bol bakiye verilmiş: ücretli uç testleri 402'ye takılmasın; kredi testleri kendi defterini kurar).
 */
export async function authFixture() {
  const users = await fakeUsers();
  const auth = createAuthService({ users, secret: SECRET });
  const creditRepo = creditedRepo({ 1: 1000, 2: 1000 });
  const credit = createCreditService({ credit: creditRepo, users });
  const cookieOf = async (who: { email: string; password: string }) =>
    `session=${(await auth.login(who)).token}`;
  return {
    users,
    auth,
    credit,
    creditRepo,
    memberCookie: await cookieOf(MEMBER),
    adminCookie: await cookieOf(ADMIN),
  };
}
