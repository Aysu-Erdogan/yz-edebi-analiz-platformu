import { estimateCostUsd } from '../domain/model-params.js';
import { generationVars, renderPrompt } from '../domain/prompt.js';
import { estimateTokens } from '../providers/provider.js';
import type { GenerationRepository } from '../repositories/generation.repository.js';
import type { ProviderModelRecord } from '../repositories/provider-model.repository.js';
import type { PreparedGenerateBatch } from './generate-batch.js';

export const DEFAULT_MAX_TOKENS = 4096;

/** Bir modelin planı: kaç öğe çalıştıracağı, en kötü durum maliyeti ve (varsa) geçmiş ortalamaları. */
export interface ModelPlan {
  model: ProviderModelRecord;
  items: number;
  /** En kötü durum toplamı (dolar): bu modelin tüm öğeleri, çıktı maxTokens kadar olsaydı. Fiyat yoksa boş. */
  worstUsd: number | null;
  /** Geçmiş başarılı çağrıların ortalaması; geçmiş yoksa boş. */
  history?: { avgLatencyMs: number; avgCostUsd: number | null };
}

/** Bir sağlayıcı şeridi: aynı sağlayıcıdaki modeller sırayla çalışır, şeritler paralel. */
export interface LaneSummary {
  provider: string;
  items: number;
  models: { modelId: string; items: number }[];
  /** Şeridin tahmini süresi (ms); şeritteki bir modelin geçmişi yoksa bilinmez (boş). */
  durationMs: number | null;
  avgLatencyMs: number | null;
  avgCostUsd: number | null;
}

export interface PlanSummary {
  lanes: LaneSummary[];
  /** En yavaş şeridin süresi (şeritler paralel); herhangi bir şeridin süresi bilinmiyorsa boş. */
  durationMs: number | null;
  /** Geçmiş ortalamalardan beklenen maliyet (dolar); bir modelin geçmişi ya da maliyeti bilinmiyorsa boş. */
  expectedUsd: number | null;
  /** Her çağrının çıktısı maxTokens kadar olsaydı üst sınır (dolar); fiyatı bilinmeyen model varsa boş. */
  worstUsd: number | null;
}

/** Planı şeritlere toplar. Terminal komutu ve panel aynı özeti kullanır, yalnızca gösterimleri ayrıdır. */
export function summarizePlans(plans: ModelPlan[]): PlanSummary {
  const byProvider = new Map<string, ModelPlan[]>();
  for (const plan of plans) {
    byProvider.set(plan.model.provider, [...(byProvider.get(plan.model.provider) ?? []), plan]);
  }

  const lanes: LaneSummary[] = [...byProvider].map(([provider, lane]) => {
    const items = lane.reduce((sum, p) => sum + p.items, 0);
    const known = lane.every((p) => p.history !== undefined);
    const durationMs = known
      ? lane.reduce((sum, p) => sum + p.items * p.history!.avgLatencyMs, 0)
      : null;
    const costs = known ? lane.map((p) => p.history!.avgCostUsd) : [];
    const avgCostUsd =
      known && costs.every((c) => c !== null)
        ? lane.reduce((sum, p) => sum + p.items * p.history!.avgCostUsd!, 0) / Math.max(items, 1)
        : null;
    return {
      provider,
      items,
      models: lane.map((p) => ({ modelId: p.model.modelId, items: p.items })),
      durationMs,
      avgLatencyMs: durationMs === null ? null : durationMs / Math.max(items, 1),
      avgCostUsd,
    };
  });

  const durations = lanes.map((l) => l.durationMs);
  const expectedUsd = plans.every(
    (p) => p.history?.avgCostUsd !== undefined && p.history.avgCostUsd !== null,
  )
    ? plans.reduce((sum, p) => sum + p.items * p.history!.avgCostUsd!, 0)
    : null;
  const worstUsd = plans.every((p) => p.worstUsd !== null)
    ? plans.reduce((sum, p) => sum + p.worstUsd!, 0)
    : null;
  return {
    lanes,
    durationMs: durations.every((d) => d !== null) ? Math.max(...(durations as number[])) : null,
    expectedUsd,
    worstUsd,
  };
}

/** Toplu üretimin model başına planı: en kötü durum maliyeti ve (varsa) geçmiş ortalamaları. Hiçbir çağrı yapmaz. */
export async function planGeneration(
  generations: Pick<GenerationRepository, 'usageByModel'>,
  prepared: PreparedGenerateBatch,
  models: ProviderModelRecord[],
): Promise<ModelPlan[]> {
  const usage = new Map(
    (await generations.usageByModel(models.map((m) => m.id))).map((u) => [u.providerModelId, u]),
  );
  return models.map((model) => {
    const price = model.params.priceUsdPerMillion;
    const maxTokens = model.params.maxTokens ?? DEFAULT_MAX_TOKENS;
    const perReplicate = prepared.topics.map((t) =>
      estimateCostUsd(
        estimateTokens(renderPrompt(prepared.template.body, generationVars(t.genre, t.theme))),
        maxTokens,
        price,
      ),
    );
    const history = usage.get(model.id);
    return {
      model,
      items: prepared.topics.length * prepared.replicates,
      worstUsd: perReplicate.some((c) => c === undefined)
        ? null
        : perReplicate.reduce<number>((sum, c) => sum + c!, 0) * prepared.replicates,
      ...(history && {
        history: {
          avgLatencyMs: history.avgLatencyMs,
          avgCostUsd:
            estimateCostUsd(history.avgInputTokens, history.avgOutputTokens, price) ?? null,
        },
      }),
    };
  });
}
