import { animate, stagger } from 'animejs';
import { useEffect, useLayoutEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

/** Hareket ancak tarayıcı destekliyorsa ve kullanıcı "hareketi azalt" demediyse; testlerde (jsdom) hep kapalı. */
const canAnimate = () =>
  typeof window.matchMedia === 'function' &&
  typeof IntersectionObserver === 'function' &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Fosforlu kalem vurgusu: sarı bantlı, yazısı görünmez bir kopya metnin arkasında durur; anime.js kopyanın
 * görünen alanını soldan sağa açar. Hareket yoksa bant baştan tam görünür. Satır sonunda bölünmez (kısa metin için).
 */
function Marker({ children }: { children: string }) {
  const ink = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ink.current;
    if (!el || !canAnimate()) return undefined;
    el.style.clipPath = 'inset(0 100% 0 0)';
    const anim = animate(el, {
      clipPath: ['inset(0 100% 0 0)', 'inset(0 0% 0 0)'],
      duration: 1000,
      delay: 450,
      ease: 'inOutQuart',
    });
    return () => {
      anim.revert();
      el.style.clipPath = '';
    };
  }, []);
  return (
    <mark className="relative inline-block bg-transparent whitespace-nowrap text-inherit">
      <span
        ref={ink}
        aria-hidden="true"
        className="highlight pointer-events-none absolute top-0 left-0 text-transparent select-none"
      >
        {children}
      </span>
      <span className="relative">{children}</span>
    </mark>
  );
}

const LITERARY = [
  'Şiir',
  'Öykü',
  'Deneme',
  'tema · Aşk',
  'tema · Doğa',
  'tema · Teknoloji',
  'Claude',
  'Gemini',
  'GPT',
];
const METHODS = [
  'Kör puanlama',
  'Sıcaklık 0',
  'Kruskal-Wallis',
  'Mann-Whitney',
  'Holm düzeltmesi',
  'Cliff δ',
  'CSV dışa aktarım',
];

/** Kayan yazı: içerik iki kez yazılır (ikinci kopya ekran okuyucudan gizli), şerit sonsuz döngüde kayar. */
function Marquee({
  items,
  literary = false,
  reverse = false,
}: {
  items: string[];
  literary?: boolean;
  reverse?: boolean;
}) {
  const item = literary
    ? 'px-3 font-serif text-[22px] font-medium italic whitespace-nowrap'
    : 'border-line bg-surface text-muted inline-flex h-10 items-center rounded-full border px-4 text-[15px] whitespace-nowrap';
  return (
    <div className="marquee">
      <div className="marquee-track gap-2.5" data-reverse={reverse ? '' : undefined}>
        {[...items, ...items].map((text, i) => (
          <span
            key={`${i}-${text}`}
            className={item}
            aria-hidden={i >= items.length ? true : undefined}
          >
            {text}
          </span>
        ))}
      </div>
    </div>
  );
}

const FEATURES: { title: string; text: string; tags: string[]; icon: ReactNode }[] = [
  {
    title: 'Metin analizi',
    text: 'Her metin, türünün rubriğindeki beş ölçütle 1 ile 5 arasında puanlanır. Hakem her puanın gerekçesini de yazar.',
    tags: ['İmge Gücü', 'Ritim ve Ahenk', 'Özgünlük'],
    icon: (
      <>
        <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" />
        <path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5A2.5 2.5 0 0 1 4 20.5z" />
        <path d="M8 7h8M8 11h6" />
      </>
    ),
  },
  {
    title: 'Tema ve tür',
    text: 'Aynı model aşk, doğa ve teknoloji temalarında; şiir, öykü ve denemede nasıl yazıyor? Sonuçlar koşullara göre ayrılır.',
    tags: ['Şiir', 'Öykü', 'Deneme'],
    icon: (
      <>
        <path d="M12 3 3 8l9 5 9-5z" />
        <path d="m3 13 9 5 9-5" />
      </>
    ),
  },
  {
    title: 'Üslup karşılaştırması',
    text: 'Aynı komutla yazılan metinler yan yana okunur: hangi model hangi ölçütte güçlü, hangisinde zayıf kalıyor?',
    tags: ['Claude', 'Gemini', 'GPT'],
    icon: (
      <>
        <path d="M7 4v16M17 4v16" />
        <path d="M3 8h8M13 16h8" />
      </>
    ),
  },
];

