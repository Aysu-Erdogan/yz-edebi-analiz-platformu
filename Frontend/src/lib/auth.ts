import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiRequest } from './api';

export type Role = 'admin' | 'member';

export interface AuthUser {
  id: number;
  email: string;
  role: Role;
}

const ME_KEY = ['auth', 'me'] as const;

// Sunucudan gelen gövdeye güvenilmez: beklenmeyen biçim girişsiz sayılır (kapalı kalır).
const isUser = (value: unknown): value is AuthUser =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as AuthUser).email === 'string' &&
  ((value as AuthUser).role === 'admin' || (value as AuthUser).role === 'member');

/** Oturumdaki kullanıcı: `undefined` yükleniyor, `null` girişsiz (401 bir hata değil, "giriş yok" demektir). */
export function useAuth(): { user: AuthUser | null | undefined } {
  const { data, isError } = useQuery({
    queryKey: ME_KEY,
    queryFn: async () => {
      try {
        const user = await apiRequest<unknown>('/auth/me');
        return isUser(user) ? user : null;
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
  });
  return { user: isError ? null : data };
}

export function useLogin() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { email: string; password: string }) =>
      apiRequest<AuthUser>('/auth/login', { method: 'POST', json: input }),
    onSuccess: (user) => client.setQueryData(ME_KEY, user),
  });
}

export function useLogout() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => apiRequest<unknown>('/auth/logout', { method: 'POST' }),
    onSuccess: () => client.setQueryData(ME_KEY, null),
  });
}

/** Girişten sonra gidilecek sayfa: yönetici yönetim kabuğuna, kullanıcı Karşılaştır'a. */
export const homeFor = (user: AuthUser) => (user.role === 'admin' ? '/yonetim' : '/karsilastir');
