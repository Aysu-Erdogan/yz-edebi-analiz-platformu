import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { ScrollRegion } from '../../components/ScrollRegion';
import { ApiError, apiRequest } from '../../lib/api';
import { genreLabel } from '../analytics/data';
import { GENRES } from '../compare/data';
import { STATUS_LABEL, rubricsOfGenre, type Rubric, type TrashedRubric } from './data';

const name = (r: Pick<Rubric, 'genre' | 'version'>) => `${genreLabel(r.genre)} ${r.version}`;
const longDate = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'long' });

/** Tarih eksik ya da bozuksa `Invalid time value` ile sayfa çökmesin: "belirsiz" yazılır. */
function dateText(value: string | undefined): string {
  const date = new Date(value ?? '');
  return Number.isNaN(date.getTime()) ? 'belirsiz' : longDate.format(date);
}

/** Sunucu bir dizi yerine başka bir gövde verirse paneli çökertmek yerine hata olarak gösterilir. */
function expectList<T>(data: unknown): T[] {
  if (!Array.isArray(data)) {
    throw new ApiError(200, 'INVALID_RESPONSE', 'Sunucudan geçersiz yanıt alındı.');
  }
  return data as T[];
}

/** Hangi satırın hangi işlem için onay beklediği (etkinleştirme ve çöpe atma iki adımlıdır). */
type Asking = { kind: 'activate' | 'trash'; id: number } | null;

/** Sunucunun alan alan doğrulama hataları (`{ path, message }`); başka bir biçimde gelirse boş. */
function detailLines(error: unknown): string[] {
  if (!(error instanceof ApiError) || !Array.isArray(error.details)) return [];
  return error.details.flatMap((d: unknown) => {
    const { path, message } = (d ?? {}) as { path?: unknown; message?: unknown };
    if (typeof message !== 'string') return [];
    return [typeof path === 'string' && path ? `${path}: ${message}` : message];
  });
}

/**
 * Yönetici paneli: rubrik JSON'unu taslak olarak yükler, etkinleştirir, çöpe atar ve çöpten geri alır. Rubrik veridir
 * (ADR 0003): gerçek rubrik gelince yalnızca yeni bir sürüm yüklenir; düzeltme yok, hata varsa yeni sürüm adıyla
 * yüklenir. Silme satırı silmez, çöp kutusuna taşır (ADR 0016); etkin ve kullanılmış rubrik atılamaz.
 */
