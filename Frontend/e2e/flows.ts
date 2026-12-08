import type { Page } from '@playwright/test';

/** Karşılaştır sonuç bölümü (ResultView). */
export const RESULT_SECTION = 'section[aria-labelledby="sonuc-baslik"]';

/** Üç metni doldurur, Karşılaştır'a basar ve sunucuya giden istek gövdesini döndürür. */
export async function compareThreeTexts(page: Page) {
  await page.goto('/karsilastir');
  await page.getByLabel('Metin A içeriği').fill('Birinci metin.');
  await page.getByLabel('Metin B içeriği').fill('İkinci metin.');
  await page.getByLabel('Metin C içeriği').fill('Üçüncü metin.');
  await page.locator('#etiket-B').selectOption('ChatGPT');
  await page.locator('#etiket-C').selectOption('Gemini');

  const sent = page.waitForRequest(
    (r) => r.method() === 'POST' && r.url().endsWith('/api/v1/comparisons'),
  );
  await page.getByRole('button', { name: 'Karşılaştır', exact: true }).click();
  return (await sent).postDataJSON() as { items: { label: string }[] };
}
