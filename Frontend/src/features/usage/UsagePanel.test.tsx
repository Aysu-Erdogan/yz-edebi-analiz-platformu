import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import App from '../../App';
import { createQueryClient } from '../../lib/query-client';
import { envelope } from '../../test/analytics-fixture';
import { ADMIN_USER, stubAuth } from '../../test/auth-fixture';
import { emptyUsage, usageSummary } from '../../test/usage-fixture';

function renderAdmin() {
  const client = createQueryClient();
  client.setDefaultOptions({ queries: { retry: false } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/yonetim']}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const usageReply = (reply: () => Response) => (url: string) =>
  url.endsWith('/admin/usage') ? reply() : undefined;

describe('yönetim paneli: kullanım defteri özeti (F4B dilim 2A)', () => {
  it('toplam, kullanıcı tablosu ve tür, model, gün dağılımları görünür', async () => {
    stubAuth({
      signedIn: ADMIN_USER,
      rest: usageReply(() => envelope(usageSummary)),
    });
    renderAdmin();

    expect(await screen.findByText('Toplam çağrı')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
    // Küçük tutarlar yuvarlanıp 0 görünmesin: dört ondalık.
    expect(screen.getAllByText('$0,0123').length).toBeGreaterThan(0);

    const users = screen.getByRole('table', { name: /Kullanıcı başına/ });
    const member = within(users).getByRole('row', { name: /kullanici@example\.com/ });
    expect(within(member).getByText('4')).toBeInTheDocument();
    expect(within(member).getByText('Kullanıcı')).toBeInTheDocument();
    // Çağrısı olmayan hesap da listelenir; son çağrı yoktur.
    const quiet = within(users).getByRole('row', { name: /sessiz@example\.com/ });
    expect(within(quiet).getByText('-')).toBeInTheDocument();
    expect(within(users).getByText('Yönetici')).toBeInTheDocument();

    expect(screen.getByRole('table', { name: /Türe göre/ })).toHaveTextContent('siir');
    expect(screen.getByRole('table', { name: /Modele göre/ })).toHaveTextContent(
      'anthropic/Claude Sonnet 5.5',
    );
    expect(screen.getByRole('table', { name: /Güne göre/ })).toHaveTextContent('2026-12-15');
  });

  it('tahmin olduğunu söyler; fatura değildir', async () => {
    stubAuth({ signedIn: ADMIN_USER, rest: usageReply(() => envelope(usageSummary)) });
    renderAdmin();
    expect(await screen.findByText(/tahmindir, fatura değildir/i)).toBeInTheDocument();
  });

  it('hiç çağrı yokken boş durum gösterilir, boş tablolar çizilmez', async () => {
    stubAuth({ signedIn: ADMIN_USER, rest: usageReply(() => envelope(emptyUsage)) });
    renderAdmin();
    expect(await screen.findByText('Henüz ücretli çağrı yapılmadı')).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: /Türe göre/ })).not.toBeInTheDocument();
  });

  it('sunucu hata verirse uyarı ve "Tekrar dene" çıkar; sayfanın geri kalanı çalışır', async () => {
    let fail = true;
    const fetchMock = stubAuth({
      signedIn: ADMIN_USER,
      rest: usageReply(() =>
        fail
          ? new Response(
              JSON.stringify({ success: false, error: { code: 'INTERNAL', message: 'Hata oldu' } }),
              { status: 500, headers: { 'Content-Type': 'application/json' } },
            )
          : envelope(usageSummary),
      ),
    });
    renderAdmin();
    expect(await screen.findByRole('alert')).toHaveTextContent('Kullanım özeti alınamadı');
    expect(screen.getByText(ADMIN_USER.email)).toBeInTheDocument();

    fail = false;
    await userEvent.click(screen.getByRole('button', { name: 'Tekrar dene' }));
    expect(await screen.findByText('Toplam çağrı')).toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([url]) => url.endsWith('/admin/usage'))).toHaveLength(2);
  });

  it('sunucu beklenmedik bir gövde dönerse hata sayılır (kapalı kalır)', async () => {
    stubAuth({ signedIn: ADMIN_USER, rest: usageReply(() => envelope({ status: 'ok' })) });
    renderAdmin();
    expect(await screen.findByRole('alert')).toHaveTextContent('Kullanım özeti alınamadı');
  });

  it('kullanıcı hesabı özeti hiç istemez (yalnızca "Yetki yok" görür)', async () => {
    const fetchMock = stubAuth({
      signedIn: { id: 2, email: 'kullanici@example.com', role: 'member' },
      rest: usageReply(() => envelope(usageSummary)),
    });
    renderAdmin();
    expect(await screen.findByRole('heading', { level: 1, name: 'Yetki yok' })).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => url.endsWith('/admin/usage'))).toBe(false);
  });
});
