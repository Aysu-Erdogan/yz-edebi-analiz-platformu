import { z } from 'zod';
import { GENRES } from '../domain/rubric.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { Db } from '../lib/prisma.js';
import { PROVIDER_IDS } from '../providers/provider.js';

/**
 * Demo verisi: modellerin yazdığı metinler ve hakemin puanları, tek bir JSON dosyasında (bkz. ADR 0018).
 * Satırlar kimlikle değil doğal anahtarla bağlanır (model: sağlayıcı + model kodu, şablon: tür + sürüm,
 * rubrik: tür + sürüm); böylece dosya her veritabanına, kimlikler farklı olsa da yüklenir.
 */
const iso = z.iso.datetime();
const jsonObject = z.record(z.string(), z.unknown());

const generationSchema = z.strictObject({
  provider: z.enum(PROVIDER_IDS),
  modelId: z.string().trim().min(1).max(128),
  promptVersion: z.string().trim().min(1).max(32),
  replicateNo: z.int().min(1),
  params: jsonObject,
  inputTokens: z.int().nullable(),
  outputTokens: z.int().nullable(),
  latencyMs: z.int().nullable(),
  createdAt: iso,
  completedAt: iso.nullable(),
});

const evaluationSchema = z.strictObject({
  evaluatorRef: z.string().trim().min(1).max(128),
  rubricVersion: z.string().trim().min(1).max(32),
  promptVersion: z.string().trim().min(1).max(32),
  replicateNo: z.int().min(1),
  totalScore: z.number(),
  rawResponse: jsonObject,
  createdAt: iso,
  scores: z
    .array(
      z.strictObject({
        criterionKey: z.string().trim().min(1).max(64),
        score: z.number(),
        comment: z.string().nullable(),
      }),
    )
    .min(1),
});

export const demoSchema = z.strictObject({
  version: z.literal(1),
  note: z.string(),
  texts: z
    .array(
      z.strictObject({
        genre: z.enum(GENRES),
        theme: z.string().trim().min(1).max(32),
        body: z.string().min(1),
        createdAt: iso,
        generation: generationSchema,
        evaluations: z.array(evaluationSchema),
      }),
    )
    .min(1),
});
export type DemoData = z.input<typeof demoSchema>;

const DEFAULT_NOTE =
  'Taslak rubrik v0.1 ile puanlanmış GEÇİCİ demo verisi: resmî bulgu değildir. ' +
  '`npm run demo:al` ile geliştirme veritabanından yeniden üretilir.';

const asJson = (value: unknown) => value as Prisma.InputJsonObject;

/**
 * Demo verisini yükler. Tekrar çalıştırılabilir: aynı tür, tema ve gövdeli metin varsa atlanır, hiçbir kayıt
 * değişmez. Model, şablon ve rubrik kayıtları önce `db:seed` ile yüklenmiş olmalı; eksikse hiçbir şey yazmadan
 * hata verir (sessiz yedek yok, ADR 0004). Değerlendirmede kullanılan rubrik kilitlenir (usedAt).
 */
export async function loadDemo(
  db: Db,
  raw: unknown,
): Promise<{ created: number; skipped: number }> {
  const demo = demoSchema.parse(raw);

  const [models, templates, rubrics] = await Promise.all([
    db.providerModel.findMany({ select: { id: true, provider: true, modelId: true } }),
    db.promptTemplate.findMany({ select: { id: true, kind: true, version: true } }),
    db.rubric.findMany({
      where: { alive: true },
      select: { id: true, genre: true, version: true },
    }),
  ]);
  const modelIds = new Map(models.map((m) => [`${m.provider}/${m.modelId}`, m.id]));
  const templateIds = new Map(templates.map((t) => [`${t.kind}:${t.version}`, t.id]));
  const rubricIds = new Map(rubrics.map((r) => [`${r.genre}:${r.version}`, r.id]));
  const need = (ids: Map<string, number>, key: string, what: string): number => {
    const id = ids.get(key);
    if (id === undefined) {
      throw new Error(
        `Demo verisi için ${what} kaydı yok: ${key}. Önce tohumu yükleyin: npm run db:seed`,
      );
    }
    return id;
  };

  // Hepsi yazmadan önce çözülür: eksik bir kayıt varsa veritabanına hiçbir şey girmez.
  const plan = demo.texts.map((t) => ({
    t,
    providerModelId: need(modelIds, `${t.generation.provider}/${t.generation.modelId}`, 'model'),
    generateTemplateId: need(
      templateIds,
      `generate:${t.generation.promptVersion}`,
      'üretim şablonu',
    ),
    evaluations: t.evaluations.map((e) => ({
      e,
      rubricId: need(rubricIds, `${t.genre}:${e.rubricVersion}`, 'rubrik'),
      judgeTemplateId: need(templateIds, `judge:${e.promptVersion}`, 'hakem şablonu'),
    })),
  }));

  let created = 0;
  let skipped = 0;
  const usedRubrics = new Set<number>();
  for (const { t, providerModelId, generateTemplateId, evaluations } of plan) {
    const exists = await db.text.findFirst({
      where: { genre: t.genre, theme: t.theme, body: t.body },
      select: { id: true },
    });
    if (exists) {
      skipped++;
      continue;
    }
    const g = t.generation;
    await db.$transaction(async (tx) => {
      const generation = await tx.generation.create({
        data: {
          providerModelId,
          promptTemplateId: generateTemplateId,
          genre: t.genre,
          theme: t.theme,
          replicateNo: g.replicateNo,
          params: asJson(g.params),
          status: 'succeeded',
          inputTokens: g.inputTokens,
          outputTokens: g.outputTokens,
          latencyMs: g.latencyMs,
          createdAt: new Date(g.createdAt),
          completedAt: g.completedAt ? new Date(g.completedAt) : null,
        },
      });
      await tx.text.create({
        data: {
          genre: t.genre,
          theme: t.theme,
          body: t.body,
          source: 'generated',
          generationId: generation.id,
          createdAt: new Date(t.createdAt),
          evaluations: {
            create: evaluations.map(({ e, rubricId, judgeTemplateId }) => ({
              rubricId,
              promptTemplateId: judgeTemplateId,
              evaluatorType: 'llm' as const,
              evaluatorRef: e.evaluatorRef,
              replicateNo: e.replicateNo,
              status: 'succeeded' as const,
              totalScore: e.totalScore,
              rawResponse: asJson(e.rawResponse),
              createdAt: new Date(e.createdAt),
              scores: {
                create: e.scores.map((s) => ({
                  criterionKey: s.criterionKey,
                  score: s.score,
                  comment: s.comment,
                })),
              },
            })),
          },
        },
      });
    });
    for (const { rubricId } of evaluations) usedRubrics.add(rubricId);
    created++;
  }

  if (usedRubrics.size > 0) {
    await db.rubric.updateMany({
      where: { id: { in: [...usedRubrics] }, usedAt: null },
      data: { usedAt: new Date() },
    });
  }
  return { created, skipped };
}

