# ADR 0017: Toplu iş işçisi sunucu içinde çalışır

**Durum:** Kabul (F4B dilim 4B-1) · **Tarih:** 2026-12-20

## Bağlam

Toplu üretim ve puanlama bugüne kadar yalnızca terminalden çalışıyordu (`npm run batch`): komut işi kuyruğa ekler ve kendi işçisiyle çalıştırır. Yöneticinin panelden "başlat" diyebilmesi için işi **kimin çalıştıracağı** açık bir karar gerektirir. İş makinesi hazırdı (kuyruk, ilerleme sayaçları, yarım kalanı geri alma, düzgün kapanma, bütçe), ama sunucu işçiyi hiç başlatmıyordu.

## Karar

1. **İşçi sunucuyla açılıp kapanır** (`server.ts`). Açılışta yarım kalan işi bekleyene geri alır, sonra kuyruğu yoklar (2 sn). Kapanışta çalışan öğeyi bitirir, işi bekleyene döndürür; 10 sn içinde bitmezse süreç zorla kapanır ve iş sonraki açılışta kaldığı yerden devam eder (biten öğeler atlanır).
2. **Yalnızca üretim işi:** işçi `generate_batch` türünü işler. Puanlama (`evaluate_batch`) komut satırında kalır; panelden başlatma sonra aynı yolla eklenir.
3. **Para harcayan işin kuralları (plan, onay, bütçe):** panelden iş başlatmak iki adımdır. `POST /admin/jobs/generate/plan` çağrı yapmadan planı verir (öğe sayısı, şeritler, tahmini süre, en kötü durum maliyeti); `POST /admin/jobs/generate` planı yeniden hesaplar ve **engel varsa başlatmaz**. Engeller: bütçe (`maxCostUsd`) verilmemiş, fiyatı olmayan model (bütçe garanti edilemez), API anahtarı olmayan sağlayıcı, bitmemiş iş. Terminalde bütçe isteğe bağlıdır, panelde zorunludur.
3a. **Yazar olarak yalnızca üç sağlayıcı:** seçenekler ve başlatma yalnızca `anthropic`, `openai` ve `google` modellerini kabul eder (Karşılaştır ve Yazdır'la aynı liste); hakem (DeepSeek Flash) yazar olarak verilirse 400 döner. Hakem kendi yazdığı metni puanlamasın ([ADR 0011](0011-tek-sabit-hakem.md)). Terminaldeki `batch uret` bu kısıtı uygulamaz; yazar modelini siz seçersiniz.
4. **Tek bitmemiş iş:** kuyrukta bekleyen ya da çalışan iş varken yeni iş eklenmez (409). Tek işçi varsayımı budur; sıra yönetimi yoktur.
5. **Defter dışı:** toplu üretim araştırma verisidir; kullanıcı kredisinden ve kullanım defterinden düşmez ([ADR 0014](0014-kullanim-defteri.md)). Güvenlik bütçeden gelir.
6. **Ortak plan hesabı:** terminal komutu ve panel aynı hesabı kullanır (`services/batch-plan.ts`); terminal çıktısı değişmedi (testlerle kilitli).
7. **Dayanıklı döngü:** işçinin `start` döngüsü geçici veritabanı hatasında (bağlantı kopması) ölmez; hatayı günlüğe yazar ve sonraki turda dener. Açılıştaki "yarım kalanı geri al" adımı başarılı olana kadar iş alınmaz.

## Reddedilen seçenekler

- **İşçi yalnızca komut satırında:** panel yalnızca planlar ve ilerlemeyi gösterirdi; "Başlat"a basınca iş çalışmazdı, terminalde `devam` gerekirdi. Daha güvenli ama panelden başlatma yarım kalırdı.
- **Ayrı işçi süreci (ikinci uygulama):** tek yönetici ve yerel kullanım için gereksiz işletme yükü; Docker Compose'a yeni servis demek.

## Sınırlar ve sonuçlar

- **Sunucu açıkken terminalden iş çalıştırmayın** (`npm run batch -- uret|puanla --calistir`, `devam`): iki işçi aynı kuyruğu işlerse biri açılışta diğerinin çalışan işini "yarım kalmış" sayıp bekleyene geri alır. İş yine bir kez alınır (sahiplenme tek adımdır) ama çalışan iş yeniden başlar ve bir öğe iki kez üretilebilir. Terminal `durum` komutu ve planlar (`--calistir`'sız) güvenlidir. README'de yazılıdır.
- **Başlatma denetimi atomik değil:** "bitmemiş iş yok" kontrolü ile ekleme tek adım değildir; iki yönetici aynı anda başlatırsa iki iş eklenebilir. İşçi bunları sırayla çalıştırır, zarar vermez. Tek yönetici varsayımıdır; çok yönetici olursa kilit eklenir.
- **Bütçe her çalıştırma için ayrıdır:** çökme sonrası devamda harcama sayacı sıfırdan başlar (`batch-lanes.ts`); sınırın amacı tek çalıştırmayı korumaktır.
- **Sunucu kapanırken** uzun süren bir sağlayıcı çağrısı 10 sn içinde bitmeyebilir; o öğe yeniden denenir (yarım üretim kaydı açılışta `failed` yapılır, yeni kayıt açılır).
