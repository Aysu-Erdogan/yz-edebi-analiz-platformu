import { expect, test as base } from '@playwright/test';
import { ADMIN_USER, MEMBER_USER } from '../src/test/accounts';
import { report } from '../src/test/analytics-fixture';
import { threeItems } from '../src/test/compare-fixture';
import { jobOptions } from '../src/test/job-fixture';
import { texts } from '../src/test/library-fixture';
import type { ComparisonResult } from '../src/features/compare/data';
import { rubrics } from '../src/test/rubric-fixture';
import { usageSummary } from '../src/test/usage-fixture';

export { expect };

/**
 * `threeItems` iki kriterlidir; kriter profili (radar) en az üç kriter ister. Bu yardımcı üçüncü kriteri
 * (Özgünlük) rubriğe ve her başarılı metne ekler. `version` verilirse rubrik sürümü o olur.
 */
export function comparisonWithThreeCriteria(version = threeItems.rubric.version): ComparisonResult {
  return {
    ...threeItems,
    rubric: {
      ...threeItems.rubric,
      version,
      criteria: [...threeItems.rubric.criteria, { key: 'ozgun', label: 'Özgünlük', weight: 0.3 }],
    },
    items: threeItems.items.map((item) =>
      item.status === 'succeeded'
        ? {
            ...item,
            scores: [
              ...item.scores,
              {
                key: 'ozgun',
                score: 4,
                normalized: 75,
                comment: `${item.label ?? item.textId} özgünlük gerekçesi`,
              },
            ],
          }
        : item,
    ),
  };
}

export type Reply =
  | { data: unknown; status?: number }
  | { error: { code: string; message: string }; status: number }
  | 'abort';

export interface FakeApi {
  /** Görülen her API isteği: "GET /analytics/stats" (önek ve sorgu yok), sırayla. */
  readonly requests: string[];
  /** Hiçbir yanıta eşleşmeyen istekler; test sonunda boş olmak zorunda. */
  readonly unmatched: string[];
  /** Bir uç için yanıtı değiştirir. Anahtar: "GET /analytics/stats". */
  set(key: string, reply: Reply): void;
  /** Tüm uçlar bağlantı hatasıyla düşer (backend kapalı). */
  failAll(): void;
  /** failAll'dan önceki yanıtlara döner. */
  restore(): void;
}

export const UNAUTHORIZED: Reply = {
  error: { code: 'UNAUTHORIZED', message: 'Kimlik doğrulaması gerekli' },
  status: 401,
};

/** Sayfa açılmadan önce oturumu ayarlar. Varsayılan: giriş yapmış kullanıcı (Karşılaştır formu açık). */
export function setSession(api: FakeApi, session: 'guest' | 'member' | 'admin' = 'member') {
  const user = session === 'admin' ? ADMIN_USER : MEMBER_USER;
  api.set('GET /auth/me', session === 'guest' ? UNAUTHORIZED : { data: user });
}

// Gerçek veri değil: ekranın okuduğu biçimi sınayan vitest örnekleri (src/test) yeniden kullanılır.
const defaults = (): Record<string, Reply> => ({
  'GET /auth/me': { data: MEMBER_USER },
  'GET /admin/usage': { data: usageSummary },
  // usageSummary'deki "sessiz@example.com" hesabı (id 3) için kredi verme yanıtı.
  'POST /admin/users/3/credit': { data: { balanceUsd: 5 } },
  // Site ayarları (F4B dilim 3): varsayılan = hiç ayar yok. Yazma ve sıfırlama yanıtı da boş ayar döner.
  'GET /settings': { data: { settings: {} } },
  'PUT /admin/settings': { data: { settings: {} } },
  'DELETE /admin/settings': { data: { settings: {} } },
  'GET /health': {
    data: { status: 'ok', version: 'test', uptimeSeconds: 1, checks: { database: 'up' } },
  },
  'GET /rubrics': { data: rubrics },
  // Rubrik çöp kutusu (ADR 0016): varsayılan boş.
  'GET /admin/rubrics/trash': { data: [] },
  // Toplu üretim kartı (ADR 0017): seçenekler hazır, hiç iş yok.
  'GET /admin/jobs/options': { data: jobOptions },
  'GET /admin/jobs': { data: [] },
  'GET /analytics/stats': { data: report },
  'GET /texts': { data: texts },
  'POST /comparisons': { data: threeItems },
});

/**
 * Her testte `/api/v1/**` isteklerini sahte yanıtlar. Karşılığı olmayan istek kaydedilir ve gerçek ağa
 * çıkmaz (bağlantı hatası alır); test sonunda böyle bir istek varsa test kırılır.
 * `auto: true`: test `api`'yi istemese de kurulur; yoksa istekler preview sunucusunun /api vekiline düşerdi.
 */
export const test = base.extend<{ api: FakeApi }>({
  api: [
    async ({ page }, use) => {
      const replies = defaults();
      const requests: string[] = [];
      const unmatched: string[] = [];
      let down = false;

      await page.route(/\/api\/v1\//, async (route) => {
        const request = route.request();
        const path = new URL(request.url()).pathname.replace(/^\/api\/v1/, '');
        const key = `${request.method()} ${path}`;
        requests.push(key);

        const reply = replies[key];
        if (!reply) {
          unmatched.push(key);
          await route.abort('failed');
          return;
        }
        if (down || reply === 'abort') {
          await route.abort('failed');
          return;
        }
        const body =
          'error' in reply
            ? { success: false, error: { ...reply.error, requestId: 'test-request' } }
            : { success: true, data: reply.data };
        await route.fulfill({
          status: reply.status ?? 200,
          contentType: 'application/json',
          body: JSON.stringify(body),
        });
      });

      await use({
        requests,
        unmatched,
        set: (key, reply) => {
          replies[key] = reply;
        },
        failAll: () => {
          down = true;
        },
        restore: () => {
          down = false;
        },
      });

      expect(unmatched, "Sahte API'de karşılığı olmayan istekler var").toEqual([]);
    },
    { auto: true },
  ],
});
