import type { Page } from '@playwright/test';
import { expect, test } from './fake-api';

// Tüm `.btn` düğmeleri ve bağlantıları ortak stili kullanır: üzerine gelince hafifçe yükselir, basılınca küçülür.
// Ana sayfadaki "Karşılaştırmaya başla" bağlantısı girişsiz de görünür, `.btn btn-primary`dir.
const start = (page: Page) => page.getByRole('link', { name: /Karşılaştırmaya başla/ }).first();

test.describe('düğme animasyonları', () => {
  test('geçiş süresi vardır, üzerine gelince yükselir, basılınca küçülür, bırakınca geri döner', async ({
    page,
  }) => {
    // Playwright yapılandırması testleri "hareketi azalt" ile çalıştırır; burada animasyon yolu istenir.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/');
    const button = start(page);
    await expect(button).toBeVisible();

    // Dinlenme: kıpırdamaz; ama değişimler ani değil, geçişlidir.
    await expect(button).toHaveCSS('translate', 'none');
    const duration = await button.evaluate((el) => getComputedStyle(el).transitionDuration);
    expect(parseFloat(duration)).toBeGreaterThan(0);

    await button.hover();
    await expect(button).toHaveCSS('translate', '0px -2px');

    await page.mouse.down();
    await expect(button).toHaveCSS('scale', '0.97');
    // Bağlantının dışında bırakılır: tıklama olup sayfa değişmesin.
    await page.mouse.move(0, 0);
    await page.mouse.up();
    await expect(button).toHaveCSS('translate', 'none');
    await expect(button).toHaveCSS('scale', 'none');
  });

  test('devre dışı (aria-disabled) düğme kıpırdamaz', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/');
    const button = start(page);
    await button.evaluate((el) => el.setAttribute('aria-disabled', 'true'));
    await button.hover();
    await page.mouse.down();
    await expect(button).toHaveCSS('translate', 'none');
    await expect(button).toHaveCSS('scale', 'none');
    await page.mouse.move(0, 0);
    await page.mouse.up();
  });

  test('"hareketi azalt" seçiliyse düğme hiç oynamaz', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const button = start(page);
    await button.hover();
    await page.mouse.down();
    await expect(button).toHaveCSS('translate', 'none');
    await expect(button).toHaveCSS('scale', 'none');
    await page.mouse.move(0, 0);
    await page.mouse.up();
  });
});
