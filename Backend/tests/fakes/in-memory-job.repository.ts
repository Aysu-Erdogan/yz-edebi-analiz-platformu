import type { JobRepository, StoredJob } from '../../src/repositories/job.repository.js';

/** Bellekte çalışan iş kuyruğu (tek işçi): servis ve işçi döngüsü testleri için. `rows` doğrudan okunabilir. */
export function inMemoryJobs(): JobRepository & { rows: StoredJob[] } {
  const rows: StoredJob[] = [];
  const copy = (job: StoredJob): StoredJob => ({ ...job });
  const find = (id: number) => rows.find((j) => j.id === id);
  return {
    rows,
    async enqueue({ type, payload, total }) {
      const job: StoredJob = {
        id: rows.length + 1,
        type,
        payload,
        status: 'pending',
        total,
        done: 0,
        failed: 0,
        result: null,
        error: null,
        attempts: 0,
        createdAt: new Date(),
        startedAt: null,
        finishedAt: null,
      };
      rows.push(job);
      return copy(job);
    },
    async findById(id) {
      const job = find(id);
      return job ? copy(job) : null;
    },
    async list(limit) {
      return [...rows].reverse().slice(0, limit).map(copy);
    },
    async claimNext(types) {
      const job = rows.find((j) => j.status === 'pending' && (!types || types.includes(j.type)));
      if (!job) return null;
      job.status = 'running';
      job.attempts++;
      job.startedAt ??= new Date();
      return copy(job);
    },
    async setProgress(id, { done, failed }) {
      const job = find(id)!;
      job.done = done;
      job.failed = failed;
    },
    async complete(id, result) {
      const job = find(id)!;
      job.status = 'succeeded';
      job.result = result;
      job.finishedAt = new Date();
    },
    async fail(id, error) {
      const job = find(id)!;
      job.status = 'failed';
      job.error = error;
      job.finishedAt = new Date();
    },
    async release(id) {
      const job = find(id)!;
      if (job.status === 'running') job.status = 'pending';
    },
    async requeueInterrupted() {
      const running = rows.filter((j) => j.status === 'running');
      for (const job of running) job.status = 'pending';
      return running.length;
    },
  };
}
