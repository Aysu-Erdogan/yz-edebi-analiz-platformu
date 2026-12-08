import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { genreLabel } from '../features/analytics/data';
import {
  GENRES,
  MAX_BODY_LENGTH,
  MODELS,
  SLOT_LETTERS,
  THEMES,
  WRITER_PROVIDER,
  buildRequest,
  type ComparisonRequest,
  type ComparisonResult,
  type PreviewResult,
  type Slot,
} from '../features/compare/data';
import { ResultView } from '../features/compare/ResultView';
import { Marker } from '../components/Marker';
import { PageHeader } from '../components/PageHeader';
import { ApiError, apiRequest } from '../lib/api';

const emptySlots = (): Slot[] => SLOT_LETTERS.map(() => ({ label: '', body: '' }));

const usd = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 4, maximumFractionDigits: 4 });

/** Bir kartın "yazdır" durumu. Metin alana dolar; hata ve bırakma metni silmez. */
type Writing =
  | { status: 'idle' }
  | { status: 'pending' }
  | { status: 'done'; note: string }
  | { status: 'aborted' }
  | { status: 'error'; message: string };

const idleWriting = (): Writing[] => SLOT_LETTERS.map(() => ({ status: 'idle' }));

export function Compare() {
  const [genre, setGenre] = useState<string>('siir');
  const [theme, setTheme] = useState<string>(THEMES[0]);
  const [slots, setSlots] = useState<Slot[]>(emptySlots);
  const [formError, setFormError] = useState<string | null>(null);
  const [writing, setWriting] = useState<Writing[]>(idleWriting);
  const anyWriting = writing.some((w) => w.status === 'pending');

  // Her kartın kendi "Yazdırmayı bırak" denetleyicisi: yalnızca tarayıcıda keser, sunucu yazmayı sürdürebilir.
  const writers = useRef<(AbortController | null)[]>(SLOT_LETTERS.map(() => null));
  useEffect(() => {
    const current = writers.current;
    return () => current.forEach((c) => c?.abort());
  }, []);

  // "Beklemeyi bırak" bu denetleyiciyle isteği tarayıcıda keser. Sunucu yine de puanlamayı sürdürebilir.
  const controller = useRef<AbortController | null>(null);

  // Ücretli çağrı: istek hata verirse sessizce yeniden denenmez (mutation varsayılanı: deneme yok).
  const compare = useMutation({
    mutationFn: (request: ComparisonRequest) => {
      controller.current = new AbortController();
      return apiRequest<ComparisonResult>('/comparisons', {
        method: 'POST',
        json: request,
        signal: controller.current.signal,
      });
    },
  });
  const aborted = compare.error instanceof ApiError && compare.error.isAborted;

  const setSlot = (index: number, patch: Partial<Slot>) =>
    setSlots((current) => current.map((s, i) => (i === index ? { ...s, ...patch } : s)));

  const setWritingAt = (index: number, next: Writing) =>
    setWriting((current) => current.map((w, i) => (i === index ? next : w)));

  /** Seçili modele yazdırır; sunucu hiçbir şey kaydetmez, metin yalnızca alana dolar (puanlama Karşılaştır ile). */
  async function write(index: number, label: (typeof MODELS)[number]) {
    const controller = new AbortController();
    writers.current[index] = controller;
    setWritingAt(index, { status: 'pending' });
    try {
      const out = await apiRequest<PreviewResult>('/generations/preview', {
        method: 'POST',
        json: { genre, theme, provider: WRITER_PROVIDER[label] },
        signal: controller.signal,
      });
      setSlot(index, { body: out.text });
      const cost = out.costUsd === null ? '' : ` · ≈ $${usd.format(out.costUsd)}`;
      setWritingAt(index, { status: 'done', note: `${out.model} yazdı${cost}` });
    } catch (error) {
      if (error instanceof ApiError && error.isAborted) setWritingAt(index, { status: 'aborted' });
      else
        setWritingAt(index, {
          status: 'error',
          message: error instanceof ApiError ? error.message : 'Beklenmeyen bir hata oluştu.',
        });
    }
  }

  function writeOne(index: number) {
    const label = slots[index]!.label as (typeof MODELS)[number] | '';
    if (!label || writing[index]!.status === 'pending') return;
    if (
      slots[index]!.body.trim() &&
      !window.confirm('Bu alandaki metin silinecek. Devam edilsin mi?')
    )
      return;
    void write(index, label);
  }

  function writeAll() {
    if (anyWriting) return;
    if (
      slots.some((s) => s.body.trim()) &&
      !window.confirm('Üç alandaki metinler silinecek. Devam edilsin mi?')
    )
      return;
    setSlots((current) => current.map((s, i) => ({ ...s, label: MODELS[i]! })));
    MODELS.forEach((model, i) => void write(i, model));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (compare.isPending || anyWriting) return;
    const request = buildRequest(genre, theme, slots);
    if (request.items.length < 2) {
      setFormError('En az iki metin girin: karşılaştırmak için en az iki metin gerekir.');
      return;
    }
    setFormError(null);
    compare.mutate(request);
  }

  return (
    <div className="page space-y-8">
      <PageHeader eyebrow="Metinleri puanlat" title={<Marker>Karşılaştır</Marker>}>
        Metinleri yapıştırın ya da seçtiğiniz modele yazdırın; sabit yapay zekâ hakem rubrikle
        puanlasın, farkı kriter kriter görün. Hakem, metnin hangi modelden geldiğini görmez.
      </PageHeader>

      <form onSubmit={submit} noValidate className="space-y-6">
        <div className="toolbar">
          <label className="flex items-center gap-2">
            Tür
            <select className="field" value={genre} onChange={(e) => setGenre(e.target.value)}>
              {GENRES.map((g) => (
                <option key={g} value={g}>
                  {genreLabel(g)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2">
            Tema
            <select className="field" value={theme} onChange={(e) => setTheme(e.target.value)}>
              {THEMES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          {/* aria-disabled: odak düğmede kalır; tıklama writeAll() içinde engellenir. */}
          <button
            type="button"
            className="btn btn-info"
            aria-disabled={anyWriting}
            onClick={writeAll}
          >
            Üç modele de yazdır
          </button>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          {slots.map((slot, i) => {
            const letter = SLOT_LETTERS[i];
            const state = writing[i]!;
            return (
              <div key={letter} className="card space-y-3">
                <h2 className="text-xl">Metin {letter}</h2>
                <div>
                  <label htmlFor={`etiket-${letter}`} className="mb-1 block text-sm font-semibold">
                    Model etiketi (isteğe bağlı)
                  </label>
                  <select
                    id={`etiket-${letter}`}
                    className="field w-full"
                    value={slot.label}
                    onChange={(e) => setSlot(i, { label: e.target.value })}
                  >
                    <option value="">Belirtilmedi</option>
                    {MODELS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className="btn"
                    aria-disabled={!slot.label || state.status === 'pending'}
                    aria-describedby={!slot.label ? `yazdir-ipucu-${letter}` : undefined}
                    onClick={() => writeOne(i)}
                  >
                    {state.status === 'pending' ? 'Yazdırılıyor…' : 'Bu modele yazdır'}
                  </button>
                  {!slot.label && (
                    <span id={`yazdir-ipucu-${letter}`} className="text-muted text-sm">
                      Önce model seçin
                    </span>
                  )}
                  {state.status === 'pending' && (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => writers.current[i]?.abort()}
                    >
                      Yazdırmayı bırak
                    </button>
                  )}
                </div>
                {state.status === 'pending' && (
                  <p role="status" className="text-muted text-sm">
                    Model yazıyor, bu yarım dakikayı bulabilir. Bırakırsanız metin gelmez; sunucu
                    yazmayı sürdürmüş olabilir ve ücret oluşabilir.
                  </p>
                )}
                {state.status === 'done' && (
                  <p role="status" className="text-muted text-sm">
                    {state.note}
                  </p>
                )}
                {state.status === 'aborted' && (
                  <p role="status" className="text-sm">
                    Yazdırma bırakıldı. Alanınız olduğu gibi duruyor; sunucu yazmayı sürdürmüş
                    olabilir ve ücret oluşabilir.
                  </p>
                )}
                {state.status === 'error' && (
                  <p role="alert" className="text-bad text-sm font-bold">
                    ✖ {state.message}
                  </p>
                )}
                <div>
                  <label htmlFor={`metin-${letter}`} className="mb-1 block text-sm font-semibold">
                    Metin {letter} içeriği
                  </label>
                  <textarea
                    id={`metin-${letter}`}
                    className="field w-full font-serif text-lg"
                    rows={12}
                    maxLength={MAX_BODY_LENGTH}
                    readOnly={state.status === 'pending'}
                    // Hata, alana bağlanır: ekran okuyucu alana gelince hem sayacı hem hatayı okur.
                    aria-invalid={formError && !slot.body.trim() ? true : undefined}
                    aria-describedby={`sayac-${letter}${formError ? ' form-hata' : ''}`}
                    value={slot.body}
                    onChange={(e) => {
                      setSlot(i, { body: e.target.value });
                      // Elle düzenlenen metin artık modelin yazdığı metin değildir: "yazdı" notu kalkar.
                      if (state.status === 'done') setWritingAt(i, { status: 'idle' });
                    }}
                  />
                  <p id={`sayac-${letter}`} className="text-muted text-right text-sm">
                    {slot.body.length.toLocaleString('tr-TR')} /{' '}
                    {MAX_BODY_LENGTH.toLocaleString('tr-TR')} karakter
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {formError && (
          <p id="form-hata" role="alert" className="text-bad font-bold">
            ✖ {formError}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-4">
          {/* aria-disabled (disabled değil): odak düğmede kalır, klavye kullanıcısı yerini kaybetmez; tıklama submit() içinde engellenir. */}
          <button
            type="submit"
            className="btn btn-primary"
            aria-disabled={compare.isPending || anyWriting}
          >
            {compare.isPending ? 'Puanlanıyor…' : 'Karşılaştır'}
          </button>
          {compare.isPending && (
            <>
              <button type="button" className="btn" onClick={() => controller.current?.abort()}>
                Beklemeyi bırak
              </button>
              <p role="status">Hakem metinleri puanlıyor, bu işlem birkaç on saniye sürebilir.</p>
            </>
          )}
        </div>
        {compare.isPending && (
          <p className="text-muted text-sm">
            Beklemeyi bırakırsanız sonuç gösterilmez; sunucu puanlamayı sürdürmüş olabilir ve ücret
            oluşabilir.
          </p>
        )}
      </form>

      {aborted && (
        <div role="status" className="card">
          <p className="font-bold">Bekleme bırakıldı</p>
          <p>
            Metinleriniz korundu. Sunucu puanlamayı sürdürmüş olabilir: metinler Kütüphane&apos;ye
            kaydedildi, puanlar bittiyse orada görünür. Aynı metinlerle yeniden denerseniz ikinci
            bir ücretli çağrı yapılır.
          </p>
        </div>
      )}

      {compare.isError && !aborted && (
        <div role="alert" className="card">
          <p className="text-bad font-bold">✖ Karşılaştırma yapılamadı</p>
          <p>
            {compare.error instanceof ApiError
              ? compare.error.message
              : 'Beklenmeyen bir hata oluştu.'}
          </p>
          <p className="text-muted text-sm">
            Girdiğiniz metinler korundu, tekrar deneyebilirsiniz.
          </p>
        </div>
      )}

      {compare.isSuccess && <ResultView result={compare.data} />}
    </div>
  );
}
