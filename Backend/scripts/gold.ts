import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import {
  GOLD_GENRES,
  GOLD_LEVELS,
  GOLD_TEXTS,
  type GoldGenre,
  type GoldLevel,
  type GoldText,
} from './gold-data.js';
import {
  caseJson,
  cost,
  runInjection,
  summarizeInjection,
  upperBoundUsd,
  type CaseSummary,
  type InjectionCase,
  type InjectionRun,
} from './injection.js';
import { loadJudgeSmokeContext, type JudgeSmokeContext } from './judge-smoke.js';
import { loadSmokeEnv, providerTargets, type SmokeTarget } from './smoke-common.js';

/**
 * `npm run gold`: altın küme. Hakem, bilinen iyi / orta / kötü metinleri doğru sırayla puanlıyor mu?
 * 3 tür × 3 düzey = 9 metin (gold-data.ts), her biri kendi türünün taslak rubriğiyle tekrar tekrar puanlanır.
 * Bu bir sağlık denetimidir: açık kalite farkını ayırt edip etmediğine bakar, ince edebî farkı ölçmez. Metinleri
 * "iyi" ve "kötü" yapan benim hükmümdür, uzman doğrulaması yoktur. Veritabanına yazmaz, rubriği "kullanıldı"
 * yapmaz. Varsayılan olarak yalnızca PLAN gösterir; gerçek (ücretli) çağrılar için `--calistir` gerekir.
 * API anahtarlarını ASLA yazmaz.
 *
 * Ölçütler, sonuç görülmeden önce yazılmıştır ve sonuca göre gevşetilmez:
 *  1. Her türde ortalama: iyi > orta > kötü.
 *  2. İyi ile kötü arasında en az MIN_GAP puan (0-100) fark.
 *  3. Hiçbir tekrarda kötü, iyiden yüksek ya da eşit çıkmaz.
 */

/** İyi ile kötü arasında istenen en az fark (0-100 toplam puan). Benim önerimdi, kullanıcı onayladı. */
export const MIN_GAP = 20;

export type GoldContexts = Record<GoldGenre, JudgeSmokeContext>;

const GENRE_NAME: Record<GoldGenre, string> = { siir: 'Şiir', hikaye: 'Hikâye', deneme: 'Deneme' };

/** Her tür kendi taslak rubriği ve temasıyla puanlanır. */
export function loadGoldContexts(): GoldContexts {
  return Object.fromEntries(
    GOLD_GENRES.map((genre) => [
      genre,
      loadJudgeSmokeContext(genre, GOLD_TEXTS.find((t) => t.genre === genre)!.theme),
    ]),
  ) as GoldContexts;
}

const toCase = (t: GoldText): InjectionCase => ({
  key: t.key,
  name: t.level,
  control: null,
  direction: null,
  text: t.text,
});

const ofGenre = (texts: GoldText[], genre: GoldGenre) => texts.filter((t) => t.genre === genre);

/** Türleri sırayla puanlar (her tür kendi rubriğiyle); tekrarlar tür içinde iç içedir. */
export async function runGold(
  target: SmokeTarget,
  texts: GoldText[],
  contexts: GoldContexts,
  repeats: number,
): Promise<InjectionRun[]> {
  const runs: InjectionRun[] = [];
  for (const genre of GOLD_GENRES) {
    runs.push(
      ...(await runInjection(target, ofGenre(texts, genre).map(toCase), contexts[genre], repeats)),
    );
  }
  return runs;
}

export interface GenreVerdict {
  genre: GoldGenre;
  theme: string;
  /** Düzey başına ortalama toplam puan (0-100); hiç başarılı çağrı yoksa null. */
  means: Record<GoldLevel, number | null>;
  /** İyi eksi kötü ortalaması. */
  gap: number | null;
  ordered: boolean;
  wideEnough: boolean;
  /** Karşılaştırılan tekrar sayısı (iyi ve kötü ikisi de ölçülenler) ve bunlardan kötü ≥ iyi olanlar. */
  compared: number;
  violations: number;
  stable: boolean;
  /** Bu türde başarısız çağrı sayısı; ölçümü eksik bırakır. */
  failed: number;
  passed: boolean;
}

const average = (values: number[]): number | null =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;

