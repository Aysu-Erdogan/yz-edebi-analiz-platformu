import { expectNoA11yViolations } from './a11y';
import { comparisonWithThreeCriteria, expect, setSession, test } from './fake-api';
import { compareThreeTexts, RESULT_SECTION } from './flows';
import { PAGES } from './pages';

// axe-core, sayfaya satır içi script olarak eklenir (a11y.ts); sıkı CSP bunu engellerdi. CSP ayrıca
// csp.spec.ts'te sınanır, erişilebilirlik sonucu CSP'ye bağlı olmadığı için burada devre dışıdır.
test.use({ bypassCSP: true });

test.describe('T34: erişilebilirlik ve klavye', () => {
  for (const { name, path, session, ready } of PAGES) {
    test(`${name}: axe ihlali yok`, async ({ page, api }) => {
      setSession(api, session);
      await page.goto(path);
      await expect(ready(page)).toBeVisible();

      await expectNoA11yViolations(page);
    });
  }

  test('Karşılaştır sonuç ekranı: axe ihlali yok', async ({ page, api }) => {
    api.set('POST /comparisons', { data: comparisonWithThreeCriteria() });
    await compareThreeTexts(page);
    await expect(page.locator(RESULT_SECTION)).toBeVisible();
    await expect(page.locator('canvas[role="img"]')).toBeVisible();

    await expectNoA11yViolations(page);
  });

  test('klavyeyle menüde gezilir', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();

    // İlk Tab "İçeriğe geç" bağlantısına gelir.
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'İçeriğe geç' })).toBeFocused();

    // Sonraki Tab'lar logo ve menü bağlantılarından geçip "Karşılaştır"a ulaşır.
    const target = page
      .getByRole('navigation', { name: 'Ana menü' })
      .getByRole('link', { name: 'Karşılaştır' });
    for (let i = 0; i < 10; i++) {
      if (await target.evaluate((el) => el === document.activeElement)) break;
      await page.keyboard.press('Tab');
    }
    await expect(target).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/karsilastir$/);
  });
});
