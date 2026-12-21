import { pathToFileURL } from 'node:url';
import { EnvError, loadEnv } from '../config/env.js';
import { createDb } from '../lib/prisma.js';
import { runSeeds } from './run-seed.js';

/**
 * `npm run db:seed` (tohum), `npm run demo:yukle` (tohum + demo verisi). Docker'da derlenmiş hâliyle
 * (`node dist/seed/cli.js`) sunucudan önce çalışır; demo, `--demo` bayrağı ya da `DEMO_VERI=1` ile açılır.
 */
async function main(): Promise<void> {
  const { DATABASE_URL } = loadEnv();
  if (!DATABASE_URL) throw new EnvError(['DATABASE_URL: zorunlu']);
  const demo = process.argv.includes('--demo') || process.env.DEMO_VERI === '1';

  const db = createDb(DATABASE_URL);
  try {
    await runSeeds(db, { demo }, (line) => process.stdout.write(`${line}\n`));
  } finally {
    await db.$disconnect();
  }
}

// Yalnızca doğrudan çalıştırılınca; test dosyaları içe aktarırken çalışmaz.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
