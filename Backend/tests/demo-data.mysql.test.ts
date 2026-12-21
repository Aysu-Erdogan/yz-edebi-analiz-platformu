import { readFileSync } from 'node:fs';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createDb } from '../src/lib/prisma.js';
import { exportDemo, loadDemo, type DemoData } from '../src/seed/demo-data.js';
import { DEMO_FILE, runSeeds } from '../src/seed/run-seed.js';
import { cleanRubricData } from './support/db-clean.js';
import { assertSafeTestDatabase, testDatabaseUrl } from './support/test-db.js';

const url = testDatabaseUrl();

const keys = ['imgeGucu', 'ritimAhenk', 'duyguAktarimi', 'ozgunluk', 'anlamButunlugu'];
const answer = (puan: number) => ({
  puanlar: Object.fromEntries(keys.map((k) => [k, { puan, gerekce: `gerekçe ${puan}` }])),
});
const evaluation = (replicateNo: number, puan: number, total: number) => ({
  evaluatorRef: 'deepseek/deepseek-flash',
  rubricVersion: '0.1-taslak',
  promptVersion: 'v1',
  replicateNo,
  totalScore: total,
  rawResponse: {
    usage: { latencyMs: 900, inputTokens: 1200, outputTokens: 400 },
    answer: answer(puan),
  },
  createdAt: `2026-11-24T10:0${replicateNo}:00.000Z`,
  scores: keys.map((k) => ({ criterionKey: k, score: puan, comment: `gerekçe ${puan}` })),
});

const demo: DemoData = {
  version: 1,
  note: 'test verisi',
  texts: [
    {
      genre: 'siir',
      theme: 'Doğa',
      body: 'Sabah ışığı yaprağa düşer,\nrüzgâr bir şeyi hatırlatır.',
      createdAt: '2026-11-24T10:00:00.000Z',
      generation: {
        provider: 'anthropic',
        modelId: 'claude-sonnet-5-5',
        promptVersion: 'v1',
        replicateNo: 1,
        params: { vars: { tur: 'şiir', tema: 'Doğa' }, maxTokens: 8192 },
        inputTokens: 120,
        outputTokens: 300,
        latencyMs: 5000,
        createdAt: '2026-11-24T09:59:55.000Z',
        completedAt: '2026-11-24T10:00:00.000Z',
      },
      evaluations: [evaluation(1, 5, 100), evaluation(2, 3, 50)],
    },
    {
      genre: 'siir',
      theme: 'Aşk',
      body: 'Adın bir kapı, açılır sessizce.',
      createdAt: '2026-11-24T11:00:00.000Z',
      generation: {
        provider: 'google',
        modelId: 'gemini-4-hydrogen',
        promptVersion: 'v1',
        replicateNo: 1,
        params: { maxTokens: 8192 },
        inputTokens: null,
        outputTokens: null,
        latencyMs: null,
        createdAt: '2026-11-24T10:59:50.000Z',
        completedAt: null,
      },
      evaluations: [],
    },
  ],
};

