import type { Page } from '@playwright/test';
import { comparisonWithThreeCriteria, expect, setSession, test } from './fake-api';
import { compareThreeTexts, RESULT_SECTION } from './flows';
import { PAGES } from './pages';

test.use({ viewport: { width: 390, height: 844 } });

/** Sayfa genişliğini aşan piksel sayısı (0 ya da eksi: taşma yok). */
const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test.describe('T35: mobil düzen (390 px)', () => {
  for (const { name, path, session, ready } of PAGES) {
    test(`${name}: yatay taşmaz`, async ({ page, api }) => {
      setSession(api, session);
      await page.goto(path);
      await expect(ready(page)).toBeVisible();

      expect(await overflow(page)).toBeLessThanOrEqual(0);
    });
  }

  test('Karşılaştır sonuç ekranı: yatay taşmaz', async ({ page, api }) => {
    api.set('POST /comparisons', { data: comparisonWithThreeCriteria() });
    await compareThreeTexts(page);
    await expect(page.locator(RESULT_SECTION)).toBeVisible();
    await expect(page.locator('canvas[role="img"]')).toBeVisible();

    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });

  test('telefon menüsü açılır, sayfa değiştirir, Esc ile kapanır', async ({ page }) => {
    await page.goto('/');
    const menu = page.getByRole('navigation', { name: 'Mobil menü' });

    await page.getByRole('button', { name: 'Menüyü aç' }).click();
    await expect(menu).toBeVisible();
    await menu.getByRole('link', { name: 'Üretim ve Kütüphane' }).click();
    await expect(page).toHaveURL(/\/uretim$/);
    await expect(menu).toHaveCount(0);

    await page.getByRole('button', { name: 'Menüyü aç' }).click();
    await expect(menu).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Menüyü aç' })).toBeVisible();
  });
});
