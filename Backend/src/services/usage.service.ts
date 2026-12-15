import type {
  NewUsageEvent,
  StoredUsageEvent,
  UsageRepository,
} from '../repositories/usage.repository.js';
import type { Role, StoredUser, UserRepository } from '../repositories/user.repository.js';
import type { CreditService } from './credit.service.js';

export interface UsageGroup {
  key: string;
  calls: number;
  costUsd: number;
}

export interface UsageUserRow {
  userId: number;
  email: string;
  role: Role;
  calls: number;
  costUsd: number;
  /** Son çağrının zamanı (ISO); hiç çağrısı yoksa boş. */
  lastAt: string | null;
  /** Kalan kredi (dolar); hiç kredi satırı yoksa 0. Rezerv ayrılmışsa düşülmüş halidir. */
  balanceUsd: number;
}

/** Yönetici panelinin özeti. Dolar değerleri tahmindir, fatura değildir; maliyeti bilinmeyen çağrı 0 sayılır. */
export interface UsageSummary {
  totals: { calls: number; costUsd: number };
  /** Harcamaya göre azalan, eşitse e-postaya göre. Çağrısı olmayan hesaplar da vardır. */
  users: UsageUserRow[];
  /** Çağrı sayısına göre azalan. */
  byGenre: UsageGroup[];
  byModel: UsageGroup[];
  /** UTC günü (YYYY-MM-DD), artan. */
  byDay: UsageGroup[];
}

function addTo(groups: Map<string, UsageGroup>, key: string, costUsd: number): void {
  const group = groups.get(key) ?? { key, calls: 0, costUsd: 0 };
  group.calls += 1;
  group.costUsd += costUsd;
  groups.set(key, group);
}

const byCalls = (a: UsageGroup, b: UsageGroup) => b.calls - a.calls || a.key.localeCompare(b.key);

/** Saf toplama: veritabanına dokunmaz. Parola özeti özete hiç girmez. `balances`: kullanıcı numarası → kalan kredi (dolar). */
export function summarizeUsage(
  users: StoredUser[],
  events: StoredUsageEvent[],
  balances: ReadonlyMap<number, number> = new Map(),
): UsageSummary {
  const rows = new Map<number, UsageUserRow>(
    users.map((u) => [
      u.id,
      {
        userId: u.id,
        email: u.email,
        role: u.role,
        calls: 0,
        costUsd: 0,
        lastAt: null,
        balanceUsd: balances.get(u.id) ?? 0,
      },
    ]),
  );
  const genre = new Map<string, UsageGroup>();
  const model = new Map<string, UsageGroup>();
  const day = new Map<string, UsageGroup>();
  const totals = { calls: 0, costUsd: 0 };

  for (const e of events) {
    const costUsd = e.costUsd ?? 0;
    const at = e.createdAt.toISOString();
    totals.calls += 1;
    totals.costUsd += costUsd;
    const row = rows.get(e.userId);
    if (row) {
      row.calls += 1;
      row.costUsd += costUsd;
      if (!row.lastAt || at > row.lastAt) row.lastAt = at;
    }
    addTo(genre, e.genre, costUsd);
    addTo(model, e.model, costUsd);
    addTo(day, at.slice(0, 10), costUsd);
  }

  return {
    totals,
    users: [...rows.values()].sort(
      (a, b) => b.costUsd - a.costUsd || a.email.localeCompare(b.email),
    ),
    byGenre: [...genre.values()].sort(byCalls),
    byModel: [...model.values()].sort(byCalls),
    byDay: [...day.values()].sort((a, b) => a.key.localeCompare(b.key)),
  };
}

export interface UsageService {
  record(event: NewUsageEvent): Promise<void>;
  summary(): Promise<UsageSummary>;
}

export interface UsageDeps {
  users: Pick<UserRepository, 'findAll'>;
  usage: UsageRepository;
  /** Verilirse özet kullanıcı başına kalan krediyi de içerir; yoksa hepsi 0 görünür. */
  credit?: Pick<CreditService, 'balancesUsd'>;
}

// shortcut: özet tüm satırları belleğe okuyup toplar; iki-üç kullanıcılı demo için yeter, binlerce satırı
// geçince SQL toplamasına (GROUP BY) geçilir.
export function createUsageService(deps: UsageDeps): UsageService {
  return {
    record: (event) => deps.usage.add(event),
    summary: async () =>
      summarizeUsage(
        await deps.users.findAll(),
        await deps.usage.findAll(),
        await deps.credit?.balancesUsd(),
      ),
  };
}
