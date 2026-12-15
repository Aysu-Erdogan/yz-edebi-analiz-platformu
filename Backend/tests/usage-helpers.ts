import type { StoredUsageEvent, UsageRepository } from '../src/repositories/usage.repository.js';

/** Bellekte çalışan defter deposu; eklenen satırlar `events` içinde görülür. */
export function fakeUsageRepo(): UsageRepository & { events: StoredUsageEvent[] } {
  const events: StoredUsageEvent[] = [];
  return {
    events,
    add: async (event) => {
      events.push({ ...event, id: events.length + 1, createdAt: new Date() });
    },
    findAll: async () => [...events],
  };
}
