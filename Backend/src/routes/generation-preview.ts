import { Router } from 'express';
import type { Genre } from '../domain/rubric.js';
import { sendOk } from '../lib/http.js';
import type { CreditService } from '../services/credit.service.js';
import type { GenerationPreviewService } from '../services/generation-preview.service.js';
import type { UsageService } from '../services/usage.service.js';
import { creditGate } from './credit-gate.js';
import { recordUsage } from './usage-record.js';

/**
 * Karşılaştır sayfasındaki "yazdır" ucu. Ücretli model çağrısı yapar, araştırma verisine hiçbir şey kaydetmez;
 * yalnızca kullanım defterine bir satır yazılır. Giriş ve hız sınırı `app.ts`'te bağlanır; çağrıdan önce
 * kullanıcının kredisinden rezerv ayrılır (yetmezse 402, sağlayıcı çağrılmaz).
 */
export function createGenerationPreviewRouter(
  service: GenerationPreviewService,
  credit: CreditService,
  usage?: UsageService,
): Router {
  const router = Router();

  router.post('/generations/preview', async (req, res) => {
    const result = await service.preview(req.body, creditGate(credit, req, res, 'Yazdır'));
    await recordUsage(usage, req, res, {
      kind: 'preview',
      // Servis gövdeyi doğruladı (tür yalnızca siir/hikaye/deneme olabilir), yoksa buraya gelinmezdi.
      genre: (req.body as { genre: Genre }).genre,
      model: `${result.provider}/${result.model}`,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      costUsd: result.costUsd,
    });
    sendOk(res, result);
  });

  return router;
}
