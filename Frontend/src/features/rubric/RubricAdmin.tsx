import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { ScrollRegion } from '../../components/ScrollRegion';
import { ApiError, apiRequest } from '../../lib/api';
import { genreLabel } from '../analytics/data';
import { GENRES } from '../compare/data';
import { STATUS_LABEL, rubricsOfGenre, type Rubric } from './data';

const name = (r: Pick<Rubric, 'genre' | 'version'>) => `${genreLabel(r.genre)} ${r.version}`;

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
 * Yönetici paneli: rubrik JSON'unu taslak olarak yükler ve etkinleştirir. Rubrik veridir (ADR 0003): gerçek rubrik
 * gelince yalnızca yeni bir sürüm yüklenir. Düzeltme ve silme yok; hata varsa yeni sürüm adıyla yüklenir.
 */
export function RubricAdmin() {
  const client = useQueryClient();
  // Ayrı anahtar: herkese açık Rubrik sayfasının (doğrulamasız) önbelleği bu paneli bozmasın. Yükleme sonrası
  // `['rubrics']` öneki ikisini de yeniler.
  const rubrics = useQuery({
    queryKey: ['rubrics', 'admin'],
    queryFn: async ({ signal }) => {
      const data: unknown = await apiRequest('/rubrics', { signal });
      if (!Array.isArray(data)) {
        throw new ApiError(200, 'INVALID_RESPONSE', 'Sunucudan geçersiz yanıt alındı.');
      }
      return data as Rubric[];
    },
  });
  const [text, setText] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [asking, setAsking] = useState<number | null>(null);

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
  const failure = upload.error ?? activate.error;

  const list = rubrics.data ?? [];
  const target = list.find((r) => r.id === asking);
  const current = target && list.find((r) => r.genre === target.genre && r.status === 'active');

  function submit(event: FormEvent) {
    event.preventDefault();
    if (upload.isPending) return;
    setDone(null);
    setAsking(null);
    activate.reset();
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
  function activateClick(id: number) {
    if (activate.isPending) return;
    setDone(null);
    setFormError(null);
    upload.reset();
    if (asking !== id) return setAsking(id);
    setAsking(null);
    activate.mutate(id);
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
                    {r.status !== 'active' && (
                      <button
                        type="button"
                        className="btn"
                        aria-disabled={activate.isPending}
                        aria-label={`${asking === r.id ? 'Evet, etkinleştir' : 'Etkinleştir'}: ${name(r)}`}
                        onClick={() => activateClick(r.id)}
                      >
                        {asking === r.id ? 'Evet, etkinleştir' : 'Etkinleştir'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollRegion>
      )}
      {target && (
        <div className="space-y-3">
          <p role="status" className="font-bold">
            {name(target)} etkinleşecek
            {current ? `; şu an etkin olan ${current.version} arşive gidecek` : ''} ve sonraki
            puanlamalar bu rubrikle yapılacak. Onaylıyor musunuz?
          </p>
          <button type="button" className="btn" onClick={() => setAsking(null)}>
            Vazgeç
          </button>
        </div>
      )}
    </section>
  );
}
