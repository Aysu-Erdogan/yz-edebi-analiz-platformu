import type { Genre } from '../domain/rubric.js';

/** `compare`: Karşılaştır (hakem puanlar), `preview`: Yazdır (model metin yazar). */
export type UsageKind = 'compare' | 'preview';

export interface NewUsageEvent {
  userId: number;
  kind: UsageKind;
  genre: Genre;
  /** Yanıttaki ad: "sağlayıcı/model". */
  model: string;
  /** Ölçülemediyse (örn. hiçbir metin puanlanamadı) boş. */
  inputTokens: number | null;
  outputTokens: number | null;
  /** Tahmini dolar maliyeti; fiyat ya da token bilinmiyorsa boş. */
  costUsd: number | null;
}

export interface StoredUsageEvent extends NewUsageEvent {
  id: number;
  createdAt: Date;
}

/** Ücretli çağrı defteri. Araştırma verisinden (metinler, üretimler, puanlar) ayrıdır. */
export interface UsageRepository {
  add(event: NewUsageEvent): Promise<void>;
  /** Tüm satırlar, kimlik sırasıyla. */
  findAll(): Promise<StoredUsageEvent[]>;
}
