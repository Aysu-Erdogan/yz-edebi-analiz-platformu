import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { contrastRatio } from '../../lib/contrast';
import { ApiError, apiRequest } from '../../lib/api';
import {
  CHOICE_KEYS,
  COLOR_KEYS,
  COLOR_TEXT,
  DEFAULT_CHOICES,
  DEFAULT_COLORS,
  DEFAULT_TEXTS,
  MIN_CONTRAST,
  TEXT_KEYS,
  TEXT_MAX,
  TRASH_MONTH_CHOICES,
  colorOk,
  parseSettings,
  ratioText,
  type ColorKey,
  type SettingKey,
  type SiteSettings,
  type TextKey,
} from './data';
import { SETTINGS_KEY, useSettingsQuery } from './useSiteSettings';

const DEFAULTS: Record<SettingKey, string> = {
  ...DEFAULT_TEXTS,
  ...DEFAULT_COLORS,
  ...DEFAULT_CHOICES,
};

const TEXT_LABEL: Record<TextKey, string> = {
  ustYazi: 'Üst yazı',
  baslik: 'Başlık',
  vurguluKisim: 'Vurgulanan kısım',
  aciklama: 'Açıklama',
};
const COLOR_LABEL: Record<ColorKey, string> = {
  dugmeRengi: 'Düğme rengi',
  vurguRengi: 'Vurgu rengi',
};
const COLOR_AGAINST: Record<ColorKey, string> = {
  dugmeRengi: 'Beyaz yazıyla',
  vurguRengi: 'Koyu yazıyla',
};
const COLOR_HINT: Record<ColorKey, string> = {
  dugmeRengi: 'Düğme rengi beyaz yazıyla okunmuyor',
  vurguRengi: 'Vurgu rengi koyu yazıyla okunmuyor',
};

type Values = Record<SettingKey, string>;

/** Kayıtlı ayarlar varsayılanların üstüne biner: formda her alanın bir değeri vardır. */
const merge = (saved: SiteSettings): Values => ({ ...DEFAULTS, ...saved });

/** Varsayılana eşit ya da boş olan alan `null` gider (sunucuda silinir, varsayılana döner). */
const payload = (v: Values): Record<SettingKey, string | null> =>
  Object.fromEntries(
    [...TEXT_KEYS, ...COLOR_KEYS, ...CHOICE_KEYS].map((k) => {
      const value = v[k].trim();
      return [k, value === '' || value === DEFAULTS[k] ? null : value];
    }),
  ) as Record<SettingKey, string | null>;

/** Yönetici paneli: ana sayfa metinleri ve iki renk. Kontrastı sunucu da denetler; burası kaydetmeden önce uyarır. */
export function SiteSettingsForm() {
  const settings = useSettingsQuery();
  return (
    <section aria-labelledby="site-ayarlari-baslik" className="space-y-4">
      <h2 id="site-ayarlari-baslik" className="text-2xl">
        Site ayarları
      </h2>
      {settings.isPending && <p role="status">Site ayarları yükleniyor…</p>}
      {settings.isError && (
        <div role="alert" className="card">
          <p className="text-bad font-bold">✖ Site ayarları alınamadı</p>
          <p>
            {settings.error instanceof ApiError
              ? settings.error.message
              : 'Beklenmeyen bir hata oluştu.'}
          </p>
          <button type="button" className="btn mt-3" onClick={() => void settings.refetch()}>
            Tekrar dene
          </button>
        </div>
      )}
      {settings.data && <Fields saved={settings.data} />}
    </section>
  );
}

