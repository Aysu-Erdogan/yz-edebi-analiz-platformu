import { describe, expect, it } from 'vitest';
import { summarizePlans, type ModelPlan } from '../src/services/batch-plan.js';
import type { ProviderModelRecord } from '../src/repositories/provider-model.repository.js';

const model = (id: number, provider: ProviderModelRecord['provider'], modelId: string) =>
  ({
    id,
    provider,
    modelId,
    displayName: modelId,
    active: true,
    params: {},
  }) as ProviderModelRecord;

const plan = (
  m: ProviderModelRecord,
  items: number,
  worstUsd: number | null,
  history?: ModelPlan['history'],
): ModelPlan => ({ model: m, items, worstUsd, ...(history && { history }) });

describe('toplu iş planı özeti', () => {
  it('modelleri sağlayıcı şeridine toplar; geçmiş varsa süre ve maliyeti ağırlıklı ortalamayla verir', () => {
    const summary = summarizePlans([
      plan(model(1, 'anthropic', 'a1'), 2, 0.2, { avgLatencyMs: 4000, avgCostUsd: 0.01 }),
      plan(model(2, 'anthropic', 'a2'), 2, 0.4, { avgLatencyMs: 8000, avgCostUsd: 0.03 }),
      plan(model(3, 'google', 'g1'), 3, 0.3, { avgLatencyMs: 1000, avgCostUsd: 0.002 }),
    ]);
    expect(summary.lanes).toEqual([
      {
        provider: 'anthropic',
        items: 4,
        models: [
          { modelId: 'a1', items: 2 },
          { modelId: 'a2', items: 2 },
        ],
        durationMs: 2 * 4000 + 2 * 8000,
        avgLatencyMs: 6000,
        avgCostUsd: 0.02,
      },
      {
        provider: 'google',
        items: 3,
        models: [{ modelId: 'g1', items: 3 }],
        durationMs: 3000,
        avgLatencyMs: 1000,
        avgCostUsd: 0.002,
      },
    ]);
    // Şeritler paralel: toplam süreyi en yavaş şerit belirler.
    expect(summary.durationMs).toBe(24_000);
    expect(summary.expectedUsd).toBeCloseTo(2 * 0.01 + 2 * 0.03 + 3 * 0.002, 10);
    expect(summary.worstUsd).toBeCloseTo(0.9, 10);
  });

  it('geçmişi olmayan şeridin süresini ve ortalamasını bilinmiyor (boş) bırakır, toplam süre de bilinmez', () => {
    const summary = summarizePlans([
      plan(model(1, 'anthropic', 'a1'), 2, 0.2, { avgLatencyMs: 4000, avgCostUsd: 0.01 }),
      plan(model(3, 'google', 'g1'), 3, 0.3),
    ]);
    expect(summary.lanes[1]).toMatchObject({
      provider: 'google',
      durationMs: null,
      avgLatencyMs: null,
      avgCostUsd: null,
    });
    expect(summary.durationMs).toBeNull();
    expect(summary.expectedUsd).toBeNull();
    expect(summary.worstUsd).toBeCloseTo(0.5, 10);
  });

  it('fiyatı bilinmeyen modelde en kötü durum sınırı bilinmiyor olur; maliyeti bilinmeyen geçmişte beklenen maliyet de', () => {
    const summary = summarizePlans([
      plan(model(1, 'openai', 'o1'), 2, null, { avgLatencyMs: 1000, avgCostUsd: null }),
    ]);
    expect(summary.worstUsd).toBeNull();
    expect(summary.expectedUsd).toBeNull();
    expect(summary.lanes[0]).toMatchObject({ durationMs: 2000, avgCostUsd: null });
  });
});
