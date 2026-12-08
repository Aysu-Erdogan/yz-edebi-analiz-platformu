import { expect, test } from './fake-api';

const SUBMIT = { name: 'Karşılaştır', exact: true } as const;

test.describe('T30: Karşılaştır formu', () => {
  test('boş formda Karşılaştır doğrulama mesajı gösterir ve istek atmaz', async ({ page, api }) => {
    await page.goto('/karsilastir');
    await page.getByRole('button', SUBMIT).click();

    await expect(page.locator('#form-hata')).toContainText('En az iki metin girin');
    expect(api.requests).not.toContain('POST /comparisons');
  });

  test('tek metinle de istek atılmaz', async ({ page, api }) => {
    await page.goto('/karsilastir');
    await page.getByLabel('Metin A içeriği').fill('Yalnız bir metin.');
    await page.getByRole('button', SUBMIT).click();

    await expect(page.locator('#form-hata')).toContainText('En az iki metin girin');
    expect(api.requests).not.toContain('POST /comparisons');
  });

  test('iki metinle istek atılır ve mesaj kalkar', async ({ page, api }) => {
    await page.goto('/karsilastir');
    await page.getByLabel('Metin A içeriği').fill('Birinci metin.');
    await page.getByLabel('Metin B içeriği').fill('İkinci metin.');

    const sent = page.waitForRequest(
      (r) => r.method() === 'POST' && r.url().endsWith('/api/v1/comparisons'),
    );
    await page.getByRole('button', SUBMIT).click();
    const body = (await sent).postDataJSON() as { items: unknown[] };

    expect(body.items).toHaveLength(2);
    await expect.poll(() => api.requests).toContain('POST /comparisons');
    await expect(page.locator('#form-hata')).toHaveCount(0);
  });
});
