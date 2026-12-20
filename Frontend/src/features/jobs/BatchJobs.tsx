import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { ScrollRegion } from '../../components/ScrollRegion';
import { ApiError, apiRequest } from '../../lib/api';
import { genreLabel } from '../analytics/data';
import { lastCall, usd } from '../usage/data';
import {
  STATUS_LABEL,
  TYPE_LABEL,
  buildTopics,
  durationText,
  pollInterval,
  progressPercent,
  type Job,
  type JobOptions,
  type JobPlan,
  type Topic,
} from './data';

/** Sunucunun kabul ettiği en çok konu sayısı (tür × tema). */
const MAX_TOPICS = 200;

interface GenerateRequest {
  topics: Topic[];
  modelIds: number[];
  replicates: number;
  maxCostUsd: number;
}

const toggle = <T,>(list: T[], item: T): T[] =>
  list.includes(item) ? list.filter((x) => x !== item) : [...list, item];

/** Sunucu beklenen biçimde yanıt vermezse paneli çökertmek yerine hata olarak gösterilir. */
function invalid(): never {
  throw new ApiError(200, 'INVALID_RESPONSE', 'Sunucudan geçersiz yanıt alındı.');
}
const asList = (data: unknown): Job[] => (Array.isArray(data) ? (data as Job[]) : invalid());
const asOptions = (data: unknown): JobOptions => {
  const v = data as JobOptions | null;
  return typeof v === 'object' && v !== null && Array.isArray(v.genres) && Array.isArray(v.models)
    ? v
    : invalid();
};
const messageOf = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Beklenmeyen bir hata oluştu.';

/**
 * Yönetici paneli: toplu **üretim** işini planlar, iki adımlı onayla başlatır ve ilerlemesini gösterir (ADR 0017).
 * Plan hiçbir çağrı yapmaz; başlatma gerçek, ücretli çağrılar yapar ve harcama sınırı zorunludur. İş sunucuda
 * çalışır: sayfa yenilense de sürer. Puanlama burada yok, komut satırında kalır.
 */
