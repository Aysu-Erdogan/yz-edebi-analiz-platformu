import { createHmac, timingSafeEqual } from 'node:crypto';

/** Çerezde taşınan oturum: kullanıcı kimliği ve bitiş anı (Unix saniyesi). */
export interface SessionPayload {
  uid: number;
  exp: number;
}

const hmac = (data: string, secret: string) => createHmac('sha256', secret).update(data).digest();

/** `yük.imza` biçiminde, HMAC-SHA256 imzalı belirteç üretir. */
export function signSession(payload: SessionPayload, secret: string): string {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${hmac(body, secret).toString('base64url')}`;
}

/** İmzası ve süresi geçerliyse yükü verir; bozuk, değiştirilmiş ya da süresi dolmuşsa `null`. */
export function verifySession(
  token: string,
  secret: string,
  nowSec = Math.floor(Date.now() / 1000),
): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, signature] = parts as [string, string];

  const expected = hmac(body, secret);
  const given = Buffer.from(signature, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Record<
      string,
      unknown
    > | null;
    const { uid, exp } = payload ?? {};
    if (typeof uid !== 'number' || !Number.isInteger(uid)) return null;
    if (typeof exp !== 'number' || !Number.isInteger(exp) || exp <= nowSec) return null;
    return { uid, exp };
  } catch {
    return null;
  }
}
