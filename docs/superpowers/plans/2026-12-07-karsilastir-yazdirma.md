# Karşılaştır'da "yazdır" Uygulama Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Karşılaştır sayfasında her metin kartından seçili modele (ve tek tıkla üç modele) yazdırıp metni alana doldurmak; metin saklanmaz, puanlama mevcut "Karşılaştır" ile yapılır.

**Architecture:** Backend'e kayıt yazmayan küçük bir uç (`POST /api/v1/generations/preview`): komutu son "generate" şablonundan doldurur, sağlayıcının etkin tek modelini çağırır, metni geri verir. Frontend `Compare.tsx` her kart için bekleme durumu ve iptal denetleyicisi tutar.

**Tech Stack:** TypeScript, Express 5, zod 4, Prisma 7 (yalnızca model okuma), vitest/supertest; React 19, TanStack Query, Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-07-karsilastir-yazdirma-design.md`

## Global Constraints

- Yazdırılan metin **hiçbir tabloya yazılmaz** (`generations`, `texts` yok); araştırma verisine karışmaz.
- Uç ücretli ve F4'e kadar herkese açık (Karşılaştır ucuyla aynı); giriş ve hız sınırı yok.
- Hakem sağlayıcısı (`deepseek`) yazar olarak **seçilemez**: `provider ∈ anthropic | openai | google`.
- Model adı koda gömülmez: etkin model `provider_models` tablosundan bulunur (ADR 0010).
- Sessiz yedek yok (ADR 0004): sağlayıcı hatasında metin uydurulmaz, hata görünür; sağlayıcının ham hata metni istemciye sızmaz.
- Çağrı başına tahmini maliyet üst sınırı sunucuda sabit: `PREVIEW_MAX_COST_USD = 0.25`; aşılırsa ya da model fiyatı bilinmiyorsa çağrı yapılmaz.
- Gerçek ücretli çağrı yalnızca kullanıcının "Evet, çalıştır" onayıyla; testler sahte sağlayıcıyla.
- Commit ve push her seferinde kullanıcı onayıyla. Testler yalnızca `_test`/`_ci` ile biten veritabanında.

## Review Focus

- `provider: "deepseek"` (hakem) ya da bilinmeyen sağlayıcı → 400, çağrı yok (Task 2).
- Aynı sağlayıcıda iki etkin model ya da hiç yok → 503, çağrı yok (Task 2).
- Model boş/yarım cevap verir (`ProviderError('empty_output', …)`) → 503, ham ayrıntı sızmaz, metin yok (Task 2).
- Tema çok uzun / çok satırlı → 400 (Task 2).
- Dolu alan onaysız ezilmez; yazdırma sürerken aynı karta ikinci istek gitmez; iptalde alan eski metnini korur (Task 4).
- Üçünden biri hata verirse diğer ikisi dolar, hata yalnızca o kartta görünür (Task 4).

---

### Task 1: Depo — sağlayıcının etkin modelleri

**Files:**
- Modify: `Backend/src/repositories/provider-model.repository.ts`, `Backend/src/repositories/prisma-provider-model.repository.ts`
- Modify (sahte depolara yeni metot): `Backend/tests/comparison.service.test.ts`, `Backend/tests/comparisons.routes.test.ts`
- Test: `Backend/tests/model-seed.mysql.test.ts` (aynı dosyaya yeni `it`)

**Interfaces:**
- Produces: `ProviderModelRepository.findActiveByProvider(provider: ProviderId): Promise<ProviderModelRecord[]>` — yalnızca `active: true` olanlar, `id` artan.

- [ ] **Step 1: Failing test** — `it('findActiveByProvider yalnızca o sağlayıcının açık modellerini döner')`: `seedModels` ile bir anthropic açık, bir anthropic kapalı (`active:false`), bir google açık kayıt; `findActiveByProvider('anthropic')` yalnızca açık anthropic kaydını (`modelId` ile) döner.
- [ ] **Step 2:** `cd Backend && npx vitest run tests/model-seed.mysql.test.ts` → FAIL (metot yok).
- [ ] **Step 3:** Arayüze metodu ekle; Prisma sınıfında `findMany({ where: { provider, active: true }, orderBy: { id: 'asc' } })` + mevcut `toRecord`. İki sahte depoya `findActiveByProvider: vi.fn()` ekle (tsc kırılmasın).
- [ ] **Step 4:** Aynı komut → PASS; `npx tsc --noEmit` temiz.

### Task 2: Önizleme servisi

**Files:**
- Create: `Backend/src/services/generation-preview.service.ts`
- Test: `Backend/tests/generation-preview.service.test.ts`

**Interfaces:**
- Consumes: `ProviderModelRepository.findActiveByProvider` (Task 1); `PromptTemplateService.getLatest('generate')`; `ProviderRegistry.get(provider)`; `generationVars`, `renderPrompt` (`domain/prompt.ts`); `estimateCostUsd`, `estimateTokens`, `withResilience`.
- Produces:
  ```ts
  export const PREVIEW_MAX_COST_USD = 0.25;
  export interface PreviewResult { provider: 'anthropic'|'openai'|'google'; model: string; text: string; inputTokens: number; outputTokens: number; costUsd: number | null }
  export interface GenerationPreviewService { preview(raw: unknown): Promise<PreviewResult> }
  export interface GenerationPreviewDeps { models: Pick<ProviderModelRepository,'findActiveByProvider'>; templates: Pick<PromptTemplateService,'getLatest'>; providers: ProviderRegistry; resilience?: ResilienceOptions }
  export function createGenerationPreviewService(deps: GenerationPreviewDeps): GenerationPreviewService
  ```
  İstek şeması: `z.strictObject({ genre: z.enum(GENRES), theme: z.string(), provider: z.enum(['anthropic','openai','google']) })`. `model` alanı kayıttaki `displayName`.

- [ ] **Step 1: Failing tests** (sahte depo/şablon/sağlayıcı; metin yazan hiçbir bağımlılık verilmez):
  - `'seçilen sağlayıcının etkin modelini çağırır, komutu tür ve temayla doldurur, metni ve maliyeti döner'` — sağlayıcı `{text:'Yaprak düşer.', inputTokens:100, outputTokens:50}` döner, model fiyatı `{input:2, output:10}`: `costUsd === 0.0007`, `text === 'Yaprak düşer.'`, `generateText` çağrısında `model === 'claude-sonnet-5-5'`, `maxTokens === 8192`, `prompt` temayı içerir.
  - `'hakem sağlayıcısını (deepseek) ve geçersiz türü reddeder, çağrı yapmaz'` → `AppError` 400 `VALIDATION_ERROR`.
  - `'tema çok uzunsa ya da çok satırlıysa 400 verir'`.
  - `'sağlayıcıda etkin model yoksa ya da birden fazlaysa 503 verir, çağrı yapmaz'`.
  - `'tahmini maliyet üst sınırı aşılırsa ya da fiyat bilinmiyorsa çağrı yapmaz'` (fiyat `{input:100, output:1000}` ve fiyatsız model, ikisi de 400).
  - `'sağlayıcı hatasını 503 yapar, ham ayrıntıyı sızdırmaz'` — `ProviderError('empty_output','HAM-AYRINTI sk-1')` → `AppError` 503, mesaj `HAM-AYRINTI` içermez ama `empty_output` ya da Türkçe açıklama içerir.
- [ ] **Step 2:** `npx vitest run tests/generation-preview.service.test.ts` → FAIL (modül yok).
- [ ] **Step 3: Implement** `createGenerationPreviewService`. Sıra: doğrula → modeli bul (tek etkin değilse `AppError.unavailable`) → şablonu doldur → tahmin (`estimateTokens(prompt)`, `model.params.maxTokens ?? 8192`) ve üst sınır/fiyat denetimi (`AppError.validation`) → `withResilience(provider, {...deps.resilience, timeoutMs: model.params.timeoutMs ?? 120_000}).generateText(...)`; `ProviderError` → `AppError.unavailable(`${model.displayName} şu an metin yazamadı (${error.kind}). Birazdan yeniden deneyin.`)`; başka hata aynen fırlar. `generation.service.ts` içindeki varsayılanlarla aynı değerler (kopyalamak yerine oradan dışa aktarma gerekirse dışa aktar).
- [ ] **Step 4:** Aynı komut → PASS; `npx tsc --noEmit && npx eslint src tests` temiz.

### Task 3: Uç, bağlantı ve OpenAPI

**Files:**
- Create: `Backend/src/routes/generation-preview.ts`
- Modify: `Backend/src/app.ts` (yeni isteğe bağlı bağımlılık `previews?: GenerationPreviewService`, tanımlıysa `api.use(...)`), `Backend/src/server.ts` (servisi kur; sağlayıcı kayıt defterini `buildComparisons` ile paylaş), `docs/openapi.yaml` (`/generations/preview`, `/comparisons` girdisi örnek)
- Test: `Backend/tests/generation-preview.routes.test.ts`

**Interfaces:**
- Consumes: `GenerationPreviewService` (Task 2).
- Produces: `POST /api/v1/generations/preview` gövde `{genre, theme, provider}` → `{success:true, data: PreviewResult}`; hata zarfı mevcut biçimde.

- [ ] **Step 1: Failing tests** (`comparisons.routes.test.ts` kalıbı): `'gövdeyi servise verir ve sonucu zarfta döner'` (200, `service.preview` çağrıldı); `'geçersiz gövdede (provider: deepseek) 400 VALIDATION_ERROR döner'` (gerçek servis, sahte bağımlılıklar); `'servis 503 verirse zarfı aynen taşır'`.
- [ ] **Step 2:** Çalıştır → FAIL (404).
- [ ] **Step 3: Implement** yönlendirici (`router.post('/generations/preview', async (req,res)=> sendOk(res, await service.preview(req.body)))`), `app.ts` ve `server.ts` bağlantısı, OpenAPI. Yönlendirici yorumuna "ücretli, F4'e kadar açık, kayıt yazmaz" notu.
- [ ] **Step 4:** `cd Backend && npx vitest run` (tüm backend) → PASS; `npx tsc --noEmit && npx eslint .` temiz.
- [ ] **Step 5: Commit (kullanıcıya sor):** `feat(backend): kayıt yazmayan metin yazdırma ucu (POST /generations/preview)` — Task 1–3.

### Task 4: Karşılaştır sayfası

**Files:**
- Modify: `Frontend/src/features/compare/data.ts`, `Frontend/src/pages/Compare.tsx`
- Test: `Frontend/src/features/compare/data.test.ts`, `Frontend/src/pages/Compare.test.tsx`, `Frontend/src/a11y.test.tsx` (yalnızca çalıştırılır)

**Interfaces:**
- Produces (data.ts):
  ```ts
  export const WRITER_PROVIDER: Record<(typeof MODELS)[number], 'anthropic'|'openai'|'google'> // Claude→anthropic, ChatGPT→openai, Gemini→google
  export interface PreviewResult { provider: string; model: string; text: string; inputTokens: number; outputTokens: number; costUsd: number | null }
  ```
- Davranış (Compare.tsx), kart başına durum (`idle | pending | error(mesaj)`) ve kart başına `AbortController`:
  - "Bu modele yazdır" düğmesi etiket seçili değilse `aria-disabled`, yanında "Önce model seçin" yazar.
  - Tıklayınca (alan doluysa önce `window.confirm`; vazgeçilirse istek yok) `POST /generations/preview` `{genre, theme, provider: WRITER_PROVIDER[label]}`; başarıda `body = text` ve kartın altında "Claude yazdı · ≈ $0,0123" (maliyet boşsa maliyet yazılmaz); alan elle düzenlenince not kalkar.
  - Bekleme sırasında aynı kartta ikinci istek başlamaz; kartta "Beklemeyi bırak" ve ücret uyarısı; iptalde alan eski metnini korur, hata değil bilgi notu.
  - Üstte "Üç modele de yazdır": etiketleri A=Claude, B=ChatGPT, C=Gemini yapar, üç isteği paralel yollar (herhangi bir alan doluysa tek onay). Biri hata verirse diğerleri dolar, hata o kartta `role="alert"` ile görünür.
  - Üst açıklama metni "yapıştırın" yerine yazdırmayı da anlatır.

- [ ] **Step 1: Failing tests** (`Compare.test.tsx`, `fetch` sahte; `window.confirm` `vi.spyOn`):
  - `'Bu modele yazdır: istek tür, tema ve sağlayıcıyla gider, metin alana dolar, maliyet yazılır'`
  - `'model seçili değilse yazdır düğmesi devre dışıdır ve nedeni yazılıdır'`
  - `'dolu alanı ezmeden önce onay sorar; vazgeçilirse metin korunur ve istek yapılmaz'`
  - `'Üç modele de yazdır: etiketler Claude, ChatGPT, Gemini olur, üç istek gider, alanlar dolar'`
  - `'üçünden biri hata verirse diğerleri dolar, hata yalnızca o kartta görünür'`
  - `'yazdırma sürerken Beklemeyi bırak isteği keser ve alan eski metnini korur'`
  - `data.test.ts`: `'WRITER_PROVIDER her model etiketini bir sağlayıcıya bağlar'` (`MODELS` her elemanı için tanımlı, deepseek yok).
- [ ] **Step 2:** `cd Frontend && npx vitest run src/pages/Compare.test.tsx src/features/compare` → FAIL.
- [ ] **Step 3: Implement** `data.ts` sabitleri/tipi ve `Compare.tsx` davranışı (yukarıdaki liste). Mevcut `controller`/"Beklemeyi bırak" kalıbını kart başına çoğalt; yeni bileşen çıkarma yalnızca `Compare.tsx` taşarsa.
- [ ] **Step 4:** `npx vitest run` (tüm frontend) → PASS (a11y dahil, `/karsilastir` 0 ihlal); `npx tsc --noEmit && npx eslint src && npx prettier --check src` temiz.
- [ ] **Step 5: Commit (kullanıcıya sor):** `feat(arayuz): Karşılaştır'da modele yazdırma (tek kart ve üç model)`.

### Task 5: Doğrulama

- [ ] **Step 1:** Tarayıcıda (backend + frontend çalışırken, `fetch` sahte yanıtla; ücretli çağrı yok): tek kart, üç model, onay, iptal, hata kartı; 1280 ve 390 px'te axe 0 ihlal, yatay taşma yok.
- [ ] **Step 2:** Kullanıcıya sor: gerçek tek bir yazdırma ("Evet, çalıştır", ≈ $0,01–0,08) ile uçtan uca doğrulayalım mı. Onay gelmeden gerçek çağrı yok.
- [ ] **Step 3:** Kullanıcıya sor: PR #15 açıklaması ve raporu (`docs/proje-bitirme-raporu` dalı) güncellensin mi; kararın gerekçesi (yazdırılan metin araştırma verisine girmez) için ADR 0013 yazılsın mı.
