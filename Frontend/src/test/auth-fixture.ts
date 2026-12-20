import { vi } from 'vitest';
import type { AuthUser } from '../lib/auth';
import { envelope } from './analytics-fixture';
import { ADMIN_USER, MEMBER_USER, PASSWORD } from './accounts';
import { jobOptions } from './job-fixture';

export { ADMIN_USER, MEMBER_USER, PASSWORD };

export const unauthorized = (message = 'Kimlik doğrulaması gerekli'): Response =>
  new Response(JSON.stringify({ success: false, error: { code: 'UNAUTHORIZED', message } }), {
    status: 401,
    headers: { 'Content-Type': 'application/json' },
  });

export const HEALTH = { status: 'ok', version: '1', uptimeSeconds: 1, checks: { database: 'up' } };

/**
 * Sahte oturum uçları (`/auth/me`, `/auth/login`, `/auth/logout`): giriş ve çıkış oturumu gerçekten değiştirir.
 * Başka adresler `rest` ile yanıtlanır; `rest` bir şey vermezse sağlık yanıtı döner.
 */
export function stubAuth(
  options: {
    signedIn?: AuthUser | null;
    rest?: (url: string, init?: RequestInit) => Response | undefined;
  } = {},
) {
  let session = options.signedIn ?? null;
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    if (url.endsWith('/auth/me'))
      return Promise.resolve(session ? envelope(session) : unauthorized());
    if (url.endsWith('/auth/login')) {
      const body = JSON.parse(String(init?.body)) as { email: string; password: string };
      const account = [ADMIN_USER, MEMBER_USER].find((u) => u.email === body.email);
      if (!account || body.password !== PASSWORD)
        return Promise.resolve(unauthorized('E-posta ya da parola hatalı'));
      session = account;
      return Promise.resolve(envelope(account));
    }
    if (url.endsWith('/auth/logout')) {
      session = null;
      return Promise.resolve(envelope({}));
    }
    const reply = options.rest?.(url, init);
    if (reply) return Promise.resolve(reply);
    // Yönetim sayfası toplu iş kartını da okur (dilim 4B-2); testin konusu değilse boş liste yeter.
    if (url.endsWith('/admin/jobs')) return Promise.resolve(envelope([]));
    if (url.endsWith('/admin/jobs/options')) return Promise.resolve(envelope(jobOptions));
    return Promise.resolve(envelope(HEALTH));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
