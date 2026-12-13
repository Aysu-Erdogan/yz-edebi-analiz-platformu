/** p. yüzdelik (0-100), en yakın sıra yöntemiyle. Girdiyi değiştirmez; boş örnekte 0 döner. */
export function percentile(samples: readonly number[], p: number): number {
  if (samples.length === 0) return 0;
  const sorted = [...samples].sort((a, b) => a - b);
  const rank = Math.max(1, Math.ceil((p / 100) * sorted.length));
  return sorted[Math.min(rank, sorted.length) - 1] as number;
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Yük aracı başkasının sunucusuna yanlışlıkla yük bindirmesin diye yalnızca yerel adresleri kabul eder. */
export function assertLocalUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`"${value}" geçerli bir adres değil (örn. http://127.0.0.1:3000)`);
  }
  if (!LOCAL_HOSTS.has(url.hostname)) {
    throw new Error(
      `yük testi yalnızca yerel adrese çalışır (gelen: "${url.hostname}"); başkasının sunucusuna istek yağdırmam`,
    );
  }
  return url;
}
