import type { Page } from '@playwright/test';
import { rubrics } from '../src/test/rubric-fixture';
import { expectNoA11yViolations } from './a11y';
import { expect, setSession, test } from './fake-api';

const panel = (page: Page) => page.getByRole('region', { name: 'Rubrik yükleme' });

const TRASHED_AT = '2026-12-20T10:00:00.000Z';
const PURGE_AT = '2027-03-20T10:00:00.000Z';
const trashed = (index: number) => ({
  ...rubrics[index]!,
  trashedAt: TRASHED_AT,
  purgeAt: PURGE_AT,
});

test.describe('rubrik çöp kutusu (ADR 0016)', () => {
  test('Çöpe at sayfa içinde onay ister (yerel pencere yok): vazgeçilirse istek gitmez, onaylanırsa DELETE gider', async ({
    page,
    api,
  }) => {
    setSession(api, 'admin');
    api.set('DELETE /admin/rubrics/2', { data: trashed(1) });
    const dialogs: string[] = [];
    page.on('dialog', (dialog) => {
      dialogs.push(dialog.message());
      void dialog.dismiss();
    });
    await page.goto('/yonetim');

    await panel(page).getByRole('button', { name: 'Çöpe at: Şiir 0.2' }).click();
    await expect(panel(page).getByRole('status')).toContainText('Şiir 0.2 çöp kutusuna taşınacak');
    await panel(page).getByRole('button', { name: 'Vazgeç' }).click();
    await expect(panel(page).getByRole('button', { name: 'Vazgeç' })).toHaveCount(0);
    expect(api.requests).not.toContain('DELETE /admin/rubrics/2');

    await panel(page).getByRole('button', { name: 'Çöpe at: Şiir 0.2' }).click();
    await panel(page).getByRole('button', { name: 'Evet, çöpe at: Şiir 0.2' }).click();
    await expect(panel(page).getByText(/Şiir 0\.2 çöp kutusuna taşındı/)).toBeVisible();
    expect(api.requests).toContain('DELETE /admin/rubrics/2');
    expect(dialogs).toEqual([]);
    // Etkin rubriğin satırında Çöpe at yoktur.
    await expect(panel(page).getByRole('button', { name: 'Çöpe at: Şiir 0.1-taslak' })).toHaveCount(
      0,
    );
  });

  test('çöp kutusundaki rubrik kalıcı silinme tarihiyle görünür; Geri al tek tıkla çalışır', async ({
    page,
    api,
  }) => {
    setSession(api, 'admin');
    api.set('GET /admin/rubrics/trash', { data: [trashed(2)] });
    api.set('POST /admin/rubrics/3/restore', { data: rubrics[2]! });
    await page.goto('/yonetim');

    const table = panel(page).getByRole('table', { name: 'Çöp kutusundaki rubrikler' });
    await expect(table.getByRole('row', { name: /Şiir 0\.0/ })).toContainText('20 Mart 2027');
    await table.getByRole('button', { name: 'Geri al: Şiir 0.0' }).click();
    await expect(panel(page).getByText(/Şiir 0\.0 çöp kutusundan geri alındı/)).toBeVisible();
    expect(api.requests).toContain('POST /admin/rubrics/3/restore');
  });

  test('Site ayarlarında çöp süresi 6 ay seçilir ve kaydedilir', async ({ page, api }) => {
    setSession(api, 'admin');
    api.set('PUT /admin/settings', { data: { settings: { copSuresiAy: '6' } } });
    await page.goto('/yonetim');

    const form = page.getByRole('form', { name: 'Site ayarları' });
    const select = form.getByLabel('Çöp kutusunda saklama süresi');
    await expect(select).toHaveValue('3');
    await select.selectOption('6');
    const sent = page.waitForRequest(
      (r) => r.method() === 'PUT' && r.url().endsWith('/admin/settings'),
    );
    await form.getByRole('button', { name: 'Kaydet' }).click();
    expect(((await sent).postDataJSON() as Record<string, unknown>).copSuresiAy).toBe('6');
    await expect(form.getByText('Ayarlar kaydedildi.')).toBeVisible();
    await expect(select).toHaveValue('6');
  });
});

// Axe betiği sıkı CSP altında sayfaya eklenemez (settings.spec.ts gibi): CSP burada atlanır.
test.describe('rubrik çöp kutusu: erişilebilirlik (gerçek tarayıcı)', () => {
  test.use({ bypassCSP: true });

  test('çöp kutusu tablosu, çöpe atma onayı ve süre seçimi erişilebilir', async ({ page, api }) => {
    setSession(api, 'admin');
    api.set('GET /admin/rubrics/trash', { data: [trashed(2)] });
    await page.goto('/yonetim');
    await expect(
      panel(page).getByRole('table', { name: 'Çöp kutusundaki rubrikler' }),
    ).toBeVisible();
    await expectNoA11yViolations(page);

    await panel(page).getByRole('button', { name: 'Çöpe at: Şiir 0.2' }).click();
    await expect(panel(page).getByRole('status')).toContainText('Onaylıyor musunuz?');
    await expectNoA11yViolations(page);
  });
});
