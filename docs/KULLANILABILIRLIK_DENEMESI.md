# Gayriresmî kullanılabilirlik denemesi

Hazırlanma tarihi: 21 Aralık 2026 (F5, dilim 5E). Bu belge, projeyi hiç görmemiş 3–5 kişiyle yapılacak kısa bir deneme için görev kâğıdı, gözlem şablonu ve danışman mesajı taslağıdır. **Deneme henüz yapılmadı;** sonuç bölümü boştur ve denemeden sonra doldurulur.

Amaç: sitenin, size sormadan kullanılıp kullanılamadığını görmek. Bu bir araştırma verisi toplama ya da kullanıcı çalışması değildir; **arayüzü sınayan bir yoklamadır**. Bulgular `docs/HATA_LISTESI.md`'ye yeni satır olarak girer.

## Kurallar (hepsi zorunlu)

1. **Kişisel veri yok.** Ad, e-posta, telefon, yaş, bölüm, fotoğraf yazılmaz. Katılımcılar yalnızca **K1, K2, K3…** diye anılır.
2. **Kayıt yok.** Ses, görüntü ya da ekran kaydı alınmaz. Not, bu belgedeki şablona elle yazılır; denemeden sonra katılımcıyla eşleştirilebilecek hiçbir şey (kâğıt, mesaj, isim listesi) tutulmaz.
3. **Katılımcı kendi metnini yazmaz.** Karşılaştır sayfasına girilen metinler veritabanına "elle giriş" olarak yazılır (planın F8 maddesi; kodda `source: 'manual'`). Bu yüzden 5. görevde yalnızca aşağıdaki iki örnek metin kullanılır; katılımcının kişisel bir şiiri ya da yazısı veritabanına girmez.
4. **Gerçek hesap yok.** Giriş, sahte hesaplardan biriyle (`kullanici1@example.com`) yapılır. Parolayı katılımcıya **siz söylersiniz**, kâğıda ya da belgeye yazılmaz.
5. **Yardım yok.** Katılımcı takılırsa ipucu vermezsiniz. "Ne yapmayı bekliyordunuz?" diye sorabilirsiniz. İki dakika boyunca ilerleyemezse görevi "yapamadı" yazın ve sıradaki göreve geçin.
6. **Test edilen siz değilsiniz, site.** Katılımcıya bunu açıkça söyleyin: "Takıldığınız her yer sitenin eksiği, sizin değil."

## Danışman teyidi

Plan (bölüm 15) insan katılımcı içeren adımların danışmanla yazılı teyit edilmesini öneriyor. Bu deneme planın koşuluna (veri toplamadan, kişisel veri olmadan) uyuyor, ama yine de denemeden önce aşağıdaki mesajı göndermeniz iyi olur. Göndermek size kalır; ben göndermem.

> Hocam merhaba, platformun arayüzünü sınamak için 3–5 kişiyle yaklaşık 15 dakikalık gayriresmî bir deneme yapmak istiyorum. Amaç, sitenin kullanımının anlaşılır olup olmadığını görmek; araştırma verisi toplamıyorum. Katılımcıların adı, iletişim bilgisi ya da başka kişisel verisi alınmayacak, ses ya da ekran kaydı yapılmayacak; yalnızca "şu görevde takıldı" gibi anonim notlar tutacağım ve bulguları arayüzdeki hataların listesine ekleyeceğim. Katılımcılar kendi metinlerini girmeyecek, yalnızca benim verdiğim örnek metinleri kullanacak. Etik kurul onayı çıkmadan bu denemeyi yapmamda bir sakınca var mı? Teşekkür ederim.

Yanıt gelene kadar denemeyi beklemek güvenli taraftır.

## Hazırlık listesi (deneme günü, her katılımcıdan önce)

- [ ] Backend ve Frontend geliştirme sunucuları açık, ana sayfa yükleniyor.
- [ ] Tarayıcıda **giriş yapılmamış** (gerekirse çıkış yapın) ve masaüstü genişliğinde.
- [ ] `kullanici1@example.com` hesabında kredi var (Yönetim sayfasından görülür); yoksa 5. görev 402 verir.
- [ ] Görev 3'ün doğru cevabını önceden kendiniz sayfadan bulup yazdınız (aşağıda).
- [ ] Bu belge ve boş bir gözlem şablonu kâğıtta ya da ikinci bir pencerede hazır.

Maliyet: yalnızca 5. görev ücretli çağrı yapar (2 metin = 2 hakem çağrısı, katılımcı başına yaklaşık $0,006 [Hesap: tek hakem çağrısı ≈ $0,003]). İsterseniz 5. görevi atlayabilirsiniz.

## Katılımcıya okunacak giriş (kısa)

"Bu site yapay zekâ modellerinin yazdığı Türkçe metinleri puanlıyor. Sizi değil siteyi sınıyoruz. Aşağıdaki görevleri sırayla deneyin ve ne düşündüğünüzü yüksek sesle söyleyin. Takılırsanız ben yardım etmeyeceğim, bu da sitenin eksiğini göstermem için gerekli. İstediğiniz an bırakabilirsiniz. Hiçbir kişisel bilginiz yazılmıyor, kayıt alınmıyor."

## Görevler

Her görev için katılımcıya yalnızca **kalın** cümleyi okuyun.

