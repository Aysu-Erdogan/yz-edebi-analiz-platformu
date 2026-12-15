import type { Role } from '../../lib/auth';

/** Backend'in `GET /admin/usage` yanıtı (Backend/src/services/usage.service.ts ile aynı biçim). */
export interface UsageGroup {
  key: string;
  calls: number;
  costUsd: number;
}

export interface UsageUserRow {
  userId: number;
  email: string;
  role: Role;
  calls: number;
  costUsd: number;
  /** Son çağrının zamanı (ISO); hiç çağrısı yoksa boş. */
  lastAt: string | null;
  /** Kalan kredi (dolar); hiç kredi satırı yoksa 0. */
  balanceUsd: number;
}

export interface UsageSummary {
  totals: { calls: number; costUsd: number };
  users: UsageUserRow[];
  byGenre: UsageGroup[];
  byModel: UsageGroup[];
  byDay: UsageGroup[];
}

// Sunucudan gelen gövdeye güvenilmez: beklenmeyen biçim hata sayılır, yarım özet gösterilmez.
export const isUsageSummary = (value: unknown): value is UsageSummary => {
  const v = value as UsageSummary | null;
  return (
    typeof v === 'object' &&
    v !== null &&
    typeof v.totals?.calls === 'number' &&
    typeof v.totals.costUsd === 'number' &&
    Array.isArray(v.users) &&
    v.users.every((u) => typeof u?.balanceUsd === 'number') &&
    Array.isArray(v.byGenre) &&
    Array.isArray(v.byModel) &&
    Array.isArray(v.byDay)
  );
};

const cost = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 4, maximumFractionDigits: 4 });

/** Dolar tutarı, dört ondalıkla: tek bir çağrı kuruşun altında kalabilir, 0 görünmesin. */
export const usd = (value: number): string => `$${cost.format(value)}`;

export const roleLabel = (role: Role): string => (role === 'admin' ? 'Yönetici' : 'Kullanıcı');

/** Son çağrı zamanı, tarayıcının saat diliminde; yoksa tire. */
export const lastCall = (iso: string | null): string =>
  iso ? new Date(iso).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' }) : '-';