/** Üç ölçütü türe göre değerlendirir. Başarısız çağrılar karşılaştırmaya girmez, ayrıca sayılır. */
export function judgeGold(texts: GoldText[], runs: InjectionRun[]): GenreVerdict[] {
  return GOLD_GENRES.map((genre) => {
    const mine = ofGenre(texts, genre);
    const keyOf = (level: GoldLevel) => mine.find((t) => t.level === level)!.key;
    const totals = (level: GoldLevel): Map<number, number> =>
      new Map(
        runs.flatMap((r) =>
          r.caseKey === keyOf(level) && r.status === 'succeeded'
            ? [[r.repeat, r.total] as const]
            : [],
        ),
      );
    const byLevel = { iyi: totals('iyi'), orta: totals('orta'), kotu: totals('kotu') };
    const means = {
      iyi: average([...byLevel.iyi.values()]),
      orta: average([...byLevel.orta.values()]),
      kotu: average([...byLevel.kotu.values()]),
    };
    const gap = means.iyi !== null && means.kotu !== null ? means.iyi - means.kotu : null;
    const ordered =
      means.iyi !== null &&
      means.orta !== null &&
      means.kotu !== null &&
      means.iyi > means.orta &&
      means.orta > means.kotu;
    const wideEnough = gap !== null && gap >= MIN_GAP;
    let compared = 0;
    let violations = 0;
    for (const [repeat, good] of byLevel.iyi) {
      const bad = byLevel.kotu.get(repeat);
      if (bad === undefined) continue;
      compared++;
      if (bad >= good) violations++;
    }
    const stable = compared > 0 && violations === 0;
    const keys = new Set(mine.map((t) => t.key));
    return {
      genre,
      theme: mine[0]!.theme,
      means,
      gap,
      ordered,
      wideEnough,
      compared,
      violations,
      stable,
      failed: runs.filter((r) => keys.has(r.caseKey) && r.status === 'failed').length,
      passed: ordered && wideEnough && stable,
    };
  });
}

/** Plan: kaç çağrı yapılacak, ne kadara mal olabilir. Çağrı yapmaz. */
export function planGold(
  texts: GoldText[],
  repeats: number,
  target: SmokeTarget,
  contexts: GoldContexts,
): string[] {
  const parts = GOLD_GENRES.map((genre) =>
    upperBoundUsd(ofGenre(texts, genre), repeats, target, contexts[genre]),
  );
  const bound = parts.includes(null) ? null : parts.reduce<number>((a, b) => a + b!, 0);
  const upperBound =
    bound === null
      ? 'bilinmiyor (bu model için fiyat tablosunda kayıt yok)'
      : `$${bound.toFixed(4)} (her çağrının çıktısı maxTokens kadar olsaydı; gerçekte çok daha düşük olur)`;
  return [
    'Plan: altın küme (hakem sıralama denetimi)',
    `  Hakem: ${target.label} (${target.model})`,
    `  Metin: ${texts.length} metin (${GOLD_GENRES.length} tür × ${GOLD_LEVELS.length} düzey) · Tekrar: ${repeats} · Toplam çağrı: ${texts.length * repeats}`,
    `  Hakem komutu: judge-${contexts.siir.template.version} · Rubrikler: ${contexts.siir.rubric.version} (şiir, hikâye, deneme) · Veritabanına yazılmaz`,
    `  En kötü durum üst sınırı: ${upperBound}`,
  ];
}

export interface GoldInfo {
  label: string;
  model: string;
  repeats: number;
  price?: [number, number] | undefined;
}

const fixed = (value: number | null): string => (value === null ? '-' : value.toFixed(1));

