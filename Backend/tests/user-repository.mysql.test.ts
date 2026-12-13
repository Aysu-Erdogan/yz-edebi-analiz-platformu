import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createDb } from '../src/lib/prisma.js';
import { PrismaUserRepository } from '../src/repositories/prisma-user.repository.js';
import { DuplicateUserError } from '../src/repositories/user.repository.js';
import { assertSafeTestDatabase, testDatabaseUrl } from './support/test-db.js';

const url = testDatabaseUrl();

if (url) {
  assertSafeTestDatabase(url);
  const db = createDb(url);
  // Yalnızca bu testin kendi hesapları silinir (@hesap-testi.example adresleri), başka veriye dokunulmaz.
  const cleanUp = () =>
    db.user.deleteMany({ where: { email: { endsWith: '@hesap-testi.example' } } });
  afterAll(async () => {
    await cleanUp();
    await db.$disconnect();
  });

  describe('MySQL: kullanıcı hesapları ve roller', () => {
    const repo = new PrismaUserRepository(db);
    beforeEach(cleanUp);

    it('verilen rolle kaydeder: kullanıcı (member) ve yönetici (admin)', async () => {
      const member = await repo.create({
        email: 'uye@hesap-testi.example',
        passwordHash: 'ozet-1',
        role: 'member',
      });
      const admin = await repo.create({
        email: 'yonetici@hesap-testi.example',
        passwordHash: 'ozet-2',
        role: 'admin',
      });
      expect(member.role).toBe('member');
      expect(admin.role).toBe('admin');
      expect((await repo.findByEmail('uye@hesap-testi.example'))?.role).toBe('member');
      expect((await repo.findById(admin.id))?.role).toBe('admin');
    });

    it('rol verilmeden yazılan kayıt en az yetkili rolü (member) alır', async () => {
      const row = await db.user.create({
        data: { email: 'rolsuz@hesap-testi.example', passwordHash: 'ozet' },
        select: { role: true },
      });
      expect(row.role).toBe('member');
    });

    it('aynı e-posta ikinci kez açılmaz: DuplicateUserError', async () => {
      const input = {
        email: 'ikiz@hesap-testi.example',
        passwordHash: 'ozet',
        role: 'member',
      } as const;
      await repo.create(input);
      await expect(repo.create(input)).rejects.toBeInstanceOf(DuplicateUserError);
    });
  });
}