/**
 * Veritabanındaki modelden üretilmiş metinleri ve başarılı değerlendirmelerini demo verisine çevirir (yalnızca
 * okur). Elle girilmiş metinler, başarısız üretimler ve başarısız değerlendirmeler girmez: demo, çalışan
 * sistemin başarılı sonuçlarını gösterir; hata kayıtları ve elle girişler kullanıcıya ait olabilir.
 */
export async function exportDemo(db: Db, note = DEFAULT_NOTE): Promise<DemoData> {
  const rows = await db.text.findMany({
    where: { source: 'generated', generation: { is: { status: 'succeeded' } } },
    orderBy: { id: 'asc' },
    select: {
      genre: true,
      theme: true,
      body: true,
      createdAt: true,
      generation: {
        select: {
          providerModel: { select: { provider: true, modelId: true } },
          promptTemplate: { select: { version: true } },
          replicateNo: true,
          params: true,
          inputTokens: true,
          outputTokens: true,
          latencyMs: true,
          createdAt: true,
          completedAt: true,
        },
      },
      evaluations: {
        where: { status: 'succeeded' },
        orderBy: { id: 'asc' },
        select: {
          evaluatorRef: true,
          replicateNo: true,
          totalScore: true,
          rawResponse: true,
          createdAt: true,
          rubric: { select: { genre: true, version: true } },
          promptTemplate: { select: { version: true } },
          scores: {
            orderBy: { id: 'asc' },
            select: { criterionKey: true, score: true, comment: true },
          },
        },
      },
    },
  });

  return {
    version: 1,
    note,
    texts: rows.map((row) => {
      const g = row.generation!; // sorgu yalnızca üretimi olan metinleri getirir
      return {
        genre: row.genre,
        theme: row.theme,
        body: row.body,
        createdAt: row.createdAt.toISOString(),
        generation: {
          provider: g.providerModel.provider as (typeof PROVIDER_IDS)[number],
          modelId: g.providerModel.modelId,
          promptVersion: g.promptTemplate.version,
          replicateNo: g.replicateNo,
          params: g.params as Record<string, unknown>,
          inputTokens: g.inputTokens,
          outputTokens: g.outputTokens,
          latencyMs: g.latencyMs,
          createdAt: g.createdAt.toISOString(),
          completedAt: g.completedAt ? g.completedAt.toISOString() : null,
        },
        evaluations: row.evaluations.map((e) => {
          if (e.rubric.genre !== row.genre || !e.promptTemplate || e.totalScore === null) {
            throw new Error(`Dışa aktarılamayan değerlendirme: ${row.genre}/${row.theme} metni`);
          }
          return {
            evaluatorRef: e.evaluatorRef,
            rubricVersion: e.rubric.version,
            promptVersion: e.promptTemplate.version,
            replicateNo: e.replicateNo,
            totalScore: e.totalScore,
            rawResponse: e.rawResponse as Record<string, unknown>,
            createdAt: e.createdAt.toISOString(),
            scores: e.scores,
          };
        }),
      };
    }),
  };
}
