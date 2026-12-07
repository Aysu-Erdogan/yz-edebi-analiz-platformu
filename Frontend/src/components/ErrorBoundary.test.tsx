import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '../lib/query-client';
import { ErrorBoundary } from './ErrorBoundary';
import { Layout } from './Layout';

function Boom(): never {
  throw new Error('deneme hatası');
}

beforeEach(() => {
  // React ve hata sınırı hatayı konsola yazar; testte gürültü olmasın.
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('ErrorBoundary', () => {
  it('çizim hatasında boş sayfa yerine anlaşılır bir uyarı gösterir; hata ayrıntısı açılır alandadır', () => {
    render(
      <MemoryRouter>
        <ErrorBoundary>
          <Boom />
        </ErrorBoundary>
      </MemoryRouter>,
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Bu sayfa gösterilemedi' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sayfayı yeniden yükle' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ana sayfaya dön' })).toHaveAttribute('href', '/');
    expect(screen.getByText('deneme hatası')).toBeInTheDocument();
  });

  it('hata yoksa çocukları olduğu gibi çizer', () => {
    render(
      <ErrorBoundary>
        <p>Sağlam içerik</p>
      </ErrorBoundary>,
    );
    expect(screen.getByText('Sağlam içerik')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('Layout içinde: bir sayfa çökünce menü ayakta kalır, başka sayfaya geçince sınır sıfırlanır', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              data: { status: 'ok', version: '1', uptimeSeconds: 1, checks: { database: 'up' } },
            }),
          ),
        ),
      ),
    );
    render(
      <QueryClientProvider client={createQueryClient()}>
        <MemoryRouter initialEntries={['/boom']}>
          <Routes>
            <Route element={<Layout />}>
              <Route path="boom" element={<Boom />} />
              <Route path="uretim" element={<p>Sağlam sayfa</p>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Ana menü' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('link', { name: 'Üretim ve Kütüphane' }));
    expect(screen.getByText('Sağlam sayfa')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
