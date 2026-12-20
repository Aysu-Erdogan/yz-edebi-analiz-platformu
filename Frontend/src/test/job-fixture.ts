import type { Job, JobOptions, JobPlan } from '../features/jobs/data';

// Gerçek veri değil: yönetim panelinin toplu iş kartının okuduğu biçimi sınayan örnekler. Vitest ve Playwright ortak kullanır.
export const jobOptions: JobOptions = {
  genres: ['siir', 'hikaye', 'deneme'],
  models: [
    {
      id: 1,
      provider: 'anthropic',
      modelId: 'claude-sonnet-5-5',
      displayName: 'Claude Sonnet 5.5',
      priced: true,
      available: true,
    },
    {
      id: 4,
      provider: 'openai',
      modelId: 'gpt-6.2-sol',
      displayName: 'GPT 6.2 Sol',
      priced: true,
      available: true,
    },
    {
      id: 3,
      provider: 'google',
      modelId: 'gemini-4-hydrogen',
      displayName: 'Gemini 4 Hydrogen',
      priced: false,
      available: true,
    },
    {
      id: 5,
      provider: 'deepseek',
      modelId: 'deepseek-flash',
      displayName: 'DeepSeek Flash',
      priced: true,
      available: false,
    },
  ],
};

/** Bir konu, iki model (anthropic ve openai ayrı şerit), harcama sınırı verilmiş, engel yok. */
export const jobPlan: JobPlan = {
  total: 2,
  templateVersion: 'v1',
  lanes: [
    {
      provider: 'anthropic',
      items: 1,
      models: [{ modelId: 'claude-sonnet-5-5', items: 1 }],
      durationMs: 12_000,
      avgLatencyMs: 12_000,
      avgCostUsd: 0.005,
    },
    {
      provider: 'openai',
      items: 1,
      models: [{ modelId: 'gpt-6.2-sol', items: 1 }],
      durationMs: 17_272.8,
      avgLatencyMs: 17_272.8,
      avgCostUsd: 0.0048512,
    },
  ],
  durationMs: 17_272.8,
  expectedUsd: 0.0098512,
  worstUsd: 0.164028,
  maxCostUsd: 0.5,
  blockers: [],
};

export const blockedPlan: JobPlan = {
  ...jobPlan,
  blockers: ['Bitmemiş bir iş var (#2): o bitmeden yenisi başlatılamaz.'],
};

const job = (over: Partial<Job>): Job => ({
  id: 1,
  type: 'generate_batch',
  status: 'succeeded',
  total: 4,
  done: 4,
  failed: 0,
  error: null,
  attempts: 1,
  createdAt: '2026-12-20T10:00:00.000Z',
  startedAt: '2026-12-20T10:00:05.000Z',
  finishedAt: '2026-12-20T10:01:00.000Z',
  ...over,
});

export const finishedJob = job({ id: 1 });
/** 8 öğenin 3'ü bitti, 1'i başarısız: %50. */
export const runningJob = job({
  id: 2,
  status: 'running',
  total: 8,
  done: 3,
  failed: 1,
  finishedAt: null,
});
export const stoppedJob = job({
  id: 3,
  status: 'failed',
  total: 10,
  done: 4,
  failed: 0,
  error: 'Harcama sınırı doldu: iş durdu, kalan öğeler çalıştırılmadı.',
});
