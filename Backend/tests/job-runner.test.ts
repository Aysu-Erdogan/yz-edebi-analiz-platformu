import { describe, expect, it, vi } from 'vitest';
import { createJobRunner } from '../src/services/job-runner.js';
import { inMemoryJobs } from './fakes/in-memory-job.repository.js';

/** Koşul sağlanana kadar kısa aralıklarla bekler (gerçek zamanlayıcı, kısa pollMs ile). */
async function until(condition: () => boolean, ms = 2000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error('beklenen durum zamanında oluşmadı');
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

describe('iş işçisi: sunucuda uzun yaşama', () => {
  it('veritabanı hatası döngüyü öldürmez: hata bildirilir, sonraki turda iş alınır', async () => {
    const jobs = inMemoryJobs();
    const realClaim = jobs.claimNext;
    let failures = 1;
    jobs.claimNext = async (types) => {
      if (failures-- > 0) throw new Error('bağlantı koptu');
      return realClaim(types);
    };
    await jobs.enqueue({ type: 'x', payload: {}, total: 1 });
    const onError = vi.fn();
    const runner = createJobRunner({
      jobs,
      handlers: { x: async () => ({ status: 'done' }) },
      pollMs: 5,
      onError,
    });

    void runner.start();
    await until(() => jobs.rows[0]!.status === 'succeeded');
    await runner.stop();

    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls[0]![0]).toMatchObject({ message: 'bağlantı koptu' });
  });

  it('açılışta toparlama hata verirse yeniden dener; toparlanmadan iş almaz', async () => {
    const jobs = inMemoryJobs();
    const realRequeue = jobs.requeueInterrupted;
    let failures = 1;
    jobs.requeueInterrupted = async () => {
      if (failures-- > 0) throw new Error('bağlantı koptu');
      return realRequeue();
    };
    const claims: string[] = [];
    const realClaim = jobs.claimNext;
    jobs.claimNext = async (types) => {
      claims.push(failures > 0 ? 'önce' : 'sonra');
      return realClaim(types);
    };
    await jobs.enqueue({ type: 'x', payload: {}, total: 1 });
    const runner = createJobRunner({
      jobs,
      handlers: { x: async () => ({ status: 'done' }) },
      pollMs: 5,
      onError: () => {},
    });

    void runner.start();
    await until(() => jobs.rows[0]!.status === 'succeeded');
    await runner.stop();

    expect(claims).not.toContain('önce');
  });
});