if (url) {
  assertSafeTestDatabase(url);
  const db = createDb(url);
  const quiet = () => {};
  afterAll(async () => {
    await db.$disconnect();
  });

  describe('MySQL: demo verisi', () => {
    beforeEach(async () => {
      await cleanRubricData(db);
    });

    it('tohumdan sonra yükler: üretim, metin, değerlendirme ve puanlar yazılır; kullanılan rubrik kilitlenir', async () => {
      await runSeeds(db, {}, quiet);
      expect(await loadDemo(db, demo)).toEqual({ created: 2, skipped: 0 });

      const texts = await db.text.findMany({
        orderBy: { id: 'asc' },
        include: {
          generation: { include: { providerModel: true } },
          evaluations: { include: { scores: true } },
        },
      });
      expect(texts).toHaveLength(2);
      expect(texts[0]).toMatchObject({ source: 'generated', genre: 'siir', theme: 'Doğa' });
      expect(texts[0]!.generation?.providerModel.modelId).toBe('claude-sonnet-5-5');
      expect(texts[0]!.createdAt.toISOString()).toBe('2026-11-24T10:00:00.000Z');
      expect(texts[0]!.evaluations).toHaveLength(2);
      expect(texts[0]!.evaluations[0]).toMatchObject({
        evaluatorType: 'llm',
        evaluatorRef: 'deepseek/deepseek-flash',
        status: 'succeeded',
        totalScore: 100,
      });
      expect(texts[0]!.evaluations[0]!.scores).toHaveLength(5);
      expect(texts[1]!.evaluations).toHaveLength(0);

      // Değerlendirmede kullanılan rubrik kilitlenir (usedAt dolar), kullanılmayanlara dokunulmaz.
      const rubrics = await db.rubric.findMany({ select: { genre: true, usedAt: true } });
      const used = Object.fromEntries(rubrics.map((r) => [r.genre, r.usedAt !== null]));
      expect(used).toEqual({ siir: true, hikaye: false, deneme: false });
    });

    it('ikinci yükleme hiçbir şey eklemez', async () => {
      await runSeeds(db, {}, quiet);
      await loadDemo(db, demo);
      expect(await loadDemo(db, demo)).toEqual({ created: 0, skipped: 2 });
      expect(await db.text.count()).toBe(2);
      expect(await db.evaluation.count()).toBe(2);
      expect(await db.evaluationScore.count()).toBe(10);
    });

    it('dışa aktarma yüklenenin aynısını verir (gidiş-dönüş)', async () => {
      await runSeeds(db, {}, quiet);
      await loadDemo(db, demo);
      expect(await exportDemo(db, demo.note)).toEqual(demo);
    });

    it('dışa aktarmaya yalnızca üretilmiş metinler ve başarılı kayıtlar girer', async () => {
      await runSeeds(db, {}, quiet);
      await loadDemo(db, demo);
      const first = await db.text.findFirstOrThrow({ orderBy: { id: 'asc' } });
      const rubric = await db.rubric.findFirstOrThrow({ where: { genre: 'siir' } });
      // başarısız değerlendirme, elle girilmiş metin ve başarısız üretim demoya girmez
      await db.evaluation.create({
        data: {
          textId: first.id,
          rubricId: rubric.id,
          evaluatorType: 'llm',
          evaluatorRef: 'deepseek/deepseek-flash',
          status: 'failed',
          error: 'bozuk cevap',
        },
      });
      await db.text.create({
        data: {
          genre: 'siir',
          theme: 'Doğa',
          body: 'elle girilen metin',
          source: 'manual',
          label: 'X',
        },
      });
      const model = await db.providerModel.findFirstOrThrow();
      const template = await db.promptTemplate.findFirstOrThrow({ where: { kind: 'generate' } });
      await db.generation.create({
        data: {
          providerModelId: model.id,
          promptTemplateId: template.id,
          genre: 'siir',
          theme: 'Doğa',
          params: {},
          status: 'failed',
          error: 'hata',
        },
      });

      expect(await exportDemo(db, demo.note)).toEqual(demo);
    });

    it('tohum yoksa net hata verir ve hiçbir şey yazmaz (sessiz yedek yok)', async () => {
      await expect(loadDemo(db, demo)).rejects.toThrow(/db:seed/);
      expect(await db.text.count()).toBe(0);
      expect(await db.generation.count()).toBe(0);
    });

    it('sonraki bir metnin rubriği eksikse ilk metin de yazılmaz (hepsi ya da hiçbiri)', async () => {
      await runSeeds(db, {}, quiet);
      const second = demo.texts[1]!;
      const broken: DemoData = {
        ...demo,
        texts: [
          demo.texts[0]!,
          { ...second, evaluations: [{ ...evaluation(1, 3, 50), rubricVersion: '9.9-yok' }] },
        ],
      };
      await expect(loadDemo(db, broken)).rejects.toThrow(/rubrik/);
      expect(await db.text.count()).toBe(0);
    });

    it('geçersiz demo dosyası yazmadan reddedilir', async () => {
      await runSeeds(db, {}, quiet);
      const bad = { ...demo, texts: [{ ...demo.texts[0]!, genre: 'roman' }] };
      await expect(loadDemo(db, bad)).rejects.toThrow();
      expect(await db.text.count()).toBe(0);
    });

    it('runSeeds demo ile gerçek demo dosyasını yükler; tekrarında hiçbir şey eklemez; dışa aktarma dosyayla aynı', async () => {
      const file = JSON.parse(readFileSync(DEMO_FILE, 'utf8')) as DemoData;
      const first = await runSeeds(db, { demo: true }, quiet);
      expect(first.demo).toEqual({ created: file.texts.length, skipped: 0 });
      const evaluations = file.texts.reduce((n, t) => n + t.evaluations.length, 0);
      expect(await db.evaluation.count()).toBe(evaluations);

      const second = await runSeeds(db, { demo: true }, quiet);
      expect(second.demo).toEqual({ created: 0, skipped: file.texts.length });
      expect(second.rubrics.created + second.models.created + second.prompts.created).toBe(0);
      expect(await db.evaluation.count()).toBe(evaluations);

      expect(await exportDemo(db, file.note)).toEqual(file);
    });
  });
}
