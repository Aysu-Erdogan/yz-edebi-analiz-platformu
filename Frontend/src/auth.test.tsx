import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import App from './App';
import { createQueryClient } from './lib/query-client';
import { envelope } from './test/analytics-fixture';
import { ADMIN_USER, HEALTH, MEMBER_USER, PASSWORD, stubAuth } from './test/auth-fixture';

function renderApp(path: string) {
  const client = createQueryClient();
  client.setDefaultOptions({ queries: { retry: false } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function signIn(email: string, password = PASSWORD) {
  await userEvent.type(await screen.findByLabelText('E-posta'), email);
  await userEvent.type(screen.getByLabelText('Parola'), password);
  await userEvent.click(screen.getByRole('button', { name: 'Giriş yap' }));
}

const CALL = 'Devam etmek için giriş yapın.';

describe('giriş ve yetki (F4B dilim 1)', () => {
  it("girişsiz biri Karşılaştır'ı açınca form yerine giriş uyarısı görür; üst çubukta Giriş vardır", async () => {
    stubAuth();
    renderApp('/karsilastir');
    expect(await screen.findByText(CALL)).toBeInTheDocument();
    expect(screen.queryByLabelText('Metin A içeriği')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Karşılaştır' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Giriş' })).toHaveAttribute('href', '/giris');
    expect(screen.queryByRole('button', { name: 'Çıkış' })).not.toBeInTheDocument();
  });

  it('kullanıcı girişi: e-posta ve parola gönderilir, Karşılaştır formu açılır, Çıkış görünür, Yönetim menüde yoktur', async () => {
    const fetchMock = stubAuth();
    renderApp('/giris');
    await signIn(MEMBER_USER.email);
    expect(await screen.findByLabelText('Metin A içeriği')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Çıkış' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Yönetim' })).not.toBeInTheDocument();
    const login = fetchMock.mock.calls.find(([url]) => url.endsWith('/auth/login'))!;
    expect(JSON.parse(String(login[1]?.body))).toEqual({
      email: MEMBER_USER.email,
      password: PASSWORD,
    });
  });

  it('yönetici girişi yönetim kabuğuna götürür; menüde Yönetim görünür', async () => {
    stubAuth();
    renderApp('/giris');
    await signIn(ADMIN_USER.email);
    expect(await screen.findByRole('heading', { level: 1, name: 'Yönetim' })).toBeInTheDocument();
    expect(screen.getByText(ADMIN_USER.email)).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Yönetim' }).length).toBeGreaterThan(0);
  });

  it('yanlış parolada sunucunun mesajı gösterilir ve giriş sayfasında kalınır', async () => {
    stubAuth();
    renderApp('/giris');
    await signIn(MEMBER_USER.email, 'yanlis-parola-123');
    expect(await screen.findByRole('alert')).toHaveTextContent('E-posta ya da parola hatalı');
    expect(screen.getByRole('heading', { level: 1, name: 'Giriş' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Çıkış' })).not.toBeInTheDocument();
  });

  it('yönetim sayfası: girişsiz biri giriş sayfasına, kullanıcı "Yetki yok" sayfasına gider', async () => {
    stubAuth();
    const guest = renderApp('/yonetim');
    expect(await screen.findByRole('heading', { level: 1, name: 'Giriş' })).toBeInTheDocument();
    guest.unmount();

    stubAuth({ signedIn: MEMBER_USER });
    renderApp('/yonetim');
    expect(await screen.findByRole('heading', { level: 1, name: 'Yetki yok' })).toBeInTheDocument();
  });

  it('çıkış oturumu kapatır: Karşılaştır yeniden kilitlenir', async () => {
    const fetchMock = stubAuth({ signedIn: MEMBER_USER });
    renderApp('/karsilastir');
    await screen.findByLabelText('Metin A içeriği');
    await userEvent.click(screen.getByRole('button', { name: 'Çıkış' }));
    expect(await screen.findByText(CALL)).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(
        ([url, init]) => url.endsWith('/auth/logout') && init?.method === 'POST',
      ),
    ).toBe(true);
  });

  it('oturum ucu beklenmedik bir gövde dönerse girişsiz sayılır (kapalı kalır)', async () => {
    // Kullanıcı biçiminde olmayan gövde (`role` yok); öteki uçlar normal sağlık yanıtı verir.
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        Promise.resolve(envelope(url.endsWith('/auth/me') ? { status: 'ok' } : HEALTH)),
      ),
    );
    renderApp('/karsilastir');
    expect(await screen.findByText(CALL)).toBeInTheDocument();
  });
});
