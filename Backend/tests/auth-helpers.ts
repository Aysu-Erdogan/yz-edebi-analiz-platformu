import { hashPassword } from '../src/lib/password.js';
import type { StoredUser, UserRepository } from '../src/repositories/user.repository.js';

/** Testlerde kullanılan uydurma yönetici bilgileri (gerçek bir hesap değildir). */
export const ADMIN = { email: 'yonetici@example.com', password: 'bu-bir-test-parolasi-42' };
export const SECRET = 's'.repeat(40);

/** Bellekte çalışan kullanıcı deposu; tek yönetici ile başlar. Özet bir kez hesaplanır (scrypt yavaştır). */
export async function fakeUsers(): Promise<UserRepository & { list: StoredUser[] }> {
  const list: StoredUser[] = [
    { id: 1, email: ADMIN.email, passwordHash: await hashPassword(ADMIN.password), role: 'admin' },
  ];
  return {
    list,
    findByEmail: async (email) => list.find((u) => u.email === email) ?? null,
    findById: async (id) => list.find((u) => u.id === id) ?? null,
    create: async ({ email, passwordHash }) => {
      const user: StoredUser = { id: list.length + 1, email, passwordHash, role: 'admin' };
      list.push(user);
      return user;
    },
  };
}
