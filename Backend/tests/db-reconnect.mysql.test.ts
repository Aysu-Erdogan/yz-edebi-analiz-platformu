import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, pingDb, type Db } from '../src/lib/prisma.js';
import { createTcpProxy } from './support/tcp-proxy.js';
import { assertSafeTestDatabase, testDatabaseUrl } from './support/test-db.js';

const url = testDatabaseUrl();

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Başarılı olana kadar kaç deneme başarısız oldu? (0 = ilk denemede çalıştı.) */
async function failuresUntilUp(db: Db, maxAttempts: number): Promise<number> {
  for (let failures = 0; failures < maxAttempts; failures += 1) {
    try {
      await pingDb(db);
      return failures;
    } catch {
      await sleep(100);
    }
  }
  throw new Error(`${maxAttempts} denemede de veritabanına ulaşılamadı`);
}

if (url) {
  assertSafeTestDatabase(url);

  describe('MySQL: veritabanı bağlantısı koparsa ve geri gelirse', () => {
    const target = new URL(url);
    const proxy = createTcpProxy({ host: target.hostname, port: Number(target.port || 3306) });
    let db: Db;

    beforeAll(async () => {
      await proxy.start();
      const viaProxy = new URL(url);
      viaProxy.hostname = '127.0.0.1';
      viaProxy.port = String(proxy.port);
      db = createDb(viaProxy.toString());
      // Havuzun tüm bağlantılarını aç: kopuşta hepsi birden ölü olsun.
      await Promise.all(Array.from({ length: 10 }, () => pingDb(db)));
    });

    afterAll(async () => {
      await proxy.stop();
      await db?.$disconnect().catch(() => {});
    });

    it('bağlantılar kesilince havuz kendini toparlar (en fazla bir başarısız deneme)', async () => {
      proxy.dropConnections();
      expect(await failuresUntilUp(db, 15)).toBeLessThanOrEqual(1);
    });

    it('bağlantılar bir süre önce kesildiyse ilk istek bile başarılı olur', async () => {
      proxy.dropConnections();
      await sleep(1000); // gerçek yeniden başlatmada da bağlantılar saniyelerce boşta ölü kalır
      expect(await failuresUntilUp(db, 15)).toBe(0);
    });

    it('veritabanına ulaşılamıyorsa sağlık sorgusu 3 saniyeden kısa sürede hata verir', async () => {
      await proxy.stop();
      const started = Date.now();
      await expect(pingDb(db)).rejects.toThrow();
      expect(Date.now() - started).toBeLessThan(3000);
    });

    it('veritabanı geri gelince aynı istemci kendiliğinden toparlanır', async () => {
      await proxy.start();
      const started = Date.now();
      await failuresUntilUp(db, 50);
      expect(Date.now() - started).toBeLessThan(10_000);
    });

    it('veritabanı bağlantıyı açık tutup yanıt vermezse sağlık sorgusu 3 saniyeden kısa sürede hata verir', async () => {
      await failuresUntilUp(db, 15);
      await Promise.all(Array.from({ length: 10 }, () => pingDb(db)));
      proxy.mute();
      const started = Date.now();
      await expect(pingDb(db)).rejects.toThrow();
      expect(Date.now() - started).toBeLessThan(3000);
    }, 8000);

    it('sessizlik bittikten sonra aynı istemci kendiliğinden toparlanır', async () => {
      await proxy.stop();
      await proxy.start();
      expect(await failuresUntilUp(db, 50)).toBeLessThanOrEqual(10);
    });
  });
} else if (process.env.CI) {
  describe('MySQL: veritabanı bağlantısı koparsa ve geri gelirse', () => {
    it('CI ortamında TEST_DATABASE_URL tanımlı olmalı', () => {
      throw new Error('TEST_DATABASE_URL tanımlı değil: MySQL testleri çalışamadı');
    });
  });
} else {
  describe.skip('MySQL: veritabanı bağlantısı koparsa ve geri gelirse (TEST_DATABASE_URL tanımlı değil, atlandı)', () => {
    it('yerelde çalıştırmak için kök .env dosyasına TEST_DATABASE_URL ekleyin (README)', () => {});
  });
}
