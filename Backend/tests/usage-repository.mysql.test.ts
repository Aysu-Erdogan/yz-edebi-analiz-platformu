import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createDb } from '../src/lib/prisma.js';
import { PrismaExportRepository } from '../src/repositories/prisma-export.repository.js';
import { PrismaUsageRepository } from '../src/repositories/prisma-usage.repository.js';
import { PrismaUserRepository } from '../src/repositories/prisma-user.repository.js';
import { assertSafeTestDatabase, testDatabaseUrl } from './support/test-db.js';

const url = testDatabaseUrl();

if (url) {
  assertSafeTestDatabase(url);
  const db = createDb(url);
  // Yalnızca bu testin kendi hesapları ve onların defter satırları silinir; başka veriye dokunulmaz.
  const cleanUp = async () => {
    await db.usageEvent.deleteMany({
      where: { user: { email: { endsWith: '@defter-testi.example' } } },
    });
    await db.user.deleteMany({ where: { email: { endsWith: '@defter-testi.example' } } });
  };
  afterAll(async () => {
    await cleanUp();
    await db.$disconnect();
  });

  describe('MySQL: kullanım defteri', () => {
    const usage = new PrismaUsageRepository(db);
    const users = new PrismaUserRepository(db);
    beforeEach(cleanUp);

    const newUser = (name: string) =>
      users.create({ email: `${name}@defter-testi.example`, passwordHash: 'ozet', role: 'member' });

    it('satır yazar ve geri okur: tür, model, token, maliyet ve zaman korunur', async () => {
      const user = await newUser('uye');
      await usage.add({
        userId: user.id,
        kind: 'compare',
        genre: 'siir',
        model: 'deepseek/deepseek-flash',
        inputTokens: 1900,
        outputTokens: 300,
        costUsd: 0.0049,
      });
      await usage.add({
        userId: user.id,
        kind: 'preview',
        genre: 'deneme',
        model: 'anthropic/Claude Sonnet 5.5',
        inputTokens: null,
        outputTokens: null,
        costUsd: null,
      });

      const rows = (await usage.findAll()).filter((r) => r.userId === user.id);
      expect(rows.map((r) => r.kind)).toEqual(['compare', 'preview']);
      expect(rows[0]).toMatchObject({
        genre: 'siir',
        model: 'deepseek/deepseek-flash',
        inputTokens: 1900,
        outputTokens: 300,
        costUsd: 0.0049,
      });
      expect(rows[0]!.createdAt).toBeInstanceOf(Date);
      expect(rows[1]).toMatchObject({ inputTokens: null, outputTokens: null, costUsd: null });
    });

    it('olmayan kullanıcıya satır yazılmaz (yabancı anahtar)', async () => {
      await expect(
        usage.add({
          userId: 2_000_000_000,
          kind: 'compare',
          genre: 'siir',
          model: 'x',
          inputTokens: null,
          outputTokens: null,
          costUsd: null,
        }),
      ).rejects.toThrow();
    });

    it('araştırma verisine karışmaz: defter satırı eklenince dışa aktarma çıktısı değişmez', async () => {
      const exportRepo = new PrismaExportRepository(db);
      const before = await exportRepo.listEvaluations();
      const user = await newUser('karisma');
      await usage.add({
        userId: user.id,
        kind: 'compare',
        genre: 'siir',
        model: 'deepseek/deepseek-flash',
        inputTokens: 10,
        outputTokens: 5,
        costUsd: 0.001,
      });
      expect(await exportRepo.listEvaluations()).toEqual(before);
    });
  });
}
