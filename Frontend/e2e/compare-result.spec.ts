import { comparisonWithThreeCriteria, expect, test } from './fake-api';
import { compareThreeTexts, RESULT_SECTION as RESULT } from './flows';

test.describe('Karşılaştır sonucu', () => {
  test('T29: üç metin puanlanır, sonuç ve kriter profili grafiği görünür', async ({
    page,
    api,
  }) => {
    api.set('POST /comparisons', { data: comparisonWithThreeCriteria() });
    const body = await compareThreeTexts(page);

    expect(body.items.map((i) => i.label)).toEqual(['Metin A', 'ChatGPT', 'Gemini']);

    const result = page.locator(RESULT);
    await expect(result).toBeVisible();
    for (const model of ['ChatGPT', 'Claude', 'Gemini']) {
      await expect(result).toContainText(model);
    }
    await expect(page.getByRole('heading', { name: 'Kriter profili' })).toBeVisible();

    // "canvas var" yetmez: grafik gerçekten çizilmiş olmalı (en az bir görünür piksel).
    const canvas = page.locator('canvas[role="img"]');
    await expect(canvas).toBeVisible();
    const drawn = () =>
      canvas.evaluate((el: HTMLCanvasElement) => {
        const ctx = el.getContext('2d');
        if (!ctx || el.width === 0 || el.height === 0) return false;
        const { data } = ctx.getImageData(0, 0, el.width, el.height);
        return data.some((value, i) => i % 4 === 3 && value > 0);
      });
    await expect.poll(drawn).toBe(true);
  });

  test('T33: taslak rubrikte sonuçta uyarı görünür', async ({ page, api }) => {
    api.set('POST /comparisons', { data: comparisonWithThreeCriteria() });
    await compareThreeTexts(page);

    await expect(page.locator(RESULT).getByText('Taslak rubrik (0.1-taslak)')).toBeVisible();
  });

  test('T33: taslak olmayan rubrikte uyarı görünmez', async ({ page, api }) => {
    api.set('POST /comparisons', { data: comparisonWithThreeCriteria('1.0') });
    await compareThreeTexts(page);

    const result = page.locator(RESULT);
    await expect(result).toBeVisible();
    // Üst çubukta genel bir "Taslak rubrik" rozeti her zaman durur; yalnızca sonuç bölümüne bakılır.
    await expect(result.getByText(/Taslak rubrik/)).toHaveCount(0);
  });
});
