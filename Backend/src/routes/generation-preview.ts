import { Router } from 'express';
import { sendOk } from '../lib/http.js';
import type { GenerationPreviewService } from '../services/generation-preview.service.js';

/**
 * Karşılaştır sayfasındaki "yazdır" ucu. Ücretli model çağrısı yapar, hiçbir şey kaydetmez. Hız sınırı
 * `app.ts`'te bağlanır; yönetici girişi gelene kadar (F4) herkese açıktır: platform gerçek kullanıma açılmayacak.
 */
export function createGenerationPreviewRouter(service: GenerationPreviewService): Router {
  const router = Router();

  router.post('/generations/preview', async (req, res) => {
    sendOk(res, await service.preview(req.body));
  });

  return router;
}
