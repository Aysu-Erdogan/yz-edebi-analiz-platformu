import type { AuthUser } from '../lib/auth';

// Sahte hesaplar ve parola (gerçek değil). Hem vitest hem Playwright kullanır; bu yüzden vitest'e bağımlı değildir.
export const MEMBER_USER: AuthUser = { id: 2, email: 'kullanici@example.com', role: 'member' };
export const ADMIN_USER: AuthUser = { id: 1, email: 'yonetici@example.com', role: 'admin' };
export const PASSWORD = 'bu-bir-test-parolasi-42';
