import { assertLocalUrl, percentile } from './load-stats.js';

/**
 * `npm run load:test -- [adres] [--sure 5] [--es 1,10,50] [--uc health,texts]`: çalışan bir arka uca eşzamanlı istek göndererek
 * her ucun hızını ölçer (istek/sn, p50/p95/p99, hata). YALNIZCA ücretsiz okuma uçlarına GET atar:
 * ücretli uçlara (`POST /comparisons`, `POST /generations/preview`) hiç dokunmaz. Yalnızca yerel adrese çalışır.
 * Anlamlı sonuç için arka uç, `npm run load:seed` ile büyütülmüş bir test veritabanına bağlı olmalı.
 */

const REQUEST_TIMEOUT_MS = 60_000;

function option(name: string, fallback: string): string {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? (process.argv[index + 1] ?? fallback) : fallback;
}

interface Result {
  ms: number;
  bytes: number;
  error?: string;
}

async function hit(url: string): Promise<Result> {
  const started = performance.now();
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    const bytes = (await response.arrayBuffer()).byteLength;
    const ms = performance.now() - started;
    return response.ok ? { ms, bytes } : { ms, bytes, error: `HTTP ${response.status}` };
  } catch (error) {
    const name = error instanceof Error ? error.name : 'hata';
    return { ms: performance.now() - started, bytes: 0, error: name };
  }
}

/** `concurrency` işçi, `seconds` saniye boyunca art arda istek atar; süre bitince yarım kalanlar tamamlanır. */
async function measure(url: string, concurrency: number, seconds: number): Promise<Result[]> {
  const results: Result[] = [];
  const end = performance.now() + seconds * 1000;
  const worker = async (): Promise<void> => {
    while (performance.now() < end) results.push(await hit(url));
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
  return results;
}

async function main(): Promise<void> {
  const base = assertLocalUrl(
    process.argv[2]?.startsWith('--')
      ? 'http://127.0.0.1:3000'
      : (process.argv[2] ?? 'http://127.0.0.1:3000'),
  );
  const seconds = Number(option('sure', '5'));
  const levels = option('es', '1,10,50').split(',').map(Number);
  if (!(seconds > 0) || levels.some((n) => !Number.isInteger(n) || n < 1)) {
    throw new Error('--sure pozitif bir sayı, --es virgülle ayrılmış pozitif tam sayılar olmalı');
  }
  const api = `${base.origin}/api/v1`;

  const list = (await (await fetch(`${api}/texts`)).json()) as { data?: { id: number }[] };
  const firstTextId = list.data?.[0]?.id;
  // --uc ile uç seçilir (adında geçen parçalar, virgülle): ağır uçlara (stats, export) 50 eşzamanlı istek belleği doldurur.
  const only = option('uc', '').split(',').filter(Boolean);
  const endpoints = [
    { name: 'GET /health', path: '/health' },
    { name: 'GET /rubrics', path: '/rubrics' },
    { name: 'GET /texts', path: '/texts' },
    ...(firstTextId ? [{ name: 'GET /texts/:id', path: `/texts/${firstTextId}` }] : []),
    { name: 'GET /analytics/stats', path: '/analytics/stats' },
    { name: 'GET /export?format=csv', path: '/export?format=csv' },
  ].filter((e) => only.length === 0 || only.some((part) => e.name.includes(part)));

  console.log(`Adres: ${api}, her ölçüm ${seconds} sn, eşzamanlı istek: ${levels.join(', ')}\n`);
  console.log('| Uç | Eşzamanlı | İstek | Hata | İstek/sn | p50 ms | p95 ms | p99 ms | Yanıt KB |');
  console.log('|---|---|---|---|---|---|---|---|---|');
  const errorKinds = new Set<string>();
  for (const endpoint of endpoints) {
    await hit(`${api}${endpoint.path}`); // ısınma: ilk istek ölçüme girmez
    for (const concurrency of levels) {
      const started = performance.now();
      const results = await measure(`${api}${endpoint.path}`, concurrency, seconds);
      const elapsed = (performance.now() - started) / 1000;
      const failed = results.filter((r) => r.error);
      for (const r of failed) errorKinds.add(`${endpoint.name}: ${r.error}`);
      const times = results.filter((r) => !r.error).map((r) => r.ms);
      const lastOk = results.findLast((r) => !r.error);
      console.log(
        `| ${endpoint.name} | ${concurrency} | ${results.length} | ${failed.length} | ${(times.length / elapsed).toFixed(1)} | ` +
          `${percentile(times, 50).toFixed(0)} | ${percentile(times, 95).toFixed(0)} | ${percentile(times, 99).toFixed(0)} | ` +
          `${lastOk ? (lastOk.bytes / 1024).toFixed(1) : '-'} |`,
      );
    }
  }
  if (errorKinds.size) console.log(`\nGörülen hatalar: ${[...errorKinds].join('; ')}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
