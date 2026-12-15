import { Router } from 'express';
import { sendOk } from '../lib/http.js';
import { requireAdmin } from '../middleware/auth.js';
import type { AuthService } from '../services/auth.service.js';
import type { SettingsService } from '../services/settings.service.js';

/**
 * Site ayarları (ana sayfa metinleri ve iki renk). Okuma herkese açıktır (arayüz açılışta okur) ve her seferinde
 * doğrulanır (`no-cache`: ETag ile 304 olabilir, eski ayar kalmaz). Yazma ve sıfırlama yalnızca yöneticiye açık.
 */
export function createSettingsRouter(auth: AuthService, settings: SettingsService): Router {
  const router = Router();

  router.get('/settings', async (_req, res) => {
    res.set('Cache-Control', 'no-cache');
    sendOk(res, { settings: await settings.get() });
  });

  router.put('/admin/settings', requireAdmin(auth), async (req, res) => {
    res.set('Cache-Control', 'no-store');
    sendOk(res, { settings: await settings.update(req.body) });
  });

  router.delete('/admin/settings', requireAdmin(auth), async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    sendOk(res, { settings: await settings.reset() });
  });

  return router;
}
