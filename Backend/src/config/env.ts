import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';

/** Boş dizeyi "tanımsız" sayar (`.env` içinde `KEY=` bırakılmış olabilir). */
const optionalString = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
  z.string().min(1).optional(),
);

const csv = (value: string): string[] =>
  value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    /** Virgülle ayrılmış izinli tarayıcı kaynakları. */
    CORS_ORIGINS: z.string().default('http://localhost:5173').transform(csv),
    /** Önündeki ters vekil (nginx) sayısı; hız sınırı gerçek istemci adresini bununla okur. Doğrudan erişimde 0. */
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),
    /** Oturum çerezini imzalar. Tanımsızsa sunucu her açılışta rastgele üretir (yeniden başlatınca girişler düşer). */
    SESSION_SECRET: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
      z.string().min(32, 'en az 32 karakter olmalı').optional(),
    ),
    DATABASE_URL: optionalString,
    // Sağlayıcı anahtarları isteğe bağlıdır: tanımsız sağlayıcı devre dışı sayılır (F1).
    GEMINI_API_KEY: optionalString,
    ANTHROPIC_API_KEY: optionalString,
    OPENAI_API_KEY: optionalString,
    DEEPSEEK_API_KEY: optionalString,
    /** Karşılaştır sayfasının puanlamada kullandığı hakemin model adı (ADR 0011: tek sabit hakem). */
    DEFAULT_JUDGE: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
      z.string().min(1).default('deepseek-flash'),
    ),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== 'test' && !env.DATABASE_URL) {
      ctx.addIssue({
        code: 'custom',
        path: ['DATABASE_URL'],
        message: 'zorunlu (örn. mysql://kullanici:parola@localhost:3306/yz_edebi)',
      });
    }
    if (env.DATABASE_URL && !env.DATABASE_URL.startsWith('mysql://')) {
      ctx.addIssue({
        code: 'custom',
        path: ['DATABASE_URL'],
        message: 'mysql:// ile başlamalı',
      });
    }
  });

export type Env = z.infer<typeof schema>;

/** Ortam değişkenlerini doğrular. Hata mesajı değer içermez, yalnızca alan adlarını ve nedenini söyler. */
export class EnvError extends Error {
  constructor(public readonly problems: string[]) {
    super(`Geçersiz ortam yapılandırması:\n - ${problems.join('\n - ')}`);
    this.name = 'EnvError';
  }
}

export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const result = schema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues.map(
      (i) => `${i.path.join('.') || '(genel)'}: ${i.message}`,
    );
    throw new EnvError(problems);
  }
  return result.data;
}

/** Depo kökündeki `.env` dosyasını (varsa) yükler, sonra doğrular. Gerçek ortam değişkenleri önceliklidir. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const envFile = resolve(process.cwd(), '..', '.env');
  if (source === process.env && existsSync(envFile)) {
    process.loadEnvFile(envFile);
  }
  return parseEnv(source);
}
