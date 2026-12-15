import { z } from 'zod';
import { estimateCostUsd } from '../domain/model-params.js';
import { GENRES, type Genre } from '../domain/rubric.js';
import { AppError } from '../lib/errors.js';
import { estimateTokens } from '../providers/provider.js';
import type { ProviderRegistry } from '../providers/registry.js';
import type {
  ProviderModelRecord,
  ProviderModelRepository,
} from '../repositories/provider-model.repository.js';
import type { TextRepository } from '../repositories/text.repository.js';
import type { CreditGate } from './credit.service.js';
import type { EvaluationResult, EvaluationService } from './evaluation.service.js';
import { DEFAULT_MAX_TOKENS, type JudgedCriterion } from './judge.service.js';
import type { RubricService } from './rubric.service.js';

/**
 * Hakem komutunun (şablon + rubrik) metne eklediği tahmini giriş tokenı: kredi rezervi için bilerek yüksek.
 * shortcut: sabit bir pay, gerçek komut uzunluğu ölçülmüyor; rubrik çok uzayıp gerçek maliyet rezervi aşarsa
 * fazlası çağrıdan sonra ayrıca düşülür. Rezervi komutu kurup sayarak hesaplamaya geç.
 */
export const JUDGE_PROMPT_OVERHEAD_TOKENS = 2000;

// 20000 karakter: OpenAPI'deki metin sınırı. 2-3 metin: Karşılaştır sayfasının sözleşmesi.
const requestSchema = z.strictObject({
  genre: z.enum(GENRES, { error: 'Tür siir, hikaye ya da deneme olmalı (Türkçe karakter yok)' }),
  theme: z.string().trim().min(1, 'Tema boş olamaz').max(32),
  items: z
    .array(
      z.strictObject({
        label: z.string().trim().max(128).optional(),
        body: z.string().trim().min(1, 'Metin boş olamaz').max(20_000),
      }),
    )
    .min(2, 'En az iki metin gerekir')
    .max(3, 'En çok üç metin karşılaştırılır'),
});

export type ComparisonItem =
  | {
      label: string | null;
      textId: number;
      status: 'succeeded';
      /** Ağırlıklı toplam, 0-100. */
      totalScore: number;
      scores: JudgedCriterion[];
      /** Hakem çağrısının token sayıları (kullanım defteri için). */
      inputTokens: number;
      outputTokens: number;
      costUsd: number | null;
    }
  | { label: string | null; textId: number; status: 'failed'; error: string };

export interface ComparisonResult {
  genre: Genre;
  theme: string;
  /** Puanlayan hakem, `sağlayıcı/model` biçiminde. Metinlere yalnızca tür, tema ve metin gider (kör). */
  judge: string;
  rubric: {
    id: number;
    version: string;
    scale: { min: number; max: number };
    criteria: { key: string; label: string; weight: number }[];
  };
  /** İstek sırasıyla. */
  items: ComparisonItem[];
  /** Başarılı çağrıların toplam maliyeti (dolar); hiçbirinin fiyatı bilinmiyorsa boş. */
  totalCostUsd: number | null;
}

export interface ComparisonService {
  /**
   * `gate` verilirse (kredi): hakem, anahtar ve rubrik doğrulandıktan sonra, metin kaydetmeden ve hakemi
   * çağırmadan önce üç metnin en kötü durum maliyetiyle çağrılır; kredi yetmezse 402 fırlatır, hiçbir şey yapılmaz.
   */
  compare(raw: unknown, gate?: CreditGate): Promise<ComparisonResult>;
}

export interface ComparisonDeps {
  texts: TextRepository;
  evaluation: EvaluationService;
  models: ProviderModelRepository;
  rubrics: RubricService;
  providers: ProviderRegistry;
  /** Hakem modelin adı (örn. `deepseek-flash`); sistemin tek sabit hakemi (ADR 0011). */
  judgeModel: string;
}

async function resolveJudge(deps: ComparisonDeps): Promise<ProviderModelRecord> {
  const matches = (await deps.models.findByModelIds([deps.judgeModel])).filter(
    (m) => m.modelId === deps.judgeModel,
  );
  if (matches.length !== 1 || !matches[0]!.active) {
    throw AppError.unavailable(
      `Hakem model kullanılamıyor: ${deps.judgeModel} (kayıtlı, tek ve açık olmalı; npm run db:seed)`,
    );
  }
  return matches[0]!;
}

