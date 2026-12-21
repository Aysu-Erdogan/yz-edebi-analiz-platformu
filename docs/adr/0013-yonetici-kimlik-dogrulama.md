# ADR 0013: Yönetici kimlik doğrulaması: scrypt parola ve imzalı httpOnly çerez

**Durum:** Kabul · **Tarih:** 2026-12-08

## Bağlam

F4'e kadar tüm uçlar herkese açıktı; yazan ve ücretli çağrı yapan uçlar için "yönetici girişi" F1'den beri planlıydı (iş planı bölüm 10). 8 Aralık 2026'da kullanıcı bir yönetici paneli de istedi (toplu üretim, rubrik yükleme, harcama özeti); panelin ön koşulu giriştir. Kullanıcı (yönetici) tektir; kayıt ve çok kullanıcılı üyelik teslimden sonraki isteğe bağlı F8'e bırakıldı. Platform gerçek kullanıma açılmayacak (portföy), ama kimlik doğrulama savunmada ve raporda gösterilecek bir güvenlik özelliğidir.

## Karar

1. **Parola özeti:** Node'un kendi `scrypt`'i (`node:crypto`), yeni bağımlılık yok. Değerler OWASP'ın önerdiği birinden: N = 2^15, r = 8, p = 3, 16 bayt rastgele tuz, 64 bayt çıktı. Kayıt biçimi `scrypt$N$r$p$tuz$özet`; değerler kayıtla saklandığı için sonradan artırılırsa eski kayıtlar kendi değerleriyle doğrulanır. Parola NFKC ile normalleştirilir, karşılaştırma zaman sabitlidir (`timingSafeEqual`). Bozuk kayıt hata değil `false` verir.
2. **Oturum:** durumsuz, HMAC-SHA256 imzalı belirteç (`yük.imza`, yük = `{uid, exp}`), anahtar `SESSION_SECRET`. Ömrü 8 saattir. Belirteç `session` çerezinde taşınır: `HttpOnly` (betik okuyamaz), `SameSite=Strict`, `Path=/api`, TLS arkasında `Secure` (Express `req.secure`; nginx `X-Forwarded-Proto` iletir). Belirteç `localStorage`'a konmaz.
3. **Her istekte kullanıcı depodan okunur:** geçerli imzalı belirteç, kullanıcı silinmişse işe yaramaz. Rol de her istekte kayıttan gelir, belirteçten değil.
4. **CSRF:** ayrı belirteç yok. `SameSite=Strict` çerez, yalnızca JSON kabul eden API ve izinli kaynaklarla sınırlı CORS birlikte yeterli sayıldı.
5. **Kaba kuvvet:** girişte istemci başına 15 dakikada 10 **başarısız** deneme (başarılılar sayılmaz), aşılınca 429 `RATE_LIMITED`. Yanlış e-posta ile yanlış parola aynı 401 mesajını verir; bilinmeyen e-postada da bir `scrypt` hesaplanır ki yanıt süresinden kayıtlı e-postalar anlaşılmasın.
6. **Hesap açma:** kayıt ucu yok. Hesap yalnızca `npm run admin -- olustur --eposta <e-posta> --rol <member|admin>` ile açılır (F4B ile `--rol` eklendi ve **zorunlu**: varsayılan rol yok, unutulan bir bayrak yetki vermesin); parola komut satırı argümanı olarak alınmaz (kabuk geçmişine yazılır), terminalde gizli istemle iki kez sorulur, en az 6 karakter (geliştirme için gevşetildi; canlıya almadan önce 12'ye döndürülecek), yönlendirilmiş girdide kabul edilmez.
7. **`SESSION_SECRET`:** en az 32 karakter. Tanımsızsa sunucu her açılışta rastgele üretir ve uyarı günlüğü yazar (yeniden başlatınca girişler düşer). Bilinen bir varsayılan anahtar depoya **konmadı**: bilinen anahtarla herkes yönetici çerezi üretebilirdi.
8. **Kapsam (F4):** bu karar yalnızca girişi ve `requireAdmin` ara katmanını getirir. Mevcut uçlar (Karşılaştır, yazdır) herkese açık kalır; yönetici uçları ve giriş formu `/yonetim` paneliyle gelir.
9. **Roller (F4B dilim 1, 13 Aralık 2026):** iki rol var: `admin` (yönetici) ve `member` (kullanıcı). Rol veritabanında `ENUM('admin','member')`, varsayılanı en az yetkili olan `member` (migration `0002_user_member_role`; mevcut yöneticiler olduğu gibi kalır). Rol her istekte kayıttan okunur (madde 3). İki ücretli uç (`POST /comparisons`, `POST /generations/preview`) artık `requireLogin` ile korunur: kullanıcı ya da yönetici geçer, girişsiz istek 401 alır. `requireLogin` hız sınırından **önce** çalışır, böylece girişsiz istekler aynı adresteki kullanıcının bütçesini tüketmez. `requireAdmin` aynı kalır; kullanıcı rolü 403 alır. Kimlik servisi yoksa ücretli uçlar açılmaz (`createApp` hata fırlatır): koruma yapılandırma unutulunca da kapalı kalır. Okuma uçları ve araştırma verisi herkese açık kalır. Arayüzde `/giris`, üst çubukta Giriş/Çıkış ve yöneticiye açık `/yonetim` kabuğu eklendi; girişsiz kullanıcı Karşılaştır'da form yerine giriş uyarısı görür (asıl kilit sunucudadır, arayüz yalnızca boş form göstermemek içindir).

## Alternatifler

| Seçenek                              | Neden seçilmedi                                                                                                                                         |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bcrypt` / `argon2` paketi           | Yeni bağımlılık (yerel derleme gerektirebilir); `scrypt` Node'da hazır ve OWASP tarafından kabul edilen bir parola özeti. Argon2id öncelikli öneridir **[Yorum]**, ama bu ölçek için `scrypt` yeterli. |
| JWT (`jsonwebtoken`)                 | Yeni paket ve aynı iptal sınırı; imzalı çerez aynı işi paket olmadan yapar                                                                             |
| Veritabanında oturum tablosu         | Çıkışta oturumu gerçekten iptal eder, ama migration ve her istekte ek sorgu ister. Tek yönetici için gereksiz; F8'de iptal gerekirse buna geçilir        |
| Belirteci `localStorage`'da tutmak   | XSS ile çalınabilir; `httpOnly` çerez betikten gizlidir                                                                                                 |
| Varsayılan `SESSION_SECRET` (Compose) | Bilinen anahtar = sahte yönetici çerezi. Compose bile olsa rastgele üretmek güvenli varsayılan                                                          |

## Sonuçlar ve riskler

- **Çıkış sunucuda iptal etmez:** çerez silinir, ama çalınmış bir çerez 8 saat geçerli kalır. Parola değişince eski oturumlar da düşmez (şimdilik parola değiştirme komutu yok). İptal gerekirse oturum tablosuna geçilir.
- **Parola kurtarma yok:** unutulursa yeni hesap `npm run admin` ile açılır (e-posta aynıysa önce veritabanından silinmeli).
- **HTTPS yok (yerel demo):** `Secure` yalnızca TLS arkasında eklenir; düz HTTP'de çerez ağda okunabilir. Platform yayınlanmayacağı için kabul edildi; yayınlanırsa TLS zorunlu.
- **Hız sınırı sayacı bellekte** ve `TRUST_PROXY=1` iken Compose'ta backend portu (3000) doğrudan açık: nginx atlanıp `X-Forwarded-For` uydurulabilir (PR 18 notu).
- **`SESSION_SECRET` tanımsızken** her yeniden başlatma girişi düşürür; geliştirmede küçük bir rahatsızlık.
- **Gizli parola istemi** (`scripts/admin.ts`) otomatik testle çalıştırılmadı; mantığı (`admin-cli.ts`) sahte girdiyle test edildi. İlk gerçek hesap açılırken elle denendi (20 Aralık 2026): hesaplar bu istemle açıldı, giriş çalıştı.
- **F4B dilim 1** `member` rolünü ve ücretli uçlardaki giriş zorunluluğunu getirdi (madde 9; hesaplar yine komutla açılır, kayıt ucu yok). **F8 (halka açık üyelik)** hesap kapatma ve kayıt akışını ekler. "Kullanıcı her istekte okunur" tasarımı hesap kapatmayı destekler.
- **Oturum 8 saatte biterse** açık bir Karşılaştır formunda ilk ücretli istek 401 alır ve sunucunun mesajı hata kartında görünür; form silinmez ama otomatik giriş sayfasına yönlendirme yok **[TODO]**.
- **Parola unutulursa** (dilim 1'de parola değiştirme komutu yok): hesap veritabanından silinip komutla yeniden açılır. Gerekirse küçük bir `sifre` komutu eklenir.

## Doğrulama

Yeni otomatik testler: parola özeti (4), oturum belirteci (6), `AuthService` (9), giriş uçları ve `requireAdmin` (11), `SESSION_SECRET` (3), yönetici komutu (5). Ayrıntılı sayılar ve çıktı: PR açıklaması.
