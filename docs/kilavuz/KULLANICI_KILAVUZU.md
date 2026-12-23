# Nazire kullanıcı kılavuzu

Nazire, aynı komutla yazdırılan Türkçe edebi metinleri (şiir, hikâye, deneme) tek ve sabit bir yapay zekâ hakemle, rubrikle puanlayıp karşılaştırır. Hakem, bir metnin hangi modelden geldiğini görmez.

> **Görüntüler hakkında.** Bu kılavuzdaki ekran görüntüleri uydurma örnek veriyle üretilmiştir; gösterilen puanlar gerçek sonuç değildir. Rubrik şu an **taslaktır** (uzman doğrulaması yok): sitedeki bütün sonuçlar geçicidir ve sayfalarda bu uyarı görünür. Görüntüleri yeniden üretmek için: `cd Frontend && npm run kilavuz:ekran`.

## İçindekiler

1. [Giriş yapma](#1-giriş-yapma)
2. [Ana sayfa](#2-ana-sayfa)
3. [Karşılaştır: kendi metinlerinizi puanlatın](#3-karşılaştır)
4. [Üretim ve Kütüphane](#4-üretim-ve-kütüphane)
5. [Sonuçlar ve Analiz](#5-sonuçlar-ve-analiz)
6. [Rubrik ve Hakkında](#6-rubrik-ve-hakkında)
7. [Sık sorulanlar ve sorun giderme](#7-sık-sorulanlar-ve-sorun-giderme)

## 1. Giriş yapma

Karşılaştır ve yazdırma ücretli yapay zekâ çağrıları yaptığı için yalnızca giriş yapmış kullanıcılar kullanabilir. **Kayıt sayfası yoktur:** hesabı site yöneticisi açar. Kütüphane, Sonuçlar ve Rubrik sayfaları giriş gerektirmez.

![Giriş sayfası](img/02-giris.png)

1. Üst çubuktaki **Giriş** düğmesine tıklayın.
2. E-posta ve parolanızı yazıp **Giriş yap**'a basın.
3. Girişten sonra yöneticiler **Yönetim** sayfasına, diğer kullanıcılar **Karşılaştır** sayfasına geçer.
4. İşiniz bitince üst çubuktaki **Çıkış**'a basın.

## 2. Ana sayfa

Ana sayfa projeyi tanıtır. **Karşılaştırmaya başla** sizi Karşılaştır sayfasına, **Örnek analizi gör** aynı sayfadaki örnek bölümüne kaydırır. Yöneticinin değiştirebildiği başlık ve açıklama metinleri buradadır.

![Ana sayfa](img/01-ana-sayfa.png)

## 3. Karşılaştır

Bu sayfada en çok üç metni hakeme puanlatır ve kriter kriter karşılaştırırsınız.

![Karşılaştır formu](img/03-karsilastir-form.png)

### Adımlar

1. **Tür** (şiir, hikâye, deneme) ve **Tema**'yı (Aşk, Doğa, Teknoloji) seçin. Hakem, metni seçtiğiniz türün rubriğiyle puanlar.
2. Metinleri iki yoldan biriyle doldurun:
   - **Yapıştırın:** *Metin A / B / C içeriği* alanlarına kendi metinlerinizi yapıştırın (her biri en çok 20 000 karakter). Metnin hangi modelden geldiğini biliyorsanız *Model etiketi* alanından seçebilirsiniz; bu isteğe bağlıdır ve **hakem etiketi görmez**, etiket yalnızca sonuç tablosunda adı belirler.
   - **Yazdırın:** bir model etiketi seçip **Bu modele yazdır**'a ya da üç alanı birden doldurmak için **Üç modele de yazdır**'a basın. Model, seçtiğiniz tür ve temayla bir metin yazar ve alana yerleştirir. Beklerken **Yazdırmayı bırak** ile durdurabilirsiniz.
3. En az **iki** alan dolu olsun, sonra **Karşılaştır**'a basın.
4. Hakem metinleri puanlarken birkaç on saniye bekleyin. **Beklemeyi bırak** beklemeyi tarayıcıda keser: metinleriniz korunur, ama sunucu puanlamayı sürdürmüş olabilir. Metinler Kütüphane'ye kaydedilir, puanlar bittiyse orada görünür. Aynı metinlerle yeniden denerseniz **ikinci bir ücretli çağrı** yapılır.

> **Ücret.** *Yazdır* ve *Karşılaştır* ücretli sağlayıcı çağrısı yapar ve **kendi kredinizden** düşer. Kredi bittiğinde bu iki işlem reddedilir ("yetersiz kredi"); Kütüphane ve Sonuçlar etkilenmez. Kredi için site yöneticisine başvurun. Aynı metni tekrar tekrar puanlatmak her seferinde kredi harcar.

### Sonucu okuma

![Karşılaştırma sonucu](img/04-karsilastir-sonuc.png)

- **Üstteki satır:** tür, tema, hakem modeli, rubrik sürümü ve çağrının tahmini maliyeti.
- **Taslak rubrik uyarısı:** rubrik uzman doğrulamasından geçene kadar sonuçlar geçicidir.
- **Üç kart:** her metnin **toplam puanı** (0–100). *En yüksek toplam puan* yıldızı kazananı işaretler. Puan, rubrikteki ağırlıklarla hesaplanan ortalamanın 0–100 ölçeğine çevrilmiş hâlidir.
- **Kriter kriter karşılaştırma:** her kriter için **ham puan** (rubrik ölçeğinde, ör. en çok 5). Kalın yazılan, o kriterde en yüksek puandır. Parantezdeki yüzde, kriterin toplamdaki ağırlığıdır.
- **Hakemin gerekçeleri:** her metin için açılır bölüm; hakemin o puanları neden verdiğini okursunuz.

## 4. Üretim ve Kütüphane

Modellerin yazdığı ve elle girilen **bütün** metinler burada listelenir. Girişsiz de bakılabilir.

![Kütüphane](img/05-kutuphane.png)

- **Süzgeç:** *Tür*, *Tema* ve *Kaynak* (üretilen ya da elle girilen) ile listeyi daraltın. Bir metni açıp geri döndüğünüzde seçtiğiniz süzgeçler yerinde kalır.
- **Tablo:** metin numarası, tür, tema, yazar (model), kaynak, sözcük sayısı, kaç puanlama yapıldığı ve ilk satırlardan bir özet.
- **Metin numarası** (ör. `#4`) metnin ayrıntı sayfasını açar.
- Üstteki bilgi kutusu toplu üretimin yönetici işi olduğunu anlatır; **kullanıcılar buradan toplu üretim başlatamaz**.

### Metin ayrıntısı

![Metin ayrıntısı](img/06-metin-ayrinti.png)

Metnin kendisi, hangi komut şablonu ve kaçıncı tekrarla üretildiği, harcanan token ve süre görünür. **Puanlamalar** bölümünde tekrar tekrar verilen puanlar, ortalaması ve her tekrar için hakemin gerekçesi bulunur. Bir tekrar "puanlanamadı" görünüyorsa hakem geçerli bir cevap vermemiştir; bu tekrar ortalamaya girmez.

## 5. Sonuçlar ve Analiz

Modellerin, hakemin puanlarına göre karşılaştırması. Girişsiz de bakılabilir.

- **Deneme verisini de göster (tüm temalar):** işaretlenmezse yalnızca asıl çalışmanın temaları (Aşk, Doğa, Teknoloji) gösterilir.
- **Puanları CSV indir:** bütün puanları tablo (CSV) olarak indirir.

### Ortalama puanlar

![Ortalama puanlar](img/07-analiz-tablo.png)

Her hücre, modelin o türdeki metinlerinin ortalamasıdır (0–100); parantezdeki `n` metin sayısıdır. Hücre ne kadar koyuysa tabloda göreli olarak o kadar yüksektir. Altta aynı tablo temaya göre verilir; bu ikinci tablo **yalnızca betimseldir** (çok az metne dayandığı için sonuç çıkarmayın).

### Türe göre grafik

![Türe göre grafik](img/07-analiz-grafik.png)

Aynı ortalamaların çubuk grafiği; sayıların tablosu yukarıdaki *Ortalama puanlar* bölümündedir. Modeller renkle **ve** desenle (dolu, taralı) ayırt edilir; böylece renk körlüğünde de okunur.

### İstatistiksel karşılaştırma

![İstatistiksel karşılaştırma](img/07-analiz-istatistik.png)

- **Ortalama, ortanca, standart sapma, en düşük, en yüksek:** her modelin metin puanları için özet.
- **Kruskal-Wallis:** modeller arasında genel bir fark olup olmadığını sınar (`H`, serbestlik derecesi `sd`, `p`, etki büyüklüğü `ε²`).
- **Mann-Whitney U:** model çiftlerini tek tek karşılaştırır; `p (Holm)` çoklu karşılaştırma için düzeltilmiş değerdir, **Cliff δ** farkın büyüklüğüdür (−1 ile 1 arası).
- **Anlamlı / anlamsız demez:** siteler eşik yargısı vermez, ham değerleri yazar. Yorumu siz yaparsınız.
- **"Grup başına 5 metinden az" uyarısı:** az metinle Kruskal-Wallis'in ki-kare yaklaşımına güvenilmez; `p` değerini temkinli okuyun.

Sayfada ayrıca **Kriter profili** (radar) grafiği vardır; her modelin her kriterdeki ortalama ham puanını çizer ve altındaki *Tablo olarak göster* ile aynı sayıları tablo olarak açabilirsiniz. Radar en az **üç kriter** ister; iki kriterli bir rubrikte çokgen düz bir çizgiye çöker. Bu kılavuzdaki örnek veri iki kriterli olduğu için radar görüntüsü eklenmemiştir.

## 6. Rubrik ve Hakkında

Hakemin puanlarken kullandığı ölçütler ve projenin yöntemi. Girişsiz de bakılabilir.

![Rubrik ve Hakkında](img/08-rubrik.png)

- Üstteki **Şiir / Hikâye / Deneme** düğmeleri hangi türün rubriğini gösterdiğinizi seçer; **Sürüm** listesinden eski sürümlere bakabilirsiniz. *Etkin* etiketi, o anda puanlamada kullanılan sürümdür.
- Her kriter için **ağırlık**, her puan düzeyinin **açıklaması** ve 0–100'deki karşılığı verilir. Toplam puan, ağırlıklı ortalamanın 0–100'e çevrilmesidir.
- **Hakkında** bölümü yöntemi (üret, puanla, analiz et), sınırlılıkları (taslak rubrik, hakemin yapay zekâ olması, küçük veri seti) ve veri/gizlilik notlarını anlatır.

> Bu görüntüdeki kriter ve düzey açıklamaları örnek metindir. Gerçek rubrik içeriğini sitede görürsünüz.

## 7. Sık sorulanlar ve sorun giderme

| Durum | Ne yapmalı |
|---|---|
| "Devam etmek için giriş yapın" yazıyor | Oturumunuz kapalı. **Giriş**'ten giriş yapın. |
| Hesabım yok | Kayıt sayfası yoktur; hesabı site yöneticisi açar. |
| Karşılaştır / Yazdır "yetersiz kredi" diyor | Krediniz bitti. Yöneticiden kredi isteyin. Diğer sayfalar çalışmaya devam eder. |
| "En az iki metin girin" uyarısı | Karşılaştırmak için en az iki alan dolu olmalı. |
| Puanlama uzun sürüyor | Sayfa "birkaç on saniye" sürebileceğini söyler. Beklemeyi bırakırsanız sunucu puanlamayı sürdürmüş olabilir: önce Kütüphane'ye bakın, aynı metinleri hemen yeniden göndermeyin (ikinci ücretli çağrı olur). |
| Bir tekrar "puanlanamadı" | Hakem geçerli bir cevap vermedi. Ortalamaya girmez; sonuç etkilenmez. |
| Sonuçlar boş | Henüz o süzgece uyan puanlanmış metin yoktur. *Deneme verisini de göster*'i deneyin. |
| Sayfa hiç açılmıyor ya da "sunucuya ulaşılamıyor" | Sunucu kapalı olabilir. Altbilgideki **Sunucu çalışıyor** göstergesine bakın; kapalıysa yöneticiye haber verin. |

Sonuçlar **araştırma amaçlıdır**: rubrik uzman doğrulamasından geçmediği ve hakem bir yapay zekâ olduğu sürece sayıları kesin hüküm olarak değil, model karşılaştırması için bir ölçü olarak okuyun.
