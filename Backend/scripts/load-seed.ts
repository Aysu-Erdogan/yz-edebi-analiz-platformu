import type { Prisma } from '../src/generated/prisma/client.js';
import { createDb, type Db } from '../src/lib/prisma.js';
import {
  assertSafeTestDatabase,
  loadTestDatabaseUrlFromDotenv,
  testDatabaseUrl,
} from '../tests/support/test-db.js';

/**
 * `npm run load:seed -- [metin sayısı] [metin başına değerlendirme]`: yük testi için yapay veri üretir
 * (varsayılan 2000 metin × 15 değerlendirme = 30 000 değerlendirme, kayıtlar gerçeğe benzer boyutta).
 * YALNIZCA TEST_DATABASE_URL'deki, adı `_test` ya da `_ci` ile biten veritabanına yazar. Önce o veritabanında
 * `npm run db:seed` ile rubrik, model ve şablonlar yüklenmiş olmalı. Aynı sonucu vermek için rastgelelik sabittir.
 */

const GENRES = ['siir', 'hikaye', 'deneme'] as const;
const THEMES = ['Aşk', 'Doğa', 'Teknoloji'] as const;
const JUDGES = [
  'deepseek/deepseek-flash',
  'anthropic/claude-sonnet-5-5',
  'openai/gpt-5.5',
] as const;
const CHUNK = 1000;
const BODY_LENGTH = { siir: 450, hikaye: 2400, deneme: 1900 } as const;
const SENTENCES = [
  'Sabahın ilk ışığı pencereden içeri süzülürken kent yavaş yavaş uyanıyordu.',
  'Rüzgâr, eski bir şarkının kırık nakaratını dalların arasında dolaştırdı.',
  'Her şey bir anda sustu; geriye yalnızca kendi nefesinin sesi kaldı.',
  'Bazı yakınlıklar, söylenmeyen sözlerin ağırlığıyla büyür ve zamanla sessizliğe dönüşür.',
  'Makineler düşünmeyi öğrendikçe insan, kendi sorularını yeniden sormaya başladı.',
  'Deniz, bildiği bütün hikâyeleri kıyıya tek tek bırakıp çekildi.',
  'Karanlık bastığında lambanın etrafında toplanan gölgeler eski bir masalı anlatır gibiydi.',
  'Ne kadar uzaklaşırsak uzaklaşalım, anılar bizi aynı kapının önüne geri getirir.',
] as const;

/** Sabit tohumlu küçük rastgele sayı üreteci (mulberry32): her çalıştırmada aynı veri çıkar. */
function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const random = createRandom(42);
const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)] as T;
const between = (min: number, max: number): number => min + Math.floor(random() * (max - min + 1));

function fakeText(length: number): string {
  let text = '';
  while (text.length < length) text += `${pick(SENTENCES)} `;
  return text.trim();
}

function numberArg(index: number, fallback: number): number {
  const value = process.argv[index];
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error(`"${value}" pozitif bir tam sayı olmalı`);
  }
  return parsed;
}

async function maxId(read: () => Promise<number | null | undefined>): Promise<number> {
  return (await read()) ?? 0;
}

