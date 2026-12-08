import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { sendError } from '../lib/http.js';

/** Ücretli model çağrısı yapan uçlar (Karşılaştır ve yazdır) için istemci başına bütçe. */
export const PAID_CALL_LIMIT = 20;
export const PAID_CALL_WINDOW_MS = 10 * 60 * 1000;

/**
 * Ücretli uçlar için ortak hız sınırı. Her uygulama kendi sayacını kurar (testler birbirini etkilemez).
 * shortcut: sayaç süreç belleğinde, tek sunucu için yeterli; birden çok kopya olursa paylaşılan depoya geçilir.
 */
export function createPaidCallLimiter(): RequestHandler {
  return rateLimit({
    windowMs: PAID_CALL_WINDOW_MS,
    limit: PAID_CALL_LIMIT,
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
  });
}
