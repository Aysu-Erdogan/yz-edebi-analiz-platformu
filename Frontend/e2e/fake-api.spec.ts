import { expect, test } from './fake-api';

test('eşleşmeyen API isteği kaydedilir', async ({ page, api }) => {
  await page.goto('/');
  await page.evaluate(() => fetch('/api/v1/yok').catch(() => null));

  expect(api.unmatched).toEqual(['GET /yok']);
  // Koruma çalıştığı için bu kayıt beklenen sonuçtur: test sonu denetimini geçsin.
  api.unmatched.length = 0;
});
