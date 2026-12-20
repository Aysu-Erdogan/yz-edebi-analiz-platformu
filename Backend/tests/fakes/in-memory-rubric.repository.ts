import type { Genre, RubricInput } from '../../src/domain/rubric.js';
import {
  DuplicateRubricError,
  type RubricFilter,
  type RubricRepository,
  type StoredRubric,
} from '../../src/repositories/rubric.repository.js';

/** Dışarıdan değiştirilirse depodaki veri bozulmasın diye her zaman kopya verilir. */
const copy = <T>(value: T): T => structuredClone(value);

/** Listelerde görünür: hayatta ve çöpte değil. */
const isVisible = (r: StoredRubric): boolean => r.alive && r.trashedAt === null;
/** Çöp kutusunda: hayatta ama atılmış (süresi dolanlar `alive = false` olur ve burada da görünmez). */
const isTrashed = (r: StoredRubric): boolean => r.alive && r.trashedAt !== null;

/**
 * Servis testleri için bellek içi rubrik deposu. Gerçek depoyla aynı sözleşmeye uyar
 * (`tests/contracts/rubric-repository.contract.ts`).
 */
export class InMemoryRubricRepository implements RubricRepository {
  private rows: StoredRubric[] = [];
  private nextId = 1;

  async create(input: RubricInput): Promise<StoredRubric> {
    this.assertUnique(input.genre, input.version);
    const row: StoredRubric = {
      ...copy(input),
      id: this.nextId++,
      status: 'draft',
      usedAt: null,
      createdAt: new Date(),
      alive: true,
      trashedAt: null,
      purgeAt: null,
    };
    this.rows.push(row);
    return copy(row);
  }

  async findById(id: number): Promise<StoredRubric | null> {
    return this.cloneOrNull(this.rows.find((r) => r.id === id));
  }

  async findByGenreVersion(genre: Genre, version: string): Promise<StoredRubric | null> {
    return this.cloneOrNull(this.rows.find((r) => r.genre === genre && r.version === version));
  }

  async list(filter: RubricFilter = {}): Promise<StoredRubric[]> {
    return this.rows
      .filter(isVisible)
      .filter((r) => (filter.genre ? r.genre === filter.genre : true))
      .filter((r) => (filter.status ? r.status === filter.status : true))
      .map(copy);
  }

  async findActive(genre: Genre): Promise<StoredRubric | null> {
    return this.cloneOrNull(
      this.rows.find((r) => isVisible(r) && r.genre === genre && r.status === 'active'),
    );
  }

  async trash(id: number, at: Date, purgeAt: Date): Promise<StoredRubric | null> {
    const target = this.rows.find((r) => r.id === id);
    if (!target || !isVisible(target) || target.status === 'active' || target.usedAt) return null;
    target.trashedAt = new Date(at);
    target.purgeAt = new Date(purgeAt);
    return copy(target);
  }

  async restore(id: number): Promise<StoredRubric | null> {
    const target = this.rows.find((r) => r.id === id);
    if (!target || !target.alive || !target.trashedAt) return null;
    target.trashedAt = null;
    target.purgeAt = null;
    return copy(target);
  }

  async listTrashed(): Promise<StoredRubric[]> {
    return this.rows
      .filter(isTrashed)
      .sort((a, b) => a.purgeAt!.getTime() - b.purgeAt!.getTime() || a.id - b.id)
      .map(copy);
  }

  async purgeExpired(now: Date): Promise<number> {
    const due = this.rows.filter((r) => isTrashed(r) && r.purgeAt!.getTime() <= now.getTime());
    for (const row of due) row.alive = false;
    return due.length;
  }

  async replace(id: number, input: RubricInput): Promise<StoredRubric | null> {
    const index = this.rows.findIndex((r) => r.id === id);
    const current = this.rows[index];
    if (!current) return null;
    this.assertUnique(input.genre, input.version, id);
    const next: StoredRubric = {
      ...copy(input),
      id,
      status: current.status,
      usedAt: current.usedAt,
      createdAt: current.createdAt,
      alive: current.alive,
      trashedAt: current.trashedAt,
      purgeAt: current.purgeAt,
    };
    this.rows[index] = next;
    return copy(next);
  }

  async activate(id: number): Promise<StoredRubric | null> {
    const target = this.rows.find((r) => r.id === id);
    if (!target) return null;
    for (const row of this.rows) {
      if (row.genre === target.genre && row.status === 'active' && row.id !== id) {
        row.status = 'archived';
      }
    }
    target.status = 'active';
    return copy(target);
  }

  async markUsed(id: number, at: Date): Promise<StoredRubric | null> {
    const target = this.rows.find((r) => r.id === id);
    if (!target) return null;
    target.usedAt ??= new Date(at);
    return copy(target);
  }

  private assertUnique(genre: Genre, version: string, exceptId?: number): void {
    const clash = this.rows.some(
      (r) => r.genre === genre && r.version === version && r.id !== exceptId,
    );
    if (clash) throw new DuplicateRubricError(genre, version);
  }

  private cloneOrNull(row: StoredRubric | undefined): StoredRubric | null {
    return row ? copy(row) : null;
  }
}
