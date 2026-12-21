import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Locator, Page } from '@playwright/test';
import { jobPlan } from '../src/test/job-fixture';
import { detail } from '../src/test/library-fixture';
import { RESULT_SECTION, compareThreeTexts } from './flows';
import { expect, setSession, test } from './fake-api';
import { PAGES } from './pages';

/**
 * Kullanıcı ve yönetici kılavuzlarının ekran görüntüleri (`npm run kilavuz:ekran`). Arayüz gerçek üretim
 * paketiyle açılır, API sahte yanıtlanır: içerik uydurma örnek veridir, gerçek sonuç değildir. Sayfa
 * değişince komut yeniden çalıştırılır; görüntüler `docs/kilavuz/img` altına yazılır.
 */
const OUT = fileURLToPath(new URL('../../docs/kilavuz/img/', import.meta.url));
mkdirSync(OUT, { recursive: true });

const ready = (name: string) => PAGES.find((p) => p.name === name)!.ready;

/** Yazı tipleri, ağ ve sayfanın giriş animasyonları bitsin: aksi hâlde içerik görüntüde boş çıkar. */
async function settle(page: Page) {
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(800);
}

/**
 * Eleman görüntüsü tam sayfadan kesilir. Üst çubuk yapışkan olduğundan sayfa önce en üste alınır: yoksa
 * çubuk, bulunduğu kaydırma konumunda içeriğin üstüne biner. `animations: 'disabled'` vurgu gibi
 * sonlu animasyonları bitmiş hâline getirir.
 */
async function shot(page: Page, name: string, options: { full?: boolean; target?: Locator } = {}) {
  await settle(page);
  const path = `${OUT}${name}.png`;
  const animations = 'disabled';
  if (options.target) {
    await page.evaluate(() => window.scrollTo(0, 0));
    const box = (await options.target.boundingBox())!;
    const pad = 16;
    const x = Math.max(box.x - pad, 0);
    const y = Math.max(box.y - pad, 0);
    await page.screenshot({
      path,
      animations,
      fullPage: true,
      clip: { x, y, width: Math.min(box.width + 2 * pad, 1280 - x), height: box.height + 2 * pad },
    });
  } else {
    await page.screenshot({ path, animations, fullPage: options.full });
  }
}

const card = (page: Page, labelId: string) => page.locator(`section[aria-labelledby="${labelId}"]`);

test.describe('kullanıcı kılavuzu', () => {
  test('ana sayfa, giriş, karşılaştır, kütüphane, analiz, rubrik', async ({ page, api }) => {
    setSession(api, 'member');
    await page.goto('/');
    await expect(ready('Ana sayfa')(page)).toBeVisible();
    await shot(page, '01-ana-sayfa');

    setSession(api, 'guest');
    await page.goto('/giris');
    await expect(ready('Giriş')(page)).toBeVisible();
    await shot(page, '02-giris');

    setSession(api, 'member');
    await page.goto('/karsilastir');
    await expect(ready('Karşılaştır')(page)).toBeVisible();
    await expect(page.getByLabel('Metin A içeriği')).toBeVisible();
    await shot(page, '03-karsilastir-form');

    await compareThreeTexts(page);
    const result = page.locator(RESULT_SECTION);
    await expect(result).toBeVisible();
    await shot(page, '04-karsilastir-sonuc', { target: result });

    await page.goto('/uretim');
    await expect(ready('Üretim ve Kütüphane')(page)).toBeVisible();
    await shot(page, '05-kutuphane', { full: true });

    // Kütüphane listesindeki 4 numaralı satırla (Şiir, Doğa, Claude) aynı kayıt: iki görüntü çelişmesin.
    const text = detail({ id: 4 });
    api.set(`GET /texts/${text.id}`, { data: text });
    await page.goto(`/uretim/${text.id}`);
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    await shot(page, '06-metin-ayrinti', { full: true });

    await page.goto('/analiz');
    await expect(ready('Sonuçlar ve Analiz')(page)).toBeVisible();
    // Kriter profili (radar) bilerek yok: sahte veride iki kriter var, radar en az üç ister ve çizgiye çöker.
    await shot(page, '07-analiz-tablo', { target: card(page, 'tablo-baslik') });
    await shot(page, '07-analiz-grafik', { target: card(page, 'cubuk-baslik') });
    await shot(page, '07-analiz-istatistik', { target: card(page, 'istatistik-baslik') });

    await page.goto('/rubrik');
    await expect(ready('Rubrik ve Hakkında')(page)).toBeVisible();
    await shot(page, '08-rubrik', { full: true });
  });
});

test.describe('yönetici kılavuzu', () => {
  test('yönetim sayfası ve kartları', async ({ page, api }) => {
    setSession(api, 'admin');
    api.set('POST /admin/jobs/generate/plan', { data: jobPlan });
    await page.goto('/yonetim');
    await expect(ready('Yönetim')(page)).toBeVisible();
    await shot(page, '10-yonetim', { full: true });
    await shot(page, '11-kullanim-ozeti', { target: card(page, 'kullanim-baslik') });
    await shot(page, '12-site-ayarlari', { target: card(page, 'site-ayarlari-baslik') });
    await shot(page, '13-rubrik-yonetimi', { target: card(page, 'rubrik-yukleme-baslik') });

    const batch = page.getByRole('region', { name: 'Toplu üretim' });
    await batch.getByRole('checkbox', { name: 'Şiir' }).check();
    await batch.getByLabel(/Temalar/).fill('Aşk');
    await batch.getByRole('checkbox', { name: /Claude Sonnet 5\.5/ }).check();
    await batch.getByLabel(/Harcama sınırı/).fill('0.5');
    await batch.getByRole('button', { name: 'Planı göster' }).click();
    await expect(batch.getByRole('region', { name: 'Plan' })).toBeVisible();
    await shot(page, '14-toplu-uretim-plan', { target: batch });
  });
});
