import { describe, expect, it } from 'vitest';
import { AppError } from '../src/lib/errors.js';
import type { ProviderRegistry } from '../src/providers/registry.js';
import type {
  ProviderModelRecord,
  ProviderModelRepository,
} from '../src/repositories/provider-model.repository.js';
import { createJobService } from '../src/services/job.service.js';
import type { PromptTemplateService } from '../src/services/prompt-template.service.js';
import { inMemoryJobs } from './fakes/in-memory-job.repository.js';

const BODY = 'Tür: {{tur}}\nTema: {{tema}}\nUzunluk: {{uzunluk}}';
const priced = { maxTokens: 200, priceUsdPerMillion: { input: 1, output: 2 } };

const model = (
  id: number,
  provider: ProviderModelRecord['provider'],
  overrides: Partial<ProviderModelRecord> = {},
): ProviderModelRecord => ({
  id,
  provider,
  modelId: `m-${id}`,
  displayName: `Model ${id}`,
  active: true,
  params: priced,
  ...overrides,
});

function setup(
  options: { models?: ProviderModelRecord[]; unavailable?: string[]; usage?: unknown[] } = {},
) {
  const all = options.models ?? [model(1, 'anthropic'), model(2, 'google')];
  const jobs = inMemoryJobs();
  const models: ProviderModelRepository = {
    findByIds: async (ids) => all.filter((m) => ids.includes(m.id)),
    findByModelIds: async (names) => all.filter((m) => names.includes(m.modelId)),
    findActiveByProvider: async (provider) =>
      all.filter((m) => m.provider === provider && m.active),
  };
  const templates = {
    getLatest: async () => ({
      id: 7,
      kind: 'generate' as const,
      version: 'v1',
      body: BODY,
      createdAt: new Date(),
    }),
  } as unknown as PromptTemplateService;
  const providers: ProviderRegistry = {
    get(id) {
      if (options.unavailable?.includes(id)) {
        throw AppError.unavailable(`${id} sağlayıcısı kullanılamıyor: API anahtarı tanımlı değil`);
      }
      return {} as ReturnType<ProviderRegistry['get']>;
    },
  };
  const service = createJobService({
    jobs,
    templates,
    models,
    generations: { usageByModel: async () => (options.usage ?? []) as never },
    providers,
  });
  return { service, jobs };
}

const input = {
  topics: [
    { genre: 'siir', theme: 'Sonbahar' },
    { genre: 'hikaye', theme: 'Deniz' },
  ],
  modelIds: [1, 2],
  replicates: 2,
  maxCostUsd: 1.5,
};

describe('yönetici toplu üretim planı', () => {
  it('toplam öğeyi, şeritleri ve üst sınırı hesaplar; hiçbir şey yazmaz', async () => {
    const { service, jobs } = setup();
    const plan = await service.planGenerate(input);
    expect(plan.total).toBe(2 * 2 * 2);
    expect(plan.templateVersion).toBe('v1');
    expect(plan.maxCostUsd).toBe(1.5);
    expect(plan.lanes.map((l) => [l.provider, l.items])).toEqual([
      ['anthropic', 4],
      ['google', 4],
    ]);
    expect(plan.worstUsd).toBeGreaterThan(0);
    expect(plan.blockers).toEqual([]);
    expect(jobs.rows).toHaveLength(0);
  });

  it('bütçe verilmemişse başlatmayı engeller (panelde bütçe zorunlu)', async () => {
    const { service } = setup();
    const plan = await service.planGenerate({ ...input, maxCostUsd: undefined });
    expect(plan.maxCostUsd).toBeNull();
    expect(plan.blockers.join(' ')).toMatch(/bütçe/i);
  });

  it('fiyatı bilinmeyen modelde bütçe garanti edilemez: başlatmayı engeller', async () => {
    const { service } = setup({
      models: [model(1, 'anthropic', { params: {} }), model(2, 'google')],
    });
    const plan = await service.planGenerate(input);
    expect(plan.worstUsd).toBeNull();
    expect(plan.blockers.join(' ')).toMatch(/fiyat/i);
  });

  it('API anahtarı olmayan sağlayıcıyı engel olarak bildirir', async () => {
    const { service } = setup({ unavailable: ['google'] });
    const plan = await service.planGenerate(input);
    expect(plan.blockers.join(' ')).toMatch(/google/);
  });

  it('bitmemiş iş varken başlatmayı engeller', async () => {
    const { service, jobs } = setup();
    await jobs.enqueue({ type: 'generate_batch', payload: {}, total: 1 });
    const plan = await service.planGenerate(input);
    expect(plan.blockers.join(' ')).toMatch(/bitmemiş iş/);
  });

  it('olmayan ya da kapalı modeli 400 ile reddeder', async () => {
    const { service } = setup({
      models: [model(1, 'anthropic'), model(2, 'google', { active: false })],
    });
    await expect(service.planGenerate(input)).rejects.toMatchObject({ status: 400 });
    await expect(service.planGenerate({ ...input, modelIds: [1, 99] })).rejects.toMatchObject({
      status: 400,
    });
  });

  it('hakem (DeepSeek) yazar olarak verilemez: plan ve başlatma 400 verir, iş eklenmez (ADR 0011)', async () => {
    const { service, jobs } = setup({ models: [model(1, 'anthropic'), model(3, 'deepseek')] });
    const withJudge = { ...input, modelIds: [1, 3] };
    await expect(service.planGenerate(withJudge)).rejects.toMatchObject({ status: 400 });
    await expect(service.startGenerate(withJudge)).rejects.toMatchObject({ status: 400 });
    expect(jobs.rows).toHaveLength(0);
  });
});

