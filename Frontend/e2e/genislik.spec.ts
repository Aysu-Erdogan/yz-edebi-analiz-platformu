import type { Page } from '@playwright/test';
import { expect, setSession, test } from './fake-api';

/** Üst çubuk taşıyor mu ya da menü yazıları iki satıra sarılıyor mu (sarılan yazı kutusunun yüksekliğini aşar). */
const headerProblems = (page: Page) =>
  page.evaluate(() => {
    const bar = document.querySelector('header > div') as HTMLElement;
    const links = [...document.querySelectorAll<HTMLElement>('nav[aria-label="Ana menü"] a')];
    return {
      overflow: bar.scrollWidth - bar.clientWidth,
      wrapped: links.filter((a) => a.scrollHeight > a.clientHeight).map((a) => a.textContent),
    };
  });

// 1024 px masaüstü menüsünün en dar hali; 1280 px Yönetim bağlantısının menüye girdiği ilk genişlik.
for (const width of [1024, 1280]) {
  test.describe(`${width} px: üst çubuk taşmaz, menü yazıları tek satırda kalır`, () => {
    test.use({ viewport: { width, height: 768 } });

    for (const session of ['guest', 'member', 'admin'] as const) {
      test(session, async ({ page, api }) => {
        setSession(api, session);
        await page.goto('/');
        // Giriş ya da Çıkış düğmesi oturum kontrolü bitince gelir.
        await expect(
          page
            .getByRole('link', { name: 'Giriş', exact: true })
            .or(page.getByRole('button', { name: 'Çıkış' })),
        ).toBeVisible();

        expect(await headerProblems(page)).toEqual({ overflow: expect.any(Number), wrapped: [] });
        expect((await headerProblems(page)).overflow).toBeLessThanOrEqual(0);
      });
    }
  });
}
