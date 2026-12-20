import type { Page } from '@playwright/test';
import { expectNoA11yViolations } from './a11y';
import { expect, setSession, test } from './fake-api';

// Renkler CSSOM ile yazılır (`style.setProperty`); sıkı CSP bunu engellememeli.
async function watchCspViolations(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __csp: string[] };
    w.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => w.__csp.push(e.violatedDirective));
  });
}

const saved = {
  ustYazi: 'Dört kalem',
  baslik: 'Dört kalem,',
  vurguluKisim: 'bir hakem!',
  aciklama: 'Yönetici açıklaması.',
  dugmeRengi: '#2b4c7e',
  vurguRengi: '#ffd700',
};

test.describe('F4B dilim 3: site ayarları', () => {
  // Başlıktaki vurgu kopyası ekran okuyucudan gizlidir: metin DOM'da iki kez geçer, erişilebilir ad bir kez.
  const title = (page: Page, name: string) =>
    page.getByRole('heading', { level: 1, name, exact: true });

  test('kayıtlı metinler ve renkler ana sayfaya gerçek CSS ile uygulanır; CSP engellemez', async ({
    page,
    api,
  }) => {
    api.set('GET /settings', { data: { settings: saved } });
    await watchCspViolations(page);
    await page.goto('/');

    await expect(title(page, 'Dört kalem, bir hakem!')).toBeVisible();
    await expect(page.getByText('Yönetici açıklaması.')).toBeVisible();
    // Değişkenin gerçekten düğmeye ulaştığı (Tailwind `bg-accent` → var(--color-accent)) tarayıcıda görülür.
    const button = page.getByRole('link', { name: /Karşılaştırmaya başla/ }).first();
    await expect(button).toHaveCSS('background-color', 'rgb(43, 76, 126)');
    expect(await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp)).toEqual([]);
  });

  test('ayar yoksa bugünkü metinler ve renkler korunur', async ({ page }) => {
    await page.goto('/');
    await expect(title(page, 'Üç kalem, tek hakem.')).toBeVisible();
    const button = page.getByRole('link', { name: /Karşılaştırmaya başla/ }).first();
    await expect(button).toHaveCSS('background-color', 'rgb(180, 86, 26)');
  });

  test('ayarlar okunamazsa ana sayfa varsayılanlarla açılır', async ({ page, api }) => {
    api.set('GET /settings', { error: { code: 'INTERNAL', message: 'Hata' }, status: 500 });
    await page.goto('/');
    await expect(title(page, 'Üç kalem, tek hakem.')).toBeVisible();
  });

  test('yönetici metni ve rengi kaydeder: yalnızca değişenler gider, ana sayfa güncellenir', async ({
    page,
    api,
  }) => {
    setSession(api, 'admin');
    api.set('PUT /admin/settings', {
      data: { settings: { baslik: saved.baslik, dugmeRengi: saved.dugmeRengi } },
    });
    await page.goto('/yonetim');

    const form = page.getByRole('form', { name: 'Site ayarları' });
    await form.getByLabel('Başlık').fill(saved.baslik);
    await form.getByLabel('Düğme rengi').fill(saved.dugmeRengi);
    await expect(form.getByText(/Beyaz yazıyla kontrast: \d+,\d\d:1/)).toBeVisible();
    const sent = page.waitForRequest(
      (r) => r.method() === 'PUT' && r.url().endsWith('/admin/settings'),
    );
    await form.getByRole('button', { name: 'Kaydet' }).click();

    expect((await sent).postDataJSON()).toEqual({
      ustYazi: null,
      baslik: saved.baslik,
      vurguluKisim: null,
      aciklama: null,
      dugmeRengi: saved.dugmeRengi,
      vurguRengi: null,
      copSuresiAy: null,
    });
    await expect(page.getByText('Ayarlar kaydedildi.')).toBeVisible();
    // Kayıt site genelinde hemen geçerli: sayfa yenilenmeden renk uygulanır.
    await expect(page.getByRole('button', { name: 'Kaydet' })).toHaveCSS(
      'background-color',
      'rgb(43, 76, 126)',
    );
  });

  test('okunmayan renk kaydedilmez: uyarı çıkar, istek gitmez', async ({ page, api }) => {
    setSession(api, 'admin');
    await page.goto('/yonetim');
    const form = page.getByRole('form', { name: 'Site ayarları' });
    await form.getByLabel('Düğme rengi').fill('#ffcc00');
    await expect(form.getByText(/yetersiz/)).toBeVisible();
    await form.getByRole('button', { name: 'Kaydet' }).click();
    await expect(page.getByRole('alert')).toContainText('Düğme rengi beyaz yazıyla okunmuyor');
    expect(api.requests).not.toContain('PUT /admin/settings');
  });

  test('"Varsayılana dön" sayfa içinde onay ister (yerel pencere yok), onaydan sonra hepsini siler', async ({
    page,
    api,
  }) => {
    setSession(api, 'admin');
    api.set('GET /settings', { data: { settings: saved } });
    // Gömülü tarayıcılar yerel confirm'e kendiliğinden "İptal" der: onay sayfanın içinde olmalı.
    const dialogs: string[] = [];
    page.on('dialog', (dialog) => {
      dialogs.push(dialog.message());
      void dialog.dismiss();
    });
    await page.goto('/yonetim');
    const form = page.getByRole('form', { name: 'Site ayarları' });
    await expect(form.getByLabel('Başlık')).toHaveValue(saved.baslik);

    await form.getByRole('button', { name: 'Varsayılana dön' }).click();
    await expect(form.getByRole('status')).toContainText('Tüm site ayarları silinecek');
    await form.getByRole('button', { name: 'Vazgeç' }).click();
    await expect(form.getByRole('button', { name: 'Vazgeç' })).toHaveCount(0);
    expect(api.requests).not.toContain('DELETE /admin/settings');

    await form.getByRole('button', { name: 'Varsayılana dön' }).click();
    await form.getByRole('button', { name: 'Evet, sıfırla' }).click();
    await expect(page.getByText('Ayarlar varsayılana döndürüldü.')).toBeVisible();
    await expect(form.getByLabel('Başlık')).toHaveValue('Üç kalem,');
    expect(api.requests).toContain('DELETE /admin/settings');
    expect(dialogs).toEqual([]);
  });

  test('kullanıcı hesabı ayar uçlarını hiç çağırmaz', async ({ page, api }) => {
    await page.goto('/yonetim');
    await expect(page.getByRole('heading', { level: 1, name: 'Yetki yok' })).toBeVisible();
    expect(api.requests).not.toContain('PUT /admin/settings');
    expect(api.requests).not.toContain('DELETE /admin/settings');
  });
});

