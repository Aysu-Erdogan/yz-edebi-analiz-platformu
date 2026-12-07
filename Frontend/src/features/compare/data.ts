/**
 * `POST /comparisons` sözleşmesi ve ekranın kullandığı saf yardımcılar (DOM'a dokunmaz).
 * Anahtarlar backend'in yanıtıyla aynıdır (docs/openapi.yaml).
 */

import type { Profile } from '../analytics/data';

export const MAX_BODY_LENGTH = 20_000;
export const THEMES = ['Aşk', 'Doğa', 'Teknoloji'] as const;
export const GENRES = ['siir', 'hikaye', 'deneme'] as const;
export const SLOT_LETTERS = ['A', 'B', 'C'] as const;
/** Metni hangi modelin yazdığı (isteğe bağlı etiket); serbest metin yok, yalnızca projedeki üç model. */
export const MODELS = ['Claude', 'ChatGPT', 'Gemini'] as const;

/**
 * "Yazdır" ucuna giden sağlayıcı. Hakem sağlayıcısı (deepseek) yok: yazarlar yalnızca yazar (ADR 0011).
 * Hangi modelin kullanılacağını sunucu bulur (model listesi veridir, ADR 0010).
 */
export const WRITER_PROVIDER = {
  Claude: 'anthropic',
  ChatGPT: 'openai',
  Gemini: 'google',
} as const satisfies Record<(typeof MODELS)[number], string>;

/** `POST /generations/preview` yanıtı: yazılan metin; sunucuda kaydedilmez. */
export interface PreviewResult {
  provider: string;
  /** Modelin görünen adı (örn. "Claude Sonnet 5.5"). */
  model: string;
  text: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number | null;
}

export interface ComparisonRequest {
  genre: string;
  theme: string;
  items: { label: string; body: string }[];
}

export interface ScoredCriterion {
  key: string;
  /** Ham puan (rubrik ölçeğinde). */
  score: number;
  /** 0-100 karşılığı. */
  normalized: number;
  comment: string;
}

export type ComparisonItem =
  | {
      label: string | null;
      textId: number;
      status: 'succeeded';
      /** Ağırlıklı toplam, 0-100. */
      totalScore: number;
      scores: ScoredCriterion[];
      costUsd: number | null;
    }
  | { label: string | null; textId: number; status: 'failed'; error: string };

export interface ComparisonResult {
  genre: string;
  theme: string;
  judge: string;
  rubric: {
    id: number;
    version: string;
    scale: { min: number; max: number };
    criteria: { key: string; label: string; weight: number }[];
  };
  items: ComparisonItem[];
  totalCostUsd: number | null;
}

export interface Slot {
  label: string;
  body: string;
}

/** Aynı ad birden çok metinde geçiyorsa ("Claude" iki yuvada) grafikte ayırt edilsin diye sıra numarası eklenir. */
export function uniqueNames(names: string[]): string[] {
  return names.map((name, i) =>
    names.filter((n) => n === name).length > 1 ? `${name} ${i + 1}` : name,
  );
}

/**
 * Radar grafiğinin girdisi: başarılı her metin bir çokgen (ham kriter puanı), eksenler rubrik kriterleri.
 * `authors` yalnızca başarılı metinlerdir (gösterge ve çokgenlerin işaretleri aynı sıradan gelir; çokgensiz ad görünmez).
 */
export function radarInput(
  result: ComparisonResult,
  names: string[],
): { profile: Profile; authors: string[] } {
  const all = uniqueNames(names);
  const authors = all.filter((_, i) => result.items[i]?.status === 'succeeded');
  const profile: Profile = {
    kapsam: `tür ${result.genre}`,
    kriterler: result.rubric.criteria.map((c) => c.key),
    gruplar: result.items.flatMap((item, i) =>
      item.status === 'succeeded'
        ? [
            {
              anahtar: all[i]!,
              n: 1,
              ortalamalar: Object.fromEntries(item.scores.map((s) => [s.key, s.score])),
            },
          ]
        : [],
    ),
  };
  return { profile, authors };
}

/** Boş bırakılan alanlar atlanır; etiketi boş olan metin "Metin A/B/C" adını alır (yuvanın harfi korunur). */
export function buildRequest(genre: string, theme: string, slots: Slot[]): ComparisonRequest {
  return {
    genre,
    theme,
    items: slots.flatMap((slot, i) =>
      slot.body.trim()
        ? [{ label: slot.label.trim() || `Metin ${SLOT_LETTERS[i]}`, body: slot.body.trim() }]
        : [],
    ),
  };
}

/** Skoru en yüksek olanların indeksleri (beraberlikte hepsi); sayı yoksa boş. */
export function bestIndexes(values: (number | null)[]): number[] {
  const present = values.flatMap((v) => (v === null ? [] : [v]));
  if (present.length === 0) return [];
  const best = Math.max(...present);
  return values.flatMap((v, i) => (v === best ? [i] : []));
}

/** Kriter ağırlıkları yüzdeye çevrilir (rubrikte 0,5/0,3/0,2 ya da 50/30/20 yazılmış olabilir). */
export function weightPercents(criteria: { weight: number }[]): number[] {
  const sum = criteria.reduce((a, c) => a + c.weight, 0);
  return criteria.map((c) => (sum > 0 ? (c.weight / sum) * 100 : 0));
}

/** Bir öğenin bir kriterdeki ham puanı; öğe başarısızsa ya da kriter yoksa null. */
export function rawScore(item: ComparisonItem, key: string): number | null {
  if (item.status !== 'succeeded') return null;
  return item.scores.find((s) => s.key === key)?.score ?? null;
}
