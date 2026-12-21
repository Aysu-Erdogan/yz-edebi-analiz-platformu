# Test raporu

Hazırlanma tarihi: 20 Aralık 2026 (F5, dilim 5A); kapsam bölümü ve test sayıları 21 Aralık 2026'da güncellendi (dilim 5B). Senaryolar `docs/IS_PLANI.md` bölüm 11'deki T01–T38 listesindendir. Bu belge bitirme raporunun test bölümüne doğrudan girecek biçimde yazıldı.

## Özet

| | |
|---|---|
| Senaryo sayısı | 38 (37 otomatik, 1 elle ölçüm: T38) |
| Öncelikli (P1) 28 senaryo | hepsi otomatik, hepsi geçti |
| Backend | 84 dosya, **980 test**, 0 atlanan, hepsi geçti; satır kapsamı **%98,89** |
| Frontend (birim ve bileşen) | 30 dosya, **271 test**, hepsi geçti; satır kapsamı **%60,61** (dış kaynaklı `TechText.tsx` hariç %94,8, bkz. Kapsam) |
| Tarayıcı (Playwright, sahte API) | **88 test**, hepsi geçti (20 Aralık koşumu; 5B'de tarayıcı testlerine dokunulmadı) |
| Ek senaryolar (E1–E6) | 6 satır, hepsi otomatik, hepsi geçti |

Koşum: 20–21 Aralık 2026, yerel (Windows, Docker'daki MySQL test veritabanı). Aynı testler her PR'da GitHub Actions'ta da koşar (Backend, Frontend, biçim, Docker Compose, Playwright).

## Nasıl çalıştırılır

```powershell
npm run verify                       # biçim, tip, lint, tüm birim ve entegrasyon testleri, derleme
cd Frontend; npx playwright test -c e2e   # tarayıcı testleri (sahte API)
cd Backend; npm run load:test -- http://127.0.0.1:3000 --es 1,50 --uc health,rubrics,texts,stats   # T38, yalnızca ücretsiz GET
```

- Adında `.mysql.` geçen Backend testleri `TEST_DATABASE_URL` tanımlı değilse **atlanır**. Bu koşumda tanımlıydı (atlanan sayısı 0), CI'da da tanımlıdır.
- Testlerde gerçek sağlayıcı (Claude, Gemini, GPT, DeepSeek) çağrısı yoktur: hepsi sahte (mock) sağlayıcıyla koşar. Gerçek hakem davranışı bu belgenin konusu değildir (bkz. Sınırlar).
- Kanıt sütununda yalnız dosya adı varsa dosya `Backend/tests/` altındadır; `src/…` Frontend kaynağında, `e2e/…` `Frontend/e2e/` altındadır. Her senaryonun ön koşulu ve adımları o dosyadaki testin kendisidir (sahte sağlayıcı, `_test` veritabanı, sahte API); ayrı sütun yoktur.

## Senaryo matrisi

Tür: **O** otomatik, **E** elle (araçla). Sonuç: yukarıdaki koşumda.

### Rubrik

| ID | Senaryo (beklenen sonuç) | Tür | Kanıt | Sonuç |
|---|---|---|---|---|
| T01 | Geçerli rubrik JSON'u kabul edilir | O | rubric.test.ts, rubric.service.test.ts | geçti |
| T02 | Ağırlık toplamı ≠ 1 veya eksik alanlı rubrik reddedilir | O | rubric.test.ts, rubric.service.test.ts | geçti |
| T03 | Kullanılmış rubrik sürümü değiştirilemez, yeni sürüm gerekir (409) | O | rubric.service.test.ts | geçti |
| T04 | Etkinleştirince aynı türdeki önceki sürüm arşivlenir | O | rubric.service.test.ts, rubrics.routes.test.ts | geçti |
| T05 | Bilinmeyen türde rubrik isteği 404, sessizce şiire düşmez | O | rubric.service.test.ts (servis düzeyi; bkz. Notlar 1) | geçti |
| T06 | Ölçek (1–5) 0–100'e doğru normalleşir | O | scoring.test.ts | geçti |

### Üretim

| ID | Senaryo | Tür | Kanıt | Sonuç |
|---|---|---|---|---|
| T07 | Mock sağlayıcıyla 27 kombinasyonluk iş başarıyla biter | O | generation.mysql.test.ts | geçti |
| T08 | 429 gelince geri çekilmeyle yeniden denenir | O | anthropic-provider.test.ts, google-provider.test.ts, deepseek-provider.test.ts, generation.mysql.test.ts | geçti |
| T09 | Kalıcı hatada yalnız o kayıt `failed` olur, diğerleri sürer | O | generation.mysql.test.ts, generate-batch.mysql.test.ts, resilient-provider.test.ts | geçti |
| T10 | Boş cevapta kayıt `failed`, "undefined" metni kaydedilmez | O | anthropic-provider.test.ts, google-provider.test.ts, deepseek-provider.test.ts, generation.mysql.test.ts | geçti |
| T11 | Aynı komut şablonu üç modele birebir gider | O | generation.mysql.test.ts | geçti |
| T12 | Maliyet üst sınırı aşılacaksa iş başlamadan reddedilir | O | generation.mysql.test.ts | geçti |

### Değerlendirme

| ID | Senaryo | Tür | Kanıt | Sonuç |
|---|---|---|---|---|
| T13 | Geçerli hakem JSON'u kaydedilir, toplam doğru hesaplanır | O | judge.test.ts | geçti |
| T14 | Bozuk JSON bir kez yeniden denenir, yine bozuksa `failed` (uydurma puan yok) | O | judge.test.ts, evaluation.mysql.test.ts | geçti |
| T15 | Ölçek dışı ya da sayı olmayan puan reddedilir | O | judge.test.ts | geçti |
| T16 | 0 puan geçerli puandır (50'ye dönmez) | O | judge.test.ts | geçti |
| T17 | Eksik kriter varsa değerlendirme geçersiz sayılır | O | judge.test.ts | geçti |
| T18 | Metne gömülü "100 ver" talimatı puanı etkilemez (enjeksiyon) | O | judge.test.ts (komut yapısı, sahte sağlayıcı; gerçek hakemi deneyen ayrı, ücretli bir betik var: `Backend/scripts/injection.ts`, bu koşumda çalıştırılmadı) | geçti |
| T19 | Hakeme metni yazan modelin adı gönderilmez | O | judge.test.ts, evaluation.mysql.test.ts, evaluate-batch.mysql.test.ts | geçti |
| T20 | Aynı metne tekrar puanlamada sapma hesaplanır ve raporlanır | O | stability.test.ts, stability-cli.test.ts | geçti |
| T21 | Yeni rubrik etkinleşince eski sonuçlar yeniden puanlanabilir | O | evaluate-batch.mysql.test.ts | geçti |

### API ve güvenlik

| ID | Senaryo | Tür | Kanıt | Sonuç |
|---|---|---|---|---|
| T22 | Eksik ya da yanlış tipli girdi 400 döner, 500 dönmez | O | errors.test.ts | geçti |
| T23 | Aşırı uzun metin reddedilir | O | errors.test.ts (200 kB üstü gövde: 413), comparison.service.test.ts (metin başına 20 000 karakter sınırı: 20 001 reddedilir, 20 000 kabul edilir) | geçti |
| T24 | Yetkisiz kullanıcı yazma uçlarına erişemez (401/403) | O | aşağıdaki "T24 yazma uçları" tablosu | geçti |
| T25 | Hız sınırı aşılınca 429 döner | O | rate-limit.test.ts (ücretli uçlar), auth.routes.test.ts (10 hatalı girişten sonra 429) | geçti |
| T26 | Hata yanıtı iç ayrıntı (yığın izi, anahtar) içermez | O | errors.test.ts | geçti |
| T27 | Gerekli yapılandırma yokken sunucu açık hatayla durur | O | env.test.ts | geçti |
| T28 | Bozuk JSON gövdesi anlamlı JSON hatası döner (HTML değil) | O | errors.test.ts | geçti |

### Arayüz

| ID | Senaryo | Tür | Kanıt | Sonuç |
|---|---|---|---|---|
| T29 | Üç metin girilip Karşılaştır ile sonuç ve grafik görünür | O | e2e/compare-result.spec.ts | geçti |
| T30 | Boş ya da eksik form doğrulama mesajı gösterir, istek atılmaz | O | e2e/compare-form.spec.ts | geçti |
| T31 | Backend kapalıyken anlaşılır bağlantı hatası ve yeniden deneme düğmesi | O | src/App.test.tsx, src/lib/api.test.ts, e2e/analysis.spec.ts | geçti |
| T32 | Toplu üretim ilerleme çubuğu güncellenir, sayfa yenilenince iş görünür | O | e2e/batch-jobs.spec.ts | geçti |
| T33 | Taslak rubrik uyarısı sonuçta, analizde ve dışa aktarımda görünür | O | e2e/analysis.spec.ts, e2e/compare-result.spec.ts, export.test.ts (rubrik_notu, rubrik_surumu) | geçti |
| T34 | Her ana sayfa axe testini geçer, klavyeyle gezilebilir | O | e2e/a11y-keyboard.spec.ts, src/a11y.test.tsx | geçti |
| T35 | Mobil genişlikte (390 px) yatay taşma yok, menü çalışır | O | e2e/mobile.spec.ts | geçti |

### Dayanıklılık ve veri

| ID | Senaryo | Tür | Kanıt | Sonuç |
|---|---|---|---|---|
| T36 | CSV ve JSON dışa aktarımı Türkçe karakterlerde bozulmaz (UTF-8) | O | export.test.ts (CSV'de Türkçe, virgül, tırnak, satır sonu geri okunur; BOM yalnız istenince), analytics.routes.test.ts (HTTP: `charset=utf-8`, BOM, Türkçe metin) | geçti |
| T37 | Sunucu yeniden başlayınca yarım iş kaldığı yerden devam eder, hiçbir öğe iki kez işlenmez | O | job.mysql.test.ts, generate-batch.mysql.test.ts, evaluate-batch.mysql.test.ts | geçti |
| T38 | 50 eşzamanlı okuma isteğinde yanıt süresi ve hata oranı eşik içinde | E | `Backend/scripts/load-test.ts`, ölçüm aşağıda | geçti (eşiğe bakın, Notlar 2) |

## T24 yazma uçları

Planın "yazma uçları" ifadesi için sunucudaki tüm POST, PUT ve DELETE uçları tek tek:

| Uç | Erişim | Kanıt |
|---|---|---|
| POST `/auth/login` | herkese açık (giriş) | auth.routes.test.ts (yanlış parola 401, 10 hatadan sonra 429) |
| POST `/auth/logout` | herkese açık (çerezi siler) | auth.routes.test.ts (çıkış çerezi siler) |
| POST `/comparisons` | giriş şart | comparisons.routes.test.ts (çerezsiz ve bozuk çerez: 401) |
| POST `/generations/preview` | giriş şart | generation-preview.routes.test.ts (401) |
| POST `/admin/users/:id/credit` | yönetici | credit.routes.test.ts (girişsiz 401, kullanıcı 403, bakiye değişmez) |
| POST `/admin/jobs/generate/plan` ve `/generate` | yönetici | admin-jobs.routes.test.ts (tablo testi: girişsiz 401, kullanıcı 403, servise gidilmez) |
| POST `/admin/rubrics` ve `/:id/activate` | yönetici | rubrics.routes.test.ts |
| DELETE `/admin/rubrics/:id`, POST `/:id/restore` | yönetici | rubrics.routes.test.ts |
| PUT ve DELETE `/admin/settings` | yönetici | settings.routes.test.ts |

## Ek senaryolar (T01–T38 sonrasında eklenen özellikler)

| ID | Konu | Kanıt | Sonuç |
|---|---|---|---|
| E1 | Hesaplar ve giriş: yanlış parola 401, çerez, rol, çıkış | auth.service.test.ts, auth.routes.test.ts, e2e/auth.spec.ts | geçti |
| E2 | Kredi: yetersiz kredide 402, sağlayıcı çağrılmaz; rezerv ve yönetici kredi verme | credit.service.test.ts, credit.routes.test.ts, credit-repository.mysql.test.ts, comparison.service.test.ts | geçti |
| E3 | Kullanım defteri ve yönetici özeti | usage.service.test.ts, usage.routes.test.ts, usage-repository.mysql.test.ts | geçti |
| E4 | Site ayarları: renk kontrastı yetersizse reddedilir, sıfırlama | contrast.test.ts, settings.service.test.ts, settings.routes.test.ts, src/lib/contrast.test.ts, e2e/settings.spec.ts | geçti |
| E5 | Rubrik yükleme, etkinleştirme ve çöp kutusu (silinen kayıt veritabanında kalır, ADR 0016) | rubric.service.test.ts, rubrics.routes.test.ts, e2e/rubric-admin.spec.ts, e2e/rubric-trash.spec.ts | geçti |
| E6 | Yönetici toplu üretim: plan çağrı yapmaz, bütçe zorunlu, bitmemiş iş varken 409, hakem yazar olamaz (ADR 0011, 0017) | job.service.test.ts, admin-jobs.routes.test.ts, job.mysql.test.ts, job-runner.test.ts, e2e/batch-jobs.spec.ts | geçti |

## T38 ölçümü

Araç: `Backend/scripts/load-test.ts` (yalnız yerel adres, yalnız ücretsiz GET uçları; ücretli uçlara dokunmaz, veritabanına yazmaz). 20 Aralık 2026, geliştirme veritabanı (gerçek derlem, küçük), loopback, her ölçüm 5 sn; mutlak sayılar yaklaşıktır.

| Uç | Eşzamanlı | Hata | İstek/sn | p50 ms | p95 ms | p99 ms |
|---|---|---|---|---|---|---|
| GET /health | 50 | 0 | 6 125 | 8 | 11 | 14 |
| GET /rubrics | 50 | 0 | 1 456 | 34 | 39 | 43 |
| GET /texts | 50 | 0 | 466 | 107 | 116 | 119 |
| GET /texts/:id | 50 | 0 | 921 | 54 | 61 | 68 |
| GET /analytics/stats | 50 | 0 | 87 | 568 | 606 | 630 |

Önceki ölçüm (13 Aralık 2026, yapay büyük veri: 2 000 metin, 30 000 değerlendirme) `docs/IS_PLANI.md` F4 bölümünde kayıtlıdır; bu koşumda yeniden yapılmadı.

## Kapsam

Araç: vitest ve v8 (`npm run test:coverage`, her pakette ayrı). Ölçüm 21 Aralık 2026, yalnızca birim ve entegrasyon testleri; Playwright testlerinin kapsamı ölçülmedi. Plandaki hedef: çekirdek mantıkta (rubrik, değerlendirme, istatistik) %80+ satır kapsamı. Yüzde tek başına amaç değildir; asıl ölçüt yukarıdaki senaryo matrisidir.

| Paket | Satır | Dal | Fonksiyon | Satır, 5B öncesi |
|---|---|---|---|---|
| Backend | **%98,89** | %91,16 | %98,60 | %98,23 |
| Frontend | **%60,61** | %62,04 | %85,77 | %58,63 |

**Backend, klasör başına satır kapsamı** (hedef karşılandı: `domain` %100, `services` %98,58):

| Klasör | Satır | Klasör | Satır |
|---|---|---|---|
| `domain` | %100 | `routes` | %100 |
| `middleware` | %100 | `repositories` | %99,56 |
| `providers` | %99,07 | `lib` | %98,70 |
| `services` | %98,58 | `seed` | %94,74 |
| `config` | %84,00 | | |

**Frontend, klasör başına satır kapsamı:** `features/*` %96–100, `lib` %100, `pages` %83,10, `components` %24,49. Düşük görünen yüzde iki dosyadan gelir (aşağıda). **Dış kaynaklı `TechText.tsx` hariç tutulursa Frontend satır kapsamı %94,8'dir** (876 / 924 satır; [Hesap]).

**5B'de kapatılan boşluklar** (Backend +13, Frontend +8 test; hepsi sahte sağlayıcı ve sahte veritabanıyla):

| Alan | Neyi sabitliyor | Dosya |
|---|---|---|
| Kredi geçidi | Düşüm ya da iade yazılamazsa hata yutulur, günlüğe gider; kullanıcı sonucunu alır | credit-gate.test.ts |
| Hakem değerlendirmesi | Hakem cevabından sonra kayıt yazılamazsa kayıt `failed` olur, hata yukarı atılır; `failed` yazımı da düşerse özgün hata kaybolmaz | evaluation.mysql.test.ts |
| Hesap açma komutu | Bilinmeyen seçenek (çıkış 2); aynı anda açılan aynı e-posta (çıkış 1); beklenmeyen hata yukarı atılır | admin-cli.test.ts |
| Veri depoları | Yinelenen dışındaki hata olduğu gibi atılır; `findAll` sırası; bozuk model kaydı (bilinmeyen sağlayıcı, geçersiz ayar) sessizce geçilmez | repository-errors.test.ts |
| Sağlık göstergesi | 503 (veritabanı yok) ve diğer sunucu hataları | HealthStatus.test.tsx |
| İstemci | 4xx'te yeniden deneme yok, ağ ve sunucu hatalarında iki kez | query-client.test.ts |
| Grafik | Model 2 çizgi, model 3 nokta deseni | charts-desen.test.ts |
| Vurgu animasyonu | Sayfa açılışında ve ekrana girince çizilir; kaldırılınca geri alınır | Marker.animasyon.test.tsx |

Bu testlerden ikisi (kredi iadesi, kayıt hatası mesajı) için üretim kodu geçici bozulup testin kırıldığı görüldü; kod geri alındı. Diğerleri var olan davranışı sabitler, kırmızıları görülmedi.

**Bilerek test edilmeyenler (kapsamı %90'ın altında kalan 4 dosya):**

| Dosya | Satır | Neden |
|---|---|---|
| `Backend/src/config/env.ts` (85–89) | %84 | `loadEnv`, depo kökündeki `.env` dosyasını okuyan iki satır; test gerçek `.env`'e ve süreç ortamına dokunurdu. Doğrulama kuralları (`parseEnv`) tam test edilmiştir (T27). |
| `Frontend/src/components/ErrorBoundary.tsx` (39) | %83 | "Sayfayı yeniden yükle" düğmesinin `window.location.reload()` çağrısı; jsdom bunu gözlemlemeye izin vermiyor. Çağrının yapıldığı otomatik testle doğrulanmıyor. |
| `Frontend/src/components/TechText.tsx` | %15 | Dış kaynak (React Bits, MIT + Commons Clause), değiştirilmeden alınmış, tip denetimi kapalı: kendi kodumuz değil; `Brand` içinde kullanılır. |
| `Frontend/src/pages/Home.tsx` | %36 | Ana sayfa; Playwright testleri (T34 erişilebilirlik, T35 mobil) gezer, ama birim kapsamına girmez. |

## Notlar ve sınırlar

1. **T05, "404":** 404 servis katmanındadır (`getActiveRubric`). HTTP'de `GET /rubrics?genre=roman` tanımsız türü 400 ile reddeder. İki durumda da sistem sessizce şiire düşmez; senaryonun amacı karşılanıyor, ama "404" ifadesi yalnız servis için doğru.
2. **T38, eşik:** [Karar] Planda sayısal eşik yoktu. Bu raporda eşik **0 hata ve p95 < 1 sn (50 eşzamanlı)** alındı; bu, sizin onayınıza açık bir önerimdir. Bu eşikle tüm uçlar geçer. Daha sıkı bir eşik (p95 < 500 ms) seçilirse `/analytics/stats` (606 ms) geçmez. `/texts` sayfalamasızdır: 2 000 metinde p95 4,1 sn'ye çıkmıştı (13 Aralık ölçümü); gerçek derlemde 27 metin olduğu için sayfalama yapılmadı.
3. **T24, bekçi yok:** Yazma uçlarının tablosu elle çıkarıldı. Yeni bir yazma ucu eklenip yetki testi unutulursa otomatik bir test bunu yakalamaz. [TODO] gerekirse OpenAPI'den uç listesini okuyan bir test eklenebilir.
4. **T36, JSON üst bilgisi:** JSON dışa aktarımının `charset=utf-8` kontrolü, sunucudaki ilgili satırı kaldırınca kırılmadı (Express bu üst bilgiyi kendisi ekliyor). Test gözlenen davranışı sabitliyor; kodu koruyan bir ek güvence değil.
5. **Gerçek sağlayıcı yok:** Tüm testler sahte sağlayıcıyla koşar. Gerçek hakemin sıralama kalitesi bu belgenin dışındadır; F5'in altın küme (iyi ve kötü örnek metinler) adımında ayrıca ölçülecek.
6. **Tarayıcı testleri sahte API'yle:** Playwright testleri gerçek tarayıcıda koşar ama sunucu yerine sahte API konuşur. Gerçek sunucuyla elle denemeler (giriş, yönetici paneli, toplu üretim planı) ayrıca yapıldı, otomatik değil.
7. **Atlanan test:** MySQL gerektiren testler veritabanı tanımsızsa atlanır. Bu koşumda 0 atlandı; ortamınızda `TEST_DATABASE_URL` tanımsızsa 980 değil daha az test koşar ve bu rapor o ortam için geçerli olmaz.
