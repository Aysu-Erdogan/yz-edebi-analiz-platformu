import type { Db } from '../lib/prisma.js';
import type { CreditPosting, CreditRepository, NewCreditEntry } from './credit.repository.js';

/** MySQL (Prisma) kredi defteri. */
export class PrismaCreditRepository implements CreditRepository {
  constructor(private readonly db: Db) {}

  async balance(userId: number): Promise<number> {
    const sum = await this.db.creditEntry.aggregate({
      where: { userId },
      _sum: { amountMicro: true },
    });
    return sum._sum.amountMicro ?? 0;
  }

  async balances(): Promise<Map<number, number>> {
    const rows = await this.db.creditEntry.groupBy({
      by: ['userId'],
      _sum: { amountMicro: true },
    });
    return new Map(rows.map((r) => [r.userId, r._sum.amountMicro ?? 0]));
  }

  /**
   * Kullanıcı satırını kilitleyip bakiyeyi okur ve satırı aynı işlemde ekler: aynı kullanıcıya aynı anda
   * gelen istekler sırayla işlenir, ikincisi birincinin düşümünü görür. Kilit yalnızca bu kısa işlem boyunca
   * tutulur, ücretli çağrı sürerken tutulmaz.
   */
  async post(entry: NewCreditEntry, guard: boolean): Promise<CreditPosting> {
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${entry.userId} FOR UPDATE`;
      const sum = await tx.creditEntry.aggregate({
        where: { userId: entry.userId },
        _sum: { amountMicro: true },
      });
      const balanceMicro = sum._sum.amountMicro ?? 0;
      if (guard && balanceMicro + entry.amountMicro < 0) return { ok: false, balanceMicro };
      await tx.creditEntry.create({ data: entry });
      return { ok: true, balanceMicro: balanceMicro + entry.amountMicro };
    });
  }
}
