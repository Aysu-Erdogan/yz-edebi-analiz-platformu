import { z } from 'zod';
import { estimateCostUsd } from '../domain/model-params.js';
import { generationVars, renderPrompt } from '../domain/prompt.js';
import { GENRES } from '../domain/rubric.js';
import { AppError } from '../lib/errors.js';
import { ProviderError, estimateTokens } from '../providers/provider.js';
import type { ProviderRegistry } from '../providers/registry.js';
import { withResilience, type ResilienceOptions } from '../providers/resilient-provider.js';
import type { ProviderModelRepository } from '../repositories/provider-model.repository.js';
import type { CreditGate } from './credit.service.js';
import type { PromptTemplateService } from './prompt-template.service.js';

/** Model ayarında yoksa kullanılan değerler (generation.service ve batch-cli ile aynı). */
const DEFAULT_MAX_TOKENS = 4096;
const DEFAULT_TIMEOUT_MS = 120_000;

/** Tek çağrının tahmini maliyet üst sınırı (dolar): aşarsa ya da fiyat bilinmiyorsa çağrı yapılmaz. */
export const PREVIEW_MAX_COST_USD = 0.25;

// Hakem sağlayıcısı (deepseek) bilerek yok: yazarlar yalnızca yazar, hakem yalnızca hakem (ADR 0011).
export const WRITER_PROVIDERS = ['anthropic', 'openai', 'google'] as const;

const requestSchema = z.strictObject({
  genre: z.enum(GENRES),
  theme: z.string(), // geçerliliğini generationVars denetler (tek satır, en çok 32 karakter)
  provider: z.enum(WRITER_PROVIDERS),
});

export interface PreviewResult {
  provider: (typeof WRITER_PROVIDERS)[number];
  /** Modelin görünen adı (örn. "Claude Sonnet 5.5"). */
  model: string;
  text: string;
  inputTokens: number;
  outputTokens: number;
  /** Fiyat bilinmiyorsa boş; ama fiyatsız model zaten reddedilir, bu yüzden pratikte doludur. */
  costUsd: number | null;
}

export interface GenerationPreviewService {
  /**
   * `gate` verilirse (kredi): doğrulamalardan ve maliyet sınırından sonra, sağlayıcıyı çağırmadan hemen önce
   * en kötü durum maliyetiyle çağrılır; kredi yetmezse 402 fırlatır ve sağlayıcı çağrılmaz.
   */
  preview(raw: unknown, gate?: CreditGate): Promise<PreviewResult>;
}

export interface GenerationPreviewDeps {
  models: Pick<ProviderModelRepository, 'findActiveByProvider'>;
  templates: Pick<PromptTemplateService, 'getLatest'>;
  providers: ProviderRegistry;
  /** Yeniden deneme ayarları (testlerde bekleme atlanır). Süre sınırı model ayarından gelir. */
  resilience?: ResilienceOptions;
}

/**
 * Karşılaştır sayfasındaki "yazdır": seçilen sağlayıcının etkin modeline aynı komutu sorar ve metni geri
 * verir. **Hiçbir şey kaydedilmez** (ne `generations` ne `texts`): ziyaretçi denemeleri araştırma verisine
 * karışmaz; metin sonra Karşılaştır ile "elle girilen" olarak kaydedilip puanlanır. Ücretli; yönetici girişi
 * ve hız sınırı gelene kadar (F4) herkese açıktır.
 */
export function createGenerationPreviewService(
  deps: GenerationPreviewDeps,
): GenerationPreviewService {
  return {
    async preview(raw, gate) {
      const request = requestSchema.parse(raw);
      const vars = generationVars(request.genre, request.theme);

      const active = await deps.models.findActiveByProvider(request.provider);
      if (active.length !== 1) {
        throw AppError.unavailable(
          `${request.provider} için tek bir etkin model olmalı, ${active.length} var (npm run db:seed)`,
        );
      }
      const model = active[0]!;
      const provider = deps.providers.get(request.provider);

      const template = await deps.templates.getLatest('generate');
      const prompt = renderPrompt(template.body, vars);

      // Para harcamadan önce: tahmini en yüksek maliyet (tüm çıktı tokenı kullanılırsa) sınırın altında olmalı.
      const maxTokens = model.params.maxTokens ?? DEFAULT_MAX_TOKENS;
      const worstCase = estimateCostUsd(
        estimateTokens(prompt),
        maxTokens,
        model.params.priceUsdPerMillion,
      );
      if (worstCase === undefined) {
        throw AppError.validation(
          `Fiyat bilgisi olmayan modelde maliyet sınırı garanti edilemez: ${model.modelId}`,
        );
      }
      if (worstCase > PREVIEW_MAX_COST_USD) {
        throw AppError.validation(
          `Tahmini maliyet ($${worstCase.toFixed(4)}) sınırı ($${PREVIEW_MAX_COST_USD}) aşıyor: çağrı yapılmadı`,
        );
      }

      // Kredi: bütün doğrulamalar geçti, para harcanmadan hemen önce rezerv ayrılır (yetmezse 402, çağrı yok).
      const hold = await gate?.(worstCase);

      const resilient = withResilience(provider, {
        ...deps.resilience,
        timeoutMs: model.params.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      });
      let answer: Awaited<ReturnType<typeof resilient.generateText>>;
      try {
        answer = await resilient.generateText({ model: model.modelId, prompt, maxTokens });
      } catch (error) {
        await hold?.release();
        // Sağlayıcının ham hata metni herkese açık uca sızmasın; ayrıntı sağlayıcı kaydında kalır. Metin uydurulmaz (ADR 0004).
        if (error instanceof ProviderError) {
          throw AppError.unavailable(
            `${model.displayName} şu an metin yazamadı (${error.kind}). Birazdan yeniden deneyin.`,
          );
        }
        throw error;
      }
      const costUsd =
        estimateCostUsd(answer.inputTokens, answer.outputTokens, model.params.priceUsdPerMillion) ??
        null;
      await hold?.settle(costUsd);
      return {
        provider: request.provider,
        model: model.displayName,
        text: answer.text,
        inputTokens: answer.inputTokens,
        outputTokens: answer.outputTokens,
        costUsd,
      };
    },
  };
}
