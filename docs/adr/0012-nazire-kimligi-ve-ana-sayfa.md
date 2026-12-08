# ADR 0012: Nazire adı, "Ferah" paleti ve ana sayfa

**Durum:** Kabul · **Tarih:** 2026-12-07 · **Yerini aldığı:** ADR 0008 (Yön C: kum, kakao, mavi)

## Bağlam

F3'te dört sayfa Yön C ile kodlandı (ADR 0008). Kullanıcı sonucu "çok düz, fabrika işi" buldu ve sitenin bir ana sayfayla değil Karşılaştır ekranıyla açılmasını sorun olarak gördü. 25 Kasım - 7 Aralık 2026 arasında `tasarim-taslaklari/` klasöründe (git'te değil) yedi ayrı ana sayfa taslağı denendi: basamaklı hero, koyu mor ve koyu "Ocean" landing, edebi-akademik koyu, açık mavi ve "Ferah". Kullanıcı son taslağı (`ana-sayfa-ferah.html`) seçti.

## Karar

1. **Sitenin adı Nazire.** Divan edebiyatında bir şiire aynı vezin ve kafiyeyle yazılan karşılık şiir; projede üç model aynı komutla yazar, hakem karşılaştırır. Logoda yalnızca "Nazire", sekme başlığında "… · Nazire", rapor ve sunumda "Nazire: Yapay Zekâ Destekli Edebi Analiz Platformu". TÜBİTAK formundaki resmî proje adı değişmez.
2. **Palet "Ferah"** (kullanıcının verdiği): turuncu #CE6618 = eylem, mavi #2187D4 = bilgi, sarı #EDED1C = yalnızca vurgu, zemin #F1F1F8, yazı #281A1C. Turuncu ve mavi küçük yazıda yetersiz (zeminde 3,37:1 ve 3,41:1), bu yüzden türetilen tonlar kullanılır: düğme #b4561a (beyaz yazıyla 4,90:1), turuncu yazı #9c4c12, mavi yazı #17639f, form kenarlığı #857679 (3,84:1). Değerler `Frontend/src/index.css` içindeki `@theme` bloğundadır; sınıf adları değişmediği için diğer sayfalar renkleri otomatik alır.
3. **Yazı tipleri:** başlıklar ve edebi metin Lora, gövde Inter. Crimson Pro kaldırıldı.
4. **Ana sayfa `/` adresinde**, Karşılaştır `/karsilastir` adresine taşındı. Bölümler: hero (sarı vurgu anime.js ile çizilir), kayan yazılar, üç özellik kartı, şiir rubriğinin gerçek ölçütleriyle temsilî örnek analiz kartı (temsilî olduğu kartta yazar), animasyonlu sık sorulanlar, çağrı.
5. **Menü:** oval, yapışkan; site adı React Bits TechText ile (vendored, `components/TechText.tsx`, MIT + Commons Clause; projenin katı tip kuralı yüzünden o dosyada tip denetimi kapalı). Dar ekranda açılır menü (Esc ile kapanır).
6. **Hareket:** anime.js 4 (MIT). "Hareketi azalt" açıksa ve testlerde (jsdom) animasyon yok, içerik tam görünür. Kayan yazılar fareyle üstüne gelince durur.

## Alternatifler

| Seçenek | Neden seçilmedi |
| --- | --- |
| Yön C'de kalıp yalnızca düzeni değiştirmek | Kullanıcı renkleri de değiştirmek istedi |
| Koyu mor / koyu Ocean landing (React Bits esinli) | Kullanıcı: "çok teknolojik, sitem edebi-akademik" |
| Doğal palet (pas, ten, krem) ve palet B (lacivert-kehribar) | Denendi, kullanıcı Ferah'ı seçti |
| GSAP (SplitText, InertiaPlugin) | Taslaklarda kullanıldı; sitede anime.js zaten kurulu, iki animasyon motoru gereksiz |

## Sonuçlar ve açık konular

- Model renkleri (#b84f00 turuncu, #00785a yeşil, #a8508a pembe) değişmedi; 1. modelin turuncusu yeni eylem turuncusuna yakın. Grafiklerde karışıklık yaratıp yaratmadığı Analiz sayfası yeniden tasarlanırken değerlendirilecek **[TODO]**.
- Üretim paketi 511 kB'tan 579 kB'a büyüdü (anime.js, TechText, Lora); rota bazlı kod bölme hâlâ yapılacak **[TODO]**.
- **Diğer dört sayfa (7 Aralık 2026)** ana sayfanın diline çekildi: ortak sayfa başlığı (`PageHeader`: küçük etiket, serif h1, fosforlu kalemle işaretli sözcük, açıklama), beyaz özet kartları (`.stat`), süzgeç çubuğu (`.toolbar`), makale tarzı tablo (dolgusuz başlık, üstte ve altta koyu çizgi), mavi ısı tablosu, Hakkında bölümü iki sütun, sayfa açılışında bölümlerin sırayla gelmesi. Sayfa içeriği, h1 adları ve rotalar değişmedi; 1280 ve 390 pikselde 5 sayfada axe 0 ihlal. Karşılaştır sonuç görünümü gerçek tarayıcıda görülmedi (ücretli çağrı gerekir), yalnızca testlerle denendi.
