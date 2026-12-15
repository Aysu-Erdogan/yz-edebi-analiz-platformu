import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '../lib/query-client';
import { envelope } from '../test/analytics-fixture';
import { failedItem, result, succeededItem, threeItems } from '../test/compare-fixture';
import { Compare } from './Compare';

// Chart.js canvas'a çizer, jsdom'da çizemez: etiketli bir kutuyla değiştirilir (grafik özeti gerçek bileşendeki gibi).
vi.mock('../features/analytics/ChartCanvas', () => ({
  ChartCanvas: ({ label }: { label: string }) => <div role="img" aria-label={label} />,
}));

// Radar en az 3 kriter ister; ortak fixture'daki rubrik 2 kriterli olduğu için üçüncü kriter burada eklenir.
const withThirdCriterion = (items: ReturnType<typeof succeededItem>[]) => {
  const base = result(items);
  return {
    ...base,
    rubric: {
      ...base.rubric,
      criteria: [...base.rubric.criteria, { key: 'dil', label: 'Dil kullanımı', weight: 0.2 }],
    },
  };
};

function renderPage() {
  const client = createQueryClient();
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Compare />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const post = (fetchMock: ReturnType<typeof vi.fn>) =>
  fetchMock.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === 'POST');

const bodyOf = (call: unknown[]) => JSON.parse((call[1] as RequestInit).body as string);

