import { GENRES } from '../domain/rubric.js';
import { AppError } from '../lib/errors.js';
import type { ProviderRegistry } from '../providers/registry.js';
import type { GenerationRepository } from '../repositories/generation.repository.js';
import type { JobRepository, StoredJob } from '../repositories/job.repository.js';
import type { ProviderModelRepository } from '../repositories/provider-model.repository.js';
import { planGeneration, summarizePlans, type LaneSummary } from './batch-plan.js';
import { WRITER_PROVIDERS } from './generation-preview.service.js';
import { GENERATE_BATCH, prepareGenerateBatch } from './generate-batch.js';
import type { PromptTemplateService } from './prompt-template.service.js';

const LIST_LIMIT = 20;

/** Panele açılan iş: parametreler (payload) çıkarılır, yalnızca durum ve sayaçlar gider. */
export type PublicJob = Omit<StoredJob, 'payload'>;

export interface JobPlan {
  total: number;
  templateVersion: string;
  lanes: LaneSummary[];
  /** Tahmini toplam süre (ms); geçmiş veri yoksa boş. */
  durationMs: number | null;
  expectedUsd: number | null;
  worstUsd: number | null;
  maxCostUsd: number | null;
  /** Doluysa iş başlatılamaz (panel "Başlat"ı kapatır; sunucu da reddeder). */
  blockers: string[];
}

export interface JobOptions {
  genres: string[];
  models: {
    id: number;
    provider: string;
    modelId: string;
    displayName: string;
    /** Fiyatı yoksa bütçe garanti edilemez, iş başlatılamaz. */
    priced: boolean;
    /** Sağlayıcının API anahtarı tanımlı mı. */
    available: boolean;
  }[];
}

export interface JobService {
  options(): Promise<JobOptions>;
  /** Hiçbir şey yazmaz, sağlayıcıya gitmez: ne kadar iş, süre ve en kötü maliyet. */
  planGenerate(raw: unknown): Promise<JobPlan>;
  /** Planı yeniden hesaplar, engel yoksa işi kuyruğa ekler (işçi sunucu içinde alıp çalıştırır). */
  startGenerate(raw: unknown): Promise<PublicJob>;
  list(): Promise<PublicJob[]>;
  get(id: number): Promise<PublicJob>;
}

export interface JobServiceDeps {
  jobs: JobRepository;
  templates: PromptTemplateService;
  models: ProviderModelRepository;
  generations: Pick<GenerationRepository, 'usageByModel'>;
  providers: ProviderRegistry;
}

const toPublic = ({ payload: _payload, ...job }: StoredJob): PublicJob => job;
const isWriter = (provider: string): boolean =>
  (WRITER_PROVIDERS as readonly string[]).includes(provider);

/**
 * Yöneticinin panelden başlattığı toplu işler. Terminaldeki "önce plan, sonra onay, bütçe zorunlu" akışının aynısı:
 * plan hesabı `batch-plan` ile ortaktır; para harcayan iş yalnızca engeli olmayan plandan başlar.
 */
export function createJobService(deps: JobServiceDeps): JobService {
  const availableProvider = (provider: Parameters<ProviderRegistry['get']>[0]): string | null => {
    try {
      deps.providers.get(provider);
      return null;
    } catch (error) {
      return error instanceof AppError ? error.message : `${provider} kullanılamıyor`;
    }
  };

  async function evaluate(raw: unknown) {
    const prepared = await prepareGenerateBatch(deps.templates, raw);
    const found = await deps.models.findByIds(prepared.modelIds);
    const byId = new Map(found.map((m) => [m.id, m]));
    const unusable = prepared.modelIds.filter((id) => !byId.get(id)?.active);
    if (unusable.length > 0) {
      throw AppError.validation(
        `Kullanılamayan model kimlikleri (yok ya da kapalı): ${unusable.join(', ')}`,
      );
    }
    // Hakem yazar olamaz: kendi yazdığı metni puanlardı (ADR 0011). Karşılaştır ve Yazdır da aynı listeyi kullanır.
    const judges = prepared.modelIds.filter((id) => !isWriter(byId.get(id)!.provider));
    if (judges.length > 0) {
      throw AppError.validation(
        `Yazar olamayan model kimlikleri (hakem ya da deneme sağlayıcısı): ${judges.join(', ')}`,
      );
    }
    const chosen = prepared.modelIds.map((id) => byId.get(id)!);
    const summary = summarizePlans(await planGeneration(deps.generations, prepared, chosen));
    const budget = prepared.payload.maxCostUsd;
    const maxCostUsd = typeof budget === 'number' ? budget : null;

    const pending = (await deps.jobs.list(100)).filter(
      (j) => j.status === 'pending' || j.status === 'running',
    );
    const blockers: string[] = [];
    if (maxCostUsd === null) {
      blockers.push('Bütçe belirtilmedi: panelden başlatırken harcama sınırı zorunludur.');
    }
    const unpriced = chosen.filter((m) => m.params.priceUsdPerMillion === undefined);
    if (unpriced.length > 0) {
      blockers.push(
        `Fiyat bilgisi olmayan model varken bütçe garanti edilemez: ${unpriced.map((m) => m.modelId).join(', ')}`,
      );
    }
    for (const provider of new Set(chosen.map((m) => m.provider))) {
      const problem = availableProvider(provider);
      if (problem) blockers.push(problem);
    }
    if (pending.length > 0) {
      blockers.push(
        `Kuyrukta bitmemiş iş var (${pending.map((j) => `#${j.id}`).join(', ')}); bitmesini bekleyin.`,
      );
    }

    const plan: JobPlan = {
      total: prepared.total,
      templateVersion: prepared.template.version,
      lanes: summary.lanes,
      durationMs: summary.durationMs,
      expectedUsd: summary.expectedUsd,
      worstUsd: summary.worstUsd,
      maxCostUsd,
      blockers,
    };
    return { prepared, plan, pending };
  }

  return {
    async options() {
      const models = (
        await Promise.all(
          WRITER_PROVIDERS.map((provider) => deps.models.findActiveByProvider(provider)),
        )
      ).flat();
      return {
        genres: [...GENRES],
        models: models.map((m) => ({
          id: m.id,
          provider: m.provider,
          modelId: m.modelId,
          displayName: m.displayName,
          priced: m.params.priceUsdPerMillion !== undefined,
          available: availableProvider(m.provider) === null,
        })),
      };
    },

    async planGenerate(raw) {
      return (await evaluate(raw)).plan;
    },

    async startGenerate(raw) {
      const { prepared, plan, pending } = await evaluate(raw);
      // shortcut: bitmemiş-iş denetimi ile ekleme tek adımda değil; tek yönetici varsayımı, çok yönetici olursa kilit ekle.
      if (pending.length > 0) {
        throw AppError.conflict(
          `Kuyrukta bitmemiş iş var (${pending.map((j) => `#${j.id}`).join(', ')}); bitmesini bekleyin.`,
        );
      }
      if (plan.blockers.length > 0) {
        throw AppError.validation(`İş başlatılamaz: ${plan.blockers.join(' ')}`, {
          blockers: plan.blockers,
        });
      }
      const job = await deps.jobs.enqueue({
        type: GENERATE_BATCH,
        payload: prepared.payload,
        total: prepared.total,
      });
      return toPublic(job);
    },

    async list() {
      return (await deps.jobs.list(LIST_LIMIT)).map(toPublic);
    },

    async get(id) {
      const job = await deps.jobs.findById(id);
      if (!job) throw AppError.notFound(`İş bulunamadı: ${id}`);
      return toPublic(job);
    },
  };
}
