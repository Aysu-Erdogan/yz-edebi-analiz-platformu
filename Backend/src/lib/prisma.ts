import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from '../generated/prisma/client.js';

export type Db = PrismaClient;

/**
 * MySQL 8 yeniden başlayınca parola önbelleğini kaybeder; TLS'siz bağlanan sürücü tam kimlik
 * doğrulamayı sunucunun açık anahtarını isteyerek yapar ve bu seçenek kapalıysa bağlantı hiç kurulamaz
 * (ER_CANNOT_RETRIEVE_RSA_KEY). Adreste açıkça verilmişse ona dokunmaz.
 * shortcut: açık anahtar doğrulanmıyor, yalnız iç ağdaki (Docker) veritabanı için uygun; internete açılırsa TLS'e geç.
 */
export function withPublicKeyRetrieval(databaseUrl: string): string {
  try {
    const url = new URL(databaseUrl);
    if (!url.searchParams.has('allowPublicKeyRetrieval')) {
      url.searchParams.set('allowPublicKeyRetrieval', 'true');
    }
    return url.toString();
  } catch {
    return databaseUrl; // adaptör geçersiz adresi kendi hata iletisiyle reddeder
  }
}

/** MySQL bağlantısı (Prisma 7 sürücü adaptörü ile). Tek örnek uygulama başında oluşturulur. */
export function createDb(databaseUrl: string): Db {
  const adapter = new PrismaMariaDb(withPublicKeyRetrieval(databaseUrl));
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
