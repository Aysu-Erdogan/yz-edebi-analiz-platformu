import type { Page } from '@playwright/test';
import { rubrics } from '../src/test/rubric-fixture';
import { expectNoA11yViolations } from './a11y';
import { expect, setSession, test } from './fake-api';

const NEW_RUBRIC = {
  genre: 'deneme',
  version: '1.0',
  scale: { min: 1, max: 5 },
  criteria: [
    {
      key: 'dil',
      label: 'Dil',
      description: 'Dilin kullanımı',
      weight: 1,
      levels: [
        { score: 1, descriptor: 'zayıf' },
        { score: 5, descriptor: 'çok iyi' },
      ],
    },
  ],
};

const panel = (page: Page) => page.getByRole('region', { name: 'Rubrik yükleme' });

test.describe('F4B dilim 4A: rubrik yükleme', () => {
  test('yönetici rubrik JSON yapıştırır: gövde olduğu gibi gider, taslak olarak yüklenir', async ({
    page,
    api,
  }) => {
    setSession(api, 'admin');
    api.set('POST /admin/rubrics', {
      data: { ...NEW_RUBRIC, id: 10, status: 'draft' },
      status: 201,
    });
    await page.goto('/yonetim');
    const box = panel(page).getByLabel("Rubrik JSON'u");
    await box.fill(JSON.stringify(NEW_RUBRIC));
    const sent = page.waitForRequest(
      (r) => r.method() === 'POST' && r.url().endsWith('/admin/rubrics'),
    );
    await panel(page).getByRole('button', { name: 'Yükle' }).click();

    expect((await sent).postDataJSON()).toEqual(NEW_RUBRIC);
    await expect(panel(page).getByText(/Rubrik yüklendi: Deneme 1\.0/)).toBeVisible();
    await expect(box).toHaveValue('');
  });

  test('bozuk metinde istek gitmez; sunucu reddederse (409) iletisi gösterilir', async ({
    page,
    api,
  }) => {
    setSession(api, 'admin');
    api.set('POST /admin/rubrics', {
      error: { code: 'CONFLICT', message: 'Bu tür ve sürümde rubrik zaten var: deneme 1.0.' },
      status: 409,
    });
    await page.goto('/yonetim');
    const box = panel(page).getByLabel("Rubrik JSON'u");
    await box.fill('{bozuk');
    await panel(page).getByRole('button', { name: 'Yükle' }).click();
    await expect(panel(page).getByRole('alert')).toContainText('geçerli bir JSON değil');
    expect(api.requests).not.toContain('POST /admin/rubrics');

    await box.fill(JSON.stringify(NEW_RUBRIC));
    await panel(page).getByRole('button', { name: 'Yükle' }).click();
    await expect(panel(page).getByRole('alert')).toContainText('rubrik zaten var');
    await expect(box).not.toHaveValue(''); // girilen metin korunur
  });

  test('Etkinleştir sayfa içinde onay ister (yerel pencere yok): vazgeçilirse istek gitmez', async ({
    page,
    api,
  }) => {
    setSession(api, 'admin');
    api.set('POST /admin/rubrics/2/activate', { data: { ...rubrics[1]!, status: 'active' } });
    const dialogs: string[] = [];
    page.on('dialog', (dialog) => {
      dialogs.push(dialog.message());
      void dialog.dismiss();
    });
    await page.goto('/yonetim');

    await panel(page).getByRole('button', { name: 'Etkinleştir: Şiir 0.2' }).click();
    await expect(panel(page).getByRole('status')).toContainText(
      'Şiir 0.2 etkinleşecek; şu an etkin olan 0.1-taslak arşive gidecek',
    );
    await panel(page).getByRole('button', { name: 'Vazgeç' }).click();
    await expect(panel(page).getByRole('button', { name: 'Vazgeç' })).toHaveCount(0);
    expect(api.requests).not.toContain('POST /admin/rubrics/2/activate');

    await panel(page).getByRole('button', { name: 'Etkinleştir: Şiir 0.2' }).click();
    await panel(page).getByRole('button', { name: 'Evet, etkinleştir: Şiir 0.2' }).click();
    await expect(panel(page).getByText('Şiir 0.2 etkinleştirildi.')).toBeVisible();
    expect(api.requests).toContain('POST /admin/rubrics/2/activate');
    expect(dialogs).toEqual([]);
  });

  test('kullanıcı hesabı rubrik yazma uçlarını hiç çağırmaz', async ({ page, api }) => {
    await page.goto('/yonetim');
    await expect(page.getByRole('heading', { level: 1, name: 'Yetki yok' })).toBeVisible();
    expect(api.requests.filter((r) => r.startsWith('POST /admin/rubrics'))).toEqual([]);
  });
});

// Axe betiği sıkı CSP altında sayfaya eklenemez (settings.spec.ts gibi): CSP burada atlanır.
test.describe('F4B dilim 4A: erişilebilirlik (gerçek tarayıcı)', () => {
  test.use({ bypassCSP: true });

  test('yükleme formu, hata iletisi, liste ve etkinleştirme onayı erişilebilir', async ({
    page,
    api,
  }) => {
    setSession(api, 'admin');
    api.set('POST /admin/rubrics', {
      error: { code: 'CONFLICT', message: 'Bu tür ve sürümde rubrik zaten var: deneme 1.0.' },
      status: 409,
    });
    await page.goto('/yonetim');
    await expect(panel(page).getByRole('table', { name: 'Kayıtlı rubrikler' })).toBeVisible();
    await expectNoA11yViolations(page);

    await panel(page).getByLabel("Rubrik JSON'u").fill(JSON.stringify(NEW_RUBRIC));
    await panel(page).getByRole('button', { name: 'Yükle' }).click();
    await expect(panel(page).getByRole('alert')).toContainText('rubrik zaten var');
    await expectNoA11yViolations(page);

    await panel(page).getByRole('button', { name: 'Etkinleştir: Şiir 0.2' }).click();
    await expect(panel(page).getByRole('status')).toContainText('Onaylıyor musunuz?');
    await expectNoA11yViolations(page);
  });
});