describe('yönetici toplu üretim başlatma', () => {
  it('tek iş ekler (üretim türü, toplam öğe) ve parametreleri sızdırmadan döner', async () => {
    const { service, jobs } = setup();
    const job = await service.startGenerate(input);
    expect(jobs.rows).toHaveLength(1);
    expect(jobs.rows[0]).toMatchObject({ type: 'generate_batch', total: 8, status: 'pending' });
    expect(job).toMatchObject({ id: 1, status: 'pending', total: 8, done: 0, failed: 0 });
    expect(job).not.toHaveProperty('payload');
  });

  it('bütçesiz isteği reddeder, iş eklemez', async () => {
    const { service, jobs } = setup();
    await expect(service.startGenerate({ ...input, maxCostUsd: undefined })).rejects.toMatchObject({
      status: 400,
    });
    expect(jobs.rows).toHaveLength(0);
  });

  it('bitmemiş iş varken 409 verir, ikinci iş eklemez', async () => {
    const { service, jobs } = setup();
    await service.startGenerate(input);
    await expect(service.startGenerate(input)).rejects.toMatchObject({ status: 409 });
    expect(jobs.rows).toHaveLength(1);
  });

  it('sağlayıcı anahtarı yoksa reddeder, iş eklemez', async () => {
    const { service, jobs } = setup({ unavailable: ['anthropic'] });
    await expect(service.startGenerate(input)).rejects.toMatchObject({ status: 400 });
    expect(jobs.rows).toHaveLength(0);
  });

  it('geçersiz gövdeyi doğrulama hatası olarak reddeder', async () => {
    const { service } = setup();
    await expect(service.startGenerate({ ...input, topics: [] })).rejects.toThrow();
    await expect(service.startGenerate({ ...input, maxCostUsd: -1 })).rejects.toThrow();
    await expect(service.startGenerate(null)).rejects.toThrow();
  });
});

describe('yönetici iş listesi ve seçenekler', () => {
  it('işleri en yeniden eskiye listeler, tek işi getirir, olmayanı 404 yapar', async () => {
    const { service, jobs } = setup();
    await jobs.enqueue({ type: 'generate_batch', payload: { secret: 1 }, total: 3 });
    await jobs.enqueue({ type: 'evaluate_batch', payload: {}, total: 5 });
    const list = await service.list();
    expect(list.map((j) => j.id)).toEqual([2, 1]);
    expect(list[0]).not.toHaveProperty('payload');
    expect((await service.get(1)).total).toBe(3);
    await expect(service.get(99)).rejects.toMatchObject({ status: 404 });
  });

  it('seçenekler yalnızca yazar modellerini sunar: hakem (DeepSeek) listelenmez (ADR 0011)', async () => {
    const { service } = setup({ models: [model(1, 'anthropic'), model(3, 'deepseek')] });
    const { models } = await service.options();
    expect(models.map((m) => m.provider)).toEqual(['anthropic']);
  });

  it('seçenekler: türler ve açık modeller; fiyatı ve sağlayıcı anahtarı durumu işaretli', async () => {
    const { service } = setup({
      models: [
        model(1, 'anthropic'),
        model(2, 'google', { params: {} }),
        model(3, 'openai', { active: false }),
      ],
      unavailable: ['google'],
    });
    const options = await service.options();
    expect(options.genres).toEqual(['siir', 'hikaye', 'deneme']);
    expect(options.models).toEqual([
      {
        id: 1,
        provider: 'anthropic',
        modelId: 'm-1',
        displayName: 'Model 1',
        priced: true,
        available: true,
      },
      {
        id: 2,
        provider: 'google',
        modelId: 'm-2',
        displayName: 'Model 2',
        priced: false,
        available: false,
      },
    ]);
  });
});
