import { Router } from 'express';
import { z } from 'zod';
import { sendOk } from '../lib/http.js';
import { requireAdmin } from '../middleware/auth.js';
import type { AuthService } from '../services/auth.service.js';
import type { CreditService } from '../services/credit.service.js';

const userIdSchema = z.coerce.number().int().positive();

/** Yönetici paneli: kullanıcıya kredi verir (pozitif tutar) ya da geri alır (negatif). Kullanıcı 403 alır. */
export function createAdminCreditRouter(auth: AuthService, credit: CreditService): Router {
  const router = Router();

  router.post('/admin/users/:id/credit', requireAdmin(auth), async (req, res) => {
    const userId = userIdSchema.parse(req.params.id);
    res.set('Cache-Control', 'no-store');
    sendOk(res, await credit.adjust(userId, req.body));
  });

  return router;
}
