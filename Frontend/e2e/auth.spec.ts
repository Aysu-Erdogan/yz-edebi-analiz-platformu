import { ADMIN_USER, MEMBER_USER, PASSWORD } from '../src/test/accounts';
import { expect, setSession, test, UNAUTHORIZED } from './fake-api';
import { compareThreeTexts } from './flows';

const FORM = 'Metin A içeriği';

test.describe('F4B dilim 1: giriş ve yetki', () => {
  test('girişsiz kullanıcı Karşılaştır yerine giriş uyarısı görür; giriş yapınca form açılır, çıkışla kapanır', async ({
    page,
    api,
  }) => {
    setSession(api, 'guest');
    api.set('POST /auth/login', { data: MEMBER_USER });
    api.set('POST /auth/logout', { data: {} });

    await page.goto('/karsilastir');
    await expect(page.getByText('Devam etmek için giriş yapın.')).toBeVisible();
    await expect(page.getByLabel(FORM)).toHaveCount(0);

    await page.getByRole('link', { name: 'Giriş yap' }).click();
    await expect(page).toHaveURL(/\/giris$/);
    await page.getByLabel('E-posta').fill(MEMBER_USER.email);
    await page.getByLabel('Parola').fill(PASSWORD);
    const sent = page.waitForRequest(
      (r) => r.method() === 'POST' && r.url().endsWith('/auth/login'),
    );
    await page.getByRole('button', { name: 'Giriş yap' }).click();

    expect((await sent).postDataJSON()).toEqual({ email: MEMBER_USER.email, password: PASSWORD });
    await expect(page).toHaveURL(/\/karsilastir$/);
    await expect(page.getByLabel(FORM)).toBeVisible();

    await page.getByRole('button', { name: 'Çıkış' }).click();
    await expect(page.getByText('Devam etmek için giriş yapın.')).toBeVisible();
    expect(api.requests).toContain('POST /auth/logout');
  });

  test('yönetici girişi yönetim sayfasına gider ve menüde Yönetim görünür', async ({
    page,
    api,
  }) => {
    setSession(api, 'guest');
    api.set('POST /auth/login', { data: ADMIN_USER });

    await page.goto('/giris');
    await page.getByLabel('E-posta').fill(ADMIN_USER.email);
    await page.getByLabel('Parola').fill(PASSWORD);
    await page.getByRole('button', { name: 'Giriş yap' }).click();

    await expect(page).toHaveURL(/\/yonetim$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Yönetim' })).toBeVisible();
    await expect(page.getByText(ADMIN_USER.email).first()).toBeVisible();
    await expect(
      page.getByRole('navigation', { name: 'Ana menü' }).getByRole('link', { name: 'Yönetim' }),
    ).toBeVisible();
    // Kullanım özeti (F4B dilim 2A): kullanıcı tablosu ve tür, model, gün dağılımları.
    await expect(page.getByRole('table', { name: /Kullanıcı başına/ })).toBeVisible();
    await expect(page.getByRole('table', { name: /Modele göre/ })).toContainText('deepseek');
    expect(api.requests).toContain('GET /admin/usage');
  });

  test('kullanıcı hesabı kullanım özetini hiç istemez', async ({ page, api }) => {
    await page.goto('/yonetim');
    await expect(page.getByRole('heading', { level: 1, name: 'Yetki yok' })).toBeVisible();
    expect(api.requests).not.toContain('GET /admin/usage');
  });

  test('yanlış parolada hata gösterilir ve giriş sayfasında kalınır', async ({ page, api }) => {
    setSession(api, 'guest');
    api.set('POST /auth/login', {
      error: { code: 'UNAUTHORIZED', message: 'E-posta ya da parola hatalı' },
      status: 401,
    });

    await page.goto('/giris');
    await page.getByLabel('E-posta').fill(MEMBER_USER.email);
    await page.getByLabel('Parola').fill('yanlis-parola-123');
    await page.getByRole('button', { name: 'Giriş yap' }).click();

    await expect(page.getByRole('alert')).toContainText('E-posta ya da parola hatalı');
    await expect(page).toHaveURL(/\/giris$/);
  });

  test('kullanıcı yönetim sayfasında "Yetki yok" görür, girişsiz kullanıcı giriş sayfasına yönlenir', async ({
    page,
    api,
  }) => {
    await page.goto('/yonetim');
    await expect(page.getByRole('heading', { level: 1, name: 'Yetki yok' })).toBeVisible();

    api.set('GET /auth/me', UNAUTHORIZED);
    await page.goto('/yonetim');
    await expect(page).toHaveURL(/\/giris$/);
  });

  test('yönetici hesaba kredi verir: istek gider, yeni bakiye bildirilir, özet yeniden okunur', async ({
    page,
    api,
  }) => {
    setSession(api, 'admin');
    await page.goto('/yonetim');
    // Seçenek değeri kullanıcı numarasıdır: 3 = sessiz@example.com (usageSummary).
    await page.getByLabel('Kredi verilecek hesap').selectOption('3');
    await page.getByLabel('Tutar (dolar)').fill('5');
    await page.getByLabel('Neden').fill('Deneme kredisi');
    const sent = page.waitForRequest(
      (r) => r.method() === 'POST' && r.url().endsWith('/admin/users/3/credit'),
    );
    await page.getByRole('button', { name: 'Kredi ver' }).click();

    expect((await sent).postDataJSON()).toEqual({ amountUsd: 5, reason: 'Deneme kredisi' });
    await expect(page.getByText('Kredi verildi. Yeni bakiye: $5,0000')).toBeVisible();
    await expect(page.getByLabel('Tutar (dolar)')).toHaveValue('');
    expect(api.requests.filter((r) => r === 'GET /admin/usage')).toHaveLength(2);
  });

  test('kredi bitince Karşılaştır 402 mesajını gösterir ve metinler korunur', async ({
    page,
    api,
  }) => {
    api.set('POST /comparisons', {
      error: {
        code: 'INSUFFICIENT_CREDIT',
        message: 'Krediniz yetersiz: kalan $0.0000, bu çağrı için en az $0.0123 gerekir.',
      },
      status: 402,
    });
    await compareThreeTexts(page);

    await expect(page.getByRole('alert')).toContainText('Krediniz yetersiz');
    await expect(page.getByLabel('Metin A içeriği')).toHaveValue('Birinci metin.');
  });

  test('telefonda menüden giriş yapılabilir', async ({ page, api }) => {
    setSession(api, 'guest');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Menüyü aç' }).click();
    await page
      .getByRole('navigation', { name: 'Mobil menü' })
      .getByRole('link', { name: 'Giriş' })
      .click();
    await expect(page).toHaveURL(/\/giris$/);
  });
});
