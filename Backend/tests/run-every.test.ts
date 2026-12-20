import { afterEach, describe, expect, it, vi } from 'vitest';
import { runEvery } from '../src/lib/run-every.js';

afterEach(() => {
  vi.useRealTimers();
});

describe('runEvery', () => {
  it('hemen çalışır, sonra her aralıkta; hata onError’a gider ve zamanlayıcı durmaz; durdurunca durur', async () => {
    vi.useFakeTimers();
    const run = vi.fn().mockRejectedValueOnce(new Error('geçici')).mockResolvedValue(1);
    const onError = vi.fn();

    const stop = runEvery(run, 1000, onError);
    await vi.advanceTimersByTimeAsync(0);
    expect(run).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(2000);
    expect(run).toHaveBeenCalledTimes(3);
    expect(onError).toHaveBeenCalledTimes(1);

    stop();
    await vi.advanceTimersByTimeAsync(5000);
    expect(run).toHaveBeenCalledTimes(3);
  });

  it('eşzamanlı fırlatan işlev de süreci düşürmez', async () => {
    vi.useFakeTimers();
    const onError = vi.fn();
    const stop = runEvery(
      () => {
        throw new Error('hemen');
      },
      1000,
      onError,
    );
    await vi.advanceTimersByTimeAsync(0);
    expect(onError).toHaveBeenCalledTimes(1);
    stop();
  });
});
