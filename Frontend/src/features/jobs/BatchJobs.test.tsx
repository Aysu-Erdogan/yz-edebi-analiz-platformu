import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '../../lib/query-client';
import { envelope } from '../../test/analytics-fixture';
import {
  blockedPlan,
  finishedJob,
  jobOptions,
  jobPlan,
  runningJob,
  stoppedJob,
} from '../../test/job-fixture';
import { BatchJobs } from './BatchJobs';

const failure = (status: number, code: string, message: string) =>
  new Response(JSON.stringify({ success: false, error: { code, message } }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

type Replies = Record<string, () => Response>;
const keyOf = (url: string, init?: RequestInit) =>
  `${init?.method ?? 'GET'} ${url.replace(/^\/api\/v1/, '')}`;

/** Anahtar "GET /admin/jobs"; karşılığı olmayan istek 500 alır ve testte görünür. */
function stubApi(replies: Replies) {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    const reply = replies[keyOf(url, init)];
    return Promise.resolve(
      reply ? reply() : failure(500, 'INTERNAL', `Karşılığı yok: ${keyOf(url, init)}`),
    );
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
const calls = (fetchMock: ReturnType<typeof stubApi>, key: string) =>
  fetchMock.mock.calls.filter(([url, init]) => keyOf(url, init) === key);
const bodyOf = (call: ReturnType<typeof calls>[number]) => JSON.parse(String(call[1]?.body));

const base = (): Replies => ({
  'GET /admin/jobs/options': () => envelope(jobOptions),
  'GET /admin/jobs': () => envelope([]),
});

function renderCard() {
  const client = createQueryClient();
  client.setDefaultOptions({ queries: { retry: false } });
  return render(
    <QueryClientProvider client={client}>
      <BatchJobs />
    </QueryClientProvider>,
  );
}

type User = ReturnType<typeof userEvent.setup>;
async function fillForm(user: User, themes = 'Aşk') {
  await user.click(await screen.findByRole('checkbox', { name: 'Şiir' }));
  await user.type(screen.getByLabelText(/Temalar/), themes);
  await user.click(screen.getByRole('checkbox', { name: /Claude Sonnet 5\.5/ }));
  await user.type(screen.getByLabelText(/Harcama sınırı/), '0.5');
}

describe('yönetim paneli: toplu üretim kartı (F4B dilim 4B-2, ADR 0017)', () => {
  it('türler ve modeller görünür; fiyatsız ve API anahtarsız model seçilemez, nedeni yazar', async () => {
    stubApi(base());
    renderCard();

    expect(await screen.findByRole('checkbox', { name: 'Şiir' })).toBeEnabled();
    expect(screen.getByRole('checkbox', { name: 'Hikâye' })).toBeEnabled();
    expect(screen.getByRole('checkbox', { name: /GPT 6\.2 Sol/ })).toBeEnabled();
    const unpriced = screen.getByRole('checkbox', { name: /Gemini 4 Hydrogen/ });
    expect(unpriced).toBeDisabled();
    expect(unpriced).toHaveAccessibleName(/fiyatı yok/);
    const noKey = screen.getByRole('checkbox', { name: /DeepSeek Flash/ });
    expect(noKey).toBeDisabled();
    expect(noKey).toHaveAccessibleName(/API anahtarı yok/);
  });

  it('eksik alanda plan istenmez ve eksiğin ne olduğu söylenir', async () => {
    const fetchMock = stubApi(base());
    renderCard();
    const user = userEvent.setup();
    const plan = await screen.findByRole('button', { name: 'Planı göster' });

    await user.click(plan);
    expect(screen.getByRole('alert')).toHaveTextContent('En az bir tür seçin');
    await user.click(screen.getByRole('checkbox', { name: 'Şiir' }));
    await user.click(plan);
    expect(screen.getByRole('alert')).toHaveTextContent('En az bir tema yazın');
    await user.type(screen.getByLabelText(/Temalar/), 'Aşk');
    await user.click(plan);
    expect(screen.getByRole('alert')).toHaveTextContent('En az bir model seçin');
    await user.click(screen.getByRole('checkbox', { name: /Claude Sonnet 5\.5/ }));
    await user.click(plan);
    expect(screen.getByRole('alert')).toHaveTextContent('Harcama sınırı sıfırdan büyük');

    expect(calls(fetchMock, 'POST /admin/jobs/generate/plan')).toHaveLength(0);
  });

  it('plan isteği türler × temalar, modeller, tekrar ve harcama sınırını yollar; plan sayfada görünür', async () => {
    const fetchMock = stubApi({
      ...base(),
      'POST /admin/jobs/generate/plan': () => envelope(jobPlan),
    });
    renderCard();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('checkbox', { name: 'Hikâye' }));
    await fillForm(user, 'Aşk{Enter}Doğa');
    await user.clear(screen.getByLabelText('Tekrar sayısı'));
    await user.type(screen.getByLabelText('Tekrar sayısı'), '2');
    await user.click(screen.getByRole('button', { name: 'Planı göster' }));

    const region = await screen.findByRole('region', { name: 'Plan' });
    expect(bodyOf(calls(fetchMock, 'POST /admin/jobs/generate/plan')[0]!)).toEqual({
      topics: [
        { genre: 'siir', theme: 'Aşk' },
        { genre: 'siir', theme: 'Doğa' },
        { genre: 'hikaye', theme: 'Aşk' },
        { genre: 'hikaye', theme: 'Doğa' },
      ],
      modelIds: [1],
      replicates: 2,
      maxCostUsd: 0.5,
    });
    expect(region).toHaveTextContent('yaklaşık 17 sn');
    expect(region).toHaveTextContent('$0,0099'); // beklenen
    expect(region).toHaveTextContent('$0,1640'); // en kötü durum
    expect(region).toHaveTextContent('$0,5000'); // harcama sınırı
    const lanes = within(region).getByRole('table', { name: 'Sağlayıcı şeritleri' });
    expect(within(lanes).getByRole('row', { name: /anthropic/ })).toBeInTheDocument();
    expect(within(lanes).getByRole('row', { name: /openai/ })).toBeInTheDocument();
    // Plan çağrı yapmaz: kuyruğa iş eklenmedi.
    expect(calls(fetchMock, 'POST /admin/jobs/generate')).toHaveLength(0);
  });

  it('engelli planda nedeni görünür ve Başlat kapalı kalır', async () => {
    stubApi({ ...base(), 'POST /admin/jobs/generate/plan': () => envelope(blockedPlan) });
    renderCard();
    const user = userEvent.setup();
    await fillForm(user);
    await user.click(screen.getByRole('button', { name: 'Planı göster' }));

    const region = await screen.findByRole('region', { name: 'Plan' });
    expect(within(region).getByRole('alert')).toHaveTextContent('Bitmemiş bir iş var');
    expect(within(region).getByRole('button', { name: 'Başlat' })).toBeDisabled();
  });

  it('Başlat iki adımlıdır: önce onay ister, vazgeçilirse iş eklenmez, onaylanırsa eklenir ve liste yenilenir', async () => {
    let list = [] as unknown[];
    const fetchMock = stubApi({
      ...base(),
      'GET /admin/jobs': () => envelope(list),
      'POST /admin/jobs/generate/plan': () => envelope(jobPlan),
      'POST /admin/jobs/generate': () => {
        list = [runningJob];
        return envelope(runningJob, 201);
      },
    });
    renderCard();
    const user = userEvent.setup();
    await fillForm(user);
    await user.click(screen.getByRole('button', { name: 'Planı göster' }));
    const region = await screen.findByRole('region', { name: 'Plan' });

    await user.click(within(region).getByRole('button', { name: 'Başlat' }));
    expect(within(region).getByRole('status')).toHaveTextContent('ücretli');
    expect(within(region).getByRole('status')).toHaveTextContent('$0,5000');
    expect(calls(fetchMock, 'POST /admin/jobs/generate')).toHaveLength(0);

    await user.click(within(region).getByRole('button', { name: 'Vazgeç' }));
    expect(within(region).queryByRole('button', { name: 'Vazgeç' })).not.toBeInTheDocument();
    expect(calls(fetchMock, 'POST /admin/jobs/generate')).toHaveLength(0);

    await user.click(within(region).getByRole('button', { name: 'Başlat' }));
    await user.click(within(region).getByRole('button', { name: 'Evet, başlat' }));

    expect(await screen.findByText(/İş #2 kuyruğa eklendi/)).toBeInTheDocument();
    expect(bodyOf(calls(fetchMock, 'POST /admin/jobs/generate')[0]!)).toEqual({
      topics: [{ genre: 'siir', theme: 'Aşk' }],
      modelIds: [1],
      replicates: 1,
      maxCostUsd: 0.5,
    });
    // Eklenen iş listede ilerleme çubuğuyla görünür, plan kalkar.
    expect(await screen.findByRole('progressbar', { name: 'İş 2 ilerlemesi' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Plan' })).not.toBeInTheDocument();
  });

  it('sunucu başlatmayı reddederse (409) iletisini gösterir', async () => {
    stubApi({
      ...base(),
      'POST /admin/jobs/generate/plan': () => envelope(jobPlan),
      'POST /admin/jobs/generate': () =>
        failure(409, 'CONFLICT', 'Bitmemiş bir iş var (#2): o bitmeden yenisi başlatılamaz.'),
    });
    renderCard();
    const user = userEvent.setup();
    await fillForm(user);
    await user.click(screen.getByRole('button', { name: 'Planı göster' }));
    const region = await screen.findByRole('region', { name: 'Plan' });
    await user.click(within(region).getByRole('button', { name: 'Başlat' }));
    await user.click(within(region).getByRole('button', { name: 'Evet, başlat' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Bitmemiş bir iş var (#2)');
  });

  it('form değişince eski plan kalkar (yeni plan istenmeden başlatılamaz)', async () => {
    stubApi({ ...base(), 'POST /admin/jobs/generate/plan': () => envelope(jobPlan) });
    renderCard();
    const user = userEvent.setup();
    await fillForm(user);
    await user.click(screen.getByRole('button', { name: 'Planı göster' }));
    expect(await screen.findByRole('region', { name: 'Plan' })).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Temalar/), '{Enter}Doğa');
    expect(screen.queryByRole('region', { name: 'Plan' })).not.toBeInTheDocument();
  });

  it('son işler: ilerleme çubuğu biten ve başarısız öğeleri sayar, durma nedeni görünür', async () => {
    stubApi({
      ...base(),
      'GET /admin/jobs': () => envelope([runningJob, stoppedJob, finishedJob]),
    });
    renderCard();

    const table = await screen.findByRole('table', { name: 'Son işler' });
    const running = within(table).getByRole('row', { name: /#2/ });
    expect(within(running).getByText('Çalışıyor')).toBeInTheDocument();
    expect(within(running).getByText(/4 \/ 8/)).toBeInTheDocument();
    expect(within(running).getByText(/1 başarısız/)).toBeInTheDocument();
    const bar = within(running).getByRole('progressbar', { name: 'İş 2 ilerlemesi' });
    expect(bar).toHaveAttribute('value', '50');
    expect(bar).toHaveAttribute('max', '100');

    const stopped = within(table).getByRole('row', { name: /#3/ });
    expect(within(stopped).getByText('Durdu')).toBeInTheDocument();
    expect(stopped).toHaveTextContent('Harcama sınırı doldu');
    expect(within(table).getByRole('row', { name: /#1/ })).toHaveTextContent('Bitti');
  });

  it('iş yokken boş durum; liste alınamazsa uyarı ve "Tekrar dene"', async () => {
    let fail = true;
    stubApi({
      ...base(),
      'GET /admin/jobs': () => (fail ? failure(500, 'INTERNAL', 'Hata oldu') : envelope([])),
    });
    renderCard();
    const user = userEvent.setup();

    expect(await screen.findByRole('alert')).toHaveTextContent('Son işler alınamadı');
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Tekrar dene' }));
    expect(await screen.findByText('Henüz toplu iş yok.')).toBeInTheDocument();
  });
});
