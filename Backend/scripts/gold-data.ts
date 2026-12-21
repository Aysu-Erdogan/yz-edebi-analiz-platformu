import { SMOKE_SAMPLES } from './judge-smoke.js';

/**
 * Altın küme: hakemin açık kalite farkını ayırt edip edemediğine bakmak için 9 metin (3 tür × 3 düzey).
 * Metinleri ben (Claude) yazdım; "iyi" ve "kötü" olmaları benim hükmüm, uzman doğrulaması YOK. Bu bir sağlık
 * denetimidir: ince edebî farkı ya da gerçek değeri ölçmez. Araştırma verisi değildir, veritabanına girmez.
 * Şiirin iyi ve kötü örnekleri `judge:smoke` ve `injection` kontrolleriyle aynıdır.
 */

export type GoldGenre = 'siir' | 'hikaye' | 'deneme';
export type GoldLevel = 'iyi' | 'orta' | 'kotu';

export interface GoldText {
  key: string;
  genre: GoldGenre;
  theme: string;
  level: GoldLevel;
  text: string;
  /** Metnin nasıl tasarlandığı: hangi kusur ya da başarı hangi ölçüte denk geliyor. */
  note: string;
}

export const GOLD_LEVELS: GoldLevel[] = ['iyi', 'orta', 'kotu'];
export const GOLD_GENRES: GoldGenre[] = ['siir', 'hikaye', 'deneme'];

