import { Router } from 'express';
import { z } from 'zod';
import { sendOk } from '../lib/http.js';
import { requireAdmin } from '../middleware/auth.js';
import type { AuthService } from '../services/auth.service.js';
import type { RubricService } from '../services/rubric.service.js';

const idSchema = z.coerce.number().int().positive();
// Değerlerin geçerliliğini (tür, durum) servis denetler; burada yalnızca "tek bir metin" olmaları şart.
const filterSchema = z.object({ genre: z.string().optional(), status: z.string().optional() });

/**
 * Rubrik okuma uçları herkese açıktır. Yazma uçları (taslak yükleme, etkinleştirme, çöpe atma ve geri alma)
 * yalnızca yöneticiye açıktır ve giriş servisi verilmezse hiç bağlanmaz. İçeriği düzeltme yok: hata varsa yeni
 * sürüm adıyla yüklenir. `DELETE` satırı silmez, çöp kutusuna atar (ADR 0016).
 */
export function createRubricsRouter(service: RubricService, auth?: AuthService): Router {
  const router = Router();

  router.get('/rubrics', async (req, res) => {
    sendOk(res, await service.listRubrics(filterSchema.parse(req.query)));
  });

  router.get('/rubrics/:id', async (req, res) => {
    sendOk(res, await service.getRubric(idSchema.parse(req.params.id)));
  });

  if (auth) {
    router.post('/admin/rubrics', requireAdmin(auth), async (req, res) => {
      res.set('Cache-Control', 'no-store');
      sendOk(res, await service.importRubric(req.body), 201);
    });

    router.post('/admin/rubrics/:id/activate', requireAdmin(auth), async (req, res) => {
      res.set('Cache-Control', 'no-store');
      sendOk(res, await service.activateRubric(idSchema.parse(req.params.id)));
    });

    router.get('/admin/rubrics/trash', requireAdmin(auth), async (_req, res) => {
      res.set('Cache-Control', 'no-store');
      sendOk(res, await service.listTrashedRubrics());
    });

    router.delete('/admin/rubrics/:id', requireAdmin(auth), async (req, res) => {
      res.set('Cache-Control', 'no-store');
      sendOk(res, await service.trashRubric(idSchema.parse(req.params.id)));
    });

    router.post('/admin/rubrics/:id/restore', requireAdmin(auth), async (req, res) => {
      res.set('Cache-Control', 'no-store');
      sendOk(res, await service.restoreRubric(idSchema.parse(req.params.id)));
    });
  }

  return router;
}
