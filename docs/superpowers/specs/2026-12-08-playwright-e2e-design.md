# Playwright uçtan uca testleri (T29–T31, T33–T35) — tasarım

Tarih: 8 Aralık 2026. Durum: **onay bekliyor**. Dal: `feature/f3-arayuz` (PR #15).

## Amaç ve neden

İş planı F3 maddesi: "E2E (T29–T31, T33–T35)" (T32 F4'e taşındı, `174a8dc`). vitest sayfa mantığını ve yapı erişilebilirliğini jsdom'da zaten deniyor; jsdom yerleşim hesaplamadığı için **renk kontrastı, taşma, klavye gezinmesi ve gerçek grafik çizimi orada denenemiyor** (rapor 3.14). Bu testler o boşluğu gerçek tarayıcıda kapatır ve bitirme raporunun test bölümüne kanıt olur.

## Hedefler

Altı test, gerçek Chromium'da, **sahte API** ile (kullanıcı kararı), **CI'da da** çalışır (kullanıcı kararı):

| Test | Ne denenir |
| ---- | ---------- |
| T29  | Karşılaştır'da üç metin girilip "Karşılaştır" basılır; puan kartları, tablo ve grafik (canvas) görünür |
| T30  | Boş ya da eksik formda doğrulama mesajı çıkar ve **hiçbir istek atılmaz** |
| T31  | API'ye ulaşılamayınca anlaşılır bağlantı hatası ve "Tekrar dene" görünür; yanıt gelince veri açılır |
| T33  | Taslak rubrik uyarısı Karşılaştır sonucunda ve Analiz'de görünür |
| T34  | Beş ana sayfa (Ana, Karşılaştır, Üretim, Analiz, Rubrik) axe-core'dan **renk kontrastı dahil** 0 ihlalle geçer; menü klavyeyle (Tab, Enter) gezilir |
| T35  | 390 px genişlikte hiçbir ana sayfada yatay taşma yok; telefon menüsü açılır ve Esc ile kapanır |

## Hedef olmayanlar ve istenmeyen sonuçlar

- Kapsam dışı: T32 (F4), Firefox ve WebKit, gerçek arka uç ve veritabanı, CSV dışa aktarımdaki taslak notu (arka ucun işi, backend testleri kapsıyor), ekran görüntüsü karşılaştırması, yazdırma akışı (iş planında T numarası yok).
- İstenmeyen: **kararsız (flaky) test**; testin ücretli ya da gerçek bir servise istek atması; sahte yanıtın gerçek sözleşmeden sessizce sapması.

## Yaklaşımlar

1. **Sahte API (seçildi).** `page.route('**/api/v1/**')` ile yanıtlar verilir; arayüz `vite build` + `vite preview` ile sunulur, yani kod bölme dahil gerçek üretim paketi denenir. Hızlı, ücretsiz, veritabanı gerektirmez. Bedeli: arayüz ile arka ucun sözleşme uyumunu bu testler denemez.
2. Gerçek arka uç + `_test` veritabanı (elendi): MySQL gerekir, Docker kurulu değil, ücretli sağlayıcı çağrıları yine sahte olmak zorunda.
3. MSW (elendi): yeni bağımlılık; `page.route` aynı işi görür.

## Kararlar

Benim kararlarım (kullanıcı değiştirebilir):

- **Yalnızca Chromium.** Seçim listesi zaten Chromium 135+ gerektiriyor; diğer tarayıcılar önceki denetimlerde de denenmedi.
- **Yeni bağımlılık yalnızca `@playwright/test`** (Frontend devDependency). Axe için yeni paket yok: projede olan `axe-core` sayfaya enjekte edilir.
- **Dizin:** `Frontend/e2e/` (`playwright.config.ts`, `fake-api.ts`, altı `.spec.ts`, kendi `tsconfig.json`). `npm run e2e` çalıştırır; vitest bu dizini görmez (`src/**` ile sınırlı).
- **Sahte yanıtlar:** `src/test/*-fixture.ts` örnek verileri yeniden kullanılır (tipli, `tsc` biçim değişikliğini yakalar). Sahte API'de **eşleşmeyen her `/api/v1/**` isteği testi kırar**; hiçbir şey gerçek ağa çıkmaz. Sayfa altındaki sunucu durumu (`/health`, 30 sn'de bir) de yanıtlanır.
- **Kararlılık:** `reducedMotion: 'reduce'` (animasyon yolu kapanır, `canAnimate()` yanlış döner), `locale: 'tr-TR'`, sabit pencere boyutu (1280×800; T35'te 390×844), beklemeler ekrandaki duruma bağlı (`expect(...).toBeVisible()`), sabit `sleep` yok.
- **Sunucu:** `webServer` önce `npm run build`, sonra `vite preview --port 4173 --strictPort`; yerelde çalışan sunucu yeniden kullanılır, CI'da hep yenisi açılır.
- **CI:** yeni `e2e` işi (frontend işinden bağımsız, paralel): `npm ci`, `npx playwright install --with-deps chromium`, `npm run e2e`; başarısızlıkta rapor klasörü `actions/upload-artifact` ile saklanır. Chromium önbelleği yok (ilk sürümde sade; yavaşlarsa eklenir).
- **Tip denetimi** `e2e/` dizinini de kapsar; `Frontend/test-results/` ve `Frontend/playwright-report/` `.gitignore`'a girer.
- **Doğrulama:** her test, ilgili davranış **geçici bozularak kırmızı görülür** (bozma denemesi); önceki işlerde yapılmayan bu adım burada yapılır.
- **Belgeler:** testler geçince rapora yeni bölüm (3.17) ve sınırlılık, iş planında F3 kutusu güncellenir.

Yazarken netleşecekler: "Tekrar dene" düğmesi bugün yalnızca Analiz sayfasında var; Üretim ve Rubrik sayfalarında yoksa T31 Analiz'le sınırlı kalır ve raporda **yazılır** (düğme eklemek bu işin dışında).

## Sınırlar (baştan bilinen)

- Sahte yanıtlar elle yazılıdır: arka ucun yanıt biçimi değişirse E2E bunu **fark etmez** (tipler ve backend sözleşme testleri yakalar).
- Hareketler kapalı çalıştığı için animasyonlu yol E2E'de denenmez.
- Yalnızca Chromium; çıktı gerçek bir ekran okuyucuyla denenmez.

## Büyüklük

Orta: yaklaşık 10 yeni dosya, 5–6 görev (kurulum ve yapılandırma, sahte API, T29–T31, T33, T34–T35, CI ve belgeler).