/**
 * Üç metni yan yana puanlatır: metinler "elle girilen" olarak kaydedilir (model analizine girmez), her biri
 * sabit hakemle ayrı puanlanır. Hakem model adını görmez. Para harcanmadan ve kayıt açılmadan önce hakem,
 * sağlayıcı anahtarı ve etkin rubrik doğrulanır.
 */
export function createComparisonService(deps: ComparisonDeps): ComparisonService {
  return {
    async compare(raw, gate) {
      const request = requestSchema.parse(raw);

      const judge = await resolveJudge(deps);
      deps.providers.get(judge.provider);
      // shortcut: rubrik burada okunur, puanlamada servis etkin rubriği yeniden okur; iki okuma arasında
      // yönetici rubriği değiştirirse ekrandaki kriter adları kayar. Rubrik yönetimi F4'te (giriş) açılır.
      const rubric = await deps.rubrics.getActiveRubric(request.genre);

      // Kredi: her metin için en kötü durum (tahmini giriş + hakemin en çok çıktı tokenı). Fiyat bilinmiyorsa
      // tutar hesaplanamaz ve kredi garanti edilemez; "yazdır" ile aynı kural.
      const worstCases = gate
        ? request.items.map((item) =>
            estimateCostUsd(
              estimateTokens(item.body) + JUDGE_PROMPT_OVERHEAD_TOKENS,
              judge.params.maxTokens ?? DEFAULT_MAX_TOKENS,
              judge.params.priceUsdPerMillion,
            ),
          )
        : [];
      if (worstCases.includes(undefined)) {
        throw AppError.validation(
          `Fiyat bilgisi olmayan hakemde kredi hesaplanamaz: ${judge.modelId}`,
        );
      }
      const hold = await gate?.(worstCases.reduce<number>((total, usd) => total + usd!, 0));

      let ran: { textIds: number[]; settled: PromiseSettledResult<EvaluationResult>[] };
      try {
        const textIds = await deps.texts.createManual(
          request.items.map((item) => ({
            genre: request.genre,
            theme: request.theme,
            body: item.body,
            label: item.label || null,
          })),
        );

        // Biri başarısız olsa da diğerlerinin sonucu kaybolmasın: hepsi bitince bakılır.
        const settled = await Promise.allSettled(
          textIds.map((textId) => deps.evaluation.evaluate({ textId, judgeModelId: judge.id })),
        );
        const crashed = settled.find((s): s is PromiseRejectedResult => s.status === 'rejected');
        if (crashed) throw crashed.reason;
        ran = { textIds, settled };
      } catch (error) {
        await hold?.release();
        throw error;
      }
      const { textIds, settled } = ran;

      const items = settled.map((s, i): ComparisonItem => {
        const result = (
          s as PromiseFulfilledResult<Awaited<ReturnType<EvaluationService['evaluate']>>>
        ).value;
        const base = { label: request.items[i]!.label || null, textId: textIds[i]! };
        return result.status === 'succeeded'
          ? {
              ...base,
              status: 'succeeded',
              totalScore: result.totalScore,
              scores: result.scores,
              inputTokens: result.inputTokens,
              outputTokens: result.outputTokens,
              costUsd: result.costUsd,
            }
          : { ...base, status: 'failed', error: result.error };
      });

      const costs = items.flatMap((i) =>
        i.status === 'succeeded' && i.costUsd !== null ? [i.costUsd] : [],
      );
      const totalCostUsd = costs.length ? costs.reduce((a, b) => a + b, 0) : null;

      // Kredi: hiçbir metin puanlanamadıysa rezerv tamamen iade edilir; aksi hâlde gerçek maliyet düşülür.
      // Başarısız metinlerin maliyeti ölçülemediği için ayrıca düşülmez (ADR 0014).
      if (hold) {
        if (items.some((i) => i.status === 'succeeded')) await hold.settle(totalCostUsd);
        else await hold.release();
      }

      return {
        genre: request.genre,
        theme: request.theme,
        judge: `${judge.provider}/${judge.modelId}`,
        rubric: {
          id: rubric.id,
          version: rubric.version,
          scale: rubric.scale,
          criteria: rubric.criteria.map(({ key, label, weight }) => ({ key, label, weight })),
        },
        items,
        totalCostUsd,
      };
    },
  };
}
