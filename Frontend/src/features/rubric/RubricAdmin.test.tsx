import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../../App';
import { createQueryClient } from '../../lib/query-client';
import { envelope } from '../../test/analytics-fixture';
import { ADMIN_USER, stubAuth } from '../../test/auth-fixture';
import { rubrics as fixtureRubrics } from '../../test/rubric-fixture';
import { emptyUsage } from '../../test/usage-fixture';
import type { Rubric, TrashedRubric } from './data';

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

afterEach(() => {
  vi.unstubAllGlobals();
});

const failure = (status: number, code: string, message: string, details?: unknown) =>
  new Response(JSON.stringify({ success: false, error: { code, message, details } }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const NEW_RUBRIC = {
  genre: 'deneme',
  version: '1.0',
  scale: { min: 1, max: 5 },
  criteria: [
    {
      key: 'dil',
      label: 'Dil',
      description: 'Dilin kullanımı',
      weight: 1,
      levels: [
        { score: 1, descriptor: 'zayıf' },
        { score: 5, descriptor: 'çok iyi' },
      ],
    },
  ],
};

const PURGE_AT = '2027-03-20T10:00:00.000Z';

/** Yönetim sayfasının öteki panelleri (kullanım, site ayarları) sakin yanıtlar; rubrik uçları burada denenir. */
function adminStub(
  options: {
    onImport?: (body: unknown) => Response;
    onActivate?: (id: number) => Response;
    onTrash?: (id: number) => Response;
    onRestore?: (id: number) => Response;
    list?: () => Response;
    trashList?: () => Response;
    /** Bir değerlendirmede kullanılmış (`usedAt` dolu) rubrik kimlikleri. */
    usedIds?: number[];
    /** Açılışta çöp kutusunda olan rubrik kimlikleri. */
    trashedIds?: number[];
  } = {},
) {
  const used = new Set(options.usedIds ?? []);
  let list: Rubric[] = fixtureRubrics
    .filter((r) => !options.trashedIds?.includes(r.id))
    .map((r) => ({ ...r, usedAt: used.has(r.id) ? '2026-12-01T10:00:00.000Z' : null }));
  let trash: TrashedRubric[] = fixtureRubrics
    .filter((r) => options.trashedIds?.includes(r.id))
    .map((r) => ({
      ...r,
      usedAt: null,
      trashedAt: '2026-12-20T10:00:00.000Z',
      purgeAt: PURGE_AT,
    }));
  const calls: { method: string; url: string; body: unknown }[] = [];
  stubAuth({
    signedIn: ADMIN_USER,
    rest: (url, init) => {
      if (url.endsWith('/admin/usage')) return envelope(emptyUsage);
      if (url.endsWith('/settings')) return envelope({ settings: {} });
      const method = init?.method ?? 'GET';
      if (url.endsWith('/admin/rubrics/trash') && method === 'GET')
        return options.trashList ? options.trashList() : envelope(trash);
      const trashCall = /\/admin\/rubrics\/(\d+)$/.exec(url);
      if (trashCall && method === 'DELETE') {
        const id = Number(trashCall[1]);
        calls.push({ method, url, body: undefined });
        if (options.onTrash) return options.onTrash(id);
        const target = list.find((r) => r.id === id)!;
        list = list.filter((r) => r.id !== id);
        const gone: TrashedRubric = {
          ...target,
          trashedAt: '2026-12-20T10:00:00.000Z',
          purgeAt: PURGE_AT,
        };
        trash = [...trash, gone];
        return envelope(gone);
      }
      const restoreCall = /\/admin\/rubrics\/(\d+)\/restore$/.exec(url);
      if (restoreCall && method === 'POST') {
        const id = Number(restoreCall[1]);
        calls.push({ method, url, body: undefined });
        if (options.onRestore) return options.onRestore(id);
        const back = trash.find((r) => r.id === id)!;
        trash = trash.filter((r) => r.id !== id);
        list = [...list, { ...back, usedAt: null }];
        return envelope(back);
      }
      if (url.endsWith('/rubrics') && method === 'GET')
        return options.list ? options.list() : envelope(list);
      if (url.endsWith('/admin/rubrics') && method === 'POST') {
        const body = JSON.parse(String(init?.body)) as Omit<Rubric, 'id' | 'status'>;
        calls.push({ method, url, body });
        if (options.onImport) return options.onImport(body);
        const saved: Rubric = { ...body, id: 10, status: 'draft' };
        list = [...list, saved];
        return envelope(saved);
      }
      const activate = /\/admin\/rubrics\/(\d+)\/activate$/.exec(url);
      if (activate && method === 'POST') {
        const id = Number(activate[1]);
        calls.push({ method, url, body: undefined });
        if (options.onActivate) return options.onActivate(id);
        const target = list.find((r) => r.id === id)!;
        list = list.map((r) =>
          r.genre !== target.genre
            ? r
            : {
                ...r,
                status: r.id === id ? 'active' : r.status === 'active' ? 'archived' : r.status,
              },
        );
        return envelope(list.find((r) => r.id === id));
      }
      return undefined;
    },
  });
  return { calls };
}

const section = () => screen.findByRole('region', { name: 'Rubrik yükleme' });
const paste = (text: string) =>
  fireEvent.change(screen.getByLabelText("Rubrik JSON'u"), { target: { value: text } });

describe('yönetim paneli: rubrik yükleme (F4B dilim 4A)', () => {
  it('rubrikleri tür, sürüm ve durumla listeler; yalnızca etkin olmayanlara Etkinleştir koyar', async () => {
    adminStub();
    renderAdmin();
    const panel = await section();
    expect(await within(panel).findByRole('cell', { name: '0.2' })).toBeInTheDocument();
    const row = within(panel).getByRole('row', { name: /Şiir 0\.1-taslak/ });
    expect(within(row).getByText('Etkin')).toBeInTheDocument();
    expect(within(row).queryByRole('button')).not.toBeInTheDocument();
    expect(
      within(panel).getByRole('button', { name: 'Etkinleştir: Şiir 0.2' }),
    ).toBeInTheDocument();
    expect(
      within(panel).getByRole('button', { name: 'Etkinleştir: Şiir 0.0' }),
    ).toBeInTheDocument();
  });

  it('yapıştırılan rubrik JSON olarak gönderilir; taslak olarak listelenir ve kutu boşalır', async () => {
    const { calls } = adminStub();
    renderAdmin();
    const user = userEvent.setup();
    const panel = await section();
    paste(JSON.stringify(NEW_RUBRIC));
    await user.click(within(panel).getByRole('button', { name: 'Yükle' }));

    expect(await within(panel).findByText(/Rubrik yüklendi: Deneme 1\.0/)).toBeInTheDocument();
    expect(calls).toEqual([
      { method: 'POST', url: expect.stringMatching(/\/admin\/rubrics$/), body: NEW_RUBRIC },
    ]);
    expect(screen.getByLabelText("Rubrik JSON'u")).toHaveValue('');
    const row = await within(panel).findByRole('row', { name: /Deneme 1\.0/ });
    expect(within(row).getByText('Taslak')).toBeInTheDocument();
  });

  it('boş ya da bozuk metinde istek gitmez ve ne yapılacağı söylenir', async () => {
    const { calls } = adminStub();
    renderAdmin();
    const user = userEvent.setup();
    const panel = await section();
    await user.click(within(panel).getByRole('button', { name: 'Yükle' }));
    expect(await within(panel).findByRole('alert')).toHaveTextContent('Önce rubrik JSON');
    paste('{bozuk');
    await user.click(within(panel).getByRole('button', { name: 'Yükle' }));
    expect(await within(panel).findByRole('alert')).toHaveTextContent('geçerli bir JSON değil');
    expect(calls).toHaveLength(0);
    expect(screen.getByLabelText("Rubrik JSON'u")).toHaveValue('{bozuk');
  });

  it('sunucu doğrulama hatalarını alan alan listeler ve girilen metni korur', async () => {
    adminStub({
      onImport: () =>
        failure(400, 'VALIDATION_ERROR', 'Geçersiz istek verisi', [
          { path: 'criteria', message: 'Ağırlıkların toplamı 1 olmalı (şu an 1.4)' },
          { path: 'criteria.0.levels.1.score', message: 'Düzey puanı tekrar ediyor: 5' },
        ]),
    });
    renderAdmin();
    const user = userEvent.setup();
    const panel = await section();
    paste(JSON.stringify(NEW_RUBRIC));
    await user.click(within(panel).getByRole('button', { name: 'Yükle' }));
    const alert = await within(panel).findByRole('alert');
    expect(
      within(alert)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([
      'criteria: Ağırlıkların toplamı 1 olmalı (şu an 1.4)',
      'criteria.0.levels.1.score: Düzey puanı tekrar ediyor: 5',
    ]);
    expect(screen.getByLabelText("Rubrik JSON'u")).not.toHaveValue('');
  });

  it('aynı tür ve sürüm (409) iletisi gösterilir', async () => {
    adminStub({
      onImport: () => failure(409, 'CONFLICT', 'Bu tür ve sürümde rubrik zaten var: deneme 1.0.'),
    });
    renderAdmin();
    const user = userEvent.setup();
    const panel = await section();
    paste(JSON.stringify(NEW_RUBRIC));
    await user.click(within(panel).getByRole('button', { name: 'Yükle' }));
    expect(await within(panel).findByRole('alert')).toHaveTextContent('rubrik zaten var');
  });

  it('Etkinleştir iki adımlıdır: vazgeçilirse istek gitmez, onaylanırsa etkinleşir ve önceki arşivlenir', async () => {
    const { calls } = adminStub();
    renderAdmin();
    const user = userEvent.setup();
    const panel = await section();
    const start = () => within(panel).findByRole('button', { name: 'Etkinleştir: Şiir 0.2' });

    await user.click(await start());
    expect(within(panel).getByRole('status')).toHaveTextContent(
      'Şiir 0.2 etkinleşecek; şu an etkin olan 0.1-taslak arşive gidecek',
    );
    expect(within(panel).getByRole('status')).toHaveTextContent('sonraki puanlamalar');
    expect(calls).toHaveLength(0);

    await user.click(within(panel).getByRole('button', { name: 'Vazgeç' }));
    expect(within(panel).queryByRole('button', { name: 'Vazgeç' })).not.toBeInTheDocument();
    expect(calls).toHaveLength(0);

    await user.click(await start());
    await user.click(within(panel).getByRole('button', { name: 'Evet, etkinleştir: Şiir 0.2' }));
    expect(await within(panel).findByText('Şiir 0.2 etkinleştirildi.')).toBeInTheDocument();
    expect(calls).toEqual([
      {
        method: 'POST',
        url: expect.stringMatching(/\/admin\/rubrics\/2\/activate$/),
        body: undefined,
      },
    ]);
    const old = await within(panel).findByRole('row', { name: /Şiir 0\.1-taslak/ });
    expect(within(old).getByText('Arşiv')).toBeInTheDocument();
    expect(within(old).getByRole('button', { name: 'Etkinleştir: Şiir 0.1-taslak' })).toBeVisible();
  });

  it('liste yerine beklenmedik gövde gelirse yalnızca bu panel hata verir; yönetim sayfası çökmez', async () => {
    adminStub({ list: () => envelope({ status: 'ok' }) });
    renderAdmin();
    const panel = await section();
    expect(await within(panel).findByText(/Rubrikler alınamadı/)).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Tekrar dene' })).toBeInTheDocument();
    expect(await screen.findByText('Kullanım özeti')).toBeInTheDocument();
  });

  it('etkinleştirme reddedilirse (404) mesaj gösterilir', async () => {
    adminStub({ onActivate: () => failure(404, 'NOT_FOUND', 'Rubrik bulunamadı: 2') });
    renderAdmin();
    const user = userEvent.setup();
    const panel = await section();
    await user.click(await within(panel).findByRole('button', { name: 'Etkinleştir: Şiir 0.2' }));
    await user.click(within(panel).getByRole('button', { name: 'Evet, etkinleştir: Şiir 0.2' }));
    expect(await within(panel).findByRole('alert')).toHaveTextContent('Rubrik bulunamadı');
  });

  it('rubrikler okunamazsa "Tekrar dene" çıkar; yükleme formu yine de kullanılabilir', async () => {
    adminStub({ list: () => failure(500, 'INTERNAL', 'Hata') });
    renderAdmin();
    const panel = await section();
    expect(await within(panel).findByText(/Rubrikler alınamadı/)).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Tekrar dene' })).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Yükle' })).toBeInTheDocument();
  });
});

