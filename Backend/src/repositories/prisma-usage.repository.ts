import type { Db } from '../lib/prisma.js';
import type { NewUsageEvent, StoredUsageEvent, UsageRepository } from './usage.repository.js';

/** MySQL (Prisma) kullanım defteri. */
export class PrismaUsageRepository implements UsageRepository {
  constructor(private readonly db: Db) {}

  async add(event: NewUsageEvent): Promise<void> {
    await this.db.usageEvent.create({ data: event });
  }

  findAll(): Promise<StoredUsageEvent[]> {
    return this.db.usageEvent.findMany({ orderBy: { id: 'asc' } });
  }
}
