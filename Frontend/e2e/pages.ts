import type { Locator, Page } from '@playwright/test';

export interface PageCase {
  name: string;
  path: string;
  /** Sayfanın verisi gelip çizildiğinde görünen bir öğe: denetimler bundan sonra başlar. */
  ready: (page: Page) => Locator;
}

const heading = (page: Page) => page.getByRole('heading', { level: 1 }).first();

/** T34 ve T35'in gezdiği beş ana sayfa. İçerik, sahte API'deki örnek verilerdendir. */
export const PAGES: PageCase[] = [
  { name: 'Ana sayfa', path: '/', ready: heading },
  { name: 'Karşılaştır', path: '/karsilastir', ready: heading },
  {
    name: 'Üretim ve Kütüphane',
    path: '/uretim',
    ready: (page) => page.getByText('Yaprak düşer, rüzgâr eser.').first(),
  },
  { name: 'Sonuçlar ve Analiz', path: '/analiz', ready: (page) => page.locator('#tablo-baslik') },
  {
    name: 'Rubrik ve Hakkında',
    path: '/rubrik',
    ready: (page) => page.getByText('İmge Gücü').first(),
  },
];
