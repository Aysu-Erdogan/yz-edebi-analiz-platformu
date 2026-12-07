# Karşılaştır sayfasında "yazdır": tasarım (kısa)

**Tarih:** 7 Aralık 2026 · **Durum:** Onaylandı (kullanıcı, sohbette) · **Boyut:** küçük özellik (bir backend ucu + bir sayfa değişikliği)

## Amaç ve neden

Karşılaştır sayfasında metinler yalnızca yapıştırılıyor; oysa projenin asıl fikri aynı komutla üç modelin yazması. Ziyaretçi tür ve temayı seçsin, yapay zekâya sitenin içinden yazdırsın, sonra aynı sayfada puanlatsın. Kopyala-yapıştır olmasın. Ayrı bir "Metin üret" sayfası **istenmedi**: fazladan sayfa kafa karıştırır (kullanıcı).

## Hedefler

- Her metin kartında (A, B, C) seçili modele "Bu modele yazdır"; üstte tek tıkla "Üç modele de yazdır" (A Claude, B ChatGPT, C Gemini).
- Yazdırılan metin kartın alanına dolar; yapıştırma yolu aynen durur. Ardından mevcut "Karşılaştır" puanlar.
- Aynı komut: tür ve tema sayfanın üstündeki mevcut seçimlerden, komut metni mevcut son "generate" şablonundan.

## Hedef dışı (bilerek)

- Ayrı "Metin üret" sayfası, menü değişikliği.
- Yazdırılan metni "üretilen" olarak saklamak, kayıt defterine (`generations`) yazmak, araştırma analizine katmak.
- Çoklu tekrar (replicate), toplu iş, ilerleme çubuğu (toplu üretim T32 ile F4'te).
- Hakemi (DeepSeek) yazar olarak seçmek: yazarlar yalnızca yazar, hakem yalnızca hakem.

## Anti-hedef (başarısızlık sayılır)

- Ziyaretçi denemeleri araştırma verisine (model ortalamaları, dışa aktarım) karışırsa. Gerekçe: `evaluations` yalnızca `generationId` dolu metinleri analize alıyor; Karşılaştır'ın "elle girilen" kaydı bu yüzden temiz kalıyor.
- Yazdır düğmesi para harcayıp sonucu kullanıcıya göstermezse ya da hata mesajını yutarsa (ADR 0004: sessiz yedek yok).

## Kısıtlar

- Uç ücretlidir ve F4'e kadar herkese açıktır (Karşılaştır ucuyla aynı karar; platform gerçek kullanıma açılmayacak). Yönetici girişi ve hız sınırı F4'te ikisine birden gelir.
- Model listesi veridir (ADR 0010): sağlayıcıdan etkin modeli `provider_models` tablosundan bulur, koda model adı gömülmez.
- Çağrı başına tahmini maliyet üst sınırı sunucuda sabit (aşılırsa çağrı yapılmaz).
- Hakem metnin modelini görmez; etiket yalnızca ekranda ve kayıtta durur (mevcut davranış).

## Yaklaşımlar ve seçim

1. **Yeni küçük uç, kayıt yok (seçildi).** `POST /api/v1/generations/preview`: komutu doldurur, seçilen sağlayıcının etkin modelini çağırır, metni geri verir; veritabanına yazmaz. Veri karışmaz, çift kayıt olmaz. Ödün: ziyaretçi üretimi kayıt defterinde görünmez, maliyet yalnızca ekranda yazılır.
2. Mevcut `GenerationService.generate`'i kullan. Reddedildi: her çağrıyı `generations`/`texts`'e "üretilen" yazar, araştırma verisini karıştırır.
3. Üret sayfası + "Puanlamaya taşı". Reddedildi: ayrı sayfa istenmedi; metinler kopyalanır.

## Tasarım

**Backend.** `POST /api/v1/generations/preview` gövde: `{ genre, theme, provider }`, `provider` ∈ `anthropic | openai | google` (hakem sağlayıcısı kapsam dışı). Servis sırası: doğrula (tür, tema `generationVars` ile) → sağlayıcının etkin tek modelini bul (yok ya da birden fazlaysa 503, hakemdeki gibi) → son "generate" şablonunu doldur → tahmini maliyet üst sınırını denetle → `withResilience(...).generateText` → `{ provider, model, text, inputTokens, outputTokens, costUsd }`. Sağlayıcı hatası açık mesajla döner (metin uydurulmaz); yarım kalan cevap (ADR 0004) hatadır.

**Arayüz.** Karşılaştır sayfası. Her kartta "Bu modele yazdır" (model seçili değilse devre dışı ve nedeni yazılı). Üstte "Üç modele de yazdır": etiketleri Claude, ChatGPT, Gemini yapar ve üçünü paralel çağırır. Dolu alanı ezecekse onay sorar. Bekleme sırasında "Beklemeyi bırak" (iptal: yalnızca tarayıcıda keser, sunucu ücretli işi sürdürebilir). Ekranda yazdırma maliyeti tek satır. Hata kartta kalır, diğer alanlar korunur. Yazdırılan metin düzenlenebilir.

**Testler.** Servis: model yok/çok, sağlayıcı hatası, maliyet sınırı, dönen metin ve "hiçbir şey kaydedilmez". Uç: zarf ve doğrulama hatası. Sayfa: yazdırınca alan dolar, hata ve iptal yolu, onay. Gerçek ücretli çağrı yalnızca kullanıcı onayıyla (`Evet, çalıştır`).

## Oluşturucuya kalanlar

Uç adı ve gövde alanlarının son hali, maliyet üst sınırının sayısı (öneri: $0,25), "Beklemeyi bırak" için mevcut bileşenlerin yeniden kullanımı, OpenAPI'ye ekleme.
