import type { UsageSummary } from '../features/usage/data';

// Gerçek veri değil: yönetim panelinin okuduğu biçimi sınayan örnek özet. Vitest ve Playwright ortak kullanır.
export const usageSummary: UsageSummary = {
  totals: { calls: 5, costUsd: 0.0123 },
  users: [
    {
      userId: 2,
      email: 'kullanici@example.com',
      role: 'member',
      calls: 4,
      costUsd: 0.0123,
      lastAt: '2026-12-15T09:30:00.000Z',
      balanceUsd: 0.9877,
    },
    {
      userId: 1,
      email: 'yonetici@example.com',
      role: 'admin',
      calls: 1,
      costUsd: 0,
      lastAt: '2026-12-14T08:00:00.000Z',
      balanceUsd: 0,
    },
    {
      userId: 3,
      email: 'sessiz@example.com',
      role: 'member',
      calls: 0,
      costUsd: 0,
      lastAt: null,
      balanceUsd: 5,
    },
  ],
  byGenre: [
    { key: 'siir', calls: 3, costUsd: 0.01 },
    { key: 'hikaye', calls: 2, costUsd: 0.0023 },
  ],
  byModel: [
    { key: 'deepseek/deepseek-flash', calls: 3, costUsd: 0.003 },
    { key: 'anthropic/Claude Sonnet 5.5', calls: 2, costUsd: 0.0093 },
  ],
  byDay: [
    { key: '2026-12-14', calls: 1, costUsd: 0 },
    { key: '2026-12-15', calls: 4, costUsd: 0.0123 },
  ],
};

export const emptyUsage: UsageSummary = {
  totals: { calls: 0, costUsd: 0 },
  users: [],
  byGenre: [],
  byModel: [],
  byDay: [],
};
