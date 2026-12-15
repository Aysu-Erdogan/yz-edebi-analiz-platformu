import { Router } from 'express';
import { sendOk } from '../lib/http.js';
import type { ComparisonService } from '../services/comparison.service.js';
import type { UsageService } from '../services/usage.service.js';
import { recordUsage } from './usage-record.js';

/**
 * Karşılaştır sayfasının ucu. Ücretli hakem çağrısı yapar. Giriş ve hız sınırı `app.ts`'te bağlanır; sonuç
 * verince çağrı kullanım defterine yazılır (istek başına tek satır: başarılı metinlerin token ve maliyet toplamı).
 */
export function createComparisonsRouter(service: ComparisonService, usage?: UsageService): Router {
  const router = Router();

  router.post('/comparisons', async (req, res) => {
    const result = await service.compare(req.body);
    const done = result.items.flatMap((i) => (i.status === 'succeeded' ? [i] : []));
    const sum = (pick: (i: (typeof done)[number]) => number) =>
      done.length ? done.reduce((total, i) => total + pick(i), 0) : null;
    await recordUsage(usage, req, res, {
      kind: 'compare',
      genre: result.genre,
      model: result.judge,
      inputTokens: sum((i) => i.inputTokens),
      outputTokens: sum((i) => i.outputTokens),
      costUsd: result.totalCostUsd,
    });
    sendOk(res, result);
  });

  return router;
}
