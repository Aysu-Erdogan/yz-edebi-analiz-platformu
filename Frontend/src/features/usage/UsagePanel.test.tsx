import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import App from '../../App';
import { createQueryClient } from '../../lib/query-client';
import { envelope } from '../../test/analytics-fixture';
import { ADMIN_USER, stubAuth } from '../../test/auth-fixture';
import { emptyUsage, usageSummary } from '../../test/usage-fixture';
import type { UsageUserRow } from './data';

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

// Yönetim sayfası rubrik listesini de okur (F4B dilim 4A); bu testlerin konusu değil, boş liste yeter.
const usageReply = (reply: () => Response) => (url: string) =>
  url.endsWith('/admin/usage')
    ? reply()
    : /\/rubrics(\/trash)?$/.test(url)
      ? envelope([])
      : undefined;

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

    // Tür anahtarı ("siir") değil okunur ad görünür.
    const byGenre = screen.getByRole('table', { name: /Türe göre/ });
    expect(byGenre).toHaveTextContent('Şiir');
    expect(byGenre).not.toHaveTextContent('siir');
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

const CREDIT_URL = /\/admin\/users\/(\d+)\/credit$/;

/** Kredi ucunu da yanıtlayan sahte sunucu; gönderilen istekler `posts` içinde görülür. */
function stubCredit(reply: (body: unknown) => Response = () => envelope({ balanceUsd: 5 })) {
  const posts: { url: string; body: unknown }[] = [];
  const fetchMock = stubAuth({
    signedIn: ADMIN_USER,
    rest: (url, init) => {
      if (url.endsWith('/admin/usage')) return envelope(usageSummary);
      if (/\/rubrics(\/trash)?$/.test(url)) return envelope([]);
      if (init?.method === 'POST' && CREDIT_URL.test(url)) {
        const body = JSON.parse(String(init.body)) as unknown;
        posts.push({ url, body });
        return reply(body);
      }
      return undefined;
    },
  });
  return { fetchMock, posts };
}

async function fillCredit(
  user: ReturnType<typeof userEvent.setup>,
  { account = 'sessiz@example.com', amount = '5', reason = 'Deneme kredisi' } = {},
) {
  const select = await screen.findByLabelText('Kredi verilecek hesap');
  if (account) {
    await user.selectOptions(
      select,
      within(select).getByRole('option', { name: new RegExp(account.replace('.', '\\.')) }),
    );
  }
  if (amount) await user.type(screen.getByLabelText('Tutar (dolar)'), amount);
  if (reason) await user.type(screen.getByLabelText('Neden'), reason);
}

const serverError = (code: string, message: string, status: number) =>
  new Response(JSON.stringify({ success: false, error: { code, message } }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

describe('yönetim paneli: kredi (F4B dilim 2B)', () => {
  it('kullanıcı tablosunda her hesabın kalan kredisi dört ondalıkla görünür', async () => {
    stubCredit();
    renderAdmin();
    const users = await screen.findByRole('table', { name: /Kullanıcı başına/ });
    expect(within(users).getByRole('columnheader', { name: 'Kalan kredi' })).toBeInTheDocument();
    expect(
      within(within(users).getByRole('row', { name: /kullanici@example\.com/ })).getByText(
        '$0,9877',
      ),
    ).toBeInTheDocument();
    expect(
      within(within(users).getByRole('row', { name: /sessiz@example\.com/ })).getByText('$5,0000'),
    ).toBeInTheDocument();
  });

  it('seçilen hesaba kredi verir: adres ve gövde doğru, yeni bakiye bildirilir, özet yeniden okunur, form temizlenir', async () => {
    const { fetchMock, posts } = stubCredit();
    renderAdmin();
    const user = userEvent.setup();
    await fillCredit(user);
    await user.click(screen.getByRole('button', { name: 'Kredi ver' }));

    expect(await screen.findByText('Kredi verildi. Yeni bakiye: $5,0000')).toBeInTheDocument();
    expect(posts).toEqual([
      {
        url: expect.stringMatching(/\/admin\/users\/3\/credit$/),
        body: { amountUsd: 5, reason: 'Deneme kredisi' },
      },
    ]);
    expect(screen.getByLabelText('Tutar (dolar)')).toHaveValue(null);
    expect(screen.getByLabelText('Neden')).toHaveValue('');
    await waitFor(() =>
      expect(fetchMock.mock.calls.filter(([url]) => url.endsWith('/admin/usage'))).toHaveLength(2),
    );
  });

  it('"Geri al" aynı tutarı negatif gönderir', async () => {
    const { posts } = stubCredit(() => envelope({ balanceUsd: 3 }));
    renderAdmin();
    const user = userEvent.setup();
    await fillCredit(user, { amount: '2', reason: 'Düzeltme' });
    await user.click(screen.getByRole('button', { name: 'Geri al' }));

    expect(await screen.findByText('Kredi geri alındı. Yeni bakiye: $3,0000')).toBeInTheDocument();
    expect(posts[0]!.body).toEqual({ amountUsd: -2, reason: 'Düzeltme' });
  });

  it('Enter ile gönderince kredi verilir (geri alma değil)', async () => {
    const { posts } = stubCredit();
    renderAdmin();
    const user = userEvent.setup();
    await fillCredit(user, { reason: '' });
    await user.type(screen.getByLabelText('Neden'), 'Deneme{Enter}');
    await screen.findByText(/Kredi verildi/);
    expect(posts[0]!.body).toEqual({ amountUsd: 5, reason: 'Deneme' });
  });

  it('hesap, tutar ya da neden eksikse istek gitmez ve ne eksik olduğu söylenir', async () => {
    const { posts } = stubCredit();
    renderAdmin();
    const user = userEvent.setup();
    await screen.findByLabelText('Kredi verilecek hesap');

    await user.click(screen.getByRole('button', { name: 'Kredi ver' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Önce bir hesap seçin');

    await fillCredit(user, { amount: '0', reason: '' });
    await user.click(screen.getByRole('button', { name: 'Kredi ver' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Tutar sıfırdan büyük');

    await user.clear(screen.getByLabelText('Tutar (dolar)'));
    await user.type(screen.getByLabelText('Tutar (dolar)'), '1');
    await user.click(screen.getByRole('button', { name: 'Kredi ver' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Bir neden yazın');
    expect(posts).toHaveLength(0);
  });

  it('sunucu reddederse (409) mesaj gösterilir ve girilenler korunur', async () => {
    stubCredit(() =>
      serverError('CONFLICT', 'Geri alınacak tutar bakiyeden büyük: bakiye $0.0000', 409),
    );
    renderAdmin();
    const user = userEvent.setup();
    await fillCredit(user);
    await user.click(screen.getByRole('button', { name: 'Geri al' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Geri alınacak tutar bakiyeden büyük',
    );
    expect(screen.getByLabelText('Tutar (dolar)')).toHaveValue(5);
    expect(screen.getByLabelText('Neden')).toHaveValue('Deneme kredisi');
  });

  it('özette bakiye alanı yoksa (eski sunucu) hata sayılır, yarım özet gösterilmez', async () => {
    const withoutBalance: Partial<UsageUserRow> = { ...usageSummary.users[0]! };
    delete withoutBalance.balanceUsd;
    stubAuth({
      signedIn: ADMIN_USER,
      rest: usageReply(() => envelope({ ...usageSummary, users: [withoutBalance] })),
    });
    renderAdmin();
    expect(await screen.findByRole('alert')).toHaveTextContent('Kullanım özeti alınamadı');
  });
});
