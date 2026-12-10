import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from '../generated/prisma/client.js';

export type Db = PrismaClient;

/** MySQL bağlantısı (Prisma 7 sürücü adaptörü ile). Tek örnek uygulama başında oluşturulur. */
export function createDb(databaseUrl: string): Db {
  const adapter = new PrismaMariaDb(databaseUrl);
  return new PrismaClient({ adapter });
}

/**
 * Sağlık kontrolü için basit sorgu. Veritabanı bağlantıyı açık tutup yanıt vermezse sürücü sonsuza dek
 * bekler; süre sınırı, /health'in Docker'ın 5 sn'lik sağlık kontrolünden önce 503 dönmesini sağlar.
 */
export async function pingDb(db: Db, timeoutMs = 2000): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`veritabanı ${timeoutMs} ms içinde yanıt vermedi`)),
      timeoutMs,
    );
  });
  try {
    await Promise.race([db.$queryRaw`SELECT 1`, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
