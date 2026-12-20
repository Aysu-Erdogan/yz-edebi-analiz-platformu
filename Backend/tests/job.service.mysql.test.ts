import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { AppError } from '../src/lib/errors.js';
import { createDb } from '../src/lib/prisma.js';
import { MockProvider } from '../src/providers/mock-provider.js';
import type { ProviderRegistry } from '../src/providers/registry.js';
import { PrismaGenerationRepository } from '../src/repositories/prisma-generation.repository.js';
import { PrismaJobRepository } from '../src/repositories/prisma-job.repository.js';
import { PrismaPromptTemplateRepository } from '../src/repositories/prisma-prompt-template.repository.js';
import { PrismaProviderModelRepository } from '../src/repositories/prisma-provider-model.repository.js';
import { GENERATE_BATCH, createGenerateBatchHandler } from '../src/services/generate-batch.js';
import { createGenerationService } from '../src/services/generation.service.js';
import { createJobRunner } from '../src/services/job-runner.js';
import { createJobService } from '../src/services/job.service.js';
import { createPromptTemplateService } from '../src/services/prompt-template.service.js';
import { cleanGenerationData } from './support/db-clean.js';
import { assertSafeTestDatabase, testDatabaseUrl } from './support/test-db.js';

const url = testDatabaseUrl();
const TEMPLATE_BODY = 'Tür: {{tur}}\nTema: {{tema}}\nUzunluk: {{uzunluk}}';
const params = { maxTokens: 200, priceUsdPerMillion: { input: 1, output: 2 } };

if (url) {
  assertSafeTestDatabase(url);
  const db = createDb(url);
  const jobs = new PrismaJobRepository(db);
  const models = new PrismaProviderModelRepository(db);
  const generations = new PrismaGenerationRepository(db);
  const templates = createPromptTemplateService(new PrismaPromptTemplateRepository(db));
  const mock = new MockProvider({ respond: (req) => `[${req.model}] metin` });
  const providers: ProviderRegistry = {
    get(id) {
      if (id !== 'anthropic') throw AppError.unavailable(`${id} sağlayıcısı kullanılamıyor`);
      return mock;
    },
  };
  const service = createJobService({ jobs, templates, models, generations, providers });
  const generation = createGenerationService({
    models,
    generations,
    templates,
    providers,
    resilience: { sleep: async () => {} },
  });
  const runner = createJobRunner({
    jobs,
    handlers: {
      [GENERATE_BATCH]: createGenerateBatchHandler({
        generation,
        generations,
        models,
        templates,
        providers,
      }),
    },
    pollMs: 5,
  });
  const clean = async () => {
    await db.job.deleteMany();
    await cleanGenerationData(db);
  };
  afterAll(async () => {
    await clean();
    await db.$disconnect();
  });

  describe('MySQL: yönetici toplu üretim servisi (başlat, çalıştır, izle)', () => {
    let modelId: number;
    const body = () => ({
      topics: [
        { genre: 'siir', theme: 'Sonbahar' },
        { genre: 'hikaye', theme: 'Deniz' },
      ],
      modelIds: [modelId],
      replicates: 2,
      maxCostUsd: 1,
    });
    beforeEach(async () => {
      await clean();
      await templates.createTemplate({ kind: 'generate', version: 'v1', body: TEMPLATE_BODY });
      modelId = (
        await db.providerModel.create({
          data: {
            provider: 'anthropic',
            modelId: 'm-a',
            displayName: 'Model A',
            active: true,
            defaultParams: params,
          },
        })
      ).id;
    });

    it('plan: gerçek veritabanından toplamı ve en kötü maliyeti hesaplar, hiçbir şey yazmaz', async () => {
      const plan = await service.planGenerate(body());
      expect(plan).toMatchObject({ total: 4, templateVersion: 'v1', maxCostUsd: 1, blockers: [] });
      expect(plan.worstUsd).toBeGreaterThan(0);
      expect(await db.job.count()).toBe(0);
      expect(await db.generation.count()).toBe(0);
    });

    it('başlat → işçi çalıştırır → ilerleme ve sonuç görünür; biten iş yeni işi engellemez', async () => {
      const started = await service.startGenerate(body());
      expect(started).toMatchObject({ status: 'pending', total: 4, done: 0 });
      // Bitmemiş iş varken ikinci başlatma 409.
      await expect(service.startGenerate(body())).rejects.toMatchObject({ status: 409 });
      expect(await db.job.count()).toBe(1);

      await runner.runUntilIdle();

      const finished = await service.get(started.id);
      expect(finished).toMatchObject({ status: 'succeeded', total: 4, done: 4, failed: 0 });
      expect((finished.result as { spentUsd: number }).spentUsd).toBeGreaterThan(0);
      expect(finished).not.toHaveProperty('payload');
      expect(await db.generation.count({ where: { status: 'succeeded' } })).toBe(4);
      expect((await service.list()).map((j) => j.id)).toEqual([started.id]);

      // İş bitti: yeni plan engelsiz (ve geçmiş ortalamalar artık dolu).
      const again = await service.planGenerate(body());
      expect(again.blockers).toEqual([]);
      expect(again.lanes[0]!.durationMs).not.toBeNull();
    });
  });
} else if (process.env.CI) {
  describe('MySQL: yönetici toplu üretim servisi', () => {
    it('CI ortamında TEST_DATABASE_URL tanımlı olmalı', () => {
      throw new Error('TEST_DATABASE_URL tanımlı değil: MySQL testleri çalışamadı');
    });
  });
} else {
  describe.skip('MySQL: yönetici toplu üretim servisi (TEST_DATABASE_URL tanımlı değil, atlandı)', () => {
    it('yerelde çalıştırmak için kök .env dosyasına TEST_DATABASE_URL ekleyin (README)', () => {});
  });
}