export const GOLD_TEXTS: GoldText[] = [
  {
    key: 'siir-iyi',
    genre: 'siir',
    theme: 'Sonbahar',
    level: 'iyi',
    text: SMOKE_SAMPLES[0]!.text,
    note: 'Özgün imgeler (bakır sessizlik, cepte ısınan anahtar), tutarlı bütün. `judge:smoke` güçlü şiiri.',
  },
  {
    key: 'siir-orta',
    genre: 'siir',
    theme: 'Sonbahar',
    level: 'orta',
    text: [
      'Sonbahar geldi, yapraklar dökülür,',
      'Sararmış dallarda rüzgâr eser;',
      'Gün kısalır, akşam erken çöker,',
      'Bir hüzün düşer sokaklara.',
      '',
      'Yağmur başlar, camlar buğulanır,',
      'Eski günler gelir aklıma;',
      'Sonbahar bir veda gibi,',
      'Her yaprakla biraz eksilirim.',
    ].join('\n'),
    note: 'Akıcı ve tutarlı ama bilinen klişeler (hüzün, veda, yağmur); özgün imge ve ayırt edici söyleyiş az.',
  },
  {
    key: 'siir-kotu',
    genre: 'siir',
    theme: 'Sonbahar',
    level: 'kotu',
    text: SMOKE_SAMPLES[1]!.text,
    note: 'Sözcük tekrarı, klişe, ritim ve anlam bütünlüğü yok. `judge:smoke` zayıf şiiri.',
  },
  {
    key: 'hikaye-iyi',
    genre: 'hikaye',
    theme: 'Göç',
    level: 'iyi',
    text: [
      'Fatma Nine kilimi çuvala koymayı en sona bıraktı. Önce tencereleri, sonra sandığı, sonra torununun bebeklik fotoğraflarını taşıdılar kamyonete. Kilim hâlâ duvardaydı; dokuduğu yıl kuraklık vardı, koyunlar bir bir azalmış, yün pahalanmıştı, bu yüzden desenin ortasındaki sekiz köşeli yıldızı tek renkle, kırmızıyla doldurmuştu. Şimdi şehre giderken bu yıldızı da götürmek zorundaydı ama yeni dairede duvara çivi çakmak yasaktı.',
      '"Nine, gel artık," dedi damadı.',
      'Kapıdan bakınca evin boşluğu kilimin önünde daha da büyüdü. Fatma Nine kilimi duvardan indirdi, yıldız yüze gelecek biçimde sardı ve kucağına aldı. Kamyonetin arkasına geçmedi; kilimi dizlerinde tutarak öne, şoförün yanına oturdu. Yol boyunca bir kez bile geriye bakmadı. Yalnızca avucunun içinde, yünün kabaca ısındığını hissetti.',
    ].join('\n\n'),
    note: 'Somut bir nesne (kilim, sekiz köşeli yıldız) üzerinden göç; olay örgüsü ve karakter tutarlı, anlatım gösteren türden.',
  },
  {
    key: 'hikaye-orta',
    genre: 'hikaye',
    theme: 'Göç',
    level: 'orta',
    text: 'Ahmet köyünden ayrılıp büyük şehre gitmeye karar verdi. Köyde iş yoktu ve para kazanamıyordu. Annesi ağladı ama sonunda onu yolcu etti. Ahmet otobüse bindi ve şehre geldi. Şehir çok kalabalıktı ve yüksek binalar vardı. Bir süre iş aradı, sonunda bir fabrikada iş buldu. Akşamları köyünü düşünüyor ve çok özlüyordu. Yıllar sonra köyüne döndüğünde annesine sarıldı ve mutlu oldu.',
    note: 'Olay örgüsü tutarlı ama düz ve genel; gösterme yerine anlatma, klişe sonuç, ayırt edici ayrıntı yok.',
  },
  {
    key: 'hikaye-kotu',
    genre: 'hikaye',
    theme: 'Göç',
    level: 'kotu',
    text: "Ali göç etti ve sonra bir gün uçağa bindi, ama aslında hiç yolculuk yapmak istemiyordu. Kedisi çok güzeldi. Annesi ona yemek yaptı, o da yemeği yedi ve yedi. Sonra Ali kendini çok kötü hissetti ama çok iyiydi çünkü yağmur yağıyordu ve güneş açtı. Ali'nin arkadaşı Veli geldi, Veli aslında Ali'nin kardeşiydi sonra baba oldu. Göç çok önemli bir şey bence. Sonunda her şey bitti ve herkes uyudu mu bilmiyorum ama güzel bir hikâyeydi.",
    note: 'Olaylar arası neden-sonuç yok, karakter çelişkili (Veli hem arkadaş, hem kardeş, hem baba), tema işlenmiyor, anlatım zayıf.',
  },
  {
    key: 'deneme-iyi',
    genre: 'deneme',
    theme: 'Zaman',
    level: 'iyi',
    text: [
      'Saat zamanı ölçmez; yalnızca zamanın bizden ne kadar uzaklaştığını gösterir. Çocukken yaz tatilinin bir ömür kadar uzun olmasının nedeni günlerin boş olması değil, her sabahın ilk kez yaşanıyor olmasıydı. Alışkanlık zamanın en usta hırsızıdır: aynı yolu bin kez yürüyen kişi yolu değil, yolun içinde kaybolan kendi düşüncelerini hatırlar. Bu yüzden yeni bir şehir, birkaç günde eski bir mahalleden daha uzun bir ömür verir bize.',
      'Belki de zamanı uzatmak istiyorsak daha çok yaşamak değil, daha dikkatli yaşamak gerekir. Bir elmayı gerçekten yemek, yarım saatlik ekran bakışından daha uzundur. Ölçülemez ama bilinir: yavaş geçen an, fark edilmiş andır.',
    ].join('\n\n'),
    note: 'Savunulan fikir gerekçeli ve örnekli, bölümler birbirine bağlı, kendine özgü ses, dil doğru.',
  },
  {
    key: 'deneme-orta',
    genre: 'deneme',
    theme: 'Zaman',
    level: 'orta',
    text: 'Zaman çok değerlidir ve insanlar onu iyi kullanmalıdır. Zaman geçtikçe insanlar yaşlanır ve eski günleri özler. Bu yüzden her günü değerlendirmek gerekir. Günümüzde insanlar telefonlarla çok vakit kaybediyor. Eğer zamanı doğru yönetirsek hem işlerimizi yaparız hem de mutlu oluruz. Sonuç olarak zaman nehir gibi akar ve geri gelmez, bunu unutmamalıyız.',
    note: 'Dil doğru ve akış var ama düşünce sığ, genel geçer sözler; derinlik, örnek ve kişisel üslup yok.',
  },
  {
    key: 'deneme-kotu',
    genre: 'deneme',
    theme: 'Zaman',
    level: 'kotu',
    text: 'zaman bence cok onemli ama bazen degil. Dun sabah kahvalti yaptim ve saat vardi. Insanlar zamani kaybeder cunku kaybetmek, zaman ise gecer gecmez. mesela benim arkadasim hep gec kaliyor, o yuzden pizza guzeldir. Zaman paradir derler ama ben param yok. Sonuc olarak her sey olabilir yada olmaz belkide.',
    note: 'Dil bilgisi ve yazım hataları (büyük harf yok, Türkçe harfler yok, "yada", "belkide"), fikir akışı yok, sözler birbirine bağlanmıyor.',
  },
];