// Axe betiği sıkı CSP altında sayfaya eklenemez (a11y-keyboard.spec.ts gibi): CSP burada atlanır, CSP'nin kendisi
// yukarıdaki sınamada gerçek başlıkla denenir.
test.describe('F4B dilim 3: erişilebilirlik (gerçek tarayıcı, renk kontrastı dahil)', () => {
  test.use({ bypassCSP: true });

  test('yöneticinin seçtiği renklerle ana sayfa erişilebilir kalır', async ({ page, api }) => {
    api.set('GET /settings', { data: { settings: saved } });
    await page.goto('/');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Dört kalem, bir hakem!' }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: /Karşılaştırmaya başla/ }).first()).toHaveCSS(
      'background-color',
      'rgb(43, 76, 126)',
    );
    await expectNoA11yViolations(page);
  });

  test('yönetim sayfasındaki ayar formu ve kontrast uyarısı erişilebilir', async ({
    page,
    api,
  }) => {
    setSession(api, 'admin');
    await page.goto('/yonetim');
    const form = page.getByRole('form', { name: 'Site ayarları' });
    await expect(form).toBeVisible();
    await expectNoA11yViolations(page);

    await form.getByLabel('Düğme rengi').fill('#ffcc00');
    await form.getByRole('button', { name: 'Kaydet' }).click();
    await expect(page.getByRole('alert')).toContainText('okunmuyor');
    await expectNoA11yViolations(page);

    // Sıfırlama onayı (sayfa içi) de erişilebilir olmalı.
    await form.getByRole('button', { name: 'Varsayılana dön' }).click();
    await expect(form.getByRole('status')).toContainText('Tüm site ayarları silinecek');
    await expectNoA11yViolations(page);
  });
});
