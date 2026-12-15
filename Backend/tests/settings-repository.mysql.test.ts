import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createDb } from '../src/lib/prisma.js';
import { PrismaSettingsRepository } from '../src/repositories/prisma-settings.repository.js';
import { assertSafeTestDatabase, testDatabaseUrl } from './support/test-db.js';

const url = testDatabaseUrl();

if (url) {
  assertSafeTestDatabase(url);
  const db = createDb(url);
  // Ayar tablosu yalnızca bu uygulamanın 6 anahtarını tutar; testler onu tamamen boşaltır.
  const cleanUp = () => db.siteSetting.deleteMany({});
  afterAll(async () => {
    await cleanUp();
    await db.$disconnect();
  });

  describe('MySQL: site ayarları', () => {
    const repo = new PrismaSettingsRepository(db);
    beforeEach(async () => {
      await cleanUp();
    });

    it('boş tabloda boş nesne verir', async () => {
      expect(await repo.all()).toEqual({});
    });

    it('yazar, aynı anahtarı günceller (tek satır kalır) ve türkçe karakterleri korur', async () => {
      await repo.apply({ baslik: 'Üç kalem,', dugmeRengi: '#b4561a' }, []);
      await repo.apply({ baslik: 'Dört kalem, şöyle ğüşıöç' }, []);
      expect(await repo.all()).toEqual({
        baslik: 'Dört kalem, şöyle ğüşıöç',
        dugmeRengi: '#b4561a',
      });
      expect(await db.siteSetting.count()).toBe(2);
    });

    it('yazma ve silme tek işlemde yapılır', async () => {
      await repo.apply({ baslik: 'A', aciklama: 'B' }, []);
      await repo.apply({ ustYazi: 'C' }, ['baslik', 'vurguRengi']);
      expect(await repo.all()).toEqual({ aciklama: 'B', ustYazi: 'C' });
    });

    it('sıfırlama her şeyi siler', async () => {
      await repo.apply({ baslik: 'A', dugmeRengi: '#b4561a' }, []);
      await repo.clear();
      expect(await repo.all()).toEqual({});
    });

    it('tabloda tanımsız bir anahtar bulunsa bile okuma onu vermez', async () => {
      await db.siteSetting.create({ data: { key: 'gizli', value: 'x' } });
      await repo.apply({ baslik: 'A' }, []);
      expect(await repo.all()).toEqual({ baslik: 'A' });
    });
  });
}
