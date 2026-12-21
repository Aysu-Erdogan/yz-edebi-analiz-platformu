import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EnvError, loadEnv } from '../src/config/env.js';
import { createDb } from '../src/lib/prisma.js';
import { exportDemo } from '../src/seed/demo-data.js';

/**
 * `npm run demo:al [-- dosya]`: veritabanındaki modelden üretilmiş metinleri ve başarılı hakem puanlarını demo
 * dosyasına yazar (yalnızca okur, ücretsiz). Varsayılan hedef, Docker'ın yüklediği `prisma/seed-data/demo/demo-veri.json`.
 * Dosyayı biz yazarız (kodlama ve satır sonu bizde): kabuk yönlendirmesi PowerShell 5.1'de BOM ekler.
 */
const DEFAULT_TARGET = fileURLToPath(
  new URL('../prisma/seed-data/demo/demo-veri.json', import.meta.url),
);

async function main(): Promise<void> {
  const { DATABASE_URL } = loadEnv();
  if (!DATABASE_URL) throw new EnvError(['DATABASE_URL: zorunlu']);
  const target = process.argv[2] ?? DEFAULT_TARGET;

  const db = createDb(DATABASE_URL);
  try {
    const demo = await exportDemo(db);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, `${JSON.stringify(demo, null, 2)}\n`, 'utf8');
    const evaluations = demo.texts.reduce((sum, t) => sum + t.evaluations.length, 0);
    console.log(`Demo verisi yazıldı: ${target}`);
    console.log(`  ${demo.texts.length} metin, ${evaluations} değerlendirme.`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
