import { condition, report } from '../src/test/analytics-fixture';
import { expect, test } from './fake-api';

test.describe('Sonuçlar ve Analiz', () => {
  test('T31: backend kapalıyken hata ve Tekrar dene görünür, yanıt gelince veri açılır', async ({
    page,
    api,
  }) => {
    api.failAll();
    await page.goto('/analiz');

    // Ağ hatasında istek 2 kez daha denenir; hata birkaç saniye sonra çıkar.
    const error = page.locator('[role="alert"]', { hasText: 'Sonuçlar alınamadı' });
    await expect(error).toContainText('Sunucuya ulaşılamıyor');
    // Alt bilgideki sunucu durumu da aynı şeyi söyler.
    await expect(
      page.getByRole('status').filter({ hasText: 'Sunucuya ulaşılamıyor' }),
    ).toBeVisible();

    api.restore();
    await error.getByRole('button', { name: 'Tekrar dene' }).click();

    await expect(error).toHaveCount(0);
    await expect(page.locator('#tablo-baslik')).toBeVisible();
  });

  test('T33: taslak rubrikte Analiz uyarı gösterir', async ({ page }) => {
    await page.goto('/analiz');

    await expect(page.locator('#tablo-baslik')).toBeVisible();
    await expect(page.getByRole('main').getByText('Taslak rubrik (0.1-taslak)')).toBeVisible();
  });

  test('T33: taslak olmayan rubrikte Analiz uyarı göstermez', async ({ page, api }) => {
    api.set('GET /analytics/stats', {
      data: { ...report, kosullar: [{ ...condition, rubrikSurumu: '1.0' }] },
    });
    await page.goto('/analiz');

    await expect(page.locator('#tablo-baslik')).toBeVisible();
    // Üst çubukta genel bir "Taslak rubrik" rozeti her zaman durur; yalnızca sayfa içeriğine bakılır.
    await expect(page.getByRole('main').getByText(/Taslak rubrik/)).toHaveCount(0);
  });
});