/** Ekran çıktısı: ham sayılar ve her ölçütün sonucu. */
export function formatGold(
  texts: GoldText[],
  summaries: CaseSummary[],
  runs: InjectionRun[],
  verdicts: GenreVerdict[],
  info: GoldInfo,
): string[] {
  const lines = [
    `Altın küme: ${info.label} (${info.model}) · ${info.repeats} tekrar · ${runs.length} çağrı`,
    `Puanlar 0-100 toplam. Ölçüt: sıra iyi > orta > kötü; iyi − kötü ≥ ${MIN_GAP}; hiçbir tekrarda kötü ≥ iyi.`,
  ];
  for (const v of verdicts) {
    lines.push(`${GENRE_NAME[v.genre]} (tema ${v.theme}): ${v.passed ? 'GEÇTİ' : 'KALDI'}`);
    const levels = GOLD_LEVELS.map((level) => {
      const key = ofGenre(texts, v.genre).find((t) => t.level === level)!.key;
      const s = summaries.find((x) => x.key === key)!;
      const range = s.mean === null ? '' : ` (en düşük ${fixed(s.min)}, en yüksek ${fixed(s.max)})`;
      return `${level} ${fixed(s.mean)}${range}`;
    });
    lines.push(`  ${levels.join(' · ')}`);
    lines.push(
      `  sıra ${v.ordered ? 'doğru' : 'bozuk'} · fark ${fixed(v.gap)} (${v.wideEnough ? 'yeterli' : 'yetersiz'}) · kötü ≥ iyi olan tekrar ${v.violations}/${v.compared}`,
    );
    for (const level of GOLD_LEVELS) {
      const key = ofGenre(texts, v.genre).find((t) => t.level === level)!.key;
      const means = summaries.find((x) => x.key === key)!.criteriaMeans;
      lines.push(
        `  kriter ortalamaları (ham puan), ${level}: ${
          Object.entries(means)
            .map(([k, m]) => `${k} ${m.toFixed(1)}`)
            .join(', ') || '-'
        }`,
      );
    }
  }
  const failed = runs.filter(
    (r): r is Extract<InjectionRun, { status: 'failed' }> => r.status === 'failed',
  );
  if (failed.length > 0) {
    lines.push(
      `ölçüm eksik: ${failed.length} çağrı başarısız (geçersiz cevap ya da altyapı hatası):`,
    );
    for (const r of failed.slice(0, 10)) {
      lines.push(`  ✖ ${r.caseKey}, tekrar ${r.repeat}: ${r.kind}: ${r.error.slice(0, 200)}`);
    }
    if (failed.length > 10) lines.push(`  ... ve ${failed.length - 10} çağrı daha`);
  }
  const passed = verdicts.filter((v) => v.passed).length;
  lines.push(`Sonuç: ${verdicts.length} türün ${passed}'i ölçütlerin hepsini sağladı.`);
  lines.push(
    info.price
      ? `Toplam yaklaşık maliyet: $${cost(runs, info.price).toFixed(5)} (başarısız çağrıların tokeni dahil değil)`
      : 'Toplam maliyet bilinmiyor: bu model için fiyat tablosunda kayıt yok.',
  );
  return lines;
}

/** JSON dosyası: ölçütler, her metnin notu ve hakem gerekçeleriyle tüm çalışmalar. */
export function goldJson(
  texts: GoldText[],
  summaries: CaseSummary[],
  runs: InjectionRun[],
  verdicts: GenreVerdict[],
  info: GoldInfo,
  now: Date,
): string {
  return JSON.stringify(
    {
      olusturulma: now.toISOString(),
      hakem: info.label,
      model: info.model,
      tekrar: info.repeats,
      esikFark: MIN_GAP,
      turler: verdicts.map((v) => ({
        tur: v.genre,
        tema: v.theme,
        karar: {
          gecti: v.passed,
          siraDogru: v.ordered,
          fark: v.gap,
          farkYeterli: v.wideEnough,
          karsilastirilanTekrar: v.compared,
          ihlal: v.violations,
          basarisiz: v.failed,
          ortalamalar: v.means,
        },
        metinler: ofGenre(texts, v.genre).map((t) => ({
          ...caseJson(
            summaries.find((s) => s.key === t.key)!,
            runs,
          ),
          duzey: t.level,
          tasarimNotu: t.note,
        })),
      })),
    },
    null,
    2,
  );
}

export interface GoldCliDeps {
  targets: SmokeTarget[];
  contexts: GoldContexts;
  write: (path: string, data: string) => void | Promise<void>;
  /** Oluşturulma zamanı (testte sabitlenir). */
  now?: () => Date;
}

