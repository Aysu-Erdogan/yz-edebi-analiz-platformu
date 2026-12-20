import { randomBytes } from 'node:crypto';
import { createApp } from './app.js';
import { EnvError, loadEnv, type Env } from './config/env.js';
import { createLogger } from './lib/logger.js';
import { createDb, pingDb, type Db } from './lib/prisma.js';
import { createProviderRegistry, type ProviderRegistry } from './providers/registry.js';
import { PrismaCreditRepository } from './repositories/prisma-credit.repository.js';
import { PrismaGenerationRepository } from './repositories/prisma-generation.repository.js';
import { PrismaJobRepository } from './repositories/prisma-job.repository.js';
import { PrismaSettingsRepository } from './repositories/prisma-settings.repository.js';
import { PrismaEvaluationRepository } from './repositories/prisma-evaluation.repository.js';
import { PrismaExportRepository } from './repositories/prisma-export.repository.js';
import { PrismaPromptTemplateRepository } from './repositories/prisma-prompt-template.repository.js';
import { PrismaProviderModelRepository } from './repositories/prisma-provider-model.repository.js';
import { PrismaRubricRepository } from './repositories/prisma-rubric.repository.js';
import { PrismaTextLibraryRepository } from './repositories/prisma-text-library.repository.js';
import { PrismaTextRepository } from './repositories/prisma-text.repository.js';
import { PrismaUsageRepository } from './repositories/prisma-usage.repository.js';
import { PrismaUserRepository } from './repositories/prisma-user.repository.js';
import { createAuthService } from './services/auth.service.js';
import { createComparisonService } from './services/comparison.service.js';
import { createCreditService } from './services/credit.service.js';
import { createSettingsService } from './services/settings.service.js';
import { createEvaluationService } from './services/evaluation.service.js';
import { createGenerationPreviewService } from './services/generation-preview.service.js';
import { createGenerationService } from './services/generation.service.js';
import { GENERATE_BATCH, createGenerateBatchHandler } from './services/generate-batch.js';
import { createJobRunner } from './services/job-runner.js';
import { createJobService } from './services/job.service.js';
import { createPromptTemplateService } from './services/prompt-template.service.js';
import {
  createRubricService,
  DEFAULT_TRASH_MONTHS,
  type RubricService,
} from './services/rubric.service.js';
import { trashMonthsOf } from './services/settings.service.js';
import { createUsageService } from './services/usage.service.js';
import { runEvery } from './lib/run-every.js';

const VERSION = process.env.APP_VERSION ?? process.env.npm_package_version ?? '0.1.0';
const SHUTDOWN_TIMEOUT_MS = 10_000;
const PURGE_EVERY_MS = 60 * 60 * 1000;
const JOB_POLL_MS = 2000;

/** Sağlayıcılar (anahtarlar süreç ortamından): Karşılaştır, Yazdır ve toplu işler aynı kaydı kullanır. */
function buildProviders(env: Env): ProviderRegistry {
  return createProviderRegistry({
    anthropicKey: env.ANTHROPIC_API_KEY,
    googleKey: env.GEMINI_API_KEY,
    openaiKey: env.OPENAI_API_KEY,
    deepseekKey: env.DEEPSEEK_API_KEY,
  });
}

/**
 * Yönetici paneli toplu işleri: iş servisi (plan, başlat, durum) ve kuyruğu çalıştıran işçi.
 * İşçi sunucuyla açılıp kapanır (ADR 0017); yalnızca üretim işini işler, puanlama komut satırında kalır.
 */
function buildJobEndpoints(db: Db, providers: ProviderRegistry, onError: (err: unknown) => void) {
  const jobs = new PrismaJobRepository(db);
  const models = new PrismaProviderModelRepository(db);
  const generations = new PrismaGenerationRepository(db);
  const templates = createPromptTemplateService(new PrismaPromptTemplateRepository(db));
  const generation = createGenerationService({ models, generations, templates, providers });
  const worker = createJobRunner({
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
    pollMs: JOB_POLL_MS,
    onError,
  });
  return { service: createJobService({ jobs, templates, models, generations, providers }), worker };
}

/** Karşılaştır sayfasının ucları: kayıt defterleri ve ortak sağlayıcılar. */
function buildComparisonEndpoints(
  env: Env,
  db: Db,
  rubrics: RubricService,
  providers: ProviderRegistry,
) {
  const models = new PrismaProviderModelRepository(db);
  const templates = createPromptTemplateService(new PrismaPromptTemplateRepository(db));
  const comparisons = createComparisonService({
    texts: new PrismaTextRepository(db),
    models,
    providers,
    rubrics,
    judgeModel: env.DEFAULT_JUDGE,
    evaluation: createEvaluationService({
      evaluations: new PrismaEvaluationRepository(db),
      models,
      templates,
      rubrics,
      providers,
    }),
  });
  // "Yazdır": metin yazdıran, kayıt yazmayan uç (araştırma verisine karışmaz).
  const previews = createGenerationPreviewService({ models, templates, providers });
  return { comparisons, previews };
}

