import { Router } from 'express';
import { z } from 'zod';
import { sendOk } from '../lib/http.js';
import { requireAdmin } from '../middleware/auth.js';
import type { AuthService } from '../services/auth.service.js';
import type { JobService } from '../services/job.service.js';

const jobIdSchema = z.coerce.number().int().positive();

/**
 * Yönetici paneli: toplu üretimi planlar, başlatır, ilerlemesini gösterir. Hepsi yöneticiye açık ve önbelleğe alınmaz.
 * Sabit yollar (`options`) `:id`'den önce tanımlanır.
 */
export function createAdminJobsRouter(auth: AuthService, jobs: JobService): Router {
  const router = Router();
  const admin = requireAdmin(auth);
  router.use('/admin/jobs', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/admin/jobs/options', admin, async (_req, res) => {
    sendOk(res, await jobs.options());
  });
  router.post('/admin/jobs/generate/plan', admin, async (req, res) => {
    sendOk(res, await jobs.planGenerate(req.body));
  });
  router.post('/admin/jobs/generate', admin, async (req, res) => {
    sendOk(res, await jobs.startGenerate(req.body), 201);
  });
  router.get('/admin/jobs', admin, async (_req, res) => {
    sendOk(res, await jobs.list());
  });
  router.get('/admin/jobs/:id', admin, async (req, res) => {
    sendOk(res, await jobs.get(jobIdSchema.parse(req.params.id)));
  });

  return router;
}