export function BatchJobs() {
  const client = useQueryClient();
  const options = useQuery({
    queryKey: ['jobs', 'options'],
    queryFn: async ({ signal }) => asOptions(await apiRequest('/admin/jobs/options', { signal })),
  });
  const jobs = useQuery({
    queryKey: ['jobs', 'list'],
    queryFn: async ({ signal }) => asList(await apiRequest('/admin/jobs', { signal })),
    refetchInterval: (query) => pollInterval(query.state.data),
  });

  const [genres, setGenres] = useState<string[]>([]);
  const [themes, setThemes] = useState('');
  const [modelIds, setModelIds] = useState<number[]>([]);
  const [replicates, setReplicates] = useState('1');
  const [budget, setBudget] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [plan, setPlan] = useState<JobPlan | null>(null);
  const [asking, setAsking] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const preview = useMutation({
    mutationFn: (json: GenerateRequest) =>
      apiRequest<JobPlan>('/admin/jobs/generate/plan', { method: 'POST', json }),
    onSuccess: setPlan,
  });
  const start = useMutation({
    mutationFn: (json: GenerateRequest) =>
      apiRequest<Job>('/admin/jobs/generate', { method: 'POST', json }),
    onSuccess: (job) => {
      setDone(
        `İş #${job.id} kuyruğa eklendi: ${job.total} öğe. Aşağıdan ilerlemesini izleyebilirsiniz.`,
      );
      setPlan(null);
      setAsking(false);
    },
    // Başarıda yeni iş, 409'da zaten sürmekte olan iş listede görünsün.
    onSettled: () => client.invalidateQueries({ queryKey: ['jobs', 'list'] }),
  });

  /** Seçimler seçenek sırasındadır (tıklama sırası değil): aynı seçim her zaman aynı isteği verir. */
  function buildRequest(opts: JobOptions): { json: GenerateRequest } | { error: string } {
    const picked = opts.genres.filter((g) => genres.includes(g));
    const topics = buildTopics(picked, themes);
    const ids = opts.models.filter((m) => modelIds.includes(m.id)).map((m) => m.id);
    const reps = Number(replicates);
    const max = Number(budget);
    if (picked.length === 0) return { error: 'En az bir tür seçin.' };
    if (topics.length === 0) return { error: 'En az bir tema yazın.' };
    if (topics.length > MAX_TOPICS)
      return {
        error: `En çok ${MAX_TOPICS} konu (tür × tema) verilebilir; şu an ${topics.length}.`,
      };
    if (ids.length === 0) return { error: 'En az bir model seçin.' };
    if (!Number.isInteger(reps) || reps < 1 || reps > 10)
      return { error: 'Tekrar sayısı 1 ile 10 arasında bir tam sayı olmalı.' };
    if (!Number.isFinite(max) || max <= 0)
      return { error: 'Harcama sınırı sıfırdan büyük bir sayı olmalı.' };
    return { json: { topics, modelIds: ids, replicates: reps, maxCostUsd: max } };
  }

  /** Form değişince eski plan geçersizdir: yeni plan istenmeden başlatılamaz. */
  function touch() {
    setPlan(null);
    setAsking(false);
    setDone(null);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (preview.isPending || !options.data) return;
    touch();
    preview.reset();
    start.reset();
    const built = buildRequest(options.data);
    if ('error' in built) return setFormError(built.error);
    setFormError(null);
    preview.mutate(built.json);
  }

  // İki adım: ilk tıklama onay ister, ikincisi başlatır. Yerel confirm kullanılmaz (gömülü tarayıcılar ona
  // kendiliğinden "İptal" der); düğme aynı öğe kalır, odak kaybolmaz.
  function startClick() {
    if (start.isPending || !options.data) return;
    if (!asking) return setAsking(true);
    setAsking(false);
    const built = buildRequest(options.data);
    if ('error' in built) return setFormError(built.error);
    start.mutate(built.json);
  }

  const list = jobs.data ?? [];

  return (
    <section aria-labelledby="toplu-uretim-baslik" className="space-y-4">
      <h2 id="toplu-uretim-baslik" className="text-2xl">
        Toplu üretim
      </h2>

      {options.isPending && <p role="status">Seçenekler yükleniyor…</p>}
      {options.isError && (
        <div role="alert" className="card">
          <p className="text-bad font-bold">✖ Seçenekler alınamadı</p>
          <p>{messageOf(options.error)}</p>
          <button type="button" className="btn mt-3" onClick={() => void options.refetch()}>
            Tekrar dene
          </button>
        </div>
      )}

      {options.data && (
        <form
          onSubmit={submit}
          onChange={touch}
          aria-labelledby="toplu-form-baslik"
          className="card space-y-4"
          noValidate
        >
          <h3 id="toplu-form-baslik" className="text-xl">
            Yeni toplu üretim
          </h3>
          <p className="text-muted text-sm">
            Seçtiğiniz her türde, yazdığınız her tema, seçtiğiniz her modele yazdırılır. Önce plan
            gösterilir ve hiçbir çağrı yapılmaz; başlattığınızda gerçek, ücretli çağrılar yapılır.
            Araştırma verisidir: kullanıcı kredisinden düşmez, güvenlik harcama sınırından gelir.
          </p>

          <fieldset>
            <legend className="mb-1 block text-sm font-semibold">Türler</legend>
            <div className="flex flex-wrap gap-4">
              {options.data.genres.map((g) => (
                <label key={g} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    className="accent-accent h-5 w-5"
                    checked={genres.includes(g)}
                    onChange={() => setGenres(toggle(genres, g))}
                  />
                  {genreLabel(g)}
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <label htmlFor="toplu-temalar" className="mb-1 block text-sm font-semibold">
              Temalar (her satıra bir tema)
            </label>
            <textarea
              id="toplu-temalar"
              rows={4}
              autoComplete="off"
              className="field w-full"
              value={themes}
              onChange={(e) => setThemes(e.target.value)}
            />
          </div>

          <fieldset>
            <legend className="mb-1 block text-sm font-semibold">Modeller</legend>
            <div className="flex flex-col gap-2">
              {options.data.models.map((m) => {
                const reason = !m.priced ? 'fiyatı yok' : !m.available ? 'API anahtarı yok' : null;
                return (
                  <label key={m.id} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="accent-accent h-5 w-5"
                      disabled={reason !== null}
                      checked={modelIds.includes(m.id)}
                      onChange={() => setModelIds(toggle(modelIds, m.id))}
                    />
                    <span>
                      {m.displayName}{' '}
                      <span className="text-muted text-sm">
                        ({m.provider}
                        {reason ? `, ${reason}, seçilemez` : ''})
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="toplu-tekrar" className="mb-1 block text-sm font-semibold">
                Tekrar sayısı
              </label>
              <input
                id="toplu-tekrar"
                type="number"
                min="1"
                max="10"
                step="1"
                autoComplete="off"
                className="field w-full"
                value={replicates}
                onChange={(e) => setReplicates(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="toplu-butce" className="mb-1 block text-sm font-semibold">
                Harcama sınırı (dolar)
              </label>
              <input
                id="toplu-butce"
                type="number"
                min="0"
                step="any"
                autoComplete="off"
                className="field w-full"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
              />
            </div>
          </div>

          {formError && (
            <p role="alert" className="text-bad font-bold">
              ✖ {formError}
            </p>
          )}
          {preview.isError && (
            <p role="alert" className="text-bad font-bold">
              ✖ {messageOf(preview.error)}
            </p>
          )}

          <button type="submit" className="btn btn-primary" aria-disabled={preview.isPending}>
            Planı göster
          </button>
        </form>
      )}

      {done && (
        <p role="status" className="text-good font-bold">
          <span aria-hidden="true">✔ </span>
          {done}
        </p>
      )}

      {plan && (
        <section aria-labelledby="plan-baslik" className="card space-y-4">
          <h3 id="plan-baslik" className="text-xl">
            Plan
          </h3>
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
            <div>
              <dt className="text-muted text-sm">İş sayısı (konu × model × tekrar)</dt>
              <dd className="font-semibold">{plan.total}</dd>
            </div>
            <div>
              <dt className="text-muted text-sm">Tahmini süre</dt>
              <dd className="font-semibold">{durationText(plan.durationMs)}</dd>
            </div>
            <div>
              <dt className="text-muted text-sm">Beklenen maliyet</dt>
              <dd className="font-semibold">
                {plan.expectedUsd === null ? 'bilinmiyor' : usd(plan.expectedUsd)}
              </dd>
            </div>
            <div>
              <dt className="text-muted text-sm">En kötü durum maliyeti</dt>
              <dd className="font-semibold">
                {plan.worstUsd === null ? 'bilinmiyor' : usd(plan.worstUsd)}
              </dd>
            </div>
            <div>
              <dt className="text-muted text-sm">Harcama sınırı</dt>
              <dd className="font-semibold">
                {plan.maxCostUsd === null ? 'verilmemiş' : usd(plan.maxCostUsd)}
              </dd>
            </div>
            <div>
              <dt className="text-muted text-sm">Komut şablonu sürümü</dt>
              <dd className="font-semibold">{plan.templateVersion}</dd>
            </div>
          </dl>
          <p className="text-muted text-sm">
            Sağlayıcı şeritleri aynı anda, her şerit kendi içinde sırayla çalışır. Beklenen maliyet
            geçmiş ortalamalardan, en kötü durum her çıktının üst sınırından hesaplanır; harcama
            sınırı dolunca iş durur.
          </p>

          <ScrollRegion label="Sağlayıcı şeritleri">
            <table className="table-plain">
              <caption className="sr-only">Sağlayıcı şeritleri</caption>
              <thead>
                <tr>
                  <th scope="col">Sağlayıcı</th>
                  <th scope="col">Öğe</th>
                  <th scope="col">Modeller</th>
                  <th scope="col">Tahmini süre</th>
                </tr>
              </thead>
              <tbody>
                {plan.lanes.map((lane) => (
                  <tr key={lane.provider}>
                    <th scope="row">{lane.provider}</th>
                    <td>{lane.items}</td>
                    <td>{lane.models.map((m) => `${m.modelId} (${m.items})`).join(', ')}</td>
                    <td>{durationText(lane.durationMs)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollRegion>

          {plan.blockers.length > 0 && (
            <div role="alert" className="text-bad font-bold">
              <p>✖ Başlatılamaz:</p>
              <ul className="list-disc pl-6">
                {plan.blockers.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            </div>
          )}
          {start.isError && (
            <p role="alert" className="text-bad font-bold">
              ✖ {messageOf(start.error)}
            </p>
          )}
          {asking && (
            <p role="status" className="font-bold">
              Gerçek, ücretli çağrılar yapılacak; en çok {usd(plan.maxCostUsd ?? 0)} harcanır, sınır
              dolunca iş durur. Onaylıyor musunuz?
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className="btn btn-primary"
              disabled={plan.blockers.length > 0}
              aria-disabled={start.isPending}
              onClick={startClick}
            >
              {asking ? 'Evet, başlat' : 'Başlat'}
            </button>
            {asking && (
              <button type="button" className="btn" onClick={() => setAsking(false)}>
                Vazgeç
              </button>
            )}
          </div>
        </section>
      )}

      <h3 className="text-xl">Son işler</h3>
      {jobs.isPending && <p role="status">İşler yükleniyor…</p>}
      {jobs.isError && (
        <div role="alert" className="card">
          <p className="text-bad font-bold">✖ Son işler alınamadı</p>
          <p>{messageOf(jobs.error)}</p>
          <button type="button" className="btn mt-3" onClick={() => void jobs.refetch()}>
            Tekrar dene
          </button>
        </div>
      )}
      {jobs.isSuccess && list.length === 0 && <p className="text-muted">Henüz toplu iş yok.</p>}
      {list.length > 0 && (
        <ScrollRegion label="Son işler">
          <table className="table-plain">
            <caption className="sr-only">Son işler</caption>
            <thead>
              <tr>
                <th scope="col">İş</th>
                <th scope="col">Tür</th>
                <th scope="col">Durum</th>
                <th scope="col">İlerleme</th>
                <th scope="col">Eklendi</th>
              </tr>
            </thead>
            <tbody>
              {list.map((job) => (
                <tr key={job.id}>
                  <th scope="row">#{job.id}</th>
                  <td>{TYPE_LABEL[job.type] ?? job.type}</td>
                  <td>
                    {STATUS_LABEL[job.status]}
                    {job.error && <span className="text-muted block text-sm">{job.error}</span>}
                  </td>
                  <td>
                    <progress
                      className="accent-accent block h-3 w-full min-w-32"
                      max={100}
                      value={progressPercent(job)}
                      aria-label={`İş ${job.id} ilerlemesi`}
                    />
                    <span className="block text-sm">
                      {job.done + job.failed} / {job.total}
                      {job.failed > 0 ? `, ${job.failed} başarısız` : ''}
                    </span>
                  </td>
                  <td>{lastCall(job.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollRegion>
      )}
    </section>
  );
}
