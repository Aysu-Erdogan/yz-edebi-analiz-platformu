# Playwright uçtan uca testleri Uygulama Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** İş planındaki T29, T30, T31, T33, T34 ve T35 senaryolarını gerçek Chromium'da, sahte API ile çalışan Playwright testleri olarak yazmak ve CI'a bağlamak.

**Architecture:** `Frontend/e2e/` altında Playwright; arayüz `vite build` + `vite preview` ile sunulur, `/api/v1/**` istekleri `page.route` ile sahte yanıtlanır (vitest örnek verileri yeniden kullanılır). Eşleşmeyen her API isteği kaydedilir ve testi kırar. Axe için projedeki `axe-core` sayfaya enjekte edilir.

**Tech Stack:** `@playwright/test` (yeni, Frontend devDependency), mevcut `axe-core`, TypeScript 6, Vite 8 preview, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-08-playwright-e2e-design.md`

## Global Constraints

- **Yalnızca Chromium.** Firefox ve WebKit yok. T32 kapsam dışı (F4).
- **Gerçek ağa ve ücretli servise istek yok.** Her `/api/v1/**` isteği sahte API'den döner; eşleşmeyen istek kaydedilir ve test sonunda kırar.
- **Kararlılık:** `reducedMotion: 'reduce'`, `locale: 'tr-TR'`, sabit `sleep` yok (beklemeler ekran durumuna bağlı), `retries: 0`.
- Pencere: masaüstü 1280×800; T35 için 390×844.
- Yeni bağımlılık yalnızca `@playwright/test`. Axe için `axe-core` (var olan) kullanılır.
- `.env` dosyalarına dokunulmaz. Docs ve `*.md` prettier'dan muaf; `e2e/` dizini prettier'a **tabidir** (`singleQuote`, `printWidth 100`, `semi`, `trailingComma all`).
- **Onay şartları:** `@playwright/test` kurulumu ve Chromium indirmesi için (dosya adı, kaynak, boyut belirtilerek) ayrı izin; her commit, push, PR ve rapor dalı değişikliği için ayrı onay.
- Bu testler **var olan davranışı** denetler; "önce kırmızı" kuralı yerine her testte **bozma denemesi** yapılır: ilgili davranış geçici bozulur, test kırmızı görülür, bozma geri alınır, test yeşile döner.

## Review Focus

- Eşleşmeyen bir API isteği sessizce geçmemeli, testi kırmalı (Task 1: koruma testi).
- İki metinle (üç değil) istek gitmeli, tek metinle gitmemeli (Task 2).
- Grafik "canvas var" diye geçmemeli, gerçekten piksel çizilmiş olmalı (Task 3).
- Taslak olmayan rubrikte uyarı **görünmemeli** (Task 3 ve 4).
- Backend kapalıyken hem sayfa hatası hem alt bilgideki sunucu durumu uyarmalı (Task 4).
- 390 px'te yatay taşma yalnızca boş sayfada değil, Karşılaştır **sonuç** ekranında da yok (Task 5).

---

### Task 1: Kurulum, yapılandırma ve sahte API

**Files:**
- Create: `Frontend/e2e/playwright.config.ts`, `Frontend/e2e/fake-api.ts`, `Frontend/e2e/fake-api.spec.ts`, `Frontend/e2e/tsconfig.json`
- Modify: `Frontend/package.json` (+ `package-lock.json`), `Frontend/eslint.config.js`, `.gitignore`

**Interfaces:**
- Produces (`fake-api.ts`): `export const test` (Playwright `test`, `api: FakeApi` fixture ile genişletilmiş), `export { expect }`, ve

```ts
export interface FakeApi {
  /** Görülen her API isteği: "GET /analytics/stats" (önek ve sorgu yok), sırayla. */
  readonly requests: string[];
  /** Hiçbir yanıta eşleşmeyen istekler; test sonunda boş olmak zorunda. */
  readonly unmatched: string[];
  /** Bir uç için yanıtı değiştirir. Anahtar: "GET /analytics/stats". */
  set(key: string, reply: Reply): void;
  /** Tüm uçlar bağlantı hatasıyla düşer (backend kapalı). */
  failAll(): void;
  /** failAll'dan önceki yanıtlara döner. */
  restore(): void;
}
export type Reply =
  | { data: unknown; status?: number }                         // { success: true, data }
  | { error: { code: string; message: string }; status: number } // { success: false, error }
  | 'abort';                                                   // bağlantı hatası
