/** Yöneticinin değiştirebildiği tek tek ayarlar (F4B dilim 3). Başka anahtar kabul edilmez. */
export const SETTING_KEYS = [
  'ustYazi',
  'baslik',
  'vurguluKisim',
  'aciklama',
  'dugmeRengi',
  'vurguRengi',
  /** Rubrik çöp kutusunda kalma süresi: '1' | '3' | '6' ay (ADR 0016). Yoksa 3. */
  'copSuresiAy',
] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];

/** Yalnızca kaydedilmiş (varsayılandan farklı) ayarlar; varsayılanlar arayüzdedir. */
export type SiteSettings = Partial<Record<SettingKey, string>>;

export interface SettingsRepository {
  /** Kaydedilmiş ayarlar. Tablodaki tanımsız anahtarlar verilmez. */
  all(): Promise<SiteSettings>;
  /** `set` yazılır (var olan güncellenir), `remove` silinir; ikisi tek işlemde. */
  apply(set: SiteSettings, remove: SettingKey[]): Promise<void>;
  /** Hepsini siler (varsayılana dön). */
  clear(): Promise<void>;
}