const errorEnvelope = (status: number, code: string, message: string) =>
  new Response(JSON.stringify({ success: false, error: { code, message } }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

async function fill(letter: string, body: string, label = '') {
  if (label)
    await userEvent.selectOptions(
      screen.getByLabelText(`Model etiketi (isteğe bağlı)`, { selector: `#etiket-${letter}` }),
      label,
    );
  await userEvent.type(screen.getByLabelText(`Metin ${letter} içeriği`), body);
}

describe('Karşılaştır sayfası', () => {
  it('başlık, tür ve tema seçicileri ve üç metin alanı vardır; sayfa açılınca istek atılmaz', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    renderPage();
    expect(screen.getByRole('heading', { level: 1, name: 'Karşılaştır' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Tür' })).toHaveValue('siir');
    expect(screen.getByRole('combobox', { name: 'Tema' })).toHaveValue('Aşk');
    for (const l of ['A', 'B', 'C']) {
      expect(screen.getByLabelText(`Metin ${l} içeriği`)).toBeInTheDocument();
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('karakter sayacı yazdıkça güncellenir ve alan 20000 karakterle sınırlıdır', async () => {
    vi.stubGlobal('fetch', vi.fn());
    renderPage();
    const box = screen.getByLabelText('Metin A içeriği');
    expect(box).toHaveAttribute('maxlength', '20000');
    expect(screen.getAllByText('0 / 20.000 karakter')).toHaveLength(3);
    await userEvent.type(box, 'Yaprak');
    expect(screen.getByText('6 / 20.000 karakter')).toBeInTheDocument();
  });

  it('iki metinden azıyla gönderilmez: uyarı çıkar, istek atılmaz', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    renderPage();
    await fill('A', 'Tek metin');
    await userEvent.click(screen.getByRole('button', { name: 'Karşılaştır' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('En az iki metin girin');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('boşluktan ibaret metin sayılmaz', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    renderPage();
    await fill('A', 'Gerçek metin');
    await userEvent.type(screen.getByLabelText('Metin B içeriği'), '    ');
    await userEvent.click(screen.getByRole('button', { name: 'Karşılaştır' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('model etiketi serbest metin değil, yalnızca üç modelden seçilir (isteğe bağlı: varsayılan "Belirtilmedi")', () => {
    vi.stubGlobal('fetch', vi.fn());
    renderPage();
    for (const letter of ['A', 'B', 'C']) {
      const select = screen.getByLabelText('Model etiketi (isteğe bağlı)', {
        selector: `#etiket-${letter}`,
      });
      expect(select.tagName).toBe('SELECT');
      expect(select).toHaveValue('');
      expect(
        within(select)
          .getAllByRole('option')
          .map((o) => o.textContent),
      ).toEqual(['Belirtilmedi', 'Claude', 'ChatGPT', 'Gemini']);
    }
  });

  it('seçimleri ve dolu metinleri doğru gövdeyle POST eder (boş yuva atlanır, harf korunur)', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(envelope(threeItems)));
    vi.stubGlobal('fetch', fetchMock);
    renderPage();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Tür' }), 'deneme');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Tema' }), 'Doğa');
    await fill('A', 'Birinci', 'ChatGPT');
    await fill('C', 'Üçüncü');
    await userEvent.click(screen.getByRole('button', { name: 'Karşılaştır' }));

    await screen.findByRole('heading', { name: 'Sonuç' });
    expect(post(fetchMock)).toHaveLength(1);
    const [url] = post(fetchMock)[0]!;
    expect(url).toBe('/api/v1/comparisons');
    expect(bodyOf(post(fetchMock)[0]!)).toEqual({
      genre: 'deneme',
      theme: 'Doğa',
      items: [
        { label: 'ChatGPT', body: 'Birinci' },
        { label: 'Metin C', body: 'Üçüncü' },
      ],
    });
  });

  it('"Beklemeyi bırak" isteği keser: hata değil bilgi notu görünür, metinler korunur, ücret uyarısı yazılır', async () => {
    const fetchMock = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError')),
          );
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    renderPage();
    await fill('A', 'Birinci');
    await fill('B', 'İkinci');
    await userEvent.click(screen.getByRole('button', { name: 'Karşılaştır' }));
    expect(await screen.findByText(/sunucu puanlamayı sürdürmüş olabilir ve ücret/)).toBeVisible();
    await userEvent.click(await screen.findByRole('button', { name: 'Beklemeyi bırak' }));

    expect(await screen.findByText('Bekleme bırakıldı')).toBeInTheDocument();
    expect(screen.queryByText(/Karşılaştırma yapılamadı/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Beklemeyi bırak' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Metin A içeriği')).toHaveValue('Birinci');
    expect(screen.getByRole('button', { name: 'Karşılaştır' })).toBeInTheDocument();
    expect(post(fetchMock as unknown as ReturnType<typeof vi.fn>)).toHaveLength(1);
  });

  it('puanlanırken düğme "kapalı" bildirilir ama odak onda kalır; durum bildirilir; çift tıklama ikinci istek atmaz', async () => {
    let finish: (r: Response) => void = () => {};
    const fetchMock = vi.fn(() => new Promise<Response>((resolve) => (finish = resolve)));
    vi.stubGlobal('fetch', fetchMock);
    renderPage();
    await fill('A', 'bir');
    await fill('B', 'iki');
    const button = screen.getByRole('button', { name: 'Karşılaştır' });
    await userEvent.dblClick(button);

    expect(await screen.findByRole('status')).toHaveTextContent('Hakem metinleri puanlıyor');
    // aria-disabled (disabled değil): odak düğmede kalır, klavye kullanıcısı yerini kaybetmez.
    const busy = screen.getByRole('button', { name: 'Puanlanıyor…' });
    expect(busy).toHaveAttribute('aria-disabled', 'true');
    expect(busy).toHaveFocus();
    expect(post(fetchMock)).toHaveLength(1);

    finish(envelope(threeItems));
    await screen.findByRole('heading', { name: 'Sonuç' });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Karşılaştır' })).toHaveAttribute(
      'aria-disabled',
      'false',
    );
  });

  it('form hatası alanlara bağlanır: boş alanlar geçersiz işaretlenir, hepsi hata metnini açıklama olarak alır; düzelince kalkar', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(envelope(threeItems))),
    );
    renderPage();
    await fill('A', 'tek metin');
    await userEvent.click(screen.getByRole('button', { name: 'Karşılaştır' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveAttribute('id', 'form-hata');

    const box = (l: string) => screen.getByLabelText(`Metin ${l} içeriği`);
    expect(box('A')).not.toHaveAttribute('aria-invalid');
    expect(box('B')).toHaveAttribute('aria-invalid', 'true');
    expect(box('C')).toHaveAttribute('aria-invalid', 'true');
    for (const l of ['A', 'B', 'C']) {
      // Sayaç da açıklama olarak kalır: iki kimlik birlikte.
      expect(box(l).getAttribute('aria-describedby')).toBe(`sayac-${l} form-hata`);
    }

    await fill('B', 'ikinci');
    await userEvent.click(screen.getByRole('button', { name: 'Karşılaştır' }));
    await screen.findByRole('heading', { name: 'Sonuç' });
    for (const l of ['A', 'B', 'C']) {
      expect(box(l)).not.toHaveAttribute('aria-invalid');
      expect(box(l).getAttribute('aria-describedby')).toBe(`sayac-${l}`);
    }
  });

  it('sonuç belirince odak "Sonuç" başlığına taşınır (ekran okuyucuya haber verilir)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(envelope(threeItems))),
    );
    renderPage();
    await fill('A', 'bir');
    await fill('B', 'iki');
    await userEvent.click(screen.getByRole('button', { name: 'Karşılaştır' }));
    expect(await screen.findByRole('heading', { name: 'Sonuç' })).toHaveFocus();
  });

  it('sonuç: toplam puanlar, en yüksek toplam, kriter tablosu, ağırlıklar ve maliyet görünür', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(envelope(threeItems))),
    );
    renderPage();
    await fill('A', 'bir');
    await fill('B', 'iki');
    await userEvent.click(screen.getByRole('button', { name: 'Karşılaştır' }));

    const section = await screen.findByRole('region', { name: 'Sonuç' });
    expect(section).toHaveTextContent('hakem deepseek/deepseek-flash');
    expect(section).toHaveTextContent('maliyet ≈ $0,0036');
    expect(section).toHaveTextContent('Taslak rubrik (0.1-taslak)');

    // Toplam kartları: yalnızca Claude (85,5) "En yüksek".
    const cards = within(section.querySelector('ul')!).getAllByRole('listitem');
    expect(cards.map((c) => c.textContent)).toEqual([
      expect.stringContaining('70,0'),
      expect.stringContaining('85,5'),
      expect.stringContaining('60,0'),
    ]);
    expect(within(section).getAllByText('★ En yüksek toplam puan')).toHaveLength(1);
    expect(cards[1]).toHaveTextContent('★ En yüksek toplam puan');

    const table = within(section).getByRole('table', { name: /kriter bazında ham puanları/ });
    expect(within(table).getByRole('rowheader', { name: /İmge gücü.*%60/ })).toBeInTheDocument();
    expect(
      within(table).getByRole('rowheader', { name: /Ritim ve ahenk.*%40/ }),
    ).toBeInTheDocument();
    const imge = within(table).getByRole('row', { name: /İmge gücü/ });
    // İmge: ChatGPT 3, Claude 5 (en yüksek), Gemini 3
    expect(
      within(imge)
        .getAllByRole('cell')
        .map((c) => c.textContent),
    ).toEqual(['3 / 5', '5 / 5 (en yüksek)', '3 / 5']);
    const ritim = within(table).getByRole('row', { name: /Ritim ve ahenk/ });
    expect(within(ritim).getAllByRole('cell')[0]).toHaveTextContent('5 / 5 (en yüksek)');
  });

  it('kriter profili: puanlanan metinler radar grafiğinde, işaretli göstergeyle ve metin özetiyle görünür', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          envelope(
            withThirdCriterion([
              succeededItem(11, 'ChatGPT', 70, { imge: 3, ritim: 5, dil: 4 }),
              succeededItem(12, 'Claude', 85.5, { imge: 5, ritim: 4, dil: 4 }),
              succeededItem(13, 'Gemini', 60, { imge: 3, ritim: 2, dil: 3 }),
            ]),
          ),
        ),
      ),
    );
    renderPage();
    await fill('A', 'bir');
    await fill('B', 'iki');
    await userEvent.click(screen.getByRole('button', { name: 'Karşılaştır' }));

    const section = await screen.findByRole('region', { name: 'Sonuç' });
    expect(within(section).getByRole('heading', { name: 'Kriter profili' })).toBeInTheDocument();
    expect(
      within(section).getByRole('img', { name: /Radar grafik.*kriter tablosunda/ }),
    ).toBeInTheDocument();
    const legend = within(section).getByRole('list', { name: 'Modeller' });
    expect(
      within(legend)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([
      expect.stringContaining('ChatGPT'),
      expect.stringContaining('Claude'),
      expect.stringContaining('Gemini'),
    ]);
  });

  it('rubrik 3 kriterden azsa radar çizilmez (iki eksende çokgen çizgiye çöker)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(envelope(threeItems))),
    );
    renderPage();
    await fill('A', 'bir');
    await fill('B', 'iki');
    await userEvent.click(screen.getByRole('button', { name: 'Karşılaştır' }));

    const section = await screen.findByRole('region', { name: 'Sonuç' });
    expect(
      within(section).queryByRole('heading', { name: 'Kriter profili' }),
    ).not.toBeInTheDocument();
  });

  it('hiçbir metin puanlanamadıysa boş bir grafik kartı gösterilmez', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(envelope(result([failedItem(1, 'ChatGPT'), failedItem(2, 'Claude')]))),
      ),
    );
    renderPage();
    await fill('A', 'bir');
    await fill('B', 'iki');
    await userEvent.click(screen.getByRole('button', { name: 'Karşılaştır' }));

    const section = await screen.findByRole('region', { name: 'Sonuç' });
    expect(
      within(section).queryByRole('heading', { name: 'Kriter profili' }),
    ).not.toBeInTheDocument();
    expect(within(section).queryByRole('img')).not.toBeInTheDocument();
  });

  it('maliyet bilinmiyorsa (fiyatsız model) maliyet satırı hiç görünmez, 0 yazılmaz', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(envelope({ ...threeItems, totalCostUsd: null }))),
    );
    renderPage();
    await fill('A', 'bir');
    await fill('B', 'iki');
    await userEvent.click(screen.getByRole('button', { name: 'Karşılaştır' }));
    const section = await screen.findByRole('region', { name: 'Sonuç' });
    expect(section).not.toHaveTextContent('maliyet');
    expect(section).not.toHaveTextContent('$');
  });

  it('hakemin gerekçeleri her metin için açılır bölümde yazılıdır', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(envelope(threeItems))),
    );
    renderPage();
    await fill('A', 'bir');
    await fill('B', 'iki');
    await userEvent.click(screen.getByRole('button', { name: 'Karşılaştır' }));
    await screen.findByRole('heading', { name: 'Sonuç' });
    expect(screen.getByText('Claude imge gerekçesi')).toBeInTheDocument();
    expect(screen.getByText('Claude ritim gerekçesi')).toBeInTheDocument();
  });

  it('biri puanlanamazsa o metin işaretlenir, diğerlerinin sonucu görünür', async () => {
    const mixed = result([
      succeededItem(1, 'ChatGPT', 70, { imge: 3, ritim: 5 }),
      failedItem(2, 'Claude'),
    ]);
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(envelope(mixed))),
    );
    renderPage();
    await fill('A', 'bir');
    await fill('B', 'iki');
    await userEvent.click(screen.getByRole('button', { name: 'Karşılaştır' }));

    const section = await screen.findByRole('region', { name: 'Sonuç' });
    expect(within(section).getByText('✖ Puanlanamadı', { exact: false })).toBeInTheDocument();
    expect(section).toHaveTextContent('hakem geçersiz cevap verdi');
    expect(section).toHaveTextContent('70,0');
    const table = within(section).getByRole('table', { name: /kriter bazında/ });
    const imge = within(table).getByRole('row', { name: /İmge gücü/ });
    // Başarısız metin 0 sayılmaz, "puan yok" görünür; tek puan olan metin "en yüksek" sayılmaz çünkü karşılaştırılacak biri yok.
    expect(within(imge).getByText('puan yok')).toHaveClass('sr-only');
  });

  it('sunucu hatasında mesajı gösterir ve yazılan metinleri korur', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(errorEnvelope(503, 'SERVICE_UNAVAILABLE', 'Hakem model kullanılamıyor')),
      ),
    );
    renderPage();
    await fill('A', 'Korunacak metin');
    await fill('B', 'iki');
    await userEvent.click(screen.getByRole('button', { name: 'Karşılaştır' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Karşılaştırma yapılamadı');
    expect(alert).toHaveTextContent('Hakem model kullanılamıyor');
    expect(screen.getByLabelText('Metin A içeriği')).toHaveValue('Korunacak metin');
    expect(screen.queryByRole('heading', { name: 'Sonuç' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Karşılaştır' })).toBeEnabled();
  });

  it('kredi yetmezse (402) sunucunun mesajı gösterilir, metinler korunur ve yeniden denenmez', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(
        errorEnvelope(
          402,
          'INSUFFICIENT_CREDIT',
          'Krediniz yetersiz: kalan $0.0000, bu çağrı için en az $0.0123 gerekir. Yöneticiden kredi isteyin.',
        ),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    renderPage();
    await fill('A', 'Korunacak metin');
    await fill('B', 'iki');
    await userEvent.click(screen.getByRole('button', { name: 'Karşılaştır' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Krediniz yetersiz');
    expect(alert).toHaveTextContent('Yöneticiden kredi isteyin');
    expect(screen.getByLabelText('Metin A içeriği')).toHaveValue('Korunacak metin');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  });

  it('ağ hatasında yeniden denemez (ücretli çağrı): tek istek atılır', async () => {
    const fetchMock = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')));
    vi.stubGlobal('fetch', fetchMock);
    renderPage();
    await fill('A', 'bir');
    await fill('B', 'iki');
    await userEvent.click(screen.getByRole('button', { name: 'Karşılaştır' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Sunucuya ulaşılamıyor');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  });

  it('hata sonrası düzeltilen uyarı yeni gönderimde kalkar', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(envelope(threeItems)));
    vi.stubGlobal('fetch', fetchMock);
    renderPage();
    await fill('A', 'bir');
    await userEvent.click(screen.getByRole('button', { name: 'Karşılaştır' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('En az iki metin');
    await fill('B', 'iki');
    await userEvent.click(screen.getByRole('button', { name: 'Karşılaştır' }));
    await screen.findByRole('heading', { name: 'Sonuç' });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

// "Yazdır": metni sitenin içinden seçili modele yazdırır (sunucu kaydetmez); sonra mevcut Karşılaştır puanlar.
describe('Karşılaştır sayfası: yazdır', () => {
  const previewData = (text: string, costUsd: number | null = 0.0007) => ({
    provider: 'anthropic',
    model: 'Claude Sonnet 5.5',
    text,
    inputTokens: 100,
    outputTokens: 50,
    costUsd,
  });
  const card = (letter: string) =>
    screen.getByRole('heading', { name: `Metin ${letter}` }).closest('.card') as HTMLElement;
  const textOf = (letter: string) => screen.getByLabelText(`Metin ${letter} içeriği`);
  const pick = (letter: string, label: string) =>
    userEvent.selectOptions(within(card(letter)).getByRole('combobox'), label);

  it('Bu modele yazdır: istek tür, tema ve sağlayıcıyla gider, metin alana dolar, maliyet yazılır', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(envelope(previewData('Yaprak düşer.'))));
    vi.stubGlobal('fetch', fetchMock);
    renderPage();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Tür' }), 'hikaye');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Tema' }), 'Doğa');
    await pick('A', 'Claude');
    await userEvent.click(within(card('A')).getByRole('button', { name: 'Bu modele yazdır' }));

    await waitFor(() => expect(textOf('A')).toHaveValue('Yaprak düşer.'));
    expect(post(fetchMock)).toHaveLength(1);
    expect(String(post(fetchMock)[0]![0])).toContain('/generations/preview');
    expect(bodyOf(post(fetchMock)[0]!)).toEqual({
      genre: 'hikaye',
      theme: 'Doğa',
      provider: 'anthropic',
    });
    expect(within(card('A')).getByText(/Claude Sonnet 5\.5 yazdı/)).toHaveTextContent('≈ $0,0007');
  });

  it('model seçili değilse yazdır düğmesi devre dışıdır ve nedeni yazılıdır', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    renderPage();
    const button = within(card('A')).getByRole('button', { name: 'Bu modele yazdır' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(within(card('A')).getByText('Önce model seçin')).toBeInTheDocument();
    await userEvent.click(button);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('dolu alanı ezmeden önce onay sorar; vazgeçilirse metin korunur ve istek yapılmaz', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(envelope(previewData('Yeni metin.'))));
    vi.stubGlobal('fetch', fetchMock);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderPage();
    await fill('A', 'Benim metnim', 'Claude');
    const button = within(card('A')).getByRole('button', { name: 'Bu modele yazdır' });

    await userEvent.click(button);
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(post(fetchMock)).toHaveLength(0);
    expect(textOf('A')).toHaveValue('Benim metnim');

    confirm.mockReturnValue(true);
    await userEvent.click(button);
    await waitFor(() => expect(textOf('A')).toHaveValue('Yeni metin.'));
    expect(post(fetchMock)).toHaveLength(1);
  });

  it('Üç modele de yazdır: etiketler Claude, ChatGPT, Gemini olur, üç istek gider, alanlar dolar', async () => {
    const byProvider: Record<string, string> = {
      anthropic: 'Claude yazdı.',
      openai: 'GPT yazdı.',
      google: 'Gemini yazdı.',
    };
    const fetchMock = vi.fn((_url: string, init: RequestInit) =>
      Promise.resolve(envelope(previewData(byProvider[JSON.parse(init.body as string).provider]!))),
    );
    vi.stubGlobal('fetch', fetchMock);
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: 'Üç modele de yazdır' }));

    await waitFor(() => expect(textOf('C')).toHaveValue('Gemini yazdı.'));
    expect(textOf('A')).toHaveValue('Claude yazdı.');
    expect(textOf('B')).toHaveValue('GPT yazdı.');
    expect(post(fetchMock).map((c) => bodyOf(c).provider)).toEqual(
      expect.arrayContaining(['anthropic', 'openai', 'google']),
    );
    expect(post(fetchMock)).toHaveLength(3);
    expect(within(card('A')).getByRole('combobox')).toHaveValue('Claude');
    expect(within(card('B')).getByRole('combobox')).toHaveValue('ChatGPT');
    expect(within(card('C')).getByRole('combobox')).toHaveValue('Gemini');
  });

  it('üçünden biri hata verirse diğerleri dolar, hata yalnızca o kartta görünür', async () => {
    const fetchMock = vi.fn((_url: string, init: RequestInit) =>
      Promise.resolve(
        JSON.parse(init.body as string).provider === 'openai'
          ? errorEnvelope(503, 'SERVICE_UNAVAILABLE', 'GPT-6.2 Sol şu an metin yazamadı (timeout).')
          : envelope(previewData('Yazıldı.')),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: 'Üç modele de yazdır' }));

    expect(await within(card('B')).findByRole('alert')).toHaveTextContent(
      'GPT-6.2 Sol şu an metin yazamadı',
    );
    await waitFor(() => expect(textOf('C')).toHaveValue('Yazıldı.'));
    expect(textOf('A')).toHaveValue('Yazıldı.');
    expect(textOf('B')).toHaveValue('');
    expect(within(card('A')).queryByRole('alert')).not.toBeInTheDocument();
    expect(within(card('C')).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('kredi yetmezse (402) yazdırma kartında sunucunun mesajı görünür ve alan boş kalır', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(
        errorEnvelope(
          402,
          'INSUFFICIENT_CREDIT',
          'Krediniz yetersiz: kalan $0.0000, bu çağrı için en az $0.2500 gerekir. Yöneticiden kredi isteyin.',
        ),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: 'Üç modele de yazdır' }));

    expect(await within(card('A')).findByRole('alert')).toHaveTextContent('Krediniz yetersiz');
    expect(textOf('A')).toHaveValue('');
  });

  it('yazdırma sürerken Karşılaştır gitmez; "Yazdırmayı bırak" isteği keser ve alan eski metnini korur', async () => {
    const fetchMock = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal!.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError')),
          );
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderPage();
    await fill('A', 'Eski metin', 'Claude');
    await fill('B', 'Başka metin');
    await userEvent.click(within(card('A')).getByRole('button', { name: 'Bu modele yazdır' }));

    const stop = await within(card('A')).findByRole('button', { name: 'Yazdırmayı bırak' });
    // Yazdırma sürerken alan salt okunur: yazılan metin gelen cevapla sessizce ezilmesin.
    expect(textOf('A')).toHaveAttribute('readonly');
    await userEvent.click(screen.getByRole('button', { name: 'Karşılaştır' }));
    expect(post(fetchMock)).toHaveLength(1); // yalnızca yazdırma; puanlama başlamadı

    await userEvent.click(stop);
    expect(await within(card('A')).findByRole('status')).toHaveTextContent('Yazdırma bırakıldı');
    expect(within(card('A')).queryByRole('alert')).not.toBeInTheDocument();
    expect(textOf('A')).toHaveValue('Eski metin');
  });
});