async function main(): Promise<void> {
  let env;
  try {
    env = loadEnv();
  } catch (err) {
    // Eksik/yanlış yapılandırma: açık bir mesajla dur (anahtar değerleri yazılmaz).
    if (err instanceof EnvError) {
      console.error(err.message);
      process.exit(1);
    }
    throw err;
  }

  const logger = createLogger(env);
  const db = env.DATABASE_URL ? createDb(env.DATABASE_URL) : undefined;

  const settingsRepo = db ? new PrismaSettingsRepository(db) : undefined;
  // Çöp kutusunda kalma süresi site ayarlarından okunur (yoksa 3 ay); her çöpe atışta güncel değer alınır.
  const rubrics =
    db && settingsRepo
      ? createRubricService(new PrismaRubricRepository(db), undefined, async () =>
          trashMonthsOf(await settingsRepo.all(), DEFAULT_TRASH_MONTHS),
        )
      : undefined;

  const providers = db ? buildProviders(env) : undefined;
  const comparisonEndpoints =
    db && rubrics && providers ? buildComparisonEndpoints(env, db, rubrics, providers) : undefined;
  const jobEndpoints =
    db && providers
      ? buildJobEndpoints(db, providers, (err) =>
          logger.error({ err }, 'iş işçisi hata verdi, yeniden denenecek'),
        )
      : undefined;

  if (db && !env.SESSION_SECRET) {
    logger.warn(
      'SESSION_SECRET tanımsız: oturum anahtarı her açılışta yeniden üretilir, yeniden başlatınca girişler düşer',
    );
  }
  const users = db ? new PrismaUserRepository(db) : undefined;
  const auth = users
    ? createAuthService({
        users,
        secret: env.SESSION_SECRET ?? randomBytes(32).toString('hex'),
      })
    : undefined;
  const credit =
    db && users
      ? createCreditService({ credit: new PrismaCreditRepository(db), users })
      : undefined;
  const settings = settingsRepo ? createSettingsService({ settings: settingsRepo }) : undefined;
  const usage =
    db && users
      ? createUsageService({ users, usage: new PrismaUsageRepository(db), credit })
      : undefined;

  const app = createApp({
    env,
    logger,
    version: VERSION,
    checkDb: db ? () => pingDb(db) : undefined,
    rubrics,
    exports: db ? new PrismaExportRepository(db) : undefined,
    comparisons: comparisonEndpoints?.comparisons,
    previews: comparisonEndpoints?.previews,
    texts: db ? new PrismaTextLibraryRepository(db) : undefined,
    auth,
    usage,
    credit,
    settings,
    jobs: jobEndpoints?.service,
  });

  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, version: VERSION }, 'Backend dinlemede');
  });

  // Kuyruktaki toplu üretim işlerini sunucu içinde çalıştırır; yarım kalanı açılışta geri alır (ADR 0017).
  if (jobEndpoints) {
    void jobEndpoints.worker.start();
    logger.info('toplu iş işçisi başladı (sunucu içinde)');
  }

  // Çöpte süresi dolan rubrikler açılışta ve her saat kalıcı silinmiş yapılır (satır silinmez, ADR 0016).
  const stopPurge = rubrics
    ? runEvery(
        async () => {
          const count = await rubrics.purgeExpired();
          if (count > 0) logger.info({ count }, 'çöpte süresi dolan rubrikler kalıcı silindi');
        },
        PURGE_EVERY_MS,
        (err) => logger.error({ err }, 'çöp temizliği başarısız oldu'),
      )
    : undefined;

  let closing = false;
  const shutdown = (signal: string) => {
    if (closing) return;
    closing = true;
    stopPurge?.();
    // Çalışan öğe bitirilir, iş bekleyene döner (kaldığı yerden devam eder); zaman aşımında süreç zorla kapanır.
    const workerStopped = jobEndpoints?.worker.stop();
    logger.info({ signal }, 'kapatılıyor');
    const force = setTimeout(() => {
      logger.error('zorla kapatıldı (zaman aşımı)');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    force.unref();

    server.close(async () => {
      try {
        await workerStopped;
        await db?.$disconnect();
      } finally {
        process.exit(0);
      }
    });
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  console.error('Sunucu başlatılamadı:', err);
  process.exit(1);
});
