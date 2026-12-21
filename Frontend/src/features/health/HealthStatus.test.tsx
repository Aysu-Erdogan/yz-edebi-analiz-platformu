import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HealthStatus } from './HealthStatus';

function failWith(status: number, code: string) {
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      Promise.resolve(
        new Response(JSON.stringify({ success: false, error: { code, message: 'hata' } }), {
          status,
        }),
      ),
    ),
  );
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <HealthStatus />
    </QueryClientProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('HealthStatus: hata durumları', () => {
  it('sunucu çalışıp veritabanına ulaşamıyorsa (503) bunu söyler', async () => {
    failWith(503, 'SERVICE_UNAVAILABLE');
    expect(await screen.findByText('Sunucu çalışıyor, veritabanına ulaşılamıyor')).toBeVisible();
  });

  it('başka bir sunucu hatasında genel bir mesaj verir', async () => {
    failWith(500, 'INTERNAL_ERROR');
    expect(await screen.findByText('Sunucu durumu alınamadı')).toBeVisible();
  });
});
