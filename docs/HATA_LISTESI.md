# Hata listesi ve regresyon turu

Hazırlanma tarihi: 21 Aralık 2026 (F5, dilim 5D). Bu belge bilinen sorunların tek listesidir: her satır ya **kapandı**, ya **bilerek bırakıldı** (gerekçesiyle), ya da **açık** (kimin neyi yapacağıyla). Kaynaklar: `docs/TEST_RAPORU.md` "Notlar ve sınırlar", ADR'lerdeki `[TODO]` satırları, GitHub'daki açık PR ve issue'lar ve bu dilimdeki gerçek tarayıcı turu.

Etki: **yüksek** = veri kaybı, güvenlik ya da yanlış bilimsel sonuç; **orta** = kullanıcı yanlış bilgiyle kalır ya da sonuç tekrarlanamaz; **düşük** = görünüş, tutarlılık, rahatsızlık.

## Özet

| Durum | Sayı |
|---|---|
| Kapandı | 7 (H01–H04, H13, H15, H20) |
| Bilerek bırakıldı | 8 (H05–H12) |
| Açık | 8 (H14, H16–H19, H21–H23); bunların 3'ü sizin kararınız ya da işiniz (H16, H17, H19) |
| Açık ve yüksek etkili | 0 |

## Liste

| No | Sorun | Etki | Durum | Not |
|---|---|---|---|---|
| H01 | Kütüphane sayfası "üretim yalnızca komut satırından yapılır" diyordu; oysa 4B-2'den beri yönetici panelinden de yapılıyor | düşük | **Kapandı** | Metin güncellendi. Test: `Library.test.tsx`. Gerçek tarayıcı turunda bulundu. |
| H02 | Yönetim sayfasındaki "Türe göre" tablosu tür anahtarını (`siir`) gösteriyordu | düşük | **Kapandı** | Okunur ad ("Şiir") gösteriliyor. Test: `UsagePanel.test.tsx` (önce kırmızı görüldü). Gerçek tarayıcı turunda bulundu. |
| H03 | Gizli parola istemi (`npm run admin`) otomatik testle çalıştırılmadı | düşük | **Kapandı** | Hesaplar gerçek terminalde bu istemle açıldı (20 Ara 2026), giriş çalıştı. ADR 0013'teki `[TODO]` bu yüzden kalkar. |
| H04 | `npm audit`: Backend ve Frontend'de yüksek açık | yüksek | **Kapandı** | 21 Ara 2026 ölçümü: iki pakette de 0 açık (effect açığı #30'da kapatıldı). |
| H05 | Girişsiz ziyarette tarayıcı konsolunda 401 satırı (`/auth/me`) | düşük | Bilerek bırakıldı | Oturum yoksa uç 401 döner, arayüz bunu "giriş yok" sayar. Zararsız. Düzeltmek ucun sözleşmesini değiştirir. Geliştirme sunucusundaki "iptal edilmiş istek" satırları React'ın çift çalıştırmasındandır, üretim paketinde yoktur. |
| H06 | `SESSION_SECRET` tanımsızken her sunucu yeniden başlatması girişleri düşürür | düşük | Bilerek bırakıldı | Açılışta uyarı verir, README ve ADR 0013'te yazılı. Kalıcı çözüm `.env`'e sabit anahtar yazmak (sizin işiniz; `.env`'e dokunmuyorum). |
| H07 | Çıkış sunucuda oturumu iptal etmez; çalınmış çerez 8 saat geçerli | orta | Bilerek bırakıldı | ADR 0013. Site yayınlanmayacak (yerel demo). Yayınlanırsa oturum tablosu gerekir. |
| H08 | Parola değiştirme ve kurtarma komutu yok | düşük | Bilerek bırakıldı | ADR 0013: hesap silinip yeniden açılır. Parola alt sınırı geliştirme için 6'ya indirildi; canlıya almadan önce 12'ye dönmeli. |
| H09 | Hız sınırı sayacı bellekte; sunucu yeniden başlayınca sıfırlanır | düşük | Bilerek bırakıldı | ADR 0013. Tek süreçli yerel demo için yeterli. |
| H10 | `/texts` sayfalamasız (2 000 metinde p95 4,1 sn) | düşük | Bilerek bırakıldı | Gerçek derlemde 36 metin var. Derlem yüzlerce metne çıkarsa sayfalama eklenir. |
| H11 | Üretim paketi 579 kB, rota bazlı kod bölme yok | düşük | Bilerek bırakıldı | ADR 0012. Yerel demoda fark edilmez. |
| H12 | Test raporu kapsamında bilerek test edilmeyenler: `env.ts` `loadEnv`, `ErrorBoundary` yeniden yükle düğmesi, `TechText.tsx`, `Home.tsx` | düşük | Bilerek bırakıldı | Gerekçeleri `docs/TEST_RAPORU.md` "Kapsam" bölümünde. |
| H13 | Yeni bir yazma ucuna yetki testi unutulursa yakalayan otomatik test yok (T24) | orta | **Kapandı** | 22 Ara 2026: `write-guards.test.ts`. `/admin/` altındaki her uç girişsiz 401, kullanıcıyla 403 dönmeli; diğer yazma uçları testte bilerek sınıflandırılmalı. Üç korumayı tek tek bozarak testin yakaladığı görüldü. |
| H14 | Oturum 8 saatte biterse açık formda ilk ücretli istek 401 alır; giriş sayfasına otomatik yönlendirme yok | düşük | **Açık** | Form silinmez, hata kartında sunucu mesajı görünür. Küçük/orta iş; halka açık üyelik (F8) ile birlikte ele alınabilir. |
| H15 | Hakemin gerçek model sürümü kaydedilmiyor (`deepseek-flash` bir takma ad) | orta | **Kapandı** | 22 Ara 2026: DeepSeek’in döndürdüğü `model` ve `system_fingerprint` her yeni puanın ham cevabına yazılıyor. `model` takma adı tekrarlıyor, ayırt edici olan parmak izi. Eski puanlarda yok; sınırlılık olarak raporda yazılmalı. ADR 0011. |
| H16 | DeepSeek hizmet şartları ve veri saklama koşulları okunmadı | orta | **Açık** | ADR 0011. **Sizin işiniz** (etik/veri konusu, danışmanla birlikte). Hakeme yalnızca tür, tema, rubrik ve metin gider; kişisel veri yoktur. |
| H17 | Tek hakem yöntemi formda yok (formdan sapma) | orta | **Açık** | ADR 0011. **Sizin işiniz:** danışmanla teyit, raporda gerekçe. |
| H18 | `npm run batch -- puanla` hâlâ `--hakemler` istiyor; varsayılan hakem ataması yok | düşük | **Açık** | ADR 0011. Küçük iş. |
| H19 | T38 eşiği (0 hata, p95 < 1 sn) ve `TechText.tsx`'in kapsam hesabından çıkarılması onayınızı bekliyor | düşük | **Açık** | **Sizin kararınız.** Eşik önerim raporda yazılı. |
| H20 | Ana sayfada "Öykü", sitenin her yerinde "Hikâye" yazıyor | düşük | **Kapandı** | 23 Ara 2026: başvuru formunda "Hikâye" geçtiği için ana sayfadaki yazılar "Hikâye" yapıldı (kullanıcı teyidi). Kılavuz ekran görüntüleri yeniden üretildi. |
| H21 | Geliştirme veritabanında çöp kutusu denemesinden kalan `deneme-1` rubriği (20 Haz 2027'ye kadar çöpte) | düşük | **Açık** | Veri, kod değil. Geri alma ya da silme sizin onayınızla; bırakılırsa zararsız. |
| H22 | 2 açık Dependabot PR'ı (#39, #40): TypeScript 6→7; CI'da kırmızı | düşük | **Açık** | 23 Ara 2026: küçük/yama grupları (#36, #51, #56) ve helmet 9 (#41) birleştirildi. Öneri: TypeScript 7 yazılım dondurmadan (10 Oca) önce alınmasın. |
| H23 | GitHub'da issue #6 (F4) açık, F4 bitti | düşük | **Açık** | Kapatmak sizin onayınızla. |

## Regresyon turu (21 Aralık 2026, yerel)

| Ne | Sonuç |
|---|---|
| `npm run verify` (biçim, tip, lint, tüm testler, derleme) | Geçti: Backend 84 dosya / 980 test, Frontend 30 dosya / 271 test |
| Playwright (gerçek tarayıcı, sahte API) | 88/88 geçti |
| Gerçek sunucu, gerçek tarayıcı, girişsiz: ana sayfa, kütüphane, analiz, rubrik, giriş, 404 sayfası, olmayan metin | Hepsi açıldı; H01 ve H05 dışında sorun yok |
| `/karsilastir` ve `/yonetim` girişsiz | Giriş gerekli sayfası ve giriş sayfasına yönlendirme çalışıyor |
| Yönetici girişi: yönetim paneli (kullanım, kredi, site ayarları, rubrik, çöp kutusu, toplu üretim, son işler) | Tüm kartlar yüklendi; H02 bulundu. Mobil genişlikte (375 px) yatay taşma yok |
| Çıkış | Giriş sayfasına döner; `auth/me` ve yönetici ucu 401 |
| Kullanıcı (member) girişi | Karşılaştır'a gider; `/yonetim` "Yetki yok" gösterir; yönetici uçları 403 |

**Bilerek yapılmayanlar:** Karşılaştır, Yazdır ve toplu üretim "Başlat" düğmelerine basılmadı (ücretli çağrı; testlerde sahte sağlayıcıyla denenir). Geliştirme veritabanına yazan bir deneme yapılmadı. Docker Compose ile tam kurulum bu turda elle denenmedi; her PR'da CI'daki "Docker Compose (derleme ve açılış)" kontrolü bunu koşar. Kullanılabilirlik denemesi ayrı bir maddedir (5E).
