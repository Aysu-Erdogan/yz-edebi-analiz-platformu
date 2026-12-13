import { describe, expect, it } from 'vitest';
import { pingDb, type Db } from '../src/lib/prisma.js';

const fakeDb = (queryRaw: () => Promise<unknown>) => ({ $queryRaw: queryRaw }) as unknown as Db;

describe('pingDb', () => {
  it('veritabanı yanıt verirse hata vermez', async () => {
    await expect(pingDb(fakeDb(async () => [{ 1: 1 }]))).resolves.toBeUndefined();
  });

  it('veritabanı yanıt vermezse süre dolunca hata verir', async () => {
    const started = Date.now();
    await expect(
      pingDb(
        fakeDb(() => new Promise(() => {})),
        50,
      ),
    ).rejects.toThrow('50 ms içinde yanıt vermedi');
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('veritabanı hata verirse o hatayı aynen iletir', async () => {
    const db = fakeDb(async () => {
      throw new Error('bağlantı koptu');
    });
    await expect(pingDb(db)).rejects.toThrow('bağlantı koptu');
  });
});
