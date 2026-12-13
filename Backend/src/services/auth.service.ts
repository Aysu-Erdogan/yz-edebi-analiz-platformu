import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { AppError } from '../lib/errors.js';
import { hashPassword, verifyPassword } from '../lib/password.js';
import { signSession, verifySession } from '../lib/session.js';
import type { Role, StoredUser, UserRepository } from '../repositories/user.repository.js';

export interface AuthUser {
  id: number;
  email: string;
  role: Role;
}

export interface LoginResult {
  user: AuthUser;
  token: string;
  maxAgeSec: number;
}

export interface AuthService {
  /** E-posta ve parolayı doğrular; yanlışsa (hangisi olduğunu söylemeden) 401 fırlatır. */
  login(input: unknown): Promise<LoginResult>;
  /** Çerezdeki belirteçten kullanıcıyı verir; belirteç yok, bozuk, süresi dolmuş ya da kullanıcı silinmişse `null`. */
  authenticate(token: string | undefined): Promise<AuthUser | null>;
}

export interface AuthServiceDeps {
  users: UserRepository;
  secret: string;
  /** Oturum süresi (saniye). Varsayılan 8 saat. */
  ttlSec?: number;
  /** Testlerde sahte saat (ms). */
  now?: () => number;
}

const BAD_CREDENTIALS = 'E-posta ya da parola hatalı';

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().max(190).pipe(z.email()),
  password: z.string().min(1).max(256),
});

// Bilinmeyen e-postada da bir scrypt hesaplanır; aksi hâlde yanıt süresinden hangi e-postaların kayıtlı olduğu anlaşılır.
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= hashPassword(randomBytes(16).toString('hex')));

const toAuthUser = ({ id, email, role }: StoredUser): AuthUser => ({ id, email, role });

export function createAuthService({
  users,
  secret,
  ttlSec = 8 * 3600,
  now = Date.now,
}: AuthServiceDeps): AuthService {
  const nowSec = () => Math.floor(now() / 1000);

  return {
    async login(input) {
      const { email, password } = loginSchema.parse(input);
      const user = await users.findByEmail(email);
      const valid = await verifyPassword(password, user?.passwordHash ?? (await getDummyHash()));
      if (!user || !valid) throw AppError.unauthorized(BAD_CREDENTIALS);
      const token = signSession({ uid: user.id, exp: nowSec() + ttlSec }, secret);
      return { user: toAuthUser(user), token, maxAgeSec: ttlSec };
    },

    async authenticate(token) {
      if (!token) return null;
      const session = verifySession(token, secret, nowSec());
      if (!session) return null;
      const user = await users.findById(session.uid);
      return user ? toAuthUser(user) : null;
    },
  };
}
