import { describe, expect, it } from 'vitest';
import type { StoredUsageEvent } from '../src/repositories/usage.repository.js';
import type { StoredUser } from '../src/repositories/user.repository.js';
import { summarizeUsage } from '../src/services/usage.service.js';

const users: StoredUser[] = [
  { id: 1, email: 'yonetici@example.com', passwordHash: 'gizli-ozet-1', role: 'admin' },
  { id: 2, email: 'kullanici@example.com', passwordHash: 'gizli-ozet-2', role: 'member' },
  { id: 3, email: 'sessiz@example.com', passwordHash: 'gizli-ozet-3', role: 'member' },
];

let nextId = 1;
function event(over: Partial<StoredUsageEvent>): StoredUsageEvent {
  return {
    id: nextId++,
    userId: 2,
    kind: 'compare',
    genre: 'siir',
    model: 'deepseek/deepseek-flash',
    inputTokens: 100,
    outputTokens: 50,
    costUsd: 0.01,
    createdAt: new Date('2026-12-15T10:00:00Z'),
    ...over,
  };
}

describe('summarizeUsage', () => {
  it('kullanıcı başına çağrı sayısı, harcama ve son çağrı zamanı; çağrısı olmayan hesap da listelenir', () => {
    const s = summarizeUsage(users, [
      event({ costUsd: 0.01, createdAt: new Date('2026-12-14T08:00:00Z') }),
      event({ costUsd: 0.02, createdAt: new Date('2026-12-15T09:30:00Z') }),
    ]);
    const member = s.users.find((u) => u.userId === 2)!;
    expect(member).toMatchObject({ email: 'kullanici@example.com', role: 'member', calls: 2 });
    expect(member.costUsd).toBeCloseTo(0.03, 10);
    expect(member.lastAt).toBe('2026-12-15T09:30:00.000Z');
    expect(s.users.find((u) => u.userId === 3)).toMatchObject({
      calls: 0,
      costUsd: 0,
      lastAt: null,
    });
    expect(s.users).toHaveLength(3);
  });

  it('kullanıcıları harcamaya göre azalan, eşitse e-postaya göre sıralar', () => {
    const s = summarizeUsage(users, [event({ userId: 3, costUsd: 0.5 }), event({ costUsd: 0.1 })]);
    expect(s.users.map((u) => u.userId)).toEqual([3, 2, 1]);
  });

  it('parola özeti özete sızmaz', () => {
    const json = JSON.stringify(summarizeUsage(users, [event({})]));
    expect(json).not.toContain('gizli-ozet');
    expect(json).not.toContain('passwordHash');
  });

  it('tür, model ve güne göre dağılım; günler UTC ve artan sırada', () => {
    const s = summarizeUsage(users, [
      event({ genre: 'siir', costUsd: 0.01, createdAt: new Date('2026-12-15T23:59:00Z') }),
      event({ genre: 'siir', costUsd: 0.02, createdAt: new Date('2026-12-14T00:01:00Z') }),
      event({
        genre: 'hikaye',
        kind: 'preview',
        model: 'anthropic/Claude Sonnet 5.5',
        costUsd: 0.1,
        createdAt: new Date('2026-12-15T01:00:00Z'),
      }),
    ]);
    expect(s.byGenre).toEqual([
      { key: 'siir', calls: 2, costUsd: expect.closeTo(0.03, 10) },
      { key: 'hikaye', calls: 1, costUsd: expect.closeTo(0.1, 10) },
    ]);
    expect(s.byModel.map((m) => [m.key, m.calls])).toEqual([
      ['deepseek/deepseek-flash', 2],
      ['anthropic/Claude Sonnet 5.5', 1],
    ]);
    expect(s.byDay.map((d) => [d.key, d.calls])).toEqual([
      ['2026-12-14', 1],
      ['2026-12-15', 2],
    ]);
  });

  it('maliyeti bilinmeyen çağrı sayılır ama harcamaya 0 ekler', () => {
    const s = summarizeUsage(users, [event({ costUsd: null }), event({ costUsd: 0.04 })]);
    expect(s.totals.calls).toBe(2);
    expect(s.totals.costUsd).toBeCloseTo(0.04, 10);
  });

  it('hiç kayıt yokken boş dağılımlar ve sıfır toplam döner', () => {
    const s = summarizeUsage(users, []);
    expect(s.totals).toEqual({ calls: 0, costUsd: 0 });
    expect([s.byGenre, s.byModel, s.byDay]).toEqual([[], [], []]);
    expect(s.users).toHaveLength(3);
  });
});
