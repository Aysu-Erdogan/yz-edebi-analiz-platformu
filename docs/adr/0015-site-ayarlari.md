# ADR 0015: Site ayarları (ana sayfa metinleri ve iki renk)

**Durum:** Kabul (F4B dilim 3) · **Tarih:** 2026-12-15

## Bağlam

Ana sayfanın üst yazısı, başlığı, açıklaması ve iki rengi (düğme ve vurgu bandı) koda gömülüydü; yönetici bunları değiştirmek için kod yazmak zorundaydı. Yönetici paneli (ADR 0013, 0014) artık var, bu yüzden bu küçük kısmı panelden ayarlanabilir yapmak istendi. Aynı zamanda erişilebilirlik bu projede bir kabul ölçütü: yönetici yanlışlıkla okunmayan bir renk seçerse site sessizce bozulmamalı.

## Karar

1. **İzinli anahtarlar:** yalnızca altı ayar kaydedilebilir: `ustYazi`, `baslik`, `vurguluKisim`, `aciklama` (metin) ve `dugmeRengi`, `vurguRengi` (renk). Başka anahtar ya da serbest HTML/CSS reddedilir (400 `VALIDATION_ERROR`). Liste kodda tek yerdedir (`SETTING_KEYS`); tablo da bunun dışındaki satırı okumaz.
2. **Yalnızca değişenler saklanır:** `site_settings` tablosu (anahtar, değer, güncellenme zamanı, migration `0005`). Varsayılana eşit ya da boş bir ayar silinir, satır tutulmaz. Varsayılanlar arayüzdedir (`DEFAULT_TEXTS`, `DEFAULT_COLORS`); tablo boşsa site bugünkü gibi görünür.
3. **Metin düz metindir:** sunucu kırpar, uzunluk sınırı koyar (üst yazı, başlık ve vurgulanan kısım en çok 80, açıklama en çok 300 karakter), satır sonu ve denetim karakterini reddeder. HTML olduğu gibi saklanır ve arayüz React ile **metin olarak** basar; hiçbir yerde `dangerouslySetInnerHTML` yoktur.
4. **Renk `#rrggbb` ve okunur olmalı (WCAG AA):** düğme rengi beyaz yazıyla, vurgu rengi koyu yazıyla (`#281a1c`) en az **4,5:1** kontrast vermeli. **Sunucu esastır:** düşük kontrastı 400 ile reddeder. Panel aynı hesabı gösterir ve kaydetmeden önce uyarır (formül iki yerdedir; ikisi aynı değerlerle sınanır).
5. **Uçlar:** `GET /settings` **herkese açıktır** (arayüz girişten önce okur; yanıtta yalnızca bu altı değer vardır, gizli bir şey yok) ve `Cache-Control: no-cache` verir, yani her seferinde doğrulanır. `PUT /admin/settings` ve `DELETE /admin/settings` yalnızca yöneticiye açıktır (girişsiz 401, kullanıcı 403) ve `no-store` verir. PUT'ta `null` ya da boş metin o ayarı siler (varsayılana döner), gönderilmeyene dokunulmaz, geçersiz bir alan varsa **hiçbiri yazılmaz**. DELETE hepsini siler.
6. **Arayüz ayarları açılışta okur** ve kayıtlı renkleri `--color-accent` ve `--color-highlight` değişkenlerine `style.setProperty` ile yazar (CSSOM: sıkı CSP bunu engellemez; `settings.spec.ts` bunu gerçek başlıkla denetler). Ayar yoksa değişken kaldırılır, `index.css` varsayılanı geçer. **Okuma başarısız olursa ya da gövde beklenmedikse site varsayılanlarla açılır**: ayar sunucusu site açılışını bloke edemez. Arayüz gelen değeri de doğrular (bozuk ya da düşük kontrastlı renk atılır).
7. **Panel yanıtı doğrudan önbelleğe yazar:** kayıt ya da sıfırlama yanıtı ayarların yeni hâlidir; yeniden okuma beklemeden site anında güncellenir.

## Reddedilen seçenekler

- **Serbest CSS ya da HTML alanı:** esneklik çok, güvenlik ve erişilebilirlik sözü sıfır. Bu proje için gereksiz.
- **Her anahtar için ayrı sütun:** altı ayar için şema değiştirmek gerekirdi; anahtar-değer yeterli, anahtar listesi uygulama katmanında sınırlı.
- **Kontrastı yalnızca arayüzde denetlemek:** istemci atlanabilir. Sunucu esastır, istemci kullanım kolaylığıdır.

## Sınırlar ve sonuçlar

- **İlk açılışta kısa bir yanıp sönme olabilir:** sayfa önce varsayılanlarla çizilir, ayarlar gelince değişir. Küçük yanıt ve önbellek bunu azaltır, tamamen yok etmez (sunucu tarafı çizim bu projede yok).
- **Türetilmiş tonlar sabit:** `--color-accent-ink` gibi koyu tonlar ve mavi bilgi rengi değişmez. Düğme rengi çok değiştirilirse bu tonlarla uyum bozulabilir; okunurluk korunur (kontrast denetimi düğmeyi korur, bağlantı yazısı `accent-ink` ile kalır).
- **Kapsam dışı:** alt bilgi sloganı, diğer sayfaların metinleri, logo, yazı tipi ve görsel yükleme.
- **Kontrast formülü iki kopya:** `Backend/src/lib/contrast.ts` ve `Frontend/src/lib/contrast.ts`. Üçüncü kullanım çıkarsa ortak pakete taşınır (kodda `shortcut:` notu).
- Dilim 4'te yönetici paneline rubrik yükleme gelecek; ayarlar o panelde aynı sayfada durur.
