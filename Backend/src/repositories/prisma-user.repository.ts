import { Prisma } from '../generated/prisma/client.js';
import type { Db } from '../lib/prisma.js';
import {
  DuplicateUserError,
  type Role,
  type StoredUser,
  type UserRepository,
} from './user.repository.js';

const select = { id: true, email: true, passwordHash: true, role: true } as const;

/** MySQL (Prisma) kullanıcı deposu. */
export class PrismaUserRepository implements UserRepository {
  constructor(private readonly db: Db) {}

  findByEmail(email: string): Promise<StoredUser | null> {
    return this.db.user.findUnique({ where: { email }, select });
  }

  findById(id: number): Promise<StoredUser | null> {
    return this.db.user.findUnique({ where: { id }, select });
  }

  findAll(): Promise<StoredUser[]> {
    return this.db.user.findMany({ select, orderBy: { id: 'asc' } });
  }

  async create(input: { email: string; passwordHash: string; role: Role }): Promise<StoredUser> {
    try {
      return await this.db.user.create({ data: input, select });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new DuplicateUserError(input.email);
      }
      throw error;
    }
  }
}
