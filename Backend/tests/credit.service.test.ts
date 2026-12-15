import { describe, expect, it } from 'vitest';
import { AppError } from '../src/lib/errors.js';
import { createCreditService } from '../src/services/credit.service.js';
import type { fakeCreditRepo } from './credit-helpers.js';
import { creditedRepo } from './credit-helpers.js';

const users = {
  findById: async (id: number) =>
    id === 1 || id === 2
      ? { id, email: `u${id}@example.com`, passwordHash: 'x', role: 'member' as const }
      : null,
};

function setup(grants: Record<number, number> = {}) {
  const repo = creditedRepo(grants);
  return { repo, service: createCreditService({ credit: repo, users }) };
}

const balanceOf = (repo: ReturnType<typeof fakeCreditRepo>, id = 2) => repo.balance(id);

describe('kredi: yönetici verme ve geri alma', () => {
  it('verilen tutar bakiyeye eklenir, tutar mikro dolar olarak defterde durur', async () => {
    const { repo, service } = setup();
    const res = await service.adjust(2, { amountUsd: 5, reason: 'Deneme kredisi' });
    expect(res).toEqual({ balanceUsd: 5 });
    expect(repo.entries).toEqual([
      expect.objectContaining({
        userId: 2,
        kind: 'grant',
        amountMicro: 5_000_000,
        reason: 'Deneme kredisi',
      }),
    ]);
  });

  it('küsuratlı tutar küsurat kaymadan saklanır (0,0049 dolar = 4900 mikro)', async () => {
    const { repo, service } = setup();
    await service.adjust(2, { amountUsd: 0.0049, reason: 'küsurat' });
    expect(repo.entries[0]!.amountMicro).toBe(4900);
  });

  it('negatif tutar kredi geri alır; bakiyeden büyükse 409 olur ve bakiye değişmez', async () => {
    const { repo, service } = setup({ 2: 1 });
    expect(await service.adjust(2, { amountUsd: -0.4, reason: 'iade' })).toEqual({
      balanceUsd: 0.6,
    });
    const err = await service.adjust(2, { amountUsd: -1, reason: 'fazla' }).catch((e) => e);
    expect(err).toBeInstanceOf(AppError);
    expect(err.status).toBe(409);
    expect(await balanceOf(repo)).toBe(600_000);
  });

  it('olmayan kullanıcı 404 verir; sıfır tutar, çok büyük tutar ve boş neden 400 verir', async () => {
    const { service } = setup();
    const missing = await service.adjust(99, { amountUsd: 1, reason: 'x' }).catch((e) => e);
    expect(missing.status).toBe(404);
    // Zod hatası AppError değildir; hata işleyicisi onu 400'e çevirir (burada yalnızca fırlatıldığına bakılır).
    for (const body of [
      { amountUsd: 0, reason: 'x' },
      { amountUsd: 1001, reason: 'x' },
      { amountUsd: -1001, reason: 'x' },
      { amountUsd: 1, reason: '   ' },
      { amountUsd: 1, reason: 'x'.repeat(191) },
      { amountUsd: Number.NaN, reason: 'x' },
      { amountUsd: 1, reason: 'x', fazla: 1 },
    ]) {
      await expect(service.adjust(2, body)).rejects.toThrow();
    }
  });

  it('balancesUsd her kullanıcının bakiyesini dolar olarak verir', async () => {
    const { service } = setup({ 1: 2, 2: 0.5 });
    expect(await service.balancesUsd()).toEqual(
      new Map([
        [1, 2],
        [2, 0.5],
      ]),
    );
  });
});

describe('kredi: rezerv, düşüm ve iade', () => {
  it('rezerv bakiyeyi hemen düşürür; gerçek maliyet küçükse fark iade edilir', async () => {
    const { repo, service } = setup({ 2: 1 });
    const hold = await service.hold(2, 0.1, 'Karşılaştır');
    expect(await balanceOf(repo)).toBe(900_000);
    await hold.settle(0.0049);
    expect(await balanceOf(repo)).toBe(1_000_000 - 4900);
    expect(repo.entries.slice(1).map((e) => [e.kind, e.amountMicro])).toEqual([
      ['reserve', -100_000],
      ['release', 95_100],
    ]);
  });

  it('bakiye yetmezse 402 INSUFFICIENT_CREDIT verir, ayrıntıda bakiye ve gereken tutar olur, satır yazılmaz', async () => {
    const { repo, service } = setup({ 2: 0.05 });
    const err = await service.hold(2, 0.1, 'Yazdır').catch((e) => e);
    expect(err).toBeInstanceOf(AppError);
    expect(err.status).toBe(402);
    expect(err.code).toBe('INSUFFICIENT_CREDIT');
    expect(err.details).toEqual({ balanceUsd: 0.05, neededUsd: 0.1 });
    expect(err.message).toMatch(/kredi/i);
    expect(repo.entries).toHaveLength(1); // yalnızca baştaki verme satırı
  });

  it('hiç kredisi olmayan kullanıcı 402 alır', async () => {
    const { service } = setup();
    await expect(service.hold(2, 0.001, 'Yazdır')).rejects.toMatchObject({ status: 402 });
  });

  it('release rezervin tamamını iade eder; ikinci çağrı ya da settle ek satır yazmaz', async () => {
    const { repo, service } = setup({ 2: 1 });
    const hold = await service.hold(2, 0.25, 'Yazdır');
    await hold.release();
    await hold.release();
    await hold.settle(0.01);
    expect(await balanceOf(repo)).toBe(1_000_000);
    expect(repo.entries).toHaveLength(3); // verme, rezerv, iade
  });

  it('settle(null): maliyet ölçülemediyse rezerv harcanmış sayılır (iade yok)', async () => {
    const { repo, service } = setup({ 2: 1 });
    const hold = await service.hold(2, 0.2, 'Karşılaştır');
    await hold.settle(null);
    expect(await balanceOf(repo)).toBe(800_000);
    expect(repo.entries).toHaveLength(2);
  });

  it('gerçek maliyet tahmini aşarsa fazlası da düşülür (bakiye eksiye inebilir, sonraki çağrı reddedilir)', async () => {
    const { repo, service } = setup({ 2: 0.1 });
    const hold = await service.hold(2, 0.08, 'Karşılaştır');
    await hold.settle(0.12);
    expect(await balanceOf(repo)).toBe(-20_000);
    await expect(service.hold(2, 0.001, 'Karşılaştır')).rejects.toMatchObject({ status: 402 });
  });

  it('tam tahmin kadar harcayan çağrıda ek satır yazılmaz', async () => {
    const { repo, service } = setup({ 2: 1 });
    const hold = await service.hold(2, 0.05, 'Yazdır');
    await hold.settle(0.05);
    expect(repo.entries).toHaveLength(2); // verme, rezerv
    expect(await balanceOf(repo)).toBe(950_000);
  });

  it('kullanıcılar birbirinin bakiyesini harcayamaz', async () => {
    const { repo, service } = setup({ 1: 5 });
    await expect(service.hold(2, 0.01, 'Yazdır')).rejects.toMatchObject({ status: 402 });
    expect(await repo.balance(1)).toBe(5_000_000);
  });
});
