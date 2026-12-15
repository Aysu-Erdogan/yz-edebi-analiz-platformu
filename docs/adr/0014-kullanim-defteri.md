# ADR 0014: Ücretli çağrılar için kullanım defteri ve kredi

**Durum:** Kabul (dilim 2A: kullanım defteri ve istatistik; dilim 2B: kredi) · **Tarih:** 2026-12-15

## Bağlam

F4B dilim 1'den beri Karşılaştır ve Yazdır yalnızca giriş yapmış kişiye açık. Kimin, ne zaman, hangi modelle, ne kadar harcadığı hiçbir yerde tutulmuyordu; yönetici paneli de bu özeti göstermek için bir kayıt ister. Kredi limiti (kullanıcı başına bakiye, rezerv ve iade) bunun üstüne kuruldu: kaydın kendisi önce, sınır sonra geldi.

## Karar (dilim 2A: kullanım defteri)

1. **Ayrı tablo:** `usage_events` (kullanıcı, işlem, tür, model, giriş/çıkış token, tahmini dolar, tarih). Araştırma verisinden (`texts`, `generations`, `evaluations`) ayrıdır; analiz ve dışa aktarma ona bakmaz. Defter satırı eklenince dışa aktarma çıktısının değişmediği bir MySQL testiyle kilitli.
2. **İşlem türleri:** `compare` (Karşılaştır) ve `preview` (Yazdır). Karşılaştır'da istek başına **tek satır**: başarılı metinlerin token ve maliyet toplamı, model olarak hakem (`sağlayıcı/model`). Hiçbir metin puanlanamadıysa satır yine yazılır, token ve maliyet boştur. Yazdır'da tür istekten, model yanıttan (`sağlayıcı/model`) gelir.
3. **Yazım yeri:** yol (route) katmanı, servis sonuç verdikten sonra. Servisler kullanıcıyı bilmez; kullanıcı `requireLogin`'in koyduğu `res.locals.user`'dan alınır. Servis hata verirse satır yazılmaz.
4. **Defter yazılamazsa** (veritabanı hatası): hata günlüğe gider, kullanıcı sonucunu yine alır. Para zaten harcandı; sonuç kaybolmasın diye sessiz yutma değil, kayıtlı bir tercih. Sonuç: defter gerçek harcamadan az gösterebilir.
5. **Defterin sınırı:** başarısız hakem çağrısının maliyeti ölçülemediği için (sağlayıcı hata verdi) deftere girmez. Dolar değerleri `estimateCostUsd` tahminidir, fatura değildir; panel bunu yazar.
6. **Özet ucu:** `GET /admin/usage`, `requireAdmin`: girişsiz 401, kullanıcı 403 (başkasının kaydını göremez). Yanıtta parola özeti yoktur, `Cache-Control: no-store` verilir. Çağrısı olmayan hesaplar da listelenir.
7. **Toplama bellekte:** `summarizeUsage` saf fonksiyondur; tüm satırları okur. İki-üç kullanıcılı demo için yeter; binlerce satırı geçince SQL toplamasına (`GROUP BY`) geçilir (kodda `shortcut:` notu).
8. **Günler UTC:** gün dağılımı UTC gününe göredir; panelde "Gün (UTC)" yazar.

## Karar (dilim 2B: kredi)