```

- Varsayılan yanıtlar: `GET /health` → `{ status: 'ok', version: 'test', uptimeSeconds: 1, checks: { database: 'up' } }`; `GET /rubrics` → `src/test/rubric-fixture.ts` `rubrics`; `GET /analytics/stats` → `src/test/analytics-fixture.ts` `report`; `GET /texts` → `src/test/library-fixture.ts` `texts`; `POST /comparisons` → `src/test/compare-fixture.ts` `threeItems`. Sayfalar başka uç isterse (ör. ana sayfa) hata mesajındaki `unmatched` listesinden bulunup varsayılanlara eklenir.
- Yanıt zarfı arka ucunki gibi: `{ success, data }` / `{ success: false, error: { code, message, requestId } }`.

- [ ] **Step 1: İzin iste.** Kullanıcıya şunu söyle ve "Evet" bekle: npm kayıt defterinden `@playwright/test` (devDependency) ve `npx playwright install chromium` ile Playwright CDN'inden (`cdn.playwright.dev`) Chromium (yaklaşık 150-200 MB, yerel önbelleğe). Onay yoksa dur.
- [ ] **Step 2: Kur.** `Frontend/` içinde `npm install -D @playwright/test`, sonra `npx playwright install chromium`. Beklenen: komutlar hatasız biter; `package.json` devDependencies'te `@playwright/test`.
- [ ] **Step 3: `Frontend/e2e/playwright.config.ts`.** `defineConfig`: `testDir: '.'`, `testMatch: '*.spec.ts'`, `fullyParallel: true`, `retries: 0`, `workers: process.env.CI ? 2 : undefined`, `reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list'`, `expect: { timeout: 10_000 }`, `use: { baseURL: 'http://localhost:4173', locale: 'tr-TR', reducedMotion: 'reduce', viewport: { width: 1280, height: 800 }, trace: 'retain-on-failure' }`, tek proje `chromium` (`devices['Desktop Chrome']`). `outputDir: '../test-results'`; HTML rapor `../playwright-report` (reporter seçeneği `outputFolder`). `webServer: { command: 'npm run build && npx vite preview --port 4173 --strictPort', cwd: '..', url: 'http://localhost:4173', reuseExistingServer: !process.env.CI, timeout: 180_000 }`.
- [ ] **Step 4: `e2e/tsconfig.json` ve betikler.** `extends: '../tsconfig.json'`, `compilerOptions: { types: ['node', 'vite/client'] }`, `include: ['./**/*.ts', '../src/test/*-fixture.ts']`. `package.json`: `"e2e": "playwright test -c e2e"` ve `"typecheck": "tsc --noEmit && tsc --noEmit -p e2e"`. `.gitignore`'a `Frontend/test-results/` ve `Frontend/playwright-report/` ekle. `eslint.config.js`'e `files: ['e2e/**/*.ts']` için ek blok: `languageOptions.globals = globals.node` ve `'react-hooks/rules-of-hooks': 'off'` (Playwright fixture'ındaki `use(...)` React kuralıyla karışmasın).
- [ ] **Step 5: Koruma testini yaz** (`fake-api.spec.ts`): `test('eşleşmeyen API isteği kaydedilir')` — `page.goto('/')`, sonra `page.evaluate(() => fetch('/api/v1/yok').catch(() => null))`; `expect(api.unmatched).toEqual(['GET /yok'])`; ardından `api.unmatched.length = 0` (fixture sonu denetimi geçsin).
- [ ] **Step 6: `fake-api.ts`'i yaz** (`test.extend<{ api: FakeApi }>`): `page.route(/\/api\/v1\//, handler)`; handler anahtarı `"${method} ${pathname without /api/v1}"` ile bulur, yanıtı zarfla `route.fulfill` eder; `'abort'` ise `route.abort('failed')`; eşleşme yoksa `unmatched`'a yazıp `route.abort('failed')`. Fixture teardown'u `expect(api.unmatched, ...).toEqual([])` çağırır. `failAll`/`restore` varsayılan ve `set` ile değiştirilmiş yanıtları saklayıp geri yükler.
- [ ] **Step 7: Çalıştır.** `npm run e2e` (Frontend'ten). Beklenen: `fake-api.spec.ts` 1 test PASS (derleme ve preview sunucusu otomatik açılır).
- [ ] **Step 8: Bozma denemesi.** `fake-api.ts`'te `unmatched.push(...)` satırını geçici sil; `npm run e2e`. Beklenen: koruma testi FAIL (`unmatched` boş geliyor). Satırı geri koy, tekrar PASS.
- [ ] **Step 9: Kontroller.** `npm run typecheck`, `npm run lint` (Frontend), kökten `npx prettier --check Frontend/e2e Frontend/package.json Frontend/eslint.config.js`. Beklenen: hepsi temiz (biçim sorunu varsa `npx prettier --write` yalnızca bu dosyalara).
- [ ] **Step 10: Commit** (kullanıcı onayıyla): `git add Frontend/e2e Frontend/package.json Frontend/package-lock.json Frontend/eslint.config.js .gitignore` · `test(e2e): Playwright kurulumu, yapılandırma ve sahte API`.

---

### Task 2: T30, Karşılaştır formu doğrulaması

**Files:**
- Create: `Frontend/e2e/compare-form.spec.ts`

**Interfaces:**
- Consumes: `test`, `expect`, `api.requests` (Task 1). Sayfa: `/karsilastir`; alanlar `getByLabel('Metin A içeriği')`, `…B…`, `…C…`; düğme `getByRole('button', { name: 'Karşılaştır' })`; hata `getByRole('alert')` metni "En az iki metin girin".

- [ ] **Step 1: Testleri yaz** (aynı dosyada, her biri kendi adıyla):
  - `'boş formda Karşılaştır doğrulama mesajı gösterir ve istek atmaz'`: sayfayı aç, düğmeye bas; alert "En az iki metin girin" görünür; `api.requests` içinde `'POST /comparisons'` **yok**.
  - `'tek metinle de istek atılmaz'`: yalnızca Metin A'yı doldur, bas; aynı mesaj; `POST` yok.
  - `'iki metinle istek atılır ve mesaj kalkar'`: A ve B'yi doldur, bas; `POST /comparisons` gönderilmiş (`expect.poll(() => api.requests)` içerir) ve doğrulama mesajı yok. İstek gövdesi `items.length === 2` (isteği `page.waitForRequest` ile yakalayıp `postDataJSON()` oku).
- [ ] **Step 2: Çalıştır.** `npm run e2e -- compare-form`. Beklenen: 3 test PASS.
- [ ] **Step 3: Bozma denemesi.** `Frontend/src/pages/Compare.tsx` içinde `request.items.length < 2` koşulunu geçici `< 1` yap; `npm run e2e -- compare-form`. Beklenen: tek metin ve boş form testleri FAIL. Geri al (`git checkout -- Frontend/src/pages/Compare.tsx`), PASS.
- [ ] **Step 4: Kontroller** (typecheck, lint, prettier — Task 1 Step 9) ve **commit** (onayla): `test(e2e): T30 Karşılaştır form doğrulaması`.

---

### Task 3: T29 ve T33 (Karşılaştır yarısı), sonuç, grafik ve taslak uyarısı

**Files:**
- Create: `Frontend/e2e/compare-result.spec.ts`
- Modify: `Frontend/e2e/fake-api.ts` (üç kriterli sonuç yardımcısı)

**Interfaces:**
- Produces (`fake-api.ts`): `export function comparisonWithThreeCriteria(version?: string): ComparisonResult` — `threeItems` temelli; radar en az 3 kriter ister, bu yüzden üçüncü kriter `ozgun` ("Özgünlük", ağırlık 0,3; ekran ağırlıkları yüzdeye çevirir) rubriğe ve her metne bir puanla eklenir; `version` verilirse `rubric.version` o olur (varsayılan fixture `0.1-taslak`).
- Consumes: Task 1 `api.set`, Task 2 alan/düğme seçicileri. Sonuç bölümü `#sonuc-baslik`; grafik `canvas[role="img"]`; taslak uyarısı metni `Taslak rubrik (<sürüm>)`.

- [ ] **Step 1: `comparisonWithThreeCriteria` yardımcısını yaz** ve testlerde `api.set('POST /comparisons', { data: comparisonWithThreeCriteria() })` ile kullan.
- [ ] **Step 2: Testleri yaz:**
  - `'T29: üç metin puanlanır, sonuç ve kriter profili grafiği görünür'`: üç alanı doldur (Metin B ve C etiketlerini `Model etiketi (isteğe bağlı)` seçicilerinden ChatGPT ve Gemini yap), düğmeye bas; `#sonuc-baslik` görünür; üç model adı sonuç tablosunda görünür; "Kriter profili" başlığı görünür; `canvas[role="img"]` görünür ve **çizilmiş**: `page.evaluate` ile canvas'ın 2d bağlamından `getImageData(0, 0, w, h).data` içinde alfa > 0 olan bir piksel bulunur (`expect(drawn).toBe(true)`, `expect.poll` ile). İstek gövdesinde `items.length === 3`.
  - `'T33: taslak rubrikte sonuçta uyarı görünür'`: varsayılan (`0.1-taslak`) ile akış; `getByText('Taslak rubrik (0.1-taslak)')` görünür.
  - `'T33: taslak olmayan rubrikte uyarı görünmez'`: `comparisonWithThreeCriteria('1.0')` ile aynı akış; sonuç görünür ama sonuç bölümünde (`locator('section[aria-labelledby="sonuc-baslik"]')`) "Taslak rubrik" metni yok. Aramayı bu bölümle daralt: üst çubukta genel bir "Taslak rubrik" rozeti her zaman durur.
- [ ] **Step 3: Çalıştır.** `npm run e2e -- compare-result`. Beklenen: 3 test PASS.
- [ ] **Step 4: Bozma denemeleri** (her biri ayrı, sonra geri alınır): (a) `Frontend/src/features/compare/ResultView.tsx`'te `hasData`'yı `false` yap → T29 FAIL (grafik yok); (b) aynı dosyada `result.rubric.version.includes('taslak')` koşulunu `true` yap → "görünmez" testi FAIL; (c) `ChartCanvas.tsx`'te `new Chart(canvas, config)` satırını yorumla → T29 FAIL (canvas var ama çizim yok; "çizilmiş" denetiminin canvas varlığından ayrı çalıştığını kanıtlar). Her biri `git checkout -- <dosya>` ile geri alınır.
- [ ] **Step 5: Kontroller ve commit** (onayla): `test(e2e): T29 sonuç ve grafik, T33 taslak uyarısı (Karşılaştır)`.

---

### Task 4: T31 ve T33 (Analiz yarısı)

**Files:**
- Create: `Frontend/e2e/analysis.spec.ts`

**Interfaces:**
- Consumes: Task 1 `api.failAll()`, `api.restore()`, `api.set`. Analiz sayfası `/analiz`: hata bloğu `getByRole('alert')` metni "Sonuçlar alınamadı", düğme `getByRole('button', { name: 'Tekrar dene' })`, tablo bölümü `#tablo-baslik`; alt bilgi `getByRole('status')` "Sunucuya ulaşılamıyor"; uyarı `Taslak rubrik (<sürüm>)` (`condition.rubrikSurumu`).

- [ ] **Step 1: Testleri yaz:**
  - `'T31: backend kapalıyken hata ve Tekrar dene görünür, yanıt gelince veri açılır'`: `api.failAll()`; `/analiz`; (React Query 2 kez yeniden dener, hata ~3 sn sonra çıkar; `expect` zaman aşımı 10 sn yeter) alert "Sonuçlar alınamadı" ve alt bilgide "Sunucuya ulaşılamıyor" görünür, "Tekrar dene" düğmesi var; `api.restore()`; düğmeye bas; alert kaybolur ve `#tablo-baslik` görünür.
  - `'T33: taslak rubrikte Analiz uyarı gösterir'`: varsayılan `report` (`rubrikSurumu: '0.1-taslak'`); `getByText('Taslak rubrik (0.1-taslak)')` görünür.
  - `'T33: taslak olmayan rubrikte Analiz uyarı göstermez'`: `api.set('GET /analytics/stats', { data: { ...report, kosullar: [{ ...condition, rubrikSurumu: '1.0' }] } })`; `#tablo-baslik` görünür, sonuç alanında "Taslak rubrik" metni yok (üst çubuk rozetini dışarıda bırakmak için `main` ile daralt).
- [ ] **Step 2: Çalıştır.** `npm run e2e -- analysis`. Beklenen: 3 test PASS.
- [ ] **Step 3: Bozma denemeleri:** (a) `Frontend/src/pages/Analysis.tsx`'te "Tekrar dene" düğmesini geçici kaldır → T31 FAIL; (b) `condition.rubrikSurumu.includes('taslak')` koşulunu `true` yap → "göstermez" testi FAIL; (c) aynı koşulu `false` yap → "gösterir" testi FAIL. Her biri geri alınır.
- [ ] **Step 4: Kontroller ve commit** (onayla): `test(e2e): T31 bağlantı hatası ve Tekrar dene, T33 taslak uyarısı (Analiz)`.
- [ ] **Step 5 (yalnızca bulgu varsa): Diğer sayfalarda "Tekrar dene".** Üretim (`/uretim`) ve Rubrik (`/rubrik`) sayfaları API düşünce ne gösteriyor kontrol edilir; düğme yoksa **kodda değişiklik yapılmaz**, durum ledger'a ve raporun sınırlılığına (Task 6) yazılır.

---

### Task 5: T34 ve T35, erişilebilirlik, klavye ve mobil düzen

**Files:**
- Create: `Frontend/e2e/a11y-keyboard.spec.ts`, `Frontend/e2e/mobile.spec.ts`
- Modify: `Frontend/e2e/fake-api.ts` (axe yardımcısı)

**Interfaces:**
- Produces (`fake-api.ts`): `export async function expectNoA11yViolations(page: Page): Promise<void>` — `page.addScriptTag({ path: createRequire(import.meta.url).resolve('axe-core/axe.min.js') })`, ardından `page.evaluate` ile `axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice'] } })` (`src/test/axe.ts` ile aynı etiketler; **renk kontrastı açık**, `scrollable-region-focusable` açık). İhlaller okunur biçimde (`id (impact): help` + ilk 120 karakter HTML) mesaj olur.
- Sayfa listesi: Ana (`/`), Karşılaştır (`/karsilastir`), Üretim ve Kütüphane (`/uretim`), Sonuçlar ve Analiz (`/analiz`), Rubrik ve Hakkında (`/rubrik`); ek durum: Karşılaştır sonuç ekranı (Task 3 akışı).

- [ ] **Step 1: T34 testlerini yaz** (`a11y-keyboard.spec.ts`):
  - Beş sayfa için döngüyle `'T34: <sayfa> axe ihlali yok'`: sayfayı aç, ana başlığın (`h1`) görünmesini bekle (Analiz'de `#tablo-baslik`'in de), `expectNoA11yViolations(page)`. Karşılaştır sonuç ekranı için ayrı test (üç metni doldur, sonuç görününce axe).
  - `'T34: klavyeyle menüde gezilir'` (`/`): ilk `Tab` "İçeriğe geç" bağlantısına odaklanır; `Tab` ile ilerleyip "Ana menü" içindeki "Karşılaştır" bağlantısına gelinir (`toBeFocused`); `Enter` → adres `/karsilastir`.
- [ ] **Step 2: T35 testlerini yaz** (`mobile.spec.ts`, `test.use({ viewport: { width: 390, height: 844 } })`):
  - Altı durum için (beş sayfa + Karşılaştır sonuç ekranı) `'T35: <sayfa> 390 px'te yatay taşmaz'`: içerik görününce `document.documentElement.scrollWidth <= window.innerWidth` (`page.evaluate`).
  - `'T35: telefon menüsü açılır, sayfa değiştirir, Esc ile kapanır'`: `getByRole('button', { name: 'Menüyü aç' })` bas → `getByRole('navigation', { name: 'Mobil menü' })` görünür; menüdeki "Üretim ve Kütüphane" bağlantısına (menüde tam ad yazar) bas → adres `/uretim` ve menü kapanır; menüyü yeniden aç, `Escape` → menü kalkar, düğme adı yine "Menüyü aç".
- [ ] **Step 3: Çalıştır.** `npm run e2e -- a11y-keyboard mobile`. Beklenen: PASS. **Bir axe ya da taşma testi FAIL olursa bu gerçek bir bulgudur:** ihlali oku; küçük ve açık bir düzeltme ise (kontrast rengi, etiket) uygulama kodunu düzelt ve ledger'a yaz; büyükse testi `test.fixme` yapma, kullanıcıya bildir (kod kararı onun).
- [ ] **Step 4: Bozma denemeleri:** (a) `Frontend/src/components/Layout.tsx`'in başlığına geçici boş bir `<a href="/x"></a>` ekle (adsız bağlantı, axe `link-name`) → axe testi FAIL; (b) `Layout.tsx`'te ana başlık sarmalayıcıya geçici `style={{ width: '600px' }}` ekle → 390 px taşma testi FAIL; (c) skip link'i (`İçeriğe geç`) geçici kaldır → klavye testi FAIL. Her biri geri alınır.
- [ ] **Step 5: Kontroller ve commit** (onayla): `test(e2e): T34 erişilebilirlik ve klavye, T35 mobil düzen`.

---

### Task 6: CI işi ve belgeler

**Files:**
- Modify: `.github/workflows/ci.yml`, `docs/IS_PLANI.md`
- Modify (rapor dalında): `docs/PROJE_BITIRME_RAPORU.md`

**Interfaces:**
- Consumes: `npm run e2e` (Task 1).

- [ ] **Step 1: CI işi.** `ci.yml`'e `e2e` işi ekle (`frontend` işinden bağımsız, `docker` işinin `needs` listesine **eklenmez**): `name: Frontend uçtan uca (Playwright)`, `runs-on: ubuntu-latest`, `defaults.run.working-directory: Frontend`; adımlar: `actions/checkout@v4`, `actions/setup-node@v4` (node 22, npm cache, `cache-dependency-path: Frontend/package-lock.json`), `npm ci`, `npx playwright install --with-deps chromium`, `npm run e2e`, ve `if: failure()` ile `actions/upload-artifact@v4` (ad `playwright-report`, yol `Frontend/playwright-report`, `retention-days: 7`).
- [ ] **Step 2: Yerel doğrulama.** `npm run verify` (kök) ve `npm run e2e` (Frontend): hepsi geçer. `docker compose` işini etkilemediğini `ci.yml`'e bakarak doğrula.
- [ ] **Step 3: İş planı.** `docs/IS_PLANI.md` F3 satırında E2E kutusunu ve açıklamasını güncelle (T29–T31, T33–T35 yazıldı ve geçti; sayı ve tarih). Diğer F3 kutularına dokunma.
- [ ] **Step 4: Commit ve push** (onayla): `ci: Playwright uçtan uca işi`, `docs: İş planı E2E`. Ardından PR #15 açıklamasında "Bu PR'da olmayanlar"dan Playwright'ı çıkarıp "eklenenler"e yaz (`gh pr edit 15 --body-file`, onayla); CI'ın yeni `e2e` işini izlemek için `mcp__ccd_pr__get_status` ile durum okunur (yoklama yok).
- [ ] **Step 5: Rapor.** `docs/proje-bitirme-raporu` dalına geç; yeni bölüm **3.17 "Uçtan uca testler (Playwright), F3"**: [Karar] tablosu (sahte API ve gerekçesi, yalnızca Chromium, `reducedMotion`, eşleşmeyen istek koruması, CI), [Veri] doğrulama (test sayısı, süre, bozma denemelerinin her biri), bulgular (varsa; ör. diğer sayfalarda "Tekrar dene" yok), **sınırlılık 28** (sahte yanıtlar elle yazılı: sözleşme sapmasını görmez; animasyonlu yol denenmez; yalnızca Chromium; CSV'deki taslak notu E2E dışı), bölüm 2 tablosu, kontrol listesi (Playwright kaldı → yapıldı), bölüm 9 ve değişiklik günlüğü. Rapor dalı değişikliği için ayrı onay; sonra `feature/f3-arayuz`'a dön.
