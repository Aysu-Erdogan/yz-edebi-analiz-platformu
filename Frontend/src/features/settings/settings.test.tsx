import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../../App';
import { createQueryClient } from '../../lib/query-client';
import { envelope } from '../../test/analytics-fixture';
import { ADMIN_USER, stubAuth } from '../../test/auth-fixture';
import { emptyUsage } from '../../test/usage-fixture';
import { DEFAULT_COLORS, DEFAULT_TEXTS } from './data';

function renderAt(path: string) {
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

// Herkese açık okuma ucu; `/admin/settings` (yazma) bununla karışmasın.
const SETTINGS_URL = /^(?!.*\/admin\/).*\/settings$/;
const rootStyle = (name: string) => document.documentElement.style.getPropertyValue(name);

afterEach(() => {
  document.documentElement.removeAttribute('style');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const serverError = () =>
  new Response(JSON.stringify({ success: false, error: { code: 'INTERNAL', message: 'Hata' } }), {
    status: 500,
    headers: { 'Content-Type': 'application/json' },
  });

describe('site ayarları: ana sayfa ve renkler (F4B dilim 3)', () => {
  it('ayar yoksa bugünkü varsayılan metinler çalışır ve renk değişkenlerine dokunulmaz', async () => {
    stubAuth({ rest: (url) => (SETTINGS_URL.test(url) ? envelope({ settings: {} }) : undefined) });
    renderAt('/');
    expect(await screen.findByText(DEFAULT_TEXTS.ustYazi)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      `${DEFAULT_TEXTS.baslik} ${DEFAULT_TEXTS.vurguluKisim}`,
    );
    expect(screen.getByText(DEFAULT_TEXTS.aciklama)).toBeInTheDocument();
    expect(rootStyle('--color-accent')).toBe('');
    expect(rootStyle('--color-highlight')).toBe('');
  });

  it('kayıtlı metinler ana sayfada görünür; renkler CSS değişkenlerine yazılır', async () => {
    stubAuth({
      rest: (url) =>
        SETTINGS_URL.test(url)
          ? envelope({
              settings: {
                ustYazi: 'Yeni üst yazı',
                baslik: 'Dört kalem,',
                vurguluKisim: 'bir hakem!',
                aciklama: 'Yeni açıklama.',
                dugmeRengi: '#2b4c7e',
                vurguRengi: '#ffd700',
              },
            })
          : undefined,
    });
    renderAt('/');
    expect(await screen.findByText('Yeni üst yazı')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Dört kalem, bir hakem!');
    expect(screen.getByText('Yeni açıklama.')).toBeInTheDocument();
    expect(screen.queryByText(DEFAULT_TEXTS.aciklama)).not.toBeInTheDocument();
    await waitFor(() => expect(rootStyle('--color-accent')).toBe('#2b4c7e'));
    expect(rootStyle('--color-highlight')).toBe('#ffd700');
  });

  it('metin düz metin olarak basılır: HTML öğe olmaz', async () => {
    stubAuth({
      rest: (url) =>
        SETTINGS_URL.test(url)
          ? envelope({ settings: { aciklama: '<img src=x onerror=alert(1)> <b>kalın</b>' } })
          : undefined,
    });
    const { container } = renderAt('/');
    expect(await screen.findByText(/<img src=x onerror=alert\(1\)> <b>kalın<\/b>/)).toBeVisible();
    expect(container.querySelector('img[src="x"]')).toBeNull();
  });

  it('sunucu hata verirse ya da beklenmedik gövde dönerse varsayılanlar çalışır (site açılışı bloke olmaz)', async () => {
    for (const reply of [
      serverError,
      () => envelope({ status: 'ok' }),
      () => envelope({ settings: { css: 'x' } }),
    ]) {
      stubAuth({ rest: (url) => (SETTINGS_URL.test(url) ? reply() : undefined) });
      const view = renderAt('/');
      expect(await screen.findByText(DEFAULT_TEXTS.ustYazi)).toBeInTheDocument();
      expect(screen.getByText(DEFAULT_TEXTS.aciklama)).toBeInTheDocument();
      expect(rootStyle('--color-accent')).toBe('');
      view.unmount();
    }
  });

  it('geçersiz renk gelirse uygulanmaz (CSS değişkenine kötü değer yazılmaz)', async () => {
    stubAuth({
      rest: (url) =>
        SETTINGS_URL.test(url)
          ? envelope({ settings: { dugmeRengi: 'red; background: url(x)', vurguRengi: '#eded1c' } })
          : undefined,
    });
    renderAt('/');
    await screen.findByText(DEFAULT_TEXTS.ustYazi);
    expect(rootStyle('--color-accent')).toBe('');
  });
});

// Yönetim paneli: formu
const settingsUrl = SETTINGS_URL;
function adminStub(
  options: {
    stored?: Record<string, string>;
    onPut?: (body: unknown) => Response;
    onDelete?: () => Response;
  } = {},
) {
  const calls: { method: string; body: unknown }[] = [];
  const stored = { ...(options.stored ?? {}) };
  const fetchMock = stubAuth({
    signedIn: ADMIN_USER,
    rest: (url, init) => {
      if (url.endsWith('/admin/usage')) return envelope(emptyUsage);
      if (/\/rubrics(\/trash)?$/.test(url)) return envelope([]); // yönetim sayfası rubrik listesini de okur (dilim 4A)
      if (settingsUrl.test(url)) return envelope({ settings: stored });
      if (url.endsWith('/admin/settings')) {
        const body = init?.body ? (JSON.parse(String(init.body)) as unknown) : undefined;
        calls.push({ method: init?.method ?? 'GET', body });
        if (init?.method === 'PUT') {
          if (options.onPut) return options.onPut(body);
          return envelope({
            settings: Object.fromEntries(
              Object.entries(body as object).filter(([, v]) => v !== null),
            ),
          });
        }
        if (init?.method === 'DELETE') return options.onDelete?.() ?? envelope({ settings: {} });
      }
      return undefined;
    },
  });
  return { fetchMock, calls };
}

const panel = () => screen.findByRole('form', { name: 'Site ayarları' });
const setColor = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('yönetim paneli: site ayarları formu', () => {
  it('varsayılan değerlerle açılır; kontrast bilgisi görünür', async () => {
    adminStub();
    renderAt('/yonetim');
    const form = await panel();
    expect(within(form).getByLabelText('Üst yazı')).toHaveValue(DEFAULT_TEXTS.ustYazi);
    expect(within(form).getByLabelText('Başlık')).toHaveValue(DEFAULT_TEXTS.baslik);
    expect(within(form).getByLabelText('Vurgulanan kısım')).toHaveValue(DEFAULT_TEXTS.vurguluKisim);
    expect(within(form).getByLabelText('Açıklama')).toHaveValue(DEFAULT_TEXTS.aciklama);
    expect(within(form).getByLabelText('Düğme rengi')).toHaveValue(DEFAULT_COLORS.dugmeRengi);
    expect(within(form).getByLabelText('Vurgu rengi')).toHaveValue(DEFAULT_COLORS.vurguRengi);
    expect(within(form).getByText(/Beyaz yazıyla kontrast: 4,90:1/)).toBeInTheDocument();
  });

  it('yalnızca değişeni gönderir (varsayılana eşit olanlar null), sonra ana sayfa metinleri güncellenir', async () => {
    const { calls } = adminStub();
    renderAt('/yonetim');
    const user = userEvent.setup();
    const form = await panel();
    const title = within(form).getByLabelText('Başlık');
    await user.clear(title);
    await user.type(title, 'Dört kalem,');
    setColor('Düğme rengi', '#2b4c7e');
    await user.click(within(form).getByRole('button', { name: 'Kaydet' }));

    expect(await screen.findByText('Ayarlar kaydedildi.')).toBeInTheDocument();
    expect(calls).toEqual([
      {
        method: 'PUT',
        body: {
          ustYazi: null,
          baslik: 'Dört kalem,',
          vurguluKisim: null,
          aciklama: null,
          dugmeRengi: '#2b4c7e',
          vurguRengi: null,
          copSuresiAy: null,
        },
      },
    ]);
    await waitFor(() => expect(rootStyle('--color-accent')).toBe('#2b4c7e'));
    // Kaydedilen değer formda kalır.
    expect(within(await panel()).getByLabelText('Başlık')).toHaveValue('Dört kalem,');
  });

  it('çöp kutusu süresi: varsayılan 3 ay; 6 ay seçilince "6" gönderilir ve formda kalır; 3\'e dönünce null gider (ADR 0016)', async () => {
    const { calls } = adminStub();
    renderAt('/yonetim');
    const user = userEvent.setup();
    const form = await panel();
    const select = within(form).getByLabelText('Çöp kutusunda saklama süresi');
    expect(select).toHaveValue('3');
    expect(
      within(select)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['1 ay', '3 ay', '6 ay']);

    await user.selectOptions(select, '6');
    await user.click(within(form).getByRole('button', { name: 'Kaydet' }));
    await screen.findByText('Ayarlar kaydedildi.');
    expect((calls[0]!.body as Record<string, unknown>).copSuresiAy).toBe('6');
    expect(within(await panel()).getByLabelText('Çöp kutusunda saklama süresi')).toHaveValue('6');

    await user.selectOptions(within(form).getByLabelText('Çöp kutusunda saklama süresi'), '3');
    await user.click(within(form).getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => expect(calls).toHaveLength(2));
    expect((calls[1]!.body as Record<string, unknown>).copSuresiAy).toBeNull();
  });

  it('kayıtlı çöp süresi seçili açılır; bozuk bir değer varsayılana düşer', async () => {
    adminStub({ stored: { copSuresiAy: '1' } });
    renderAt('/yonetim');
    expect(within(await panel()).getByLabelText('Çöp kutusunda saklama süresi')).toHaveValue('1');
  });

  it('bozuk çöp süresi (sunucudan 99 gelirse) atılır, form 3 ay gösterir', async () => {
    adminStub({ stored: { copSuresiAy: '99' } });
    renderAt('/yonetim');
    expect(within(await panel()).getByLabelText('Çöp kutusunda saklama süresi')).toHaveValue('3');
  });

  it('düşük kontrastlı düğme rengi uyarılır ve istek gitmez', async () => {
    const { calls } = adminStub();
    renderAt('/yonetim');
    const user = userEvent.setup();
    const form = await panel();
    setColor('Düğme rengi', '#ffcc00');
    expect(within(form).getByText(/yetersiz/)).toBeInTheDocument();
    await user.click(within(form).getByRole('button', { name: 'Kaydet' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Düğme rengi beyaz yazıyla okunmuyor',
    );
    expect(calls).toHaveLength(0);
  });

  it('sunucu reddederse (400) mesaj gösterilir ve girilenler korunur', async () => {
    adminStub({
      onPut: () =>
        new Response(
          JSON.stringify({
            success: false,
            error: { code: 'VALIDATION_ERROR', message: 'Geçersiz istek' },
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } },
        ),
    });
    renderAt('/yonetim');
    const user = userEvent.setup();
    const form = await panel();
    const title = within(form).getByLabelText('Başlık');
    await user.clear(title);
    await user.type(title, 'Korunacak');
    await user.click(within(form).getByRole('button', { name: 'Kaydet' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Geçersiz istek');
    expect(within(form).getByLabelText('Başlık')).toHaveValue('Korunacak');
  });

  it('boş bırakılan metin varsayılana döner (null gönderilir)', async () => {
    const { calls } = adminStub({ stored: { baslik: 'Eski başlık' } });
    renderAt('/yonetim');
    const user = userEvent.setup();
    const form = await panel();
    expect(within(form).getByLabelText('Başlık')).toHaveValue('Eski başlık');
    await user.clear(within(form).getByLabelText('Başlık'));
    await user.click(within(form).getByRole('button', { name: 'Kaydet' }));
    await screen.findByText('Ayarlar kaydedildi.');
    expect((calls[0]!.body as Record<string, unknown>).baslik).toBeNull();
  });

  it('"Varsayılana dön" sayfa içinde onay ister: vazgeçilirse istek gitmez, onaylanırsa hepsini siler', async () => {
    // Tarayıcının yerel confirm penceresi kullanılmaz: gömülü tarayıcılar ona kendiliğinden "İptal" der.
    const confirm = vi.spyOn(window, 'confirm');
    const { calls } = adminStub({ stored: { baslik: 'Eski', dugmeRengi: '#2b4c7e' } });
    renderAt('/yonetim');
    const user = userEvent.setup();
    const form = await panel();
    const reset = () => within(form).getByRole('button', { name: 'Varsayılana dön' });

    await user.click(reset());
    expect(within(form).getByRole('status')).toHaveTextContent('Tüm site ayarları silinecek');
    expect(calls).toHaveLength(0);

    // Vazgeç: onay kapanır, düğme eski adına döner, hiçbir istek gitmez.
    await user.click(within(form).getByRole('button', { name: 'Vazgeç' }));
    expect(within(form).queryByRole('button', { name: 'Vazgeç' })).not.toBeInTheDocument();
    expect(calls).toHaveLength(0);

    await user.click(reset());
    await user.click(within(form).getByRole('button', { name: 'Evet, sıfırla' }));
    expect(confirm).not.toHaveBeenCalled();
    expect(await screen.findByText('Ayarlar varsayılana döndürüldü.')).toBeInTheDocument();
    expect(calls).toEqual([{ method: 'DELETE', body: undefined }]);
    await waitFor(() => expect(rootStyle('--color-accent')).toBe(''));
    expect(within(await panel()).getByLabelText('Başlık')).toHaveValue(DEFAULT_TEXTS.baslik);
  });

  it('ayarlar okunamazsa forma "Tekrar dene" ile uyarı çıkar, yönetim sayfasının geri kalanı çalışır', async () => {
    stubAuth({
      signedIn: ADMIN_USER,
      rest: (url) =>
        url.endsWith('/admin/usage')
          ? envelope(emptyUsage)
          : /\/rubrics(\/trash)?$/.test(url)
            ? envelope([])
            : settingsUrl.test(url)
              ? serverError()
              : undefined,
    });
    renderAt('/yonetim');
    expect(await screen.findByText(/Site ayarları alınamadı/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tekrar dene' })).toBeInTheDocument();
    expect(await screen.findByText('Kullanım özeti')).toBeInTheDocument();
  });
});
