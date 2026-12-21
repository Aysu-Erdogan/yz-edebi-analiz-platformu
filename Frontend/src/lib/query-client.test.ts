import { describe, expect, it } from 'vitest';
import { ApiError } from './api';
import { createQueryClient } from './query-client';

describe('createQueryClient: yeniden deneme kuralı', () => {
  const retry = createQueryClient().getDefaultOptions().queries?.retry as (
    failureCount: number,
    error: unknown,
  ) => boolean;

  it('istemci hatasında (4xx) yeniden denemez', () => {
    expect(retry(0, new ApiError(404, 'NOT_FOUND', 'yok'))).toBe(false);
    expect(retry(0, new ApiError(402, 'INSUFFICIENT_CREDIT', 'kredi yok'))).toBe(false);
  });

  it('ağ ve sunucu hatalarında iki kez dener, üçüncüde bırakır', () => {
    const server = new ApiError(503, 'SERVICE_UNAVAILABLE', 'veritabanı yok');
    expect(retry(0, new ApiError(0, 'NETWORK_ERROR', 'bağlantı yok'))).toBe(true);
    expect(retry(1, server)).toBe(true);
    expect(retry(2, server)).toBe(false);
  });

  it('ApiError olmayan hatada da iki kez dener', () => {
    expect(retry(1, new Error('beklenmeyen'))).toBe(true);
    expect(retry(2, new Error('beklenmeyen'))).toBe(false);
  });
});