// Şiir rubriğinin (v0.1-taslak) gerçek ölçütleri; puanlar örnek kartı göstermek için yazıldı.
const SAMPLE_SCORES: [string, number][] = [
  ['İmge Gücü', 4],
  ['Ritim ve Ahenk', 3],
  ['Duygu Aktarımı', 4],
  ['Özgünlük', 4],
  ['Anlam Bütünlüğü', 4],
];
const SAMPLE_AVERAGE = SAMPLE_SCORES.reduce((sum, [, score]) => sum + score * 0.2, 0);

const FAQ: [string, string][] = [
  [
    'Neden adı Nazire?',
    'Divan edebiyatında bir şiire aynı vezin ve kafiyeyle yazılan karşılık şiire nazire denir. Burada da üç model aynı komutla yazar; hakem hangisinin daha iyi söylendiğini ölçer.',
  ],
  [
    'Puanı kim veriyor?',
    'Tek sabit bir yapay zekâ hakemi: DeepSeek Flash. Metnin hangi modelden geldiğini görmeden ve sıcaklık 0 ile puanlar.',
  ],
  [
    'Neden hakem başka bir şirketten?',
    'Yazarlardan biriyle aynı aileden bir hakem kendi ailesinin metnini kayırabilir. Bu yüzden hakem yazar modellerin dışından seçildi.',
  ],
  [
    'Rubrik kesin mi?',
    'Hayır. Şu anki rubrik taslaktır. Uzman doğrulamasından sonra güncellenecek ve metinler yeniden puanlanacak.',
  ],
  [
    'Hangi istatistik kullanılıyor?',
    'Kruskal-Wallis testi; ardından ikili Mann-Whitney testleri, Holm düzeltmesi ve Cliff δ etki büyüklüğü.',
  ],
  [
    'Verileri indirebilir miyim?',
    'Evet. Tüm puanlar Sonuçlar ve Analiz sayfasından CSV olarak indirilebilir.',
  ],
];

/** Sık sorulanlar: anime.js ile sırayla gelir, üstüne gelince kayar, açılınca + işareti dönerek × olur. */
function Faq() {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = list.current;
    if (!root || !canAnimate()) return undefined;
    const items = [...root.querySelectorAll<HTMLDetailsElement>('details')];
    items.forEach((d) => {
      d.style.opacity = '0';
      d.style.transform = 'translateY(24px)';
    });
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        io.disconnect();
        animate(items, {
          opacity: [0, 1],
          translateY: [24, 0],
          duration: 700,
          delay: stagger(90),
          ease: 'outCubic',
        });
      },
      { threshold: 0.2 },
    );
    io.observe(root);
    const detach = items.map((d) => {
      const bar = d.querySelector<HTMLElement>('[data-bar]');
      const icon = d.querySelector<HTMLElement>('[data-icon]');
      const answer = d.querySelector<HTMLElement>('p');
      const enter = () => {
        animate(d, { translateX: 6, duration: 350, ease: 'outQuad' });
        if (bar && !d.open) animate(bar, { scaleY: 1, duration: 400, ease: 'outCubic' });
      };
      const leave = () => {
        animate(d, { translateX: 0, duration: 650, ease: 'outElastic(1, .6)' });
        if (bar && !d.open) animate(bar, { scaleY: 0, duration: 300, ease: 'inQuad' });
      };
      const toggle = () => {
        if (icon)
          animate(icon, {
            rotate: d.open ? 135 : 0,
            scale: [1.25, 1],
            duration: 600,
            ease: 'outBack(2)',
          });
        if (bar) animate(bar, { scaleY: d.open ? 1 : 0, duration: 400, ease: 'outCubic' });
        if (answer && d.open)
          animate(answer, {
            opacity: [0, 1],
            translateY: [-8, 0],
            duration: 500,
            delay: 80,
            ease: 'outCubic',
          });
      };
      d.addEventListener('pointerenter', enter);
      d.addEventListener('pointerleave', leave);
      d.addEventListener('toggle', toggle);
      return () => {
        d.removeEventListener('pointerenter', enter);
        d.removeEventListener('pointerleave', leave);
        d.removeEventListener('toggle', toggle);
      };
    });
    return () => {
      io.disconnect();
      detach.forEach((off) => off());
    };
  }, []);

  return (
    <div ref={list} className="mx-auto flex max-w-3xl flex-col gap-3">
      {FAQ.map(([question, answer]) => (
        <details
          key={question}
          className="border-line bg-surface hover:border-info/40 open:border-info/40 relative overflow-hidden rounded-2xl border transition-[border-color,box-shadow] open:shadow-[0_8px_24px_rgb(40_26_28/0.06)]"
        >
          <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 px-6 font-serif text-xl font-semibold [&::-webkit-details-marker]:hidden">
            <span>{question}</span>
            <span
              data-icon
              aria-hidden="true"
              className="border-ctrl text-info-ink grid size-9 shrink-0 place-items-center rounded-full border font-sans text-xl font-normal"
            >
              +
            </span>
          </summary>
          <span
            data-bar
            aria-hidden="true"
            className="bg-info absolute inset-y-0 left-0 w-[3px] origin-top"
            style={{ transform: 'scaleY(0)' }}
          />
          <p className="text-muted px-6 pb-5">{answer}</p>
        </details>
      ))}
    </div>
  );
}

