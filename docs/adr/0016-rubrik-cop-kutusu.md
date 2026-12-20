# ADR 0016: Rubrik çöp kutusu (silinen kayıt veritabanında kalır)

**Durum:** Kabul (F4B dilim 4A) · **Tarih:** 2026-12-20

## Bağlam

Yönetici hatalı yüklediği bir taslak rubriği listeden kaldırmak istiyor. Düz silme (satırı veritabanından atmak) geri alınamaz ve araştırma verisiyle çelişir: rubrik bu projede veridir ([ADR 0003](0003-rubrik-veri-olarak.md)), puanlar rubrik sürümüne bağlı kalır. Bu yüzden silme **satırı yok etmez**, görünürlüğü değiştirir.

## Karar

1. **Üç durum, üç alan:** `rubrics` tablosuna (migration `0006`) `alive` (1 = hayatta, 0 = kalıcı silinmiş), `trashed_at` ve `purge_at` eklendi.
   - **Görünür:** `alive = 1` ve `trashed_at` boş. Liste, okuma, dışa aktarma, etkinleştirme ve puanlama yalnızca bunları görür.
   - **Çöpte:** `alive = 1`, `trashed_at` ve `purge_at` dolu. Herkese gizlidir; yalnızca yönetici çöp kutusu listesinde görünür ve geri alınabilir.
   - **Kalıcı silinmiş:** `alive = 0`. Satır, kriterler ve düzeyler veritabanında kalır; hiçbir uç bunu göstermez ve arayüzden geri alınamaz. Geri getirmek için koda ya da SQL'e müdahale gerekir: `UPDATE rubrics SET alive = 1, trashed_at = NULL, purge_at = NULL WHERE id = ?`.
2. **Kim atılabilir:** yalnızca **etkin olmayan** ve **hiç kullanılmamış** (`used_at` boş) rubrik. Etkin rubrik atılamaz (önce başka rubrik etkinleştirilir), kullanılmış rubrik atılamaz (araştırma verisine bağlıdır): ikisi de 409. Koşullar depoda **tek güncelleme sorgusunda** denetlenir; araya giren etkinleştirme ya da kullanım yarışı kazanır, rubrik atılmaz (409).
3. **Ad dolu kalır:** `(genre, version)` benzersizliği çöpteki ve kalıcı silinmiş satırları da kapsar. Aynı adla yükleme 409 verir; çöpteyse mesaj "geri alın ya da yeni sürüm adı kullanın" der. Böylece geri alma hiçbir zaman ad çakışması üretmez.
4. **Süre site ayarlarından:** `copSuresiAy` ayarı `'1' | '3' | '6'` ay (yoksa 3). Sunucu çöpe atıldığı anda `purge_at = şimdi + süre` hesaplar ve **satıra yazar**; ayar sonradan değişse eski satırlar etkilenmez. "Varsayılana dön" bu ayarı da 3 aya döndürür (onay iletisi söyler). Ay eklenirken ayın son günü taşarsa (31 Ocak + 1 ay) tarih birkaç gün sonraya düşer: kalıcı silinmeyi geciktirir, hiçbir zaman erkene çekmez.
5. **Kendiliğinden kalıcı silme:** sunucu açılırken ve her saat `purge_at ≤ şimdi` olan çöptekileri `alive = 0` yapar (`purgeExpired`; kod `src/lib/run-every.ts`). Hata süreci düşürmez, günlüğe yazılır. Hiçbir satır silinmez.
6. **Uçlar (yalnızca yönetici, `no-store`):** `DELETE /admin/rubrics/:id` çöpe atar (satırı silmez), `POST /admin/rubrics/:id/restore` geri alır (çöpte değilse 409, kalıcı silinmiş ya da olmayan 404), `GET /admin/rubrics/trash` çöpü listeler. Çöpteki rubrik için herkese açık `GET /rubrics/:id` 404 verir.
7. **Arayüz:** `/yonetim` rubrik kartında etkin olmayan ve kullanılmamış satırlara iki adımlı sayfa içi "Çöpe at" (yerel `confirm` yok: gömülü tarayıcılar ona kendiliğinden "İptal" der), altında "Çöp kutusu" tablosu (kalıcı silinme tarihi, tek tıkla "Geri al"). Süre seçimi "Site ayarları" formundadır.

## Reddedilen seçenekler

- **Satırı gerçekten silmek:** geri alınamaz, rubriğe bağlı kayıtlar için yabancı anahtar sorunu çıkarır, araştırma izini bozar.
- **Tek `deleted_at` sütunu:** "çöpte" ile "kalıcı silinmiş"i ayırmak için ikinci bir bilgi gerekir; kullanıcının istediği açık bir 1/0 durumuydu (`alive`).
- **Süreyi her okumada ayardan hesaplamak:** ayarı değiştirmek geçmişteki çöpü sessizce uzatır ya da kısaltır. Satıra yazılan tarih her zaman açıklanabilir.
- **Zamanlayıcı yerine yalnızca okurken tembel temizlik:** hiç okunmayan kayıt hiç temizlenmezdi; saatlik tarama basit ve yeterli.

## Sınırlar ve sonuçlar

- **Zamanlayıcı tek süreçtir:** birden çok sunucu kopyası çalışırsa hepsi aynı güncellemeyi yapar; güncelleme tekrar çalışsa da aynı sonucu verir (eşitsizlik `purge_at ≤ şimdi`), zararsızdır.
- **Kalıcı silinmiş satır sürüm adını tutar:** aynı adı yeniden kullanmak için ya yeni sürüm adı verilir ya da satır koda müdahaleyle geri alınır.
- **Kapsam:** yalnızca rubrik. Metin ve değerlendirme gibi diğer varlıklar için silme yoktur; aynı üç alan sonra eklenebilir, ama değerlendirmelere bağlı veriyi gizlemek ayrı ve daha hassas bir karardır.
- **Gerçek bir "arayüzden kalıcı sil" yoktur:** bilinçli; yönetici yanlışlıkla araştırma verisini yok edemez.