1. **Kredi defteri:** `credit_entries` tablosu (kullanıcı, tür, tutar, neden, tarih). **Bakiye = satırların toplamı**; ayrı bir bakiye sütunu yoktur, böylece bakiye ile defter hiçbir zaman ayrışmaz. Tutar mikro dolar (tam sayı) olarak tutulur: kayan nokta yuvarlama hatası birikmez. Kredi birimi tahmini dolardır, ayrı bir birim yoktur.
2. **Satır türleri:** `grant` (yönetici verdi, +), `revoke` (yönetici geri aldı, −), `reserve` (çağrı için ayrıldı, −), `release` (kullanılmayan rezerv iadesi, +). Gerçek harcama, rezerv ile iadenin farkıdır; ayrı bir "düşüm" satırı yoktur.
3. **Çağrı akışı:** çağrıdan önce kullanıcının bakiyesinden **tahmini en yüksek maliyet** kadar rezerv ayrılır. Yazdır'da bu, zaten hesaplanan üst sınırdır; Karşılaştır'da her metin için `estimateCostUsd(girdi token + 2000 komut payı, hakem en çok çıktı token, fiyat)` toplamıdır (`JUDGE_PROMPT_OVERHEAD_TOKENS`, kodda `shortcut:` notu). Çağrı bitince gerçek maliyet düşülür, fark `release` ile iade edilir. Çağrı hata verirse ya da hiçbir metin puanlanamazsa rezerv tamamen iade edilir. Gerçek maliyet tahmini aşarsa fark ek `reserve` ile düşülür (bakiye bu durumda eksiye inebilir; bir sonraki çağrı reddedilir).
4. **Yetmezse:** `402 INSUFFICIENT_CREDIT`, mesajda kalan bakiye ve gereken en az tutar (`details: { balanceUsd, neededUsd }`). Sağlayıcı çağrılmaz, hiçbir kayıt açılmaz. Fiyatı bilinmeyen model için tahmin yapılamayacağından çağrı kredi kontrolünden önce 400 ile reddedilir (mevcut davranış).
5. **Çift harcama önleme:** bakiye okuma ve satır ekleme aynı işlemde, kullanıcı satırı `SELECT … FOR UPDATE` ile kilitlenerek yapılır. Aynı anda gelen iki istek sırayla işlenir; ikisi de aynı bakiyeyi görüp ikisi de geçemez. Kilit geçici olarak kaldırıldığında eşzamanlılık testi kırıldı (10 eşzamanlı rezervin 10'u geçti), yani test kilidi gerçekten sınıyor. MySQL testi `credit-repository.mysql.test.ts`.
6. **Yönetici ucu:** `POST /admin/users/:id/credit`, `requireAdmin`. Gövde `{ amountUsd, reason }`: pozitif verir, negatif geri alır; tutar sıfır olamaz, tek seferde en çok 1000 dolar; neden zorunlu (en çok 190 karakter). Geri alınacak tutar bakiyeden büyükse 409. Olmayan hesap 404. Yanıt yeni bakiyeyi verir. `Cache-Control: no-store`.
7. **Panel:** `/yonetim`'de kullanıcı tablosunda "Kalan kredi" sütunu ve "Kredi ver ya da geri al" formu. Başarıda özet yeniden okunur.
8. **Başlangıç ve yönetici:** bakiye **sıfırdan başlar**; hesap açılınca kredi verilmedikçe ücretli çağrı 402 verir. Yönetici de kendi kredisini harcar (özel durum yok); bu hem kuralı basit tutar hem de yönetici hesabıyla yapılan denemeleri de sayar.
9. **Fail-closed kablolama:** ücretli uçlar tanımlıysa `createApp` hem `auth` hem `credit` ister; biri unutulursa uygulama hiç kurulmaz. Kredi yapılandırması unutularak sınırsız harcamaya açık uç çıkmaz.
10. **Kredi yazımı başarısız olursa** (rezerv sonrası düşüm ya da iade yazılamıyor): hata günlüğe gider, kullanıcı sonucunu yine alır. Bu durumda rezerv takılı kalır, yani bakiye gerçekten az görünür (kullanıcı aleyhine, sistem değil).

## Sınırlar ve ertelenenler

- **Sunucu çökerse rezerv takılı kalır:** rezerv ile gerçek düşüm arasında süreç ölürse `reserve` satırı iadesiz kalır. Temizleyici yok; yönetici elle kredi verebilir (kodda `shortcut:` notu). Tek süreçli demo için yeter.
- **Tahmin ≠ fatura:** kredi tahmini dolardır; gerçek sağlayıcı faturasıyla birebir tutmaz.
- **Üyenin kendi bakiyesi ve kullanımı için ekran yok:** yalnızca yönetici görür. Kredi yetmediğinde üye 402 mesajını (kalan ve gereken tutarla) Karşılaştır ve Yazdır'da görür.
- **Başarısız hakem çağrısının maliyeti** hâlâ ölçülemediği için ne defterde ne krediden düşülür (rezerv iade edilir).
- Kullanıcı kapatma/silme ve ziyaretçi kotası F8'e bırakıldı.

## Sonuçlar

- Yönetici `/yonetim`'de kimin ne kadar çağrı yaptığını, tahmini harcamayı ve kalan kredisini görür; kredi verir ya da geri alır.
- Kullanıcı kredisi bitince ücretli çağrı yapamaz; sağlayıcıya hiç istek gitmez, yani sınırsız harcama yoktur.
- Her ücretli çağrı hem bir kullanım satırı hem de kredi satırlarıdır; ikisi ayrı tablolardır ve biri yazılamasa diğeri etkilenmez.
- Defter yazım hatası kullanıcıyı etkilemez ama harcama eksik görünebilir; bu bilinen bir sınır.
