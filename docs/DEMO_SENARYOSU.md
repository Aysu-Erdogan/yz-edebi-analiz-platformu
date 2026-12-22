# 5 dakikalık demo ve yedek plan

Jüri, danışman ya da portföy gösterimi için. Demo, Docker Compose kurulumuyla ve demo verisiyle (30 metin, hakem puanları) yapılır. Bu puanlar **taslak rubrikle** üretildi: bulgu olarak sunmayın.

## Bir gün önce (internet gerekir)

- [ ] `docker compose up --build` çalıştırın, <http://localhost:8080> açılsın. İlk kurulum görüntü ve paket indirir.
- [ ] Docker'ın veritabanı ayrıdır: geliştirme ortamındaki hesaplar burada yoktur. [Yönetici ve kullanıcı hesabını açın](kilavuz/YONETICI_KILAVUZU.md#1-kurulum-ve-ilk-yönetici-hesabı), kullanıcıya Yönetim sayfasından kredi verin.
- [ ] Canlı adım için kökteki `.env` dosyasında DeepSeek (hakem) anahtarı olsun. Metinleri yapıştırdığınız için diğer anahtarlar gerekmez.
- [ ] İki kısa şiiri bir not dosyasında hazır tutun.
- [ ] Akışı kronometreyle bir kez prova edin.
- [ ] Prova sırasında ekran videosu çekin (`Win+Shift+R`), bir kopyasını USB'ye koyun. Videoda parola ya da anahtar görünmesin.
- [ ] İnterneti kapatıp `docker compose up -d` ile Karşılaştır dışındaki akışı bir kez deneyin.

## Sunumdan hemen önce

1. Docker Desktop'ı açın, proje klasöründe `docker compose up -d` (`--build` olmadan).
2. <http://localhost:8080> üzerinden **kullanıcı** hesabıyla giriş yapın.
3. İkinci sekmede **Karşılaştır**'ı açın: tür *Şiir*, tema *Doğa*, iki metni yapıştırın. Henüz düğmeye basmayın.

## Akış

| Süre | Ekran | Yapın | Söyleyin |
| --- | --- | --- | --- |
| 0:00–0:30 | Ana sayfa | İkinci sekmede **Karşılaştır**'a basıp ilk sekmeye dönün. | "Üç yapay zekâ modelinin Türkçe edebi metnini tek sabit hakemle, aynı rubrikle puanlayıp karşılaştırıyoruz. Canlı bir puanlama şu anda arkada çalışıyor." |
| 0:30–1:15 | Rubrik ve Hakkında | Bir türün ölçütlerini gösterin. | "Her türün beş ölçütü var, 1–5 arası puanlanır. Bu taslak sürüm; uzman doğrulaması bekliyor." |
| 1:15–2:30 | Üretim ve Kütüphane | Tür *Hikâye*, tema *Aşk*. Claude ve Gemini metinlerini `Ctrl`+tıklayıp yeni sekmelerde açın (geri dönerseniz süzgeçler sıfırlanır). Her birinde **Puanlamalar**'a inip **Hakemin gerekçeleri: tekrar 1**'i açın, sonra o sekmeyi kapatın. | "Her metin üç kez puanlandı. Hakem her puanın gerekçesini de yazıyor." |
| 2:30–3:45 | Sonuçlar ve Analiz | Ortalama puanlar tablosu, tür grafiği, kriter profili, istatistik; **Puanları CSV indir** düğmesini gösterin. | "Farkın rastlantı olup olmadığına istatistikle bakıyoruz. Sonuçlar taslak rubrikle, yani geçici." |
| 3:45–5:00 | Karşılaştır (ikinci sekme) | **Kriter kriter karşılaştırma** ve **Hakemin gerekçeleri**. | "Hakem metni hangi modelin yazdığını görmüyor." |

"Üç modele de yazdır"ı sunumda kullanmayın: demo verisinde tek bir metnin yazılması 164 saniyeyi bulmuş, Docker kurulumunda ise 120 saniyeyi aşan istek hata verir.

Soru gelirse: Yönetim sayfasında rubrik yükleme ve toplu üretim planı gösterilebilir. **Başlat**'a basmayın, ücretlidir.

## Yedek plan

| Sorun | Ne yapın |
| --- | --- |
| İnternet yok, sağlayıcı hata veriyor ya da kota bitti | Canlı adımı atlayın: "Canlı puanlama internet ister; kayıtlı sonuçlar burada." Kütüphane ve Analiz yerel veritabanından çalışır, giriş ve anahtar istemez. |
| "Yetersiz kredi" | Yönetim sayfasından kredi verin ya da canlı adımı atlayın. |
| Site açılmıyor | Docker Desktop açık mı bakın; `docker compose ps`, sonra `docker compose up -d`. |
| `ports are not available` | `.env` içine `DB_HOST_PORT=13307` yazın. |
| Docker ya da bilgisayar çalışmıyor | Ekran videosunu oynatın. O da yoksa [kullanıcı kılavuzundaki](kilavuz/KULLANICI_KILAVUZU.md) ekran görüntülerini gösterin. |