function Fields({ saved }: { saved: SiteSettings }) {
  const client = useQueryClient();
  const [values, setValues] = useState<Values>(() => merge(saved));
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  // Yanıt ayarların yeni hâlidir: önbelleğe doğrudan yazılır (yeniden okuma gerekmez), site anında güncellenir.
  const store = (out: { settings?: unknown }) =>
    client.setQueryData(SETTINGS_KEY, parseSettings(out.settings));

  const save = useMutation({
    mutationFn: (body: Record<SettingKey, string | null>) =>
      apiRequest<{ settings?: unknown }>('/admin/settings', { method: 'PUT', json: body }),
    onSuccess: (out) => {
      store(out);
      setDone('Ayarlar kaydedildi.');
    },
  });
  const reset = useMutation({
    mutationFn: () => apiRequest<{ settings?: unknown }>('/admin/settings', { method: 'DELETE' }),
    onSuccess: (out) => {
      store(out);
      setValues(merge({}));
      setDone('Ayarlar varsayılana döndürüldü.');
    },
  });
  const busy = save.isPending || reset.isPending;
  const failure = save.error ?? reset.error;

  const set = (key: SettingKey, value: string) => {
    setValues((v) => ({ ...v, [key]: value }));
    setDone(null);
    setAsking(false);
  };

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setDone(null);
    setAsking(false);
    const bad = COLOR_KEYS.find((k) => !colorOk(k, values[k]));
    if (bad) return setFormError(`${COLOR_HINT[bad]}. Başka bir renk seçin.`);
    setFormError(null);
    save.mutate(payload(values));
  }

  // İki adım: ilk tıklama onay ister, ikincisi siler. Tarayıcının yerel confirm penceresi kullanılmaz:
  // gömülü tarayıcılar ona kendiliğinden "İptal" der. Düğme aynı öğe kalır, odak kaybolmaz.
  function resetAll() {
    if (busy) return;
    setFormError(null);
    setDone(null);
    if (!asking) return setAsking(true);
    setAsking(false);
    reset.mutate();
  }

  return (
    <form
      onSubmit={submit}
      aria-labelledby="site-ayarlari-baslik"
      className="card space-y-4"
      noValidate
    >
      <p className="text-muted text-sm">
        Ana sayfanın metinleri ve iki rengi. Metin düz yazıdır (en çok 80 karakter, açıklama 300).
        Boş bırakılan alan varsayılana döner. Renkler okunur kalmak için en az {MIN_CONTRAST}:1
        kontrast ister.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        {TEXT_KEYS.map((key) => (
          <div key={key} className={key === 'aciklama' ? 'sm:col-span-2' : undefined}>
            <label htmlFor={`ayar-${key}`} className="mb-1 block text-sm font-semibold">
              {TEXT_LABEL[key]}
            </label>
            {key === 'aciklama' ? (
              <textarea
                id={`ayar-${key}`}
                rows={3}
                maxLength={TEXT_MAX[key]}
                className="field w-full"
                value={values[key]}
                onChange={(e) => set(key, e.target.value)}
              />
            ) : (
              <input
                id={`ayar-${key}`}
                type="text"
                maxLength={TEXT_MAX[key]}
                autoComplete="off"
                className="field w-full"
                value={values[key]}
                onChange={(e) => set(key, e.target.value)}
              />
            )}
          </div>
        ))}
        {COLOR_KEYS.map((key) => {
          const ratio = contrastRatio(values[key], COLOR_TEXT[key]);
          const ok = ratio >= MIN_CONTRAST;
          return (
            <div key={key}>
              <label htmlFor={`ayar-${key}`} className="mb-1 block text-sm font-semibold">
                {COLOR_LABEL[key]}
              </label>
              <div className="flex items-center gap-3">
                <input
                  id={`ayar-${key}`}
                  type="color"
                  className="h-11 w-16"
                  value={values[key]}
                  onChange={(e) => set(key, e.target.value)}
                />
                <code>{values[key]}</code>
              </div>
              <p className={`mt-1 text-sm ${ok ? 'text-muted' : 'text-bad font-bold'}`}>
                {ok
                  ? `${COLOR_AGAINST[key]} kontrast: ${ratioText(ratio)}:1`
                  : `${COLOR_AGAINST[key]} kontrast: ${ratioText(ratio)}:1 (yetersiz, en az ${MIN_CONTRAST}:1 olmalı)`}
              </p>
            </div>
          );
        })}
        <div>
          <label htmlFor="ayar-copSuresiAy" className="mb-1 block text-sm font-semibold">
            Çöp kutusunda saklama süresi
          </label>
          <select
            id="ayar-copSuresiAy"
            className="field"
            value={values.copSuresiAy}
            onChange={(e) => set('copSuresiAy', e.target.value)}
          >
            {TRASH_MONTH_CHOICES.map((months) => (
              <option key={months} value={months}>
                {months} ay
              </option>
            ))}
          </select>
          <p className="text-muted mt-1 text-sm">
            Çöpe atılan rubrik bu süre sonunda kalıcı silinmiş sayılır; kayıt veritabanında kalır.
            Süre, rubrik çöpe atıldığı anda hesaplanır.
          </p>
        </div>
      </div>

      {formError && (
        <p role="alert" className="text-bad font-bold">
          ✖ {formError}
        </p>
      )}
      {failure && (
        <p role="alert" className="text-bad font-bold">
          ✖ {failure instanceof ApiError ? failure.message : 'Beklenmeyen bir hata oluştu.'}
        </p>
      )}
      {asking && (
        <p role="status" className="font-bold">
          Tüm site ayarları silinecek ve site varsayılan görünümüne dönecek (çöp kutusu süresi de 3
          aya döner). Onaylıyor musunuz?
        </p>
      )}
      {done && !failure && (
        <p role="status" className="text-good font-bold">
          <span aria-hidden="true">✔ </span>
          {done}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <button type="submit" className="btn btn-primary" aria-disabled={busy}>
          Kaydet
        </button>
        <button type="button" className="btn" aria-disabled={busy} onClick={resetAll}>
          {asking ? 'Evet, sıfırla' : 'Varsayılana dön'}
        </button>
        {asking && (
          <button type="button" className="btn" onClick={() => setAsking(false)}>
            Vazgeç
          </button>
        )}
      </div>
    </form>
  );
}
