import { pathToFileURL } from 'node:url';
import { EnvError, loadEnv } from '../src/config/env.js';
import { createDb } from '../src/lib/prisma.js';
import { PrismaUserRepository } from '../src/repositories/prisma-user.repository.js';
import { runAdminCli } from '../src/services/admin-cli.js';

const CTRL_C = String.fromCharCode(3);
const DEL = String.fromCharCode(127);

/** Parolayı ekranda göstermeden okur (terminal gerekir; yönlendirilmiş girdide parola alınmaz). */
function readPassword(prompt: string): Promise<string> {
  const { stdin, stdout } = process;
  if (!stdin.isTTY) {
    return Promise.reject(
      new Error('Parola gizli girilmeli: bu komutu bir terminalde çalıştırın.'),
    );
  }
  return new Promise((resolve, reject) => {
    let value = '';
    const finish = () => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.off('data', onData);
      stdout.write('\n');
    };
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') {
          finish();
          return resolve(value);
        }
        if (ch === CTRL_C) {
          finish();
          return reject(new Error('İptal edildi.'));
        }
        value = ch === DEL || ch === '\b' ? value.slice(0, -1) : value + ch;
      }
    };
    stdout.write(prompt);
    stdin.setEncoding('utf8');
    stdin.setRawMode(true);
    stdin.resume();
    stdin.on('data', onData);
  });
}

/** `npm run admin -- olustur --eposta <e-posta>`: yönetici hesabı açar (parola gizli istemle sorulur). */
async function main(): Promise<void> {
  const env = loadEnv();
  if (!env.DATABASE_URL) throw new EnvError(['DATABASE_URL: zorunlu']);

  const db = createDb(env.DATABASE_URL);
  try {
    process.exitCode = await runAdminCli(
      process.argv.slice(2),
      { users: new PrismaUserRepository(db), readPassword },
      console.log,
    );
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
