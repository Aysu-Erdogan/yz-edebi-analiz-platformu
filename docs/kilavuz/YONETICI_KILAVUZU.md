# Nazire yönetici kılavuzu

Bu kılavuz siteyi işleten kişi içindir: hesap açma, kredi verme, site ayarları, rubrik yönetimi ve toplu üretim. Sıradan kullanıcı işleri için [kullanıcı kılavuzuna](KULLANICI_KILAVUZU.md) bakın.

> **Görüntüler hakkında.** Ekran görüntüleri uydurma örnek veriyle üretilmiştir (hesaplar, harcamalar ve rubrik metinleri gerçek değildir). Yeniden üretmek için: `cd Frontend && npm run kilavuz:ekran`.

## İçindekiler

1. [Kurulum ve ilk yönetici hesabı](#1-kurulum-ve-ilk-yönetici-hesabı)
2. [Yönetim sayfası](#2-yönetim-sayfası)
3. [Kullanım özeti ve kredi](#3-kullanım-özeti-ve-kredi)
4. [Site ayarları](#4-site-ayarları)
5. [Rubrik yönetimi ve çöp kutusu](#5-rubrik-yönetimi-ve-çöp-kutusu)
6. [Toplu üretim](#6-toplu-üretim)
7. [Komut satırı özeti](#7-komut-satırı-özeti)
8. [Sorun giderme](#8-sorun-giderme)

## 1. Kurulum ve ilk yönetici hesabı

Siteyi açmak için ayrıntılar [README](../../README.md) dosyasındadır; kısaca (Docker Desktop çalışıyor olmalı):

```bash
cp .env.example .env     # isteğe bağlı: sağlayıcı anahtarlarını ve parolaları doldurun
docker compose up --build
```

Arayüz `http://localhost:8080` adresinde açılır. Açılışta veritabanı şeması, tohum (modeller, komut şablonları, taslak rubrikler) ve **demo verisi** (30 metin ve hakem puanları) otomatik yüklenir; demo istemiyorsanız `.env` içinde `DEMO_VERI=0` yazın.

**Kayıt sayfası yoktur; hesaplar yalnızca komut satırıyla açılır.** Parola komut satırına yazılmaz: komut gizli istemle iki kez sorar ve yalnızca özetini (scrypt) kaydeder.

```bash
# Yönetici
docker compose exec -it backend npm run admin -- olustur --eposta yonetici@example.com --rol admin

# Kullanıcı (Karşılaştır ve yazdırma gibi ücretli işleri kullanır)
docker compose exec -it backend npm run admin -- olustur --eposta kullanici@example.com --rol member
```

`--rol` zorunludur. Yeni hesabın **kredisi 0'dır**: yönetici aşağıdaki [kredi formundan](#kredi-verme-ve-geri-alma) kredi verene kadar kullanıcının Karşılaştır ve Yazdır işlemleri "yetersiz kredi" ile reddedilir.

> Ücretli sağlayıcı çağrıları için sağlayıcı anahtarlarını `.env` dosyasına yazın. Anahtarı olmayan bir sağlayıcının modeli panelde seçilemez. `.env` dosyasını asla paylaşmayın ya da depoya eklemeyin.

## 2. Yönetim sayfası

Giriş yaptığınızda yönetici hesabı doğrudan **Yönetim** sayfasına gider. Sayfa yalnızca yöneticiye açıktır; yönetici olmayan bir hesap "Yetki yok" görür, girişsiz ziyaretçi giriş sayfasına yönlendirilir.

![Yönetim sayfası](img/10-yonetim.png)

Sayfa dört karttan oluşur, yukarıdan aşağıya: **Kullanım özeti ve kredi**, **Site ayarları**, **Rubrik yükleme ve yönetimi**, **Toplu üretim**. Kartlar veriyi ayrı ayrı alır: bir kart veri alamazsa hata ve **Tekrar dene** düğmesini yalnızca o kart gösterir, diğerleri çalışmaya devam eder.

## 3. Kullanım özeti ve kredi

![Kullanım özeti ve kredi](img/11-kullanim-ozeti.png)

### Özet

- **Toplam çağrı** ve **Tahmini toplam harcama:** ücretli sağlayıcı çağrılarının toplamı.
- **Hesap tablosu:** her hesabın rolü, çağrı sayısı, tahmini harcaması, **kalan kredisi** ve son çağrı zamanı.
- **Tür / Model / Gün tabloları:** harcamanın hangi türde, hangi modelde ve hangi günde yapıldığı. Günler **UTC**'dir.
- Dolar değerleri **tahmindir, fatura değildir.** Maliyeti ölçülemeyen çağrı 0 sayılır; gerçek harcamayı sağlayıcının faturasından denetleyin.

### Kredi verme ve geri alma

1. **Kredi verilecek hesap** listesinden hesabı seçin.
2. **Tutar (dolar)** alanına tutarı yazın (tahmini dolar; tek seferde en çok 1000).
3. **Neden** alanına bir açıklama yazın (kayıt için).
4. **Kredi ver** ya da **Geri al**'a basın.

Kullanıcılar yalnızca **kendi kredileriyle** ücretli çağrı yapar; kredi bitince Karşılaştır ve Yazdır reddedilir. Toplu üretim ise kullanıcı kredisinden **düşmez** (araştırma verisidir, bkz. [Toplu üretim](#6-toplu-üretim)). Kredi hareketleri bir deftere yazılır; geri alma da (eksi tutarlı) bir hareket olarak kaydedilir. **Bir hesaptan bakiyesinden fazlası geri alınamaz.**

## 4. Site ayarları

Ana sayfanın metinleri ve iki renk buradan değişir; kod ya da dosya düzenlemeye gerek yoktur.

![Site ayarları](img/12-site-ayarlari.png)

| Alan | Sınır ve etkisi |
|---|---|
| Üst yazı, Başlık, Vurgulanan kısım | En çok 80 karakter. Başlıktaki **vurgulanan kısım** sarı işaretleyiciyle çizilir. |
| Açıklama | En çok 300 karakter. |
| Düğme rengi, Vurgu rengi | Okunur kalmaları için **en az 4,5:1 kontrast** ister; formun altında anlık kontrast oranı görünür; yetersizse "(yetersiz, en az 4,5:1 olmalı)" uyarısı çıkar ve sunucu kaydı kabul etmez. |
| Çöp kutusunda saklama süresi | 1, 3 ya da 6 ay. Bkz. [çöp kutusu](#çöp-kutusu). |

- Metin düz yazıdır.
- **Boş bırakılan alan varsayılana döner.**
- **Kaydet** değişikliği yayımlar. **Varsayılana dön** bütün ayarları siler; basınca düğme **Evet, sıfırla**'ya dönüşür (yerel pencere açılmaz); **Vazgeç** ile geri dönebilirsiniz.

## 5. Rubrik yönetimi ve çöp kutusu

![Rubrik yönetimi](img/13-rubrik-yonetimi.png)

### Rubrik yükleme

1. *Rubrik JSON'u* alanına rubriği yapıştırın. Biçim için örnekler: `Backend/prisma/seed-data/rubrics/v0.1-taslak/` altındaki `siir.json`, `hikaye.json`, `deneme.json`.
2. **Yükle**'ye basın.
3. Yüklenen rubrik **taslak** olur; siz etkinleştirene kadar puanlamada **kullanılmaz**.

**Aynı tür ve sürüm ikinci kez yüklenemez:** düzeltme için yeni bir sürüm adı verin (ör. `0.2`). Çöpteki ya da kalıcı silinmiş bir rubriğin adı da dolu sayılır.

### Kayıtlı rubrikler

| Durum | Anlamı | Düğmeler |
|---|---|---|
| **Etkin** | Türün şu an puanlamada kullanılan sürümü (her türde bir tane). | Yok. |
| **Taslak** | Yüklendi, henüz kullanılmıyor. | Etkinleştir, Çöpe at |
| **Arşiv** | Eskiden etkindi; bu rubrikle verilmiş puanlar yerinde kalır. | Etkinleştir, Çöpe at* |

\* **Çöpe at** yalnızca **hiç kullanılmamış** rubrikte vardır: bir rubrikle puan verildiyse araştırma verisinin parçası olduğu için çöpe atılamaz.

- **Etkinleştir** iki adımlıdır: önce sayfada "… etkinleşecek; şu an etkin olan … arşive gidecek ve sonraki puanlamalar bu rubrikle yapılacak" sorusu çıkar, **Evet, etkinleştir** ile onaylarsınız. **Eski puanlar silinmez ve yeniden hesaplanmaz**; eski sonuçları yeni rubrikle yeniden puanlamak için komut satırında `npm run batch -- puanla ...` kullanılır ([komut özeti](#7-komut-satırı-özeti)).
- **Çöpe at** da iki adımlıdır (**Evet, çöpe at**); yerel tarayıcı penceresi kullanılmaz.

### Çöp kutusu

Çöpe atılan rubrik site ve puanlamada **görünmez**, yalnızca bu kartın **Çöp kutusu** listesinde durur ve **Geri al** ile geri getirilebilir.

- Kalıcı silinme tarihi, rubrik çöpe atıldığı anda **Site ayarlarındaki süreye** göre hesaplanıp rubriğe yazılır; ayarı sonradan değiştirmek eski tarihleri etkilemez.
- Tarih geçince rubrik kendiliğinden **kalıcı silinmiş** sayılır (sunucu her saat ve açılışta tarar). Kalıcı silinme **veritabanından silmek değildir**: kayıt `alive = 0` olarak veritabanında kalır, hiçbir sayfada görünmez ve arayüzden geri alınamaz. Geri getirmek için koda ya da SQL'e müdahale gerekir ([ADR 0016](../adr/0016-rubrik-cop-kutusu.md)).

## 6. Toplu üretim

Birçok metni modellere topluca yazdırmak (araştırma verisi toplamak) için kullanılır. Hiçbir çağrı, **siz Başlat'a basmadan** yapılmaz.

![Toplu üretim: form ve plan](img/14-toplu-uretim-plan.png)

### Adımlar

1. **Türler:** bir ya da birkaç tür işaretleyin.
2. **Temalar:** her satıra bir tema yazın.
3. **Modeller:** üretecek modelleri işaretleyin. Fiyatı bilinmeyen ya da API anahtarı olmayan model **seçilemez** (satırda nedeni yazar).
4. **Tekrar sayısı:** her tür × tema × model için kaç metin yazılacağı.
5. **Harcama sınırı (dolar):** işin harcayabileceği en çok tutar.
6. **Planı göster**'e basın. Bu adım **çağrı yapmaz ve harcama yapmaz.**

### Planı okuma

| Satır | Anlamı |
|---|---|
| İş sayısı | konu × model × tekrar |
| Tahmini süre | Sağlayıcı şeritleri aynı anda, her şerit kendi içinde sırayla çalıştığı için en yavaş şeridin süresi |
| Beklenen maliyet | Geçmiş çağrıların ortalamasından hesaplanır |
| En kötü durum maliyeti | Her çıktının üst sınırı varsayılarak hesaplanır |
| Harcama sınırı | Girdiğiniz sınır; **dolunca iş durur** |
| Komut şablonu sürümü | Kullanılacak komut şablonu |

Altta sağlayıcı başına öğe sayısı, model ve süre tablosu vardır. **En kötü durum maliyeti** harcama sınırınızı aşabilir; bu başlatmayı engellemez, sınır dolunca iş durur.

**Başlat düğmesi şu durumlarda kapalıdır** ve planda nedeni yazılır:

- Harcama sınırı girilmemiş (panelden başlatırken zorunludur).
- Seçilen modelin **fiyat bilgisi yok** (bütçe garanti edilemez).
- Seçilen sağlayıcının **API anahtarı yok** ya da sağlayıcı kullanılamıyor.
- **Bitmemiş bir iş var:** kuyruktaki iş bitmeden yenisi başlatılamaz.

### Başlatma ve izleme

1. Planı onaylıyorsanız **Başlat**'a basın. Sayfada "Gerçek, ücretli çağrılar yapılacak; en çok … harcanır, sınır dolunca iş durur. Onaylıyor musunuz?" sorusu çıkar ve düğme **Evet, başlat**'a dönüşür; onaylayın ya da **Vazgeç**'e basın.
2. İş **Son işler** listesine eklenir; **ilerleme çubuğu** ve durum (**Sırada**, **Çalışıyor**, **Bitti**, **Durdu**) görünür.
3. Üretilen her metin Kütüphane'ye düşer.

**Maliyet kimden düşer?** Toplu üretim bir araştırma verisi toplama işidir: **kullanıcı kredisinden düşmez**; güvenlik **harcama sınırınızdan** gelir. Gerçek sağlayıcı faturasını yine de sağlayıcının panelinden denetleyin.

### Sunucu ve işçi

İş, sunucunun içinde çalışan bir **işçi** tarafından yürütülür; terminalde ayrıca komut çalıştırmanız gerekmez ([ADR 0017](../adr/0017-sunucu-ici-is-isci.md)).

- Sunucu kapanırken çalışan öğe bitirilir ve iş "bekliyor"a döner; sunucu yeniden açılınca **kaldığı yerden devam eder**.
- Sunucu çöktüyse ya da kapanırken uzun bir sağlayıcı çağrısı bitmediyse, yarım kalan üretim kaydı açılışta başarısız yapılır ve öğe yeni bir kayıtla yeniden denenir.
- **Sunucu açıkken** terminalden `npm run batch -- uret|puanla --calistir` ya da `devam` çalıştırmayın: iki işçi aynı kuyruğu işlerse biri diğerinin işini yarıda kalmış sayar. Terminalden çalıştırmak için önce sunucuyu kapatın.
- Harcama sınırı **her çalıştırma için ayrıdır**: çökme sonrası devamda sayaç sıfırdan başlar; sınırın amacı tek çalıştırmayı korumaktır.

## 7. Komut satırı özeti

Docker ile çalışırken komutların başına `docker compose exec -it backend` ekleyin. Ayrıntılı tablo README'dedir.

| Komut | Ne yapar |
|---|---|
| `npm run admin -- olustur --eposta <e-posta> --rol <member\|admin>` | Hesap açar; parola gizli istemle sorulur. |
| `npm run rubric -- listele` / `yukle <dosya.json>... [--etkinlestir]` | Rubrikleri listeler ya da yükler; `--etkinlestir` yeni sürümü etkin yapar. |
| `npm run batch -- uret` / `puanla` | Toplu üretim ve puanlama. Varsayılan yalnızca **plan** gösterir; `--calistir` ile gerçekten çalışır (ücretli). |
| `npm run batch -- durum` / `devam` | İşleri gösterir / yarım kalan işi sürdürür (sunucu kapalıyken). |
| `npm run demo:yukle` / `demo:al` | Demo verisini yükler / mevcut sonuçlardan demo dosyası üretir. |

## 8. Sorun giderme

| Durum | Ne yapmalı |
|---|---|
| Yönetim sayfası "Yetki yok" diyor | Hesap `member` rolünde. Yönetici hesabıyla girin ya da `npm run admin -- olustur ... --rol admin` ile yönetici açın. |
| Kullanıcı "yetersiz kredi" alıyor | Kredi formundan kredi verin. Yeni hesabın kredisi 0'dır. |
| Bir model toplu üretimde seçilemiyor | Fiyatı tanımlı değil ya da `.env` içinde API anahtarı yok. Anahtarı ekleyip sunucuyu yeniden başlatın. |
| **Başlat** düğmesi kapalı | Planda yazan engeli giderin: harcama sınırı girin, fiyatı/anahtarı olmayan modeli kaldırın ya da bitmemiş işin (**Sırada** / **Çalışıyor**) bitmesini bekleyin. |
| İş **Durdu** görünüyor | Harcama sınırı dolmuş ya da sağlayıcı hata vermiş olabilir. Sınırı yükseltip yeni bir plan çıkarın; yarım iş için sunucu kapalıyken `npm run batch -- devam`. |
| İş **Sırada**'dan ilerlemiyor | Sunucunun çalıştığını ve altbilgide **Sunucu çalışıyor** yazdığını denetleyin. Terminalden aynı kuyruğu işleyen ikinci bir işçi çalışıyorsa onu durdurun. |
| Rubrik yüklenmiyor ("409") | O tür ve sürüm zaten var (çöpte ya da kalıcı silinmiş de olabilir). Yeni bir sürüm adı verin ya da çöpteki rubriği geri alın. |
| Rubrik "Çöpe at" düğmesi yok | Etkin ya da daha önce puanlamada kullanılmış rubrik çöpe atılamaz. Önce başka bir rubriği etkinleştirin. |
| Site ayarında renk kaydedilmiyor | Kontrast 4,5:1'in altında. Koyu bir düğme rengi ya da açık bir vurgu rengi seçin. |
| Sitede demo verisi görmek istemiyorum | `.env` içinde `DEMO_VERI=0` yazıp sunucuyu yeniden başlatın. Önceden yüklenen demo verisi silinmez. |
