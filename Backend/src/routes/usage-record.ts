import type { Request, Response } from 'express';
import type { NewUsageEvent } from '../repositories/usage.repository.js';
import type { AuthUser } from '../services/auth.service.js';
import type { UsageService } from '../services/usage.service.js';

/**
 * Ücretli çağrı sonuç verince deftere yazar (kullanıcı `requireLogin`'in koyduğu `res.locals.user`'dan).
 * Defter yazılamazsa kullanıcı sonucunu yine alır: para zaten harcandı, sonuç kaybolmasın; hata günlüğe gider.
 */
export async function recordUsage(
  usage: UsageService | undefined,
  req: Request,
  res: Response,
  event: Omit<NewUsageEvent, 'userId'>,
): Promise<void> {
  if (!usage) return;
  try {
    await usage.record({ ...event, userId: (res.locals.user as AuthUser).id });
  } catch (err) {
    req.log?.error({ err }, 'kullanım defteri yazılamadı');
  }
}