export function RubricAdmin() {
  const client = useQueryClient();
  // Ayrı anahtar: herkese açık Rubrik sayfasının (doğrulamasız) önbelleği bu paneli bozmasın. Yükleme sonrası
  // `['rubrics']` öneki ikisini de yeniler.
  const rubrics = useQuery({
    queryKey: ['rubrics', 'admin'],
    queryFn: async ({ signal }) => expectList<Rubric>(await apiRequest('/rubrics', { signal })),
  });
  const trash = useQuery({
    queryKey: ['rubrics', 'trash'],
    queryFn: async ({ signal }) =>
      expectList<TrashedRubric>(await apiRequest('/admin/rubrics/trash', { signal })),
  });
  const [text, setText] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [asking, setAsking] = useState<Asking>(null);

  const refresh = () => client.invalidateQueries({ queryKey: ['rubrics'] });
  const upload = useMutation({
    mutationFn: (json: unknown) => apiRequest<Rubric>('/admin/rubrics', { method: 'POST', json }),
    onSuccess: (saved) => {
      setText('');
      setDone(`Rubrik yüklendi: ${name(saved)} (taslak). Kullanmak için listeden etkinleştirin.`);
      void refresh();
    },
  });
  const activate = useMutation({
    mutationFn: (id: number) =>
      apiRequest<Rubric>(`/admin/rubrics/${id}/activate`, { method: 'POST' }),
    onSuccess: (saved) => {
      setDone(`${name(saved)} etkinleştirildi.`);
      void refresh();
    },
  });
  const throwAway = useMutation({
    mutationFn: (id: number) =>
      apiRequest<TrashedRubric>(`/admin/rubrics/${id}`, { method: 'DELETE' }),
    onSuccess: (saved) => {
      setDone(
        `${name(saved)} çöp kutusuna taşındı. ${dateText(saved.purgeAt)} tarihinde kalıcı silinmiş sayılacak; o zamana kadar geri alabilirsiniz.`,
      );
      void refresh();
    },
  });
  const restore = useMutation({
    mutationFn: (id: number) =>
      apiRequest<Rubric>(`/admin/rubrics/${id}/restore`, { method: 'POST' }),
    onSuccess: (saved) => {
      setDone(`${name(saved)} çöp kutusundan geri alındı.`);
      void refresh();
    },
  });
  const failure = upload.error ?? activate.error ?? throwAway.error ?? restore.error;

  const list = rubrics.data ?? [];
  const target = list.find((r) => r.id === asking?.id);
  const current = target && list.find((r) => r.genre === target.genre && r.status === 'active');
  const trashed = trash.data ?? [];

  const isAsking = (kind: 'activate' | 'trash', id: number) =>
    asking?.kind === kind && asking.id === id;

  /** Yeni bir işlem başlarken öncekinin iletisini ve hatasını temizler. */
  function clear() {
    setDone(null);
    setFormError(null);
    upload.reset();
    activate.reset();
    throwAway.reset();
    restore.reset();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (upload.isPending) return;
    clear();
    setAsking(null);
    if (!text.trim()) return setFormError("Önce rubrik JSON'unu yapıştırın.");
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return setFormError(
        'Yapıştırılan metin geçerli bir JSON değil. Süslü parantezleri, virgülleri ve tırnakları denetleyin.',
      );
    }
    setFormError(null);
    upload.mutate(parsed);
  }

  // İki adım: ilk tıklama onay ister, ikincisi etkinleştirir. Tarayıcının yerel confirm penceresi kullanılmaz:
  // gömülü tarayıcılar ona kendiliğinden "İptal" der. Düğme aynı öğe kalır, odak kaybolmaz.
  function ask(kind: 'activate' | 'trash', id: number) {
    if (activate.isPending || throwAway.isPending) return;
    clear();
    if (asking?.kind !== kind || asking.id !== id) return setAsking({ kind, id });
    setAsking(null);
    if (kind === 'activate') activate.mutate(id);
    else throwAway.mutate(id);
  }

  function restoreClick(id: number) {
    if (restore.isPending) return;
    clear();
    setAsking(null);
    restore.mutate(id);
  }

  return (
    <section aria-labelledby="rubrik-yukleme-baslik" className="space-y-4">
      <h2 id="rubrik-yukleme-baslik" className="text-2xl">
        Rubrik yükleme
      </h2>

      <form
        onSubmit={submit}
        aria-labelledby="rubrik-yukleme-baslik"
        className="card space-y-4"
        noValidate
      >
        <p className="text-muted text-sm">
          Rubrik JSON'unu yapıştırın. Yüklenen rubrik taslak olur; siz etkinleştirene kadar
          puanlamada kullanılmaz. Aynı tür ve sürüm ikinci kez yüklenemez: düzeltme için yeni bir
          sürüm adı verin.
        </p>
        <div>
          <label htmlFor="rubrik-json" className="mb-1 block text-sm font-semibold">
            Rubrik JSON'u
          </label>
          <textarea
            id="rubrik-json"
            rows={10}
            spellCheck={false}
            autoComplete="off"
            className="field w-full font-mono text-sm"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setDone(null);
            }}
          />
        </div>

        {formError && (
          <p role="alert" className="text-bad font-bold">
            ✖ {formError}
          </p>
        )}
        {failure && (
          <div role="alert" className="text-bad font-bold">
            <p>
              ✖ {failure instanceof ApiError ? failure.message : 'Beklenmeyen bir hata oluştu.'}
            </p>
            <ul className="list-disc pl-6">
              {detailLines(failure).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        )}
        {done && !failure && (
          <p role="status" className="text-good font-bold">
            <span aria-hidden="true">✔ </span>
            {done}
          </p>
        )}

        <button type="submit" className="btn btn-primary" aria-disabled={upload.isPending}>
          Yükle
        </button>
      </form>

      <h3 className="text-xl">Kayıtlı rubrikler</h3>
      {rubrics.isPending && <p role="status">Rubrikler yükleniyor…</p>}
      {rubrics.isError && (
        <div role="alert" className="card">
          <p className="text-bad font-bold">✖ Rubrikler alınamadı</p>
          <p>
            {rubrics.error instanceof ApiError
              ? rubrics.error.message
              : 'Beklenmeyen bir hata oluştu.'}
          </p>
          <button type="button" className="btn mt-3" onClick={() => void rubrics.refetch()}>
            Tekrar dene
          </button>
        </div>
      )}
      {rubrics.isSuccess && list.length === 0 && (
        <p className="text-muted">Henüz kayıtlı rubrik yok.</p>
      )}
      {list.length > 0 && (
        <ScrollRegion label="Kayıtlı rubrikler">
          <table className="table-plain">
            <caption className="sr-only">Kayıtlı rubrikler</caption>
            <thead>
              <tr>
                <th scope="col">Tür</th>
                <th scope="col">Sürüm</th>
                <th scope="col">Durum</th>
                <th scope="col">İşlem</th>
              </tr>
            </thead>
            <tbody>
              {GENRES.flatMap((g) => rubricsOfGenre(list, g)).map((r) => (
                <tr key={r.id}>
                  <th scope="row">{genreLabel(r.genre)}</th>
                  <td>{r.version}</td>
                  <td>{STATUS_LABEL[r.status]}</td>
                  <td>
                    <div className="flex flex-wrap gap-2">
                      {r.status !== 'active' && (
                        <button
                          type="button"
                          className="btn"
                          aria-disabled={activate.isPending}
                          aria-label={`${isAsking('activate', r.id) ? 'Evet, etkinleştir' : 'Etkinleştir'}: ${name(r)}`}
                          onClick={() => ask('activate', r.id)}
                        >
                          {isAsking('activate', r.id) ? 'Evet, etkinleştir' : 'Etkinleştir'}
                        </button>
                      )}
                      {r.status !== 'active' && !r.usedAt && (
                        <button
                          type="button"
                          className="btn"
                          aria-disabled={throwAway.isPending}
                          aria-label={`${isAsking('trash', r.id) ? 'Evet, çöpe at' : 'Çöpe at'}: ${name(r)}`}
                          onClick={() => ask('trash', r.id)}
                        >
                          {isAsking('trash', r.id) ? 'Evet, çöpe at' : 'Çöpe at'}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollRegion>
      )}
      {target && asking && (
        <div className="space-y-3">
          <p role="status" className="font-bold">
            {asking.kind === 'activate' ? (
              <>
                {name(target)} etkinleşecek
                {current ? `; şu an etkin olan ${current.version} arşive gidecek` : ''} ve sonraki
                puanlamalar bu rubrikle yapılacak. Onaylıyor musunuz?
              </>
            ) : (
              <>
                {name(target)} çöp kutusuna taşınacak. Sitede ve puanlamada görünmez; Site
                ayarlarında seçilen süre (1, 3 ya da 6 ay) boyunca orada kalır, süre dolmadan geri
                alabilirsiniz. Onaylıyor musunuz?
              </>
            )}
          </p>
          <button type="button" className="btn" onClick={() => setAsking(null)}>
            Vazgeç
          </button>
        </div>
      )}

      <h3 className="text-xl">Çöp kutusu</h3>
      <p className="text-muted text-sm">
        Çöpe atılan rubrikler sitede ve puanlamada görünmez. Kalıcı silinme tarihine kadar geri
        alabilirsiniz; tarih geçince kayıt veritabanından silinmez, yalnızca gizli kalır ve geri
        getirmek için koda müdahale gerekir. Saklama süresi Site ayarlarındandır.
      </p>
      {trash.isPending && <p className="text-muted">Çöp kutusu yükleniyor…</p>}
      {trash.isError && (
        <div role="alert" className="card">
          <p className="text-bad font-bold">✖ Çöp kutusu alınamadı</p>
          <p>
            {trash.error instanceof ApiError ? trash.error.message : 'Beklenmeyen bir hata oluştu.'}
          </p>
          <button type="button" className="btn mt-3" onClick={() => void trash.refetch()}>
            Tekrar dene
          </button>
        </div>
      )}
      {trash.isSuccess && trashed.length === 0 && <p className="text-muted">Çöp kutusu boş.</p>}
      {trashed.length > 0 && (
        <ScrollRegion label="Çöp kutusu">
          <table className="table-plain">
            <caption className="sr-only">Çöp kutusundaki rubrikler</caption>
            <thead>
              <tr>
                <th scope="col">Tür</th>
                <th scope="col">Sürüm</th>
                <th scope="col">Kalıcı silinme</th>
                <th scope="col">İşlem</th>
              </tr>
            </thead>
            <tbody>
              {trashed.map((r) => (
                <tr key={r.id}>
                  <th scope="row">{genreLabel(r.genre)}</th>
                  <td>{r.version}</td>
                  <td>{dateText(r.purgeAt)}</td>
                  <td>
                    <button
                      type="button"
                      className="btn"
                      aria-disabled={restore.isPending}
                      aria-label={`Geri al: ${name(r)}`}
                      onClick={() => restoreClick(r.id)}
                    >
                      Geri al
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollRegion>
      )}
    </section>
  );
}
