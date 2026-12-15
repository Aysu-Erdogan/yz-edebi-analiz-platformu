# ADR 0014: Ücretli çağrılar için kullanım defteri (kredi sonraki aşamada)

**Durum:** Kabul (dilim 2A: defter ve istatistik; kredi dilim 2B'de bu belgeye eklenecek) · **Tarih:** 2026-12-15

## Bağlam

F4B dilim 1'den beri Karşılaştır ve Yazdır yalnızca giriş yapmış kişiye açık. Kimin, ne zaman, hangi modelle, ne kadar harcadığı hiçbir yerde tutulmuyordu; yönetici paneli de bu özeti göstermek için bir kayıt ister. Kredi limiti (kullanıcı başına bakiye, rezerv ve iade) bunun üstüne kurulacak, ama önce kaydın kendisi gerekli.

## Karar

1. **Ayrı tablo:** `usage_events` (kullanıcı, işlem, tür, model, giriş/çıkış token, tahmini dolar, tarih). Araştırma verisinden (`texts`, `generations`, `evaluations`) ayrıdır; analiz ve dışa aktarma ona bakmaz. Defter satırı eklenince dışa aktarma çıktısının değişmediği bir MySQL testiyle kilitli.
2. **İşlem türleri:** `compare` (Karşılaştır) ve `preview` (Yazdır). Karşılaştır'da istek başına **tek satır**: başarılı metinlerin token ve maliyet toplamı, model olarak hakem (`sağlayıcı/model`). Hiçbir metin puanlanamadıysa satır yine yazılır, token ve maliyet boştur. Yazdır'da tür istekten, model yanıttan (`sağlayıcı/model`) gelir.
3. **Yazım yeri:** yol (route) katmanı, servis sonuç verdikten sonra. Servisler kullanıcıyı bilmez; kullanıcı `requireLogin`'in koyduğu `res.locals.user`'dan alınır. Servis hata verirse satır yazılmaz.
4. **Defter yazılamazsa** (veritabanı hatası): hata günlüğe gider, kullanıcı sonucunu yine alır. Para zaten harcandı; sonuç kaybolmasın diye sessiz yutma değil, kayıtlı bir tercih. Sonuç: defter gerçek harcamadan az gösterebilir.
5. **Defterin sınırı:** başarısız hakem çağrısının maliyeti ölçülemediği için (sağlayıcı hata verdi) deftere girmez. Dolar değerleri `estimateCostUsd` tahminidir, fatura değildir; panel bunu yazar.
6. **Özet ucu:** `GET /admin/usage`, `requireAdmin`: girişsiz 401, kullanıcı 403 (başkasının kaydını göremez). Yanıtta parola özeti yoktur, `Cache-Control: no-store` verilir. Çağrısı olmayan hesaplar da listelenir.
7. **Toplama bellekte:** `summarizeUsage` saf fonksiyondur; tüm satırları okur. İki-üç kullanıcılı demo için yeter; binlerce satırı geçince SQL toplamasına (`GROUP BY`) geçilir (kodda `shortcut:` notu).
8. **Günler UTC:** gün dağılımı UTC gününe göredir; panelde "Gün (UTC)" yazar.

## Ertelenenler (dilim 2B)

Kredi defteri, bakiye, rezerv/düşüm/iade, bakiye yetmeyince reddetme, yönetici kredi verme ve alma. Aynı anda iki istekle çift harcamayı önlemek için kullanıcı satırı kilidi gerekecek; tasarımı o aşamada bu belgeye eklenir. Üyenin kendi kullanımını görmesi için ekran yok.

## Sonuçlar

- Yönetici `/yonetim`'de kimin ne kadar çağrı yaptığını ve tahmini harcamayı görür.
- Her ücretli çağrı bir satırdır; kredi eklenince bakiye bu satırlar ve kredi defterinden hesaplanabilir.
- Defter yazım hatası kullanıcıyı etkilemez ama harcama eksik görünebilir; bu bilinen bir sınır.