| No | Görev | Neye bakıyoruz | Başarı ölçütü |
|---|---|---|---|
| 1 | **Bu sayfaya 10 saniye bakın, sonra bana sitenin ne işe yaradığını anlatın.** | Ana sayfa amacı anlatıyor mu? | Cevapta "yapay zekâ metinlerini puanlıyor/karşılaştırıyor" fikri var |
| 2 | **Üretilmiş bir şiiri bulun, açın ve ona verilen toplam puanı söyleyin.** | Menü adları ("Üretim ve Kütüphane"), filtre, metin sayfası | Bir şiir sayfasını açıp toplam puanı doğru okur |
| 3 | **Sonuçlar sayfasında, hangi yapay zekâ modelinin genel olarak daha yüksek puan aldığını bulun ve nereden gördüğünüzü gösterin.** | Analiz sayfasındaki grafik ve tablo anlaşılıyor mu? | Doğru modeli (önceden bulduğunuz cevap) ve dayandığı grafik ya da tabloyu gösterir |
| 4 | **Rubrik sayfasından şiir için kullanılan ölçütlerden birini seçin ve kendi cümlelerinizle ne anlama geldiğini anlatın.** | Rubrik açıklamaları anlaşılır mı, tür seçimi bulunuyor mu? | Bir kriteri bulur ve anlamını kabaca doğru söyler |
| 5 | **Giriş yapın (parolayı size söylüyorum). Karşılaştır sayfasında aşağıdaki iki metni yapıştırıp puanlatın ve hangisinin daha yüksek puan aldığını söyleyin.** | Giriş, form, bekleme, sonuç ekranı | Giriş yapar, iki metni girer, sonucu okur. *İsteğe bağlı, ücretli.* |
| 6 | **Tarayıcı penceresini dar (telefon boyutu) yapıyorum. Menüden Karşılaştır sayfasına gidin.** | Mobil menü bulunuyor mu, düzen taşmıyor mu? | Menüyü açar ve sayfaya ulaşır |

**Görev 5 örnek metinleri** (benim yazdığım iki kısa metin; kişisel bir şey içermez):

- **Metin A:** "Sonbahar bir yaprakla başlar, / sessizce düşer sokağın ortasına. / Kimse bakmaz, yine de güzeldir."
- **Metin B:** "Hava soğuk. Yapraklar düştü. Ben eve gittim. Çay içtim. Akşam oldu."

(Beklenti: A'nın B'den yüksek puan alması; bu bir doğrulama değil, yalnızca katılımcıya okuyacağı bir sonuç vermek içindir. Hakemin ne verdiği bu deneme için önemli değildir.)

**Görev 3 doğru cevabı (denemeden önce siz doldurun):** ____________________

## Gözlem şablonu (her katılımcı için bir kopya)

**Katılımcı:** K__  ·  **Bilgisayar/yazılım alanından mı?** E / H  ·  **Tarih:** __ Aralık 2026

| Görev | Sonuç (kendi başına / yardımla / yapamadı) | Yaklaşık süre (dk) | Takıldığı ya da duraksadığı yer | Söylediği kısa söz |
|---|---|---|---|---|
| 1 | | | | |
| 2 | | | | |
| 3 | | | | |
| 4 | | | | |
| 5 | | | | |
| 6 | | | | |

**Sonda sorular** (yanıtı kısa not edin):

1. 1'den 5'e, siteyi kullanmak ne kadar kolaydı? (1 çok zor, 5 çok kolay): ___
2. En kafa karıştırıcı yer neresiydi?
3. Anlamadığınız bir terim ya da düğme var mıydı?
4. Siteden bir şeyi değiştirebilseydiniz ne olurdu?

## Bulgular nasıl işlenir

1. Aynı yerde **2 ya da daha fazla** katılımcı takıldıysa bulgu **düzeltilecekler** listesine girer; tek kişide görüldüyse not edilir, düzeltme sizin kararınızdır.
2. Her bulgu `docs/HATA_LISTESI.md`'ye yeni satır olur (H24'ten başlayarak), kaynağı "5E, K#" yazılır, etki sütunu o belgedeki ölçekle verilir (yüksek: veri kaybı ya da yanlış sonuç; orta: kullanıcı yanlış bilgiyle kalır; düşük: görünüş ve rahatsızlık). Kullanılabilirlik bulgularının çoğu "orta" ya da "düşük" olur.
3. Düzeltmeler, dondurma tarihi olan **10 Ocak 2027**'den önce, küçük ve ayrı PR'larla yapılır; her biri testle. Düzeltilemeyen ya da bilerek bırakılan bulgular gerekçesiyle listede kalır.

Önerilen takvim [öneri]: deneme 22–28 Aralık, bulguların işlenmesi ve düzeltme 29 Aralık–5 Ocak.

## Sonuç (denemeden sonra doldurulacak)

| Katılımcı sayısı | Görev başarı oranı (kendi başına) | Ortalama kolaylık (1–5) | Düzeltilecek bulgu sayısı | Hata listesi satırları |
|---|---|---|---|---|
| | | | | |

Bu bölüm doldurulmadan "5E tamamlandı" denmez.

## Sınırlar

- 3–5 kişi istatistik değil, **bariz sorunları yakalamak** içindir; "kullanıcıların %80'i başardı" gibi bir sonuç bu deneme için geçerli değildir.
- Site yalnızca bilgisayarınızda çalıştığı için deneme yüz yüze ve sizin bilgisayarınızda yapılır; gerçek telefonda deneme yoktur (6. görev yalnızca dar pencereyi sınar).
- Ekran okuyucu kullananlar için ayrı bir deneme yapılmaz; erişilebilirlik T34'teki otomatik axe denetimiyle ve klavye ve odak denetimiyle sınırlıdır.