async function main(): Promise<void> {
  const textCount = numberArg(2, 2000);
  const perText = numberArg(3, 15);

  loadTestDatabaseUrlFromDotenv();
  const url = testDatabaseUrl();
  if (!url) throw new Error('TEST_DATABASE_URL tanımlı değil (adı _test ile biten bir veritabanı)');
  const database = assertSafeTestDatabase(url);

  const db: Db = createDb(url);
  const started = Date.now();
  try {
    const rubrics = await db.rubric.findMany({
      where: { status: 'active' },
      select: { id: true, genre: true, criteria: { select: { key: true } } },
    });
    const models = await db.providerModel.findMany({ select: { id: true } });
    const generate = await db.promptTemplate.findFirst({ where: { kind: 'generate' } });
    if (GENRES.some((g) => !rubrics.some((r) => r.genre === g)) || !models.length || !generate) {
      throw new Error(
        `"${database}" içinde rubrik, model ve şablon yok: önce \`npm run db:seed\` çalıştırın`,
      );
    }

    console.log(`${database}: ${textCount} metin × ${perText} değerlendirme yazılıyor...`);
    let evaluationTotal = 0;
    let scoreTotal = 0;

    for (let from = 0; from < textCount; from += CHUNK) {
      const size = Math.min(CHUNK, textCount - from);
      const kinds = Array.from({ length: size }, (_, i) => ({
        genre: GENRES[(from + i) % GENRES.length] as (typeof GENRES)[number],
        theme: THEMES[Math.floor((from + i) / GENRES.length) % THEMES.length] as string,
        generated: (from + i) % 2 === 0,
      }));

      // 1) Model çıktısı olan metinler için üretim kayıtları.
      const generatedKinds = kinds.filter((k) => k.generated);
      const beforeGeneration = await maxId(
        async () => (await db.generation.aggregate({ _max: { id: true } }))._max.id,
      );
      await db.generation.createMany({
        data: generatedKinds.map((k) => ({
          providerModelId: (pick(models) as { id: number }).id,
          promptTemplateId: generate.id,
          genre: k.genre,
          theme: k.theme,
          params: { temperature: 0.7, maxTokens: 4096 },
          status: 'succeeded' as const,
          inputTokens: between(200, 600),
          outputTokens: between(300, 2500),
          latencyMs: between(2000, 30000),
          completedAt: new Date(),
        })),
      });
      const generationIds = (
        await db.generation.findMany({
          where: { id: { gt: beforeGeneration } },
          orderBy: { id: 'asc' },
          select: { id: true },
        })
      ).map((g) => g.id);

      // 2) Metinler.
      const beforeText = await maxId(
        async () => (await db.text.aggregate({ _max: { id: true } }))._max.id,
      );
      let nextGeneration = 0;
      await db.text.createMany({
        data: kinds.map((k, i) => ({
          genre: k.genre,
          theme: k.theme,
          body: fakeText(BODY_LENGTH[k.genre] + between(-100, 300)),
          source: k.generated ? ('generated' as const) : ('manual' as const),
          ...(k.generated
            ? { generationId: generationIds[nextGeneration++] as number }
            : { label: `uzman-${from + i + 1}` }),
        })),
      });
      const texts = await db.text.findMany({
        where: { id: { gt: beforeText } },
        orderBy: { id: 'asc' },
        select: { id: true, genre: true },
      });

      // 3) Değerlendirmeler ve puanlar. Puanlar önceden üretilir ki toplam puan kayıtla birlikte yazılabilsin.
      const planned = texts.flatMap((text) => {
        const rubric = rubrics.find((r) => r.genre === text.genre) as (typeof rubrics)[number];
        return Array.from({ length: perText }, (_, j) => {
          const failed = random() < 0.05;
          const scores = rubric.criteria.map((c) => ({
            key: c.key,
            score: between(1, 5),
            comment: fakeText(180),
          }));
          return { text, rubricId: rubric.id, j, failed, scores };
        });
      });
      const beforeEvaluation = await maxId(
        async () => (await db.evaluation.aggregate({ _max: { id: true } }))._max.id,
      );
      await db.evaluation.createMany({
        data: planned.map((p) => ({
          textId: p.text.id,
          rubricId: p.rubricId,
          evaluatorType: 'llm' as const,
          evaluatorRef: JUDGES[p.j % JUDGES.length] as string,
          replicateNo: Math.floor(p.j / JUDGES.length) + 1,
          status: p.failed ? ('failed' as const) : ('succeeded' as const),
          ...(p.failed
            ? {
                error: 'yanıt ayrıştırılamadı',
                rawResponse: { attempts: 3, latencyMs: between(5000, 40000) },
              }
            : {
                totalScore: p.scores.reduce((sum, s) => sum + s.score, 0) / p.scores.length,
                rawResponse: {
                  answer: {
                    puanlar: Object.fromEntries(
                      p.scores.map((s) => [s.key, { puan: s.score, gerekce: s.comment }]),
                    ),
                  },
                  usage: {
                    inputTokens: between(600, 3000),
                    outputTokens: between(300, 900),
                    latencyMs: between(3000, 20000),
                  },
                  rubricVersion: 'v0.1',
                } as Prisma.InputJsonObject,
              }),
        })),
      });
      const evaluations = await db.evaluation.findMany({
        where: { id: { gt: beforeEvaluation } },
        orderBy: { id: 'asc' },
        select: { id: true, textId: true },
      });
      if (
        evaluations.length !== planned.length ||
        evaluations.some((e, i) => e.textId !== planned[i]?.text.id)
      ) {
        throw new Error('değerlendirme kayıtları beklenen sırada okunamadı');
      }
      const scoreRows = planned.flatMap((p, i) =>
        p.failed
          ? []
          : p.scores.map((s) => ({
              evaluationId: (evaluations[i] as { id: number }).id,
              criterionKey: s.key,
              score: s.score,
              comment: s.comment,
            })),
      );
      for (let k = 0; k < scoreRows.length; k += 5000) {
        await db.evaluationScore.createMany({ data: scoreRows.slice(k, k + 5000) });
      }

      evaluationTotal += evaluations.length;
      scoreTotal += scoreRows.length;
      console.log(`  ${Math.min(from + size, textCount)}/${textCount} metin`);
    }

    console.log(
      `Bitti (${((Date.now() - started) / 1000).toFixed(0)} sn): ${textCount} metin, ${evaluationTotal} değerlendirme, ${scoreTotal} puan satırı eklendi.`,
    );
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
