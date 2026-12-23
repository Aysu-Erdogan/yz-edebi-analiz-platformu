import { contrastRatio } from '../../lib/contrast';

/** Yöneticinin değiştirebildiği ayarlar (Backend/src/repositories/settings.repository.ts ile aynı anahtarlar). */
export const TEXT_KEYS = ['ustYazi', 'baslik', 'vurguluKisim', 'aciklama'] as const;
export const COLOR_KEYS = ['dugmeRengi', 'vurguRengi'] as const;
/** Seçmeli ayar: rubrik çöp kutusunda kalma süresi (ay), ADR 0016. */
export const CHOICE_KEYS = ['copSuresiAy'] as const;
export type TextKey = (typeof TEXT_KEYS)[number];
export type ColorKey = (typeof COLOR_KEYS)[number];
export type ChoiceKey = (typeof CHOICE_KEYS)[number];
export type SettingKey = TextKey | ColorKey | ChoiceKey;
export const TRASH_MONTH_CHOICES = ['1', '3', '6'] as const;
/** Yalnızca kaydedilmiş (varsayılandan farklı) ayarlar. */
export type SiteSettings = Partial<Record<SettingKey, string>>;

/** Ayar yokken görünen bugünkü ana sayfa metinleri. */
export const DEFAULT_TEXTS: Record<TextKey, string> = {
  ustYazi: 'Nazire · Yapay zekâ destekli edebi analiz',
  baslik: 'Üç kalem,',
  vurguluKisim: 'tek hakem.',
  aciklama:
    'Claude, Gemini ve GPT aynı komutla Türkçe şiir, hikâye ve deneme yazıyor. Tek bir yapay zekâ hakemi, yazarı görmeden, hepsini aynı rubrikle okuyup puanlıyor.',
};
/** `index.css` `@theme` değerleri (`--color-accent`, `--color-highlight`). */
export const DEFAULT_COLORS: Record<ColorKey, string> = {
  dugmeRengi: '#b4561a',
  vurguRengi: '#eded1c',
};

export const DEFAULT_CHOICES: Record<ChoiceKey, string> = { copSuresiAy: '3' };

/** Düğme yazısı beyaz, vurgu bandındaki yazı sitenin koyu yazı rengidir (`--color-ink`). */
export const COLOR_TEXT: Record<ColorKey, string> = {
  dugmeRengi: '#ffffff',
  vurguRengi: '#281a1c',
};
export const MIN_CONTRAST = 4.5;
export const TEXT_MAX: Record<TextKey, number> = {
  ustYazi: 80,
  baslik: 80,
  vurguluKisim: 80,
  aciklama: 300,
};

const HEX = /^#[0-9a-fA-F]{6}$/;

/** Renk geçerli ve yazısıyla yeterli kontrastta mı. */
export function colorOk(key: ColorKey, value: string): boolean {
  return HEX.test(value) && contrastRatio(value, COLOR_TEXT[key]) >= MIN_CONTRAST;
}

/**
 * Sunucu yanıtını güvenli ayarlara çevirir; asla hata vermez. Tanımsız anahtar, metin olmayan değer, bozuk
 * renk ve yetersiz kontrastlı renk atılır: sayfa her durumda varsayılanlarla açılır, CSS değişkenine kötü
 * değer yazılmaz.
 */
export function parseSettings(raw: unknown): SiteSettings {
  const out: SiteSettings = {};
  if (typeof raw !== 'object' || raw === null) return out;
  const source = raw as Record<string, unknown>;
  for (const key of TEXT_KEYS) {
    const v = source[key];
    if (typeof v === 'string' && v.trim() !== '') out[key] = v;
  }
  for (const key of COLOR_KEYS) {
    const v = source[key];
    if (typeof v === 'string' && colorOk(key, v)) out[key] = v.toLowerCase();
  }
  const months = source.copSuresiAy;
  if ((TRASH_MONTH_CHOICES as readonly unknown[]).includes(months)) {
    out.copSuresiAy = months as string;
  }
  return out;
}

/** Kontrast oranını Türkçe yazar: 4,90 */
export const ratioText = (ratio: number): string => ratio.toFixed(2).replace('.', ',');
