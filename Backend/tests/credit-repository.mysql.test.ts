import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createDb } from '../src/lib/prisma.js';
import { PrismaCreditRepository } from '../src/repositories/prisma-credit.repository.js';
import { PrismaUserRepository } from '../src/repositories/prisma-user.repository.js';
import { assertSafeTestDatabase, testDatabaseUrl } from './support/test-db.js';

const url = testDatabaseUrl();

if (url) {
  assertSafeTestDatabase(url);
  const db = createDb(url);
  // Yalnızca bu testin kendi hesapları ve onların kredi satırları silinir; başka veriye dokunulmaz.
  const cleanUp = async () => {
    await db.creditEntry.deleteMany({
      where: { user: { email: { endsWith: '@kredi-testi.example' } } },
    });
    await db.user.deleteMany({ where: { email: { endsWith: '@kredi-testi.example' } } });
  };
  afterAll(async () => {
    await cleanUp();
    await db.$disconnect();
  });

  describe('MySQL: kredi defteri', () => {
    const credit = new PrismaCreditRepository(db);
    const users = new PrismaUserRepository(db);
    beforeEach(cleanUp);

    const newUser = (name: string) =>
      users.create({ email: `${name}@kredi-testi.example`, passwordHash: 'ozet', role: 'member' });
    const grant = (userId: number, amountMicro: number) =>
      credit.post({ userId, kind: 'grant', amountMicro, reason: 'test' }, false);
    const reserve = (userId: number, amountMicro: number) =>
      credit.post({ userId, kind: 'reserve', amountMicro: -amountMicro, reason: 'test' }, true);

    it('bakiye satırların toplamıdır; satırı olmayan kullanıcının bakiyesi 0', async () => {
      const user = await newUser('toplam');
      expect(await credit.balance(user.id)).toBe(0);
      await grant(user.id, 5_000_000);
      await credit.post(
        { userId: user.id, kind: 'revoke', amountMicro: -1_250_000, reason: 'x' },
        true,
      );
      expect(await credit.balance(user.id)).toBe(3_750_000);
    });

    it('korumalı satır bakiyeyi sıfırın altına indirecekse eklenmez, bakiye ve satırlar değişmez', async () => {
      const user = await newUser('koruma');
      await grant(user.id, 1_000);
      const res = await reserve(user.id, 2_000);
      expect(res).toEqual({ ok: false, balanceMicro: 1_000 });
      expect(await credit.balance(user.id)).toBe(1_000);
      expect(await db.creditEntry.count({ where: { userId: user.id } })).toBe(1);
    });

    it('korumasız satır (iade, tahmin aşımı) bakiyeyi eksiye indirebilir', async () => {
      const user = await newUser('eksi');
      await grant(user.id, 1_000);
      const res = await credit.post(
        { userId: user.id, kind: 'reserve', amountMicro: -3_000, reason: 'aşım' },
        false,
      );
      expect(res).toEqual({ ok: true, balanceMicro: -2_000 });
    });

    it('aynı anda gelen iki rezervden yalnızca biri geçer: çift harcama olmaz', async () => {
      const user = await newUser('cift');
      await grant(user.id, 1_000_000);
      const results = await Promise.all([reserve(user.id, 600_000), reserve(user.id, 600_000)]);
      expect(results.filter((r) => r.ok)).toHaveLength(1);
      expect(await credit.balance(user.id)).toBe(400_000);
    });

    it('10 eşzamanlı 300 000 rezervden tam 3 tanesi geçer, bakiye 100 000 kalır', async () => {
      const user = await newUser('on');
      await grant(user.id, 1_000_000);
      const results = await Promise.all(
        Array.from({ length: 10 }, () => reserve(user.id, 300_000)),
      );
      expect(results.filter((r) => r.ok)).toHaveLength(3);
      expect(await credit.balance(user.id)).toBe(100_000);
    });

    it('balances her kullanıcının toplamını verir', async () => {
      const a = await newUser('a');
      const b = await newUser('b');
      await grant(a.id, 2_000_000);
      await grant(b.id, 500_000);
      await reserve(b.id, 100_000);
      const all = await credit.balances();
      expect(all.get(a.id)).toBe(2_000_000);
      expect(all.get(b.id)).toBe(400_000);
    });

    it('olmayan kullanıcıya satır yazılmaz (yabancı anahtar)', async () => {
      await expect(grant(2_000_000_000, 1)).rejects.toThrow();
    });
  });
}
