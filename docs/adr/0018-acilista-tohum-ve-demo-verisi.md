# ADR 0018: Açılışta tohum ve demo verisi

**Durum:** Kabul (F6 dilim 6A) · **Tarih:** 2026-12-21

## Bağlam

ADR 0005 teslimi `docker compose up --build` olarak belirledi, ama sıfırdan kurulan sistem **boş** açılıyordu: kapsayıcı yalnızca tabloları kuruyordu. Karşılaştırılan modeller, komut şablonları ve taslak rubrik `npm run db:seed` ile (kapsayıcıda çalışmayan, `tsx` ve kaynak gerektiren bir betikle) yükleniyordu; hesap ve metin yoktu. Jüri ya da bağımsız bir hakem Compose'u çalıştırınca Kütüphane ve Sonuçlar sayfalarında hiçbir şey görmezdi. 36 metin ve puanları yalnızca geliştirme veritabanında duruyordu.

## Karar

1. **Tohum açılışta çalışır.** Tohum mantığı `src/seed/run-seed.ts` içinde tek işlevdir (`runSeeds`); `prisma/seed.ts` kalktı. Derlenmiş giriş (`dist/seed/cli.js`) Docker'da şema uygulandıktan sonra, sunucudan önce çalışır: `prisma migrate deploy && node dist/seed/cli.js && node dist/server.js`. Biri başarısızsa sunucu açılmaz. Tohum tekrar çalıştırılabilir ve var olan kayda dokunmaz (yöneticinin kapattığı model ya da etkinleştirdiği rubrik ezilmez).
2. **Demo verisi tek JSON dosyasıdır:** `Backend/prisma/seed-data/demo/demo-veri.json` (yaklaşık 460 KB): modelden üretilmiş 30 metin (Claude, Gemini, GPT; 3 tür × 3 tema + Sonbahar denemesi) ve 99 başarılı hakem değerlendirmesi, puan ve gerekçeleriyle.
   - **Doğal anahtarla bağlanır**, kimlikle değil: model (sağlayıcı + model kodu), şablon (tür + sürüm), rubrik (tür + sürüm). Dosya kimlikleri farklı her veritabanına yüklenir.
   - **Dışarıda kalanlar:** elle girilmiş metinler (Karşılaştır'dan gelenler kullanıcıya ait olabilir), başarısız üretimler ve başarısız değerlendirmeler. Demo çalışan sistemin başarılı sonuçlarını gösterir.
   - **Yükleme tekrar çalıştırılabilir:** aynı tür, tema ve gövdeli metin varsa atlanır. **Hepsi ya da hiçbiri:** eksik bir model, şablon ya da rubrik varsa hiçbir şey yazılmadan açık bir hata verilir (sessiz yedek yok, ADR 0004). Değerlendirmede kullanılan rubrik kilitlenir (`usedAt`).
3. **Açma düğmesi `DEMO_VERI`:** Compose'ta varsayılan `1` (site dolu açılır); boş site için `0`. `npm run demo:yukle` aynı yüklemeyi yerel veritabanında yapar.
4. **Dosya yeniden üretilebilir:** `npm run demo:al` geliştirme veritabanından yalnızca okuyarak dosyayı yazar. Sonuçlar taslak rubrik v0.1 ile verilmiş **geçici** puanlardır; dosyanın `note` alanı bunu taşır ve resmî bulgu olarak sunulmaz.
5. **Yönetici komutları kapsayıcıda çalışır:** çalışma imajına `src` (Prisma istemcisiyle), `scripts` ve `tsconfig.json` eklendi; `docker compose exec -it backend npm run admin -- olustur ...` ile ilk hesap açılır. **Demo hesabı ya da ortak parola yoktur**: hesaplar komutun gizli isteminden açılır.

## Sonuçlar

- `docker compose up --build` sonrası site boş değildir: Kütüphane, Sonuçlar ve Rubrik sayfaları anahtarsız gezilir. Ücretli işlemler için hesap, kredi ve sağlayıcı anahtarı gerekir.
- Depoya yaklaşık 460 KB veri girer; yalnızca yapay zekâ metinleri ve puanları içerir, kişisel veri yoktur (testle denetlenir: anahtar ve e-posta benzeri içerik yok).
- Çalışma imajı büyür: backend imajı ölçüldü, yaklaşık 930 MB (devDependencies ve `tsx` dahil; kaynak kodu ve betikler eklendi). Üretim imajı için ayrı, yalın bir imaj ileride ayrılabilir; şimdilik yönetici komutlarını kapsayıcıda çalıştırabilmek öncelik.
- Demo dosyası şemaya bağlıdır (`version: 1`). Veritabanı şeması değişirse (ör. değerlendirmeye yeni zorunlu alan) dosya `npm run demo:al` ile yeniden üretilmeli; gidiş-dönüş testi (yükle, dışa aktar, dosyayla karşılaştır) bunu yakalar.
- Gerçek rubrik (F7) geldiğinde demo, taslak rubrikle üretilmiş sonuçlar olarak kalır ya da yeni rubrikle yeniden puanlanıp `demo:al` ile yenilenir.

## Reddedilen seçenekler

- **Demo için SQL dökümü:** MySQL sürümüne ve kimliklere bağımlı, okunmaz, şema değişince sessizce bozulur.
- **Her sunucu açılışında tohum ve demo, kapatılamaz:** gerçek bir kurulumda demo verisi istenmeyebilir; `DEMO_VERI` bu yüzden var.
- **Demo hesabı eklemek:** ortak, bilinen bir parola güvenlik açığıdır (ADR 0013); hesap komutla açılır.
