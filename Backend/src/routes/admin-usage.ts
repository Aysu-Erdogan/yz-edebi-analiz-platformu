import { Router } from 'express';
import { sendOk } from '../lib/http.js';
import { requireAdmin } from '../middleware/auth.js';
import type { AuthService } from '../services/auth.service.js';
import type { UsageService } from '../services/usage.service.js';

/** Yönetici paneli: kullanım defterinin özeti. Yalnızca yönetici görür; kullanıcı 403 alır. */
export function createAdminUsageRouter(auth: AuthService, usage: UsageService): Router {
  const router = Router();

  router.get('/admin/usage', requireAdmin(auth), async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    sendOk(res, await usage.summary());
  });

  return router;
}
