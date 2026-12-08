import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

// OWASP'ın scrypt önerilerinden biri: N=2^15, r=8, p=3 (yaklaşık 32 MiB bellek). Değerler kayda yazılır,
// sonradan artırılırsa eski kayıtlar kendi değerleriyle doğrulanmaya devam eder.
const N = 2 ** 15;
const R = 8;
const P = 3;
const KEY_LENGTH = 64;
const MAX_MEMORY = 64 * 1024 * 1024;

function derive(password: string, salt: Buffer, n: number, r: number, p: number, length: number) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(
      password.normalize('NFKC'),
      salt,
      length,
      { N: n, r, p, maxmem: MAX_MEMORY },
      (error, key) => (error ? reject(error) : resolve(key)),
    );
  });
}

/** `scrypt$N$r$p$tuz$özet` biçiminde saklanacak parola özetini üretir. */
export async function hashPassword(plain: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(plain, salt, N, R, P, KEY_LENGTH);
  return ['scrypt', N, R, P, salt.toString('base64'), key.toString('base64')].join('$');
}

/** Parolayı kayıtla karşılaştırır. Bozuk ya da tanınmayan kayıt hata değil, `false` verir. */
export async function verifyPassword(plain: string, stored: string): Promise<boolean> {
  const [label, n, r, p, salt, hash] = stored.split('$');
  if (label !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64');
  try {
    const actual = await derive(
      plain,
      Buffer.from(salt, 'base64'),
      Number(n),
      Number(r),
      Number(p),
      expected.length,
    );
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}