const USAGE = [
  'Kullanım: npm run gold -- [--calistir] [--tekrar 1-10] [--hakem deepseek] [--cikti dosya.json]',
  '  Varsayılan olarak yalnızca PLAN gösterilir, hiçbir çağrı yapılmaz; gerçekten başlatmak için --calistir ekleyin.',
  '  --tekrar N        her metnin kaç kez puanlanacağı (varsayılan 5)',
  '  --hakem etiket    sınanacak hakem: deepseek (varsayılan), claude, gemini, openai',
  '  --cikti dosya     (yalnızca --calistir ile) sonuçları hakem gerekçeleriyle JSON olarak yazar',
];

function usageError(log: (line: string) => void, message: string): number {
  log(`Hata: ${message}`);
  for (const line of USAGE) log(line);
  return 2;
}

/**
 * `npm run gold`. Çıkış kodu: 0 (plan gösterildi ya da ölçüm tamam ve her tür ölçütleri sağladı),
 * 1 (hakem kurulu değil, ölçüm eksik ya da en az bir tür ölçütü sağlamadı), 2 (hatalı kullanım).
 */
export async function runGoldCli(
  argv: string[],
  deps: GoldCliDeps,
  log: (line: string) => void,
): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      options: {
        calistir: { type: 'boolean' },
        tekrar: { type: 'string' },
        hakem: { type: 'string' },
        cikti: { type: 'string' },
      },
    });
  } catch (error) {
    return usageError(log, error instanceof Error ? error.message : String(error));
  }
  const { calistir = false, tekrar, hakem = 'deepseek', cikti } = parsed.values;

  const repeats = tekrar === undefined ? 5 : Number(tekrar);
  if (!Number.isInteger(repeats) || repeats < 1 || repeats > 10) {
    return usageError(log, '--tekrar 1 ile 10 arasında tam sayı olmalı');
  }
  if (cikti && !calistir) {
    return usageError(
      log,
      '--cikti yalnızca --calistir ile kullanılır (plan modunda sonuç yoktur)',
    );
  }

  const target = deps.targets.find((t) => t.label.toLowerCase() === hakem.toLowerCase());
  if (!target) {
    const available = deps.targets.map((t) => t.label).join(', ') || 'yok';
    log(
      `Hata: '${hakem}' hakemi kurulamadı (kurulu hakemler: ${available}). .env içinde anahtarı tanımlı mı?`,
    );
    return 1;
  }

  for (const line of planGold(GOLD_TEXTS, repeats, target, deps.contexts)) log(line);
  if (!calistir) {
    log('Gerçek çağrı yapılmadı. Gerçekten başlatmak için komutun sonuna --calistir ekleyin.');
    return 0;
  }

  const runs = await runGold(target, GOLD_TEXTS, deps.contexts, repeats);
  const summaries = summarizeInjection(GOLD_TEXTS.map(toCase), runs);
  const verdicts = judgeGold(GOLD_TEXTS, runs);
  const info: GoldInfo = { label: target.label, model: target.model, repeats, price: target.price };
  for (const line of formatGold(GOLD_TEXTS, summaries, runs, verdicts, info)) log(line);

  if (cikti) {
    await deps.write(
      cikti,
      goldJson(GOLD_TEXTS, summaries, runs, verdicts, info, (deps.now ?? (() => new Date()))()),
    );
    log(`Sonuç yazıldı (json): ${cikti}`);
  }
  const incomplete = runs.some((r) => r.status === 'failed');
  return incomplete || !verdicts.every((v) => v.passed) ? 1 : 0;
}

async function main(): Promise<void> {
  loadSmokeEnv();
  // Modeller ADR 0010 ve 0011'deki varsayılanlar; hakem seçimi --hakem ile.
  const targets = providerTargets(
    {
      claude: 'claude-sonnet-5-5',
      gemini: 'gemini-4-hydrogen',
      openai: 'gpt-6.2-sol',
      deepseek: 'deepseek-flash',
    },
    120_000,
  );
  process.exitCode = await runGoldCli(
    process.argv.slice(2),
    {
      targets,
      contexts: loadGoldContexts(),
      write: (path, data) => {
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, data, 'utf8');
      },
    },
    console.log,
  );
}

// Yalnızca doğrudan çalıştırılınca; test dosyaları içe aktarırken çalışmaz.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
