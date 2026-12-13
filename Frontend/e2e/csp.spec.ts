import type { Page } from '@playwright/test';
import { comparisonWithThreeCriteria, expect, setSession, test } from './fake-api';
import { compareThreeTexts, RESULT_SECTION } from './flows';
import { PAGES } from './pages';

type CspWindow = Window & { __cspViolations: string[] };

/** Sayfa betikleri çalışmadan önce kurulur; tarayıcının bildirdiği her CSP ihlalini biriktirir. */
async function watchCspViolations(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as CspWindow;
    w.__cspViolations = [];
    document.addEventListener('securitypolicyviolation', (event) => {
      w.__cspViolations.push(`${event.violatedDirective}: ${event.blockedURI}`);
    });
  });
}

const cspViolations = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as CspWindow).__cspViolations);

test.describe('F4: İçerik Güvenliği Politikası (CSP)', () => {
  test('belge yanıtı sıkı CSP başlığını taşır', async ({ page }) => {
    const response = await page.goto('/');

    const policy = response?.headers()['content-security-policy'] ?? '';
    expect(policy).toContain("default-src 'self'");
    expect(policy).toContain("object-src 'none'");
    expect(policy).toContain("frame-ancestors 'self'");
    expect(policy, 'satır içi script ve stil açılmamalı').not.toContain('unsafe-inline');
  });

  // Aşağıdaki "ihlal yok" testlerinin kör olmadığını gösterir: gerçek bir ihlal yakalanmalı.
  test('izleme çalışıyor: satır içi script ihlal olarak görülür', async ({ page }) => {
    await watchCspViolations(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();

    await page.evaluate(() => {
      const script = document.createElement('script');
      script.textContent = 'window.__calisti = true';
      document.body.append(script);
    });

    const violations = await cspViolations(page);
    expect(violations).toHaveLength(1);
    expect(violations[0]).toContain('script-src');
    expect(await page.evaluate(() => '__calisti' in window)).toBe(false);
  });

  // Animasyon yolu (canvas, satır içi stil değerleri) yalnızca hareket kısıtı yokken çalışır; ikisi de sınanır.
  for (const motion of ['reduce', 'no-preference'] as const) {
    test.describe(`hareket tercihi: ${motion}`, () => {
      test.use({ reducedMotion: motion });

      for (const { name, path, session, ready } of PAGES) {
        test(`${name}: CSP ihlali yok`, async ({ page, api }) => {
          setSession(api, session);
          await watchCspViolations(page);
          await page.goto(path);
          await expect(ready(page)).toBeVisible();

          expect(await cspViolations(page)).toEqual([]);
        });
      }

      test('Karşılaştır sonuç ekranı (grafikler dahil): CSP ihlali yok', async ({ page, api }) => {
        await watchCspViolations(page);
        api.set('POST /comparisons', { data: comparisonWithThreeCriteria() });
        await compareThreeTexts(page);
        await expect(page.locator(RESULT_SECTION)).toBeVisible();
        await expect(page.locator('canvas[role="img"]')).toBeVisible();

        expect(await cspViolations(page)).toEqual([]);
      });
    });
  }
});
