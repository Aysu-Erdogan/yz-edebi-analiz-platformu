import { z } from 'zod';
import { contrastRatio } from '../lib/contrast.js';
import {
  SETTING_KEYS,
  type SettingKey,
  type SettingsRepository,
  type SiteSettings,
} from '../repositories/settings.repository.js';

/** Düğme yazısı beyazdır; vurgu bandının üstündeki yazı sitenin koyu yazı rengidir (`--color-ink`). */
export const BUTTON_TEXT = '#ffffff';
export const HIGHLIGHT_TEXT = '#281a1c';
/** WCAG AA, normal boy yazı. */
export const MIN_CONTRAST = 4.5;
/** Çöp kutusunda kalma süresi seçenekleri (ay). */
export const TRASH_MONTH_CHOICES = ['1', '3', '6'] as const;

/** Kayıtlı çöp süresi (ay); ayar yoksa ya da bozuksa `fallback`. */
export function trashMonthsOf(settings: SiteSettings, fallback: number): number {
  const stored = settings.copSuresiAy;
  return (TRASH_MONTH_CHOICES as readonly (string | undefined)[]).includes(stored)
    ? Number(stored)
    : fallback;
}

// Metinler düz metindir: arayüz React ile basar (HTML yorumlanmaz). Satır sonu ve denetim karakteri yoktur.
const noControl = (s: string) =>
  ![...s].some((ch) => ch.charCodeAt(0) < 0x20 || ch.charCodeAt(0) === 0x7f);
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `En çok ${max} karakter olabilir`)
    .refine(noControl, 'Satır sonu ya da denetim karakteri olamaz')
    .nullable()
    .optional();

const color = (against: string, what: string) =>
  z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, '#rrggbb biçiminde olmalı')
    .transform((c) => c.toLowerCase())
    .refine(
      (c) => contrastRatio(c, against) >= MIN_CONTRAST,
      `Kontrast yetersiz: ${what} en az ${MIN_CONTRAST}:1 olmalı`,
    )
    .nullable()
    .optional();

const settingsSchema = z
  .strictObject({
    ustYazi: text(80),
    baslik: text(80),
    vurguluKisim: text(80),
    aciklama: text(300),
    dugmeRengi: color(BUTTON_TEXT, 'düğme rengi beyaz yazıyla'),
    vurguRengi: color(HIGHLIGHT_TEXT, 'vurgu rengi koyu yazıyla'),
    copSuresiAy: z
      .enum(TRASH_MONTH_CHOICES, 'Çöp süresi 1, 3 ya da 6 ay olabilir')
      .nullable()
      .optional(),
  })
  .refine((o) => Object.keys(o).length > 0, 'En az bir ayar gönderin');

export interface SettingsService {
  /** Kaydedilmiş ayarlar (varsayılanlar arayüzdedir). Herkese açıktır. */
  get(): Promise<SiteSettings>;
  /**
   * Gönderilen ayarları yazar; `null` ya da boş metin o ayarı siler (varsayılana döner). Gönderilmeyene
   * dokunulmaz. Geçersiz bir alan varsa hiçbiri yazılmaz (ZodError).
   */
  update(raw: unknown): Promise<SiteSettings>;
  /** Tüm ayarları siler. */
  reset(): Promise<SiteSettings>;
}

export function createSettingsService(deps: { settings: SettingsRepository }): SettingsService {
  const repo = deps.settings;
  return {
    get: () => repo.all(),
    update: async (raw) => {
      const parsed = settingsSchema.parse(raw);
      const set: SiteSettings = {};
      const remove: SettingKey[] = [];
      for (const key of SETTING_KEYS) {
        const value = parsed[key];
        if (value === undefined) continue;
        if (value === null || value === '') remove.push(key);
        else set[key] = value;
      }
      await repo.apply(set, remove);
      return repo.all();
    },
    reset: async () => {
      await repo.clear();
      return repo.all();
    },
  };
}