describe('yönetim paneli: rubrik çöp kutusu (ADR 0016)', () => {
  it('Çöpe at yalnızca etkin olmayan ve hiç kullanılmamış rubriğe konur', async () => {
    adminStub({ usedIds: [3] }); // 1 etkin, 2 taslak, 3 arşiv ama kullanılmış
    renderAdmin();
    const panel = await section();
    expect(
      await within(panel).findByRole('button', { name: 'Çöpe at: Şiir 0.2' }),
    ).toBeInTheDocument();
    const active = within(panel).getByRole('row', { name: /Şiir 0\.1-taslak/ });
    expect(within(active).queryByRole('button', { name: /Çöpe at/ })).not.toBeInTheDocument();
    const used = within(panel).getByRole('row', { name: /Şiir 0\.0/ });
    expect(within(used).queryByRole('button', { name: /Çöpe at/ })).not.toBeInTheDocument();
    expect(within(used).getByRole('button', { name: 'Etkinleştir: Şiir 0.0' })).toBeVisible();
  });

  it('Çöpe at iki adımlıdır: vazgeçilirse istek gitmez; onaylanırsa listeden kalkar, çöp kutusunda tarihiyle görünür', async () => {
    const { calls } = adminStub();
    renderAdmin();
    const user = userEvent.setup();
    const panel = await section();

    await user.click(await within(panel).findByRole('button', { name: 'Çöpe at: Şiir 0.2' }));
    expect(within(panel).getByRole('status')).toHaveTextContent('Şiir 0.2 çöp kutusuna taşınacak');
    expect(within(panel).getByRole('status')).toHaveTextContent('geri alabilirsiniz');
    expect(calls).toHaveLength(0);
    await user.click(within(panel).getByRole('button', { name: 'Vazgeç' }));
    expect(within(panel).queryByRole('button', { name: 'Vazgeç' })).not.toBeInTheDocument();
    expect(calls).toHaveLength(0);

    await user.click(within(panel).getByRole('button', { name: 'Çöpe at: Şiir 0.2' }));
    await user.click(within(panel).getByRole('button', { name: 'Evet, çöpe at: Şiir 0.2' }));
    expect(await within(panel).findByText(/Şiir 0\.2 çöp kutusuna taşındı/)).toBeInTheDocument();
    expect(calls).toEqual([
      { method: 'DELETE', url: expect.stringMatching(/\/admin\/rubrics\/2$/), body: undefined },
    ]);

    const table = await within(panel).findByRole('table', { name: 'Çöp kutusundaki rubrikler' });
    const row = within(table).getByRole('row', { name: /Şiir 0\.2/ });
    expect(within(row).getByText('20 Mart 2027')).toBeInTheDocument(); // kalıcı silinme tarihi
    expect(within(row).getByRole('button', { name: 'Geri al: Şiir 0.2' })).toBeVisible();
    // Ana listeden kalktı.
    expect(
      within(panel).queryByRole('button', { name: 'Çöpe at: Şiir 0.2' }),
    ).not.toBeInTheDocument();
  });

  it('çöp kutusu boşken bunu söyler', async () => {
    adminStub();
    renderAdmin();
    const panel = await section();
    expect(await within(panel).findByText('Çöp kutusu boş.')).toBeInTheDocument();
    expect(
      within(panel).queryByRole('table', { name: 'Çöp kutusundaki rubrikler' }),
    ).not.toBeInTheDocument();
  });

  it('Geri al tek tıklamadır: rubrik ana listeye döner, çöp kutusu boşalır', async () => {
    const { calls } = adminStub({ trashedIds: [2] });
    renderAdmin();
    const user = userEvent.setup();
    const panel = await section();

    await user.click(await within(panel).findByRole('button', { name: 'Geri al: Şiir 0.2' }));
    expect(await within(panel).findByText(/Şiir 0\.2 çöp kutusundan geri alındı/)).toBeVisible();
    expect(calls).toEqual([
      {
        method: 'POST',
        url: expect.stringMatching(/\/admin\/rubrics\/2\/restore$/),
        body: undefined,
      },
    ]);
    expect(
      await within(panel).findByRole('button', { name: 'Etkinleştir: Şiir 0.2' }),
    ).toBeInTheDocument();
    expect(await within(panel).findByText('Çöp kutusu boş.')).toBeInTheDocument();
  });

  it('çöpe atma reddedilirse (409) mesaj gösterilir ve rubrik yerinde kalır', async () => {
    adminStub({
      onTrash: () => failure(409, 'CONFLICT', 'Etkin rubrik çöpe atılamaz.'),
    });
    renderAdmin();
    const user = userEvent.setup();
    const panel = await section();
    await user.click(await within(panel).findByRole('button', { name: 'Çöpe at: Şiir 0.2' }));
    await user.click(within(panel).getByRole('button', { name: 'Evet, çöpe at: Şiir 0.2' }));
    expect(await within(panel).findByRole('alert')).toHaveTextContent('Etkin rubrik çöpe atılamaz');
    expect(within(panel).getByRole('button', { name: 'Çöpe at: Şiir 0.2' })).toBeVisible();
  });

  it('çöp kutusundaki satırda tarih eksik ya da bozuksa sayfa çökmez, tarih yerine "belirsiz" yazılır', async () => {
    adminStub({
      trashList: () => envelope([{ ...fixtureRubrics[1], trashedAt: 'bozuk', purgeAt: undefined }]),
    });
    renderAdmin();
    const panel = await section();
    const table = await within(panel).findByRole('table', { name: 'Çöp kutusundaki rubrikler' });
    expect(within(table).getByRole('row', { name: /Şiir 0\.2/ })).toHaveTextContent('belirsiz');
    expect(within(panel).getByRole('button', { name: 'Yükle' })).toBeInTheDocument();
  });

  it('çöp kutusu okunamazsa yalnızca o alan "Tekrar dene" ile uyarır; yükleme ve liste çalışır', async () => {
    adminStub({ trashList: () => failure(500, 'INTERNAL', 'Hata') });
    renderAdmin();
    const panel = await section();
    expect(await within(panel).findByText(/Çöp kutusu alınamadı/)).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Tekrar dene' })).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Yükle' })).toBeInTheDocument();
    expect(await within(panel).findByRole('cell', { name: '0.2' })).toBeInTheDocument();
  });
});
