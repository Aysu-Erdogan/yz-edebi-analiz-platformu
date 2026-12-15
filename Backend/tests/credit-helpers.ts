import type { CreditRepository, NewCreditEntry } from '../src/repositories/credit.repository.js';

/** Bellekte çalışan kredi defteri; eklenen satırlar `entries` içinde görülür. */
export function fakeCreditRepo(): CreditRepository & {
  entries: (NewCreditEntry & { id: number })[];
} {
  const entries: (NewCreditEntry & { id: number })[] = [];
  const sum = (userId: number) =>
    entries.filter((e) => e.userId === userId).reduce((total, e) => total + e.amountMicro, 0);
  return {
    entries,
    balance: async (userId) => sum(userId),
    balances: async () => {
      const all = new Map<number, number>();
      for (const e of entries) all.set(e.userId, (all.get(e.userId) ?? 0) + e.amountMicro);
      return all;
    },
    post: async (entry, guard) => {
      const balanceMicro = sum(entry.userId);
      if (guard && balanceMicro + entry.amountMicro < 0) return { ok: false, balanceMicro };
      entries.push({ ...entry, id: entries.length + 1 });
      return { ok: true, balanceMicro: balanceMicro + entry.amountMicro };
    },
  };
}

/** Bir kullanıcıya baştan kredi verilmiş (dolar) defter: ücretli uç testlerinde 402'ye takılmamak için. */
export function creditedRepo(grants: Record<number, number>) {
  const repo = fakeCreditRepo();
  for (const [userId, usd] of Object.entries(grants)) {
    repo.entries.push({
      id: repo.entries.length + 1,
      userId: Number(userId),
      kind: 'grant',
      amountMicro: Math.round(usd * 1e6),
      reason: 'test',
    });
  }
  return repo;
}
