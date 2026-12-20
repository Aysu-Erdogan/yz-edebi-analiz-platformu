/**
 * `run`'ı hemen, sonra her `everyMs` milisaniyede bir çalıştırır. Hata süreci düşürmez, `onError`'a gider ve
 * zamanlayıcı sürer. Süreç kapanışını geciktirmez (`unref`). Döndürdüğü işlev zamanlayıcıyı durdurur.
 */
export function runEvery(
  run: () => Promise<unknown>,
  everyMs: number,
  onError: (error: unknown) => void,
): () => void {
  const tick = () => {
    void Promise.resolve().then(run).catch(onError);
  };
  tick();
  const timer = setInterval(tick, everyMs);
  timer.unref();
  return () => clearInterval(timer);
}
