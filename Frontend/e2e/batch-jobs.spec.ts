import type { Page } from '@playwright/test';
import { finishedJob, jobPlan, runningJob } from '../src/test/job-fixture';
import { expectNoA11yViolations } from './a11y';
import { expect, setSession, test, type FakeApi } from './fake-api';

const card = (page: Page) => page.getByRole('region', { name: 'Toplu üretim' });

async function fillAndPlan(page: Page, api: FakeApi) {
  api.set('POST /admin/jobs/generate/plan', { data: jobPlan });
  await page.goto('/yonetim');
  await card(page).getByRole('checkbox', { name: 'Şiir' }).check();
  await card(page)
    .getByLabel(/Temalar/)
    .fill('Aşk');
  await card(page)
    .getByRole('checkbox', { name: /Claude Sonnet 5\.5/ })
    .check();
  await card(page)
    .getByLabel(/Harcama sınırı/)
    .fill('0.5');
  await card(page).getByRole('button', { name: 'Planı göster' }).click();
  await expect(card(page).getByRole('region', { name: 'Plan' })).toBeVisible();
}

test.describe('toplu üretim kartı (ADR 0017, T32)', () => {
  test('plan çağrı yapmaz; Başlat sayfa içinde onay ister (yerel pencere yok) ve onaylanınca iş eklenir', async ({
    page,
    api,
  }) => {
    setSession(api, 'admin');
    api.set('POST /admin/jobs/generate', { data: runningJob, status: 201 });
    const dialogs: string[] = [];
    page.on('dialog', (dialog) => {
      dialogs.push(dialog.message());
      void dialog.dismiss();
    });
    await fillAndPlan(page, api);
    expect(api.requests).not.toContain('POST /admin/jobs/generate');

    const plan = card(page).getByRole('region', { name: 'Plan' });
    await plan.getByRole('button', { name: 'Başlat' }).click();
    await expect(plan.getByRole('status')).toContainText('ücretli');
    await plan.getByRole('button', { name: 'Vazgeç' }).click();
    expect(api.requests).not.toContain('POST /admin/jobs/generate');

    api.set('GET /admin/jobs', { data: [runningJob] });
    await plan.getByRole('button', { name: 'Başlat' }).click();
    await plan.getByRole('button', { name: 'Evet, başlat' }).click();
    await expect(card(page).getByText(/İş #2 kuyruğa eklendi/)).toBeVisible();
    expect(api.requests).toContain('POST /admin/jobs/generate');
    expect(dialogs).toEqual([]);
    await expect(card(page).getByRole('progressbar', { name: 'İş 2 ilerlemesi' })).toBeVisible();
  });

  test('ilerleme çubuğu kendiliğinden güncellenir, bitince yoklama durur; sayfa yenilenince iş görünmeye devam eder', async ({
    page,
    api,
  }) => {
    setSession(api, 'admin');
    api.set('GET /admin/jobs', { data: [runningJob] });
    await page.goto('/yonetim');

    const bar = card(page).getByRole('progressbar', { name: 'İş 2 ilerlemesi' });
    await expect(bar).toHaveAttribute('value', '50');
    await expect(card(page).getByText('4 / 8, 1 başarısız')).toBeVisible();

    // İş sunucuda sürer: sonraki yoklamada tamamlanmış görünür (yoklama 3 sn'dir).
    api.set('GET /admin/jobs', {
      data: [
        {
          ...runningJob,
          status: 'succeeded',
          done: 7,
          failed: 1,
          finishedAt: '2026-12-20T10:02:00.000Z',
        },
      ],
    });
    await expect(bar).toHaveAttribute('value', '100', { timeout: 10_000 });
    await expect(card(page).getByText('Bitti')).toBeVisible();

    // Bitmiş iş yoklamayı durdurur: bir süre bekleyince yeni liste isteği gitmemeli.
    const before = api.requests.filter((r) => r === 'GET /admin/jobs').length;
    await page.waitForTimeout(4000);
    expect(api.requests.filter((r) => r === 'GET /admin/jobs').length).toBe(before);

    // Sayfa yenilenince durum sunucudan gelir (T32).
    await page.reload();
    await expect(card(page).getByRole('progressbar', { name: 'İş 2 ilerlemesi' })).toHaveAttribute(
      'value',
      '100',
    );
  });
});

// Axe betiği sıkı CSP altında sayfaya eklenemez (settings.spec.ts gibi): CSP burada atlanır.
test.describe('toplu üretim kartı: erişilebilirlik (gerçek tarayıcı)', () => {
  test.use({ bypassCSP: true });

  test('form, plan, onay ve iş tablosu erişilebilir', async ({ page, api }) => {
    setSession(api, 'admin');
    api.set('GET /admin/jobs', { data: [runningJob, finishedJob] });
    await fillAndPlan(page, api);
    await expectNoA11yViolations(page);

    await card(page)
      .getByRole('region', { name: 'Plan' })
      .getByRole('button', { name: 'Başlat' })
      .click();
    await expect(card(page).getByRole('status')).toContainText('Onaylıyor musunuz?');
    await expectNoA11yViolations(page);
  });
});
