import { randomUUID } from 'node:crypto';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import type { Env } from './config/env.js';
import type { Logger } from './lib/logger.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { requireLogin } from './middleware/auth.js';
import { createPaidCallLimiter } from './middleware/rate-limit.js';
import type { ExportRepository } from './repositories/export.repository.js';
import { createAdminCreditRouter } from './routes/admin-credit.js';
import { createAdminJobsRouter } from './routes/admin-jobs.js';
import { createAdminUsageRouter } from './routes/admin-usage.js';
import { createSettingsRouter } from './routes/settings.js';
import { createAnalyticsRouter } from './routes/analytics.js';
import { createAuthRouter } from './routes/auth.js';
import { createComparisonsRouter } from './routes/comparisons.js';
import { createGenerationPreviewRouter } from './routes/generation-preview.js';
import { createHealthRouter } from './routes/health.js';
import { createRubricsRouter } from './routes/rubrics.js';
import { createTextsRouter } from './routes/texts.js';
import type { TextLibraryRepository } from './repositories/text-library.repository.js';
import type { AuthService } from './services/auth.service.js';
import type { ComparisonService } from './services/comparison.service.js';
import type { CreditService } from './services/credit.service.js';
import type { SettingsService } from './services/settings.service.js';
import type { GenerationPreviewService } from './services/generation-preview.service.js';
import type { JobService } from './services/job.service.js';
import type { RubricService } from './services/rubric.service.js';
import type { UsageService } from './services/usage.service.js';

export interface AppDeps {
  env: Env;
  logger: Logger;
  version?: string;
  /** Veritabanı sağlık kontrolü. Testlerde sahte sürüm verilir. */
  checkDb?: () => Promise<void>;
  /** Rubrik servisi. Tanımsızsa (veritabanı yok) rubrik uçları açılmaz. */
  rubrics?: RubricService;
  /** Puanlama kayıtlarını okuyan depo. Tanımsızsa analiz ve dışa aktarma uçları açılmaz. */
  exports?: ExportRepository;
  /** Karşılaştır servisi. Tanımsızsa (veritabanı yok) karşılaştırma ucu açılmaz. */
  comparisons?: ComparisonService;
  /** Karşılaştır'daki "yazdır" servisi (kayıt yazmaz). Tanımsızsa (veritabanı yok) uç açılmaz. */
  previews?: GenerationPreviewService;
  /** Metin kütüphanesi (okuma). Tanımsızsa (veritabanı yok) metin uçları açılmaz. */
  texts?: TextLibraryRepository;
  /** Yönetici girişi. Tanımsızsa (veritabanı yok) giriş uçları açılmaz. */
  auth?: AuthService;
  /** Kullanım defteri: ücretli çağrıları yazar, yönetici özetini verir. Tanımsızsa kayıt tutulmaz ve özet ucu açılmaz. */
  usage?: UsageService;
  /** Kredi: ücretli çağrıdan önce rezerv ayırır, yöneticiye kredi verme ucunu açar. Ücretli uçlar için zorunludur. */
  credit?: CreditService;
  /** Site ayarları: herkese açık okuma ve yöneticiye açık yazma uçlarını açar (kimlik servisi de gerekir). */
  settings?: SettingsService;
  /** Toplu işler (yönetici): plan, başlatma ve ilerleme uçlarını açar (kimlik servisi de gerekir). */
  jobs?: JobService;
}

/** Express uygulamasını kurar (dinlemez). Böylece testler gerçek porta ihtiyaç duymaz. */
export function createApp({
  env,
  logger,
  version = '0.1.0',
  checkDb,
  rubrics,
  exports,
  comparisons,
  previews,
  texts,
  auth,
  usage,
  credit,
  settings,
  jobs,
}: AppDeps): Express {
  // Ücretli uçlar girişsiz açılmaz: kimlik servisi yoksa uygulama hiç kurulmaz (hata durumunda kapalı kalır).
  if ((comparisons || previews) && !auth) {
    throw new Error('Ücretli uçlar (karşılaştırma, yazdırma) için kimlik servisi (auth) gerekir');
  }
  // Aynı kural kredi için: yapılandırma unutulursa harcama sınırsız kalmasın, uygulama kurulamasın.
  if ((comparisons || previews) && !credit) {
    throw new Error('Ücretli uçlar (karşılaştırma, yazdırma) için kredi servisi (credit) gerekir');
  }

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY);

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGINS,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      credentials: true,
    }),
  );

  app.use(
    pinoHttp({
      logger,
      // İstemci kimliği verirse kullan, yoksa üret. Yanıt başlığında da döner.
      genReqId: (req, res) => {
        const incoming = req.headers['x-request-id'];
        const id = typeof incoming === 'string' && incoming.length <= 100 ? incoming : randomUUID();
        res.setHeader('X-Request-Id', id);
        return id;
      },
    }),
  );

  // Metin uzunluğu için ayrıca iş kuralı sınırı konacak (F1); bu genel gövde sınırıdır.
  app.use(express.json({ limit: '200kb' }));

  const api = express.Router();
  // Önce giriş, sonra hız sınırı: girişsiz istekler 401 alır ve aynı adresteki kullanıcının bütçesini tüketmez.
  if (auth) {
    api.post(['/comparisons', '/generations/preview'], requireLogin(auth), createPaidCallLimiter());
  }
  api.use(createHealthRouter({ version, checkDb }));
  if (auth) api.use(createAuthRouter(auth));
  if (auth && usage) api.use(createAdminUsageRouter(auth, usage));
  if (auth && credit) api.use(createAdminCreditRouter(auth, credit));
  if (auth && settings) api.use(createSettingsRouter(auth, settings));
  if (auth && jobs) api.use(createAdminJobsRouter(auth, jobs));
  if (rubrics) api.use(createRubricsRouter(rubrics, auth));
  if (exports) api.use(createAnalyticsRouter(exports));
  // `credit` yukarıda zorunlu kılındı: bu iki uç tanımlıysa kredi de vardır.
  if (comparisons) api.use(createComparisonsRouter(comparisons, credit!, usage));
  if (previews) api.use(createGenerationPreviewRouter(previews, credit!, usage));
  if (texts) api.use(createTextsRouter(texts));
  app.use('/api/v1', api);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