export function Home() {
  return (
    <>
      <section className="px-4 pt-20 pb-20 text-center sm:pt-24" aria-labelledby="ana-baslik">
        <p className="eyebrow">Nazire · Yapay zekâ destekli edebi analiz</p>
        <h1
          id="ana-baslik"
          className="mx-auto mt-5 max-w-5xl text-5xl leading-[1.12] sm:text-7xl lg:text-[88px]"
        >
          Üç kalem, <Marker>tek hakem.</Marker>
        </h1>
        <p className="text-muted mx-auto mt-7 max-w-2xl text-lg sm:text-xl">
          Claude, Gemini ve GPT aynı komutla Türkçe şiir, öykü ve deneme yazıyor. Tek bir yapay zekâ
          hakemi, yazarı görmeden, hepsini aynı rubrikle okuyup puanlıyor.
        </p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <Link to="/karsilastir" className="btn btn-primary min-h-13 px-7 text-lg">
            Karşılaştırmaya başla <span aria-hidden="true">→</span>
          </Link>
          <a href="#ornek" className="btn btn-info min-h-13 px-7">
            Örnek analizi gör
          </a>
        </div>
        <div
          className="mx-auto mt-14 max-w-4xl space-y-3"
          role="group"
          aria-label="Türler, temalar, modeller ve yöntemler"
        >
          <Marquee items={LITERARY} literary />
          <Marquee items={METHODS} reverse />
        </div>
      </section>

      <section
        className="bg-surface border-line border-y px-4 py-24"
        aria-labelledby="ozellik-baslik"
      >
        <div className="mx-auto max-w-6xl">
          <p className="eyebrow">Neler yapılıyor</p>
          <h2 id="ozellik-baslik" className="mt-4 text-4xl sm:text-5xl">
            Edebi metni ölçülebilir kılmak
          </h2>
          <p className="text-muted mt-4 max-w-2xl text-lg">
            Her metin, türüne özgü bir rubrikle değerlendirilir; sonuçlar modeller, türler ve
            temalar arasında karşılaştırılır.
          </p>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {FEATURES.map((f) => (
              <article key={f.title} className="border-line bg-page/40 rounded-[20px] border p-8">
                <div
                  className="bg-info/10 text-info-ink mb-6 grid size-13 place-items-center rounded-2xl"
                  aria-hidden="true"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="size-6.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    {f.icon}
                  </svg>
                </div>
                <h3 className="text-2xl">{f.title}</h3>
                <p className="text-muted mt-3">{f.text}</p>
                <ul className="mt-5 flex flex-wrap gap-1.5" aria-label={`${f.title} örnekleri`}>
                  {f.tags.map((tag) => (
                    <li
                      key={tag}
                      className="border-ctrl rounded-full border px-2.5 py-0.5 text-[13px]"
                    >
                      {tag}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="ornek" className="px-4 py-24" aria-labelledby="ornek-baslik">
        <div className="mx-auto max-w-6xl">
          <p className="eyebrow">Örnek analiz</p>
          <h2 id="ornek-baslik" className="mt-4 text-4xl sm:text-5xl">
            Bir şiir, beş ölçüt
          </h2>
          <p className="text-muted mt-4 text-lg">
            Hakemin bir metni nasıl okuduğunu gösteren temsilî bir örnek.
          </p>
          <article className="border-line bg-surface mt-12 grid overflow-hidden rounded-[20px] border shadow-[0_8px_24px_rgb(40_26_28/0.06)] md:grid-cols-[1.1fr_0.9fr]">
            <div className="border-line border-b p-8 sm:p-11 md:border-r md:border-b-0">
              <ul className="mb-6 flex flex-wrap gap-2 text-[13px]" aria-label="Metin bilgileri">
                <li className="bg-page rounded-full px-3 py-1">Tür: Şiir</li>
                <li className="bg-page rounded-full px-3 py-1">Tema: Doğa</li>
                <li className="bg-page rounded-full px-3 py-1">Yazar: gizli (kör puanlama)</li>
                <li className="bg-highlight rounded-full px-3 py-1 font-semibold">
                  Taslak rubrik v0.1
                </li>
              </ul>
              <p className="font-serif text-[22px] leading-[1.75] italic">
                Sabah, dalların arasından süzülen bir ışık
                <br />
                toprağa eğilip adını fısıldıyor;
                <br />
                <mark className="highlight bg-transparent text-inherit">
                  rüzgâr bir mektup gibi açıyor yaprakları,
                </mark>
                <br />
                her satırında yeniden başlayan bir mevsim.
              </p>
              <p className="text-muted mt-6 text-[13px]">
                Temsilî örnek: bu dizeler ve puanlar tasarımı göstermek için yazıldı, gerçek bir
                model çıktısı değildir. İşaretli dize, hakem notunda geçen imgedir.
              </p>
            </div>
            <div className="bg-page/40 p-8 sm:p-10">
              <h3 className="text-2xl">Rubrik puanları</h3>
              <p className="text-muted mt-1 mb-6 text-sm">
                Her ölçüt 1-5 arası, ağırlıklar eşit (0,2).
              </p>
              <ul className="space-y-4">
                {SAMPLE_SCORES.map(([criterion, score]) => (
                  <li key={criterion}>
                    <div className="mb-1.5 flex justify-between text-[15px]">
                      <span>{criterion}</span>
                      <b className="tabular-nums">{score} / 5</b>
                    </div>
                    <div className="bg-soft h-2 overflow-hidden rounded-full" aria-hidden="true">
                      <div
                        className="bg-info h-full rounded-full"
                        style={{ width: `${score * 20}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
              <div className="border-line mt-6 flex items-baseline justify-between border-t pt-5">
                <span className="text-muted text-[15px]">Ağırlıklı ortalama</span>
                <b className="font-serif text-4xl font-semibold">
                  {SAMPLE_AVERAGE.toFixed(1).replace('.', ',')} / 5
                </b>
              </div>
              <div
                className="border-info/30 bg-info/5 mt-6 rounded-2xl border p-4 text-[15px]"
                role="note"
              >
                <p className="text-info-ink mb-1 text-sm font-semibold">Hakem notu</p>
                Rüzgâr ile mektup arasındaki benzetme özgün ve güçlü; ritim ise ikinci dizede
                kesintiye uğruyor.
              </div>
            </div>
          </article>
        </div>
      </section>

      <section className="bg-surface border-line border-y px-4 py-24" aria-labelledby="sss-baslik">
        <div className="mb-10 text-center">
          <p className="eyebrow">Sık sorulanlar</p>
          <h2 id="sss-baslik" className="mt-4 text-4xl sm:text-5xl">
            Merak edilenler
          </h2>
        </div>
        <Faq />
      </section>

      <section className="px-4 py-24 text-center" aria-labelledby="cagri-baslik">
        <h2 id="cagri-baslik" className="mx-auto max-w-3xl text-4xl sm:text-5xl">
          Kendi metinlerinizi aynı ölçütle okutun
        </h2>
        <p className="text-muted mx-auto mt-4 mb-8 max-w-xl text-lg">
          İki ya da üç metni yapıştırın; hakem hepsini aynı rubrikle puanlasın, farkları yan yana
          görün.
        </p>
        <Link to="/karsilastir" className="btn btn-primary min-h-13 px-7 text-lg">
          Karşılaştırmaya başla <span aria-hidden="true">→</span>
        </Link>
      </section>
    </>
  );
}
