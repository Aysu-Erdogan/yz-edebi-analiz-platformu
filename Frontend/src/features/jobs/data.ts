/** Toplu iş uçlarının (`/admin/jobs/*`, ADR 0017) yanıt tipleri ve ekranın kullandığı saf yardımcılar. */

export type JobStatus = 'pending' | 'running' | 'succeeded' | 'failed';

export interface JobModel {
  id: number;
  provider: string;
  modelId: string;
  displayName: string;
  /** Fiyatı yoksa bütçe garanti edilemez, model seçilemez. */
  priced: boolean;
  /** Sağlayıcının API anahtarı tanımlı mı. */
  available: boolean;
}

export interface JobOptions {
  genres: string[];
  models: JobModel[];
}

export interface JobLane {
  provider: string;
  items: number;
  models: { modelId: string; items: number }[];
  durationMs: number | null;
  avgLatencyMs: number | null;
  avgCostUsd: number | null;
}

export interface JobPlan {
  total: number;
  templateVersion: string;
  lanes: JobLane[];
  durationMs: number | null;
  expectedUsd: number | null;
  worstUsd: number | null;
  maxCostUsd: number | null;
  /** Doluysa iş başlatılamaz. */
  blockers: string[];
}

export interface Job {
  id: number;
  type: string;
  status: JobStatus;
  total: number;
  done: number;
  failed: number;
  /** Durma nedeni (örn. bütçe doldu); yoksa boş. */
  error: string | null;
  attempts: number;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface Topic {
  genre: string;
  theme: string;
}

export const STATUS_LABEL: Record<JobStatus, string> = {
  pending: 'Sırada',
  running: 'Çalışıyor',
  succeeded: 'Bitti',
  failed: 'Durdu',
};

export const TYPE_LABEL: Record<string, string> = {
  generate_batch: 'Toplu üretim',
  evaluate_batch: 'Toplu puanlama',
};

export const isUnfinished = (job: Pick<Job, 'status'>): boolean =>
  job.status === 'pending' || job.status === 'running';

/** Bitmemiş iş varken listenin yenilenme aralığı (ms). */
export const POLL_MS = 3000;

/** react-query `refetchInterval` değeri: yalnızca bitmemiş iş varken yoklar, bitince ağa istek gitmez. */
export const pollInterval = (jobs: Pick<Job, 'status'>[] | undefined): number | false =>
  jobs?.some(isUnfinished) ? POLL_MS : false;

/**
 * Konular, seçilen türler ile satır satır yazılan temaların çarpımıdır. Boş satırlar atılır, aynı tema bir kez sayılır
 * (sunucu yinelenen konuyu zaten tekrar sayar, burada gereksiz çağrı doğmasın).
 */
export function buildTopics(genres: string[], themesText: string): Topic[] {
  const themes = [
    ...new Set(
      themesText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean),
    ),
  ];
  return genres.flatMap((genre) => themes.map((theme) => ({ genre, theme })));
}

/** Biten ve başarısız öğelerin payı, 0-100 tam sayı; yuvarlanıp bitmemiş işi bitmiş göstermesin diye aşağı yuvarlanır. */
export function progressPercent({ done, failed, total }: Pick<Job, 'done' | 'failed' | 'total'>) {
  if (total <= 0) return 0;
  return Math.min(100, Math.floor(((done + failed) * 100) / total));
}

/** Tahmini süre, okunur biçimde; geçmiş veri yoksa "bilinmiyor". */
export function durationText(ms: number | null): string {
  if (ms === null) return 'bilinmiyor';
  if (ms < 1000) return '1 saniyeden kısa';
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `yaklaşık ${seconds} sn`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `yaklaşık ${minutes} dk`;
  const rest = minutes % 60;
  return `yaklaşık ${Math.floor(minutes / 60)} sa${rest ? ` ${rest} dk` : ''}`;
}
