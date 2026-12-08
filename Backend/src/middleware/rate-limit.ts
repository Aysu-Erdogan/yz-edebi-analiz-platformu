import type { RequestHandler } from 'express';
import { rateLimit, type Options } from 'express-rate-limit';
import { sendError } from '../lib/http.js';

/** Ücretli model çağrısı yapan uçlar (Karşılaştır ve yazdır) için istemci başına bütçe. */
export const PAID_CALL_LIMIT = 20;
export const PAID_CALL_WINDOW_MS = 10 * 60 * 1000;

/** Yönetici girişinde istemci başına başarısız deneme bütçesi (başarılı girişler sayılmaz). */
export const LOGIN_FAIL_LIMIT = 10;
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;

function limiter(options: Partial<Options>): RequestHandler {
  return rateLimit({
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (req, res) => {
      sendError(
        res,
        429,
        'RATE_LIMITED',
        'Çok fazla istek gönderdiniz. Birkaç dakika sonra yeniden deneyin.',
        { requestId: String(req.id ?? '') },
      );
    },
    ...options,
  });
}

/**
 * Ücretli uçlar için ortak hız sınırı. Her uygulama kendi sayacını kurar (testler birbirini etkilemez).
 * shortcut: sayaç süreç belleğinde, tek sunucu için yeterli; birden çok kopya olursa paylaşılan depoya geçilir.
 */
export const createPaidCallLimiter = (): RequestHandler =>
  limiter({ windowMs: PAID_CALL_WINDOW_MS, limit: PAID_CALL_LIMIT });

/** Parola denemesine karşı: yalnızca başarısız (4xx) girişleri sayar. Aynı bellek sınırı geçerli. */
export const createLoginLimiter = (): RequestHandler =>
  limiter({ windowMs: LOGIN_WINDOW_MS, limit: LOGIN_FAIL_LIMIT, skipSuccessfulRequests: true });
