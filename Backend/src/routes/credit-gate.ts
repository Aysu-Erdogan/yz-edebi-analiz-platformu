import type { Request, Response } from 'express';
import type { AuthUser } from '../services/auth.service.js';
import type { CreditGate, CreditService } from '../services/credit.service.js';

/**
 * Giriş yapan kullanıcıya bağlı kredi kapısı (kullanıcı `requireLogin`'in koyduğu `res.locals.user`'dan).
 * Rezerv ayrılamazsa (402) hata servisten yukarı çıkar ve sağlayıcı çağrılmaz. Düşüm ya da iade yazılamazsa
 * kullanıcı sonucunu yine alır: para zaten harcandı, sonuç kaybolmasın; hata günlüğe gider.
 */
export function creditGate(
  credit: CreditService,
  req: Request,
  res: Response,
  reason: string,
): CreditGate {
  const userId = (res.locals.user as AuthUser).id;
  const logFailure = (err: unknown) => req.log?.error({ err }, 'kredi kaydı yazılamadı');
  return async (estimateUsd) => {
    const hold = await credit.hold(userId, estimateUsd, reason);
    return {
      settle: (actualUsd) => hold.settle(actualUsd).catch(logFailure),
      release: () => hold.release().catch(logFailure),
    };
  };
}
