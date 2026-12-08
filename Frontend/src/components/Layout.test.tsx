import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { lazy } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { createQueryClient } from '../lib/query-client';
import { Layout } from './Layout';

// Hiç yüklenmeyen sayfa: bekleme notu görünür, menü ve alt bilgi ayakta kalır.
const Stuck = lazy(() => new Promise<never>(() => {}));

it('sayfa parçası yüklenirken "Sayfa yükleniyor" notu görünür, menü yerinde kalır', () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => new Promise(() => {})),
  );
  render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={['/yavas']}>
        <Routes>
          <Route element={<Layout />}>
            <Route path="yavas" element={<Stuck />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  expect(screen.getByText('Sayfa yükleniyor…')).toHaveAttribute('role', 'status');
  expect(screen.getByRole('navigation', { name: 'Ana menü' })).toBeInTheDocument();
});
