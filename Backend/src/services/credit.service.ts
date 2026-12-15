import { z } from 'zod';
import { AppError } from '../lib/errors.js';
import type { CreditRepository } from '../repositories/credit.repository.js';
import type { UserRepository } from '../repositories/user.repository.js';

const MICRO_PER_USD = 1_000_000;
/** Tek verme ya da geri alma satırının üst sınırı (dolar): tutar sütunu (Int, yaklaşık 2147 dolar) taşmasın. */
export const MAX_ADJUST_USD = 1000;

const toMicro = (usd: number) => Math.round(usd * MICRO_PER_USD);
const toUsd = (micro: number) => micro / MICRO_PER_USD;

const adjustSchema = z.strictObject({
  /** Pozitif: kredi ver, negatif: geri al. */
  amountUsd: z
    .number()
    .refine((n) => toMicro(n) !== 0, 'Tutar sıfır olamaz')
    .refine((n) => Math.abs(n) <= MAX_ADJUST_USD, `Tek seferde en çok ${MAX_ADJUST_USD} dolar`),
  reason: z.string().trim().min(1).max(190),
});

/** Bir ücretli çağrının ayrılmış kredisi: çağrı bitince `settle`, sonuç alınamazsa `release` çağrılır. */
export interface CreditHold {
  /**
   * Çağrı sonuç verdi. Gerçek maliyet (dolar) rezervden küçükse fark iade edilir, büyükse fazlası da düşülür.
   * `null`: maliyet ölçülemedi, rezerv harcanmış sayılır.
   */
  settle(actualUsd: number | null): Promise<void>;
  /** Çağrı sonuç vermedi: rezerv tamamen iade edilir. */
  release(): Promise<void>;
}

/** Servislere verilen kapı: ücretli çağrıdan hemen önce tahmini en yüksek maliyetle çağrılır; yetmezse 402 fırlatır. */
export type CreditGate = (estimateUsd: number) => Promise<CreditHold>;

export interface CreditService {
  /** Kullanıcının kredisinden `estimateUsd` kadarını ayırır. Yetmezse `INSUFFICIENT_CREDIT` (402) fırlatır. */
  hold(userId: number, estimateUsd: number, reason: string): Promise<CreditHold>;
  /** Yönetici: kredi verir (pozitif) ya da geri alır (negatif, bakiyeden büyükse 409). Yeni bakiyeyi döner. */
  adjust(userId: number, raw: unknown): Promise<{ balanceUsd: number }>;
  /** Satırı olan her kullanıcının bakiyesi (dolar). */
  balancesUsd(): Promise<Map<number, number>>;
}

export interface CreditDeps {
  credit: CreditRepository;
  users: Pick<UserRepository, 'findById'>;
}

// shortcut: rezerv ile iade arasında sunucu çökerse tutar rezervde takılı kalır; temizleyici yok, yönetici
// gerekirse kredi ekler. Satır sayısı binleri geçince bakiye için ayrı özet sütununa geçilir.
export function createCreditService(deps: CreditDeps): CreditService {
  return {
    async hold(userId, estimateUsd, reason) {
      const reservedMicro = Math.max(1, toMicro(estimateUsd));
      const reserved = await deps.credit.post(
        { userId, kind: 'reserve', amountMicro: -reservedMicro, reason },
        true,
      );
      if (!reserved.ok) {
        throw AppError.insufficientCredit(toUsd(reserved.balanceMicro), toUsd(reservedMicro));
      }

      let finished = false;
      const once = async (run: () => Promise<unknown>) => {
        if (finished) return;
        finished = true;
        await run();
      };
      return {
        settle: (actualUsd) =>
          once(async () => {
            if (actualUsd === null) return;
            const diff = reservedMicro - toMicro(actualUsd);
            if (diff > 0) {
              await deps.credit.post(
                {
                  userId,
                  kind: 'release',
                  amountMicro: diff,
                  reason: `${reason}: kullanılmayan rezerv iadesi`,
                },
                false,
              );
            } else if (diff < 0) {
              await deps.credit.post(
                { userId, kind: 'reserve', amountMicro: diff, reason: `${reason}: tahmin aşıldı` },
                false,
              );
            }
          }),
        release: () =>
          once(() =>
            deps.credit.post(
              {
                userId,
                kind: 'release',
                amountMicro: reservedMicro,
                reason: `${reason}: çağrı sonuç vermedi, iade`,
              },
              false,
            ),
          ),
      };
    },

    async adjust(userId, raw) {
      const { amountUsd, reason } = adjustSchema.parse(raw);
      if (!(await deps.users.findById(userId))) {
        throw AppError.notFound(`Kullanıcı bulunamadı: ${userId}`);
      }
      const amountMicro = toMicro(amountUsd);
      const posted = await deps.credit.post(
        { userId, kind: amountMicro > 0 ? 'grant' : 'revoke', amountMicro, reason },
        amountMicro < 0,
      );
      if (!posted.ok) {
        throw AppError.conflict(
          `Geri alınacak tutar bakiyeden büyük: bakiye $${toUsd(posted.balanceMicro).toFixed(4)}`,
        );
      }
      return { balanceUsd: toUsd(posted.balanceMicro) };
    },

    async balancesUsd() {
      const all = await deps.credit.balances();
      return new Map([...all].map(([userId, micro]) => [userId, toUsd(micro)]));
    },
  };
}
