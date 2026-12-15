/** `admin`: yönetici, `member`: kullanıcı (ücretli uçları kullanabilir, yönetim uçlarına giremez). */
export type Role = 'admin' | 'member';

export interface StoredUser {
  id: number;
  email: string;
  passwordHash: string;
  role: Role;
}

export class DuplicateUserError extends Error {
  constructor(email: string) {
    super(`Bu e-posta ile bir hesap zaten var: ${email}`);
    this.name = 'DuplicateUserError';
  }
}

/** Kullanıcı hesapları. E-postalar küçük harfe çevrilmiş olarak verilir ve saklanır. */
export interface UserRepository {
  findByEmail(email: string): Promise<StoredUser | null>;
  findById(id: number): Promise<StoredUser | null>;
  /** Tüm hesaplar, kimlik sırasıyla. */
  findAll(): Promise<StoredUser[]>;
  /** Aynı e-posta varsa `DuplicateUserError` fırlatır. Rol her zaman açıkça verilir. */
  create(input: { email: string; passwordHash: string; role: Role }): Promise<StoredUser>;
}
