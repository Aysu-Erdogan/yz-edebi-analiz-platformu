import { ScrollRegion } from '../../components/ScrollRegion';
import { useEffect, useMemo, useRef } from 'react';
import { radarConfig } from '../analytics/charts';
import { ChartCanvas } from '../analytics/ChartCanvas';
import { genreLabel } from '../analytics/data';
import { ModelLegend } from '../analytics/sections';
import { bestIndexes, radarInput, rawScore, weightPercents, type ComparisonResult } from './data';

const one = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const pct = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 });
const usd = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 4, maximumFractionDigits: 4 });

const nameOf = (label: string | null, index: number): string => label ?? `Metin ${index + 1}`;

/** Sonuç: toplam puan kartları, kriter tablosu ve hakemin gerekçeleri. Yüksek puan renkle değil yazıyla da belirtilir. */
export function ResultView({ result }: { result: ComparisonResult }) {
  const names = result.items.map((item, i) => nameOf(item.label, i));
  const totals = result.items.map((i) => (i.status === 'succeeded' ? i.totalScore : null));
  const bestTotal = bestIndexes(totals);
  const weights = weightPercents(result.rubric.criteria);
  const scaleMax = result.rubric.scale.max;

  // Sonuç yüklenen sayfanın altında belirir: odağı başlığa taşıyarak hem ekran okuyucuya haber verilir hem
  // klavye kullanıcısı sonuca iner (sonuç yalnızca başarıdan sonra bağlanır, her yeni sonuçta yeniden).
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  // Başarılı metinlerin kriter profili (radar). Grafiğin altında ayrı tablo yok: kriter tablosu aynı veriyi gösterir.
  const radar = useMemo(() => {
    const { profile, authors } = radarInput(result, names);
    const labelOf = (key: string) =>
      result.rubric.criteria.find((c) => c.key === key)?.label ?? key;
    return {
      authors,
      // Radar en az 3 eksen ister; 2 eksende çokgen düz bir çizgiye çöker.
      hasData: profile.gruplar.length > 0 && profile.kriterler.length >= 3,
      config: radarConfig(profile, authors, labelOf, result.rubric.scale.max),
    };
    // names, result'tan türetilir; yalnızca result değişince yeniden kurulur.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  return (
    <section aria-labelledby="sonuc-baslik" className="space-y-6">
      <div>
        <h2 id="sonuc-baslik" ref={heading} tabIndex={-1} className="text-3xl focus:outline-none">
          Sonuç
        </h2>
        <p className="text-muted">
          {genreLabel(result.genre)} · {result.theme} · hakem {result.judge} · rubrik{' '}
          {result.rubric.version}
          {result.totalCostUsd !== null && <> · maliyet ≈ ${usd.format(result.totalCostUsd)}</>}
        </p>
        {result.rubric.version.includes('taslak') && (
          <p className="badge text-warn mt-2">
            ▲ Taslak rubrik ({result.rubric.version}): uzman doğrulaması yok, sonuçlar geçicidir.
          </p>
        )}
      </div>

      <ul
        className={`grid gap-4 ${result.items.length === 3 ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}
      >
        {result.items.map((item, i) => (
          <li key={item.textId} className="stat">
            <p className="text-muted font-semibold">{names[i]}</p>
            {item.status === 'succeeded' ? (
              <>
                <b>
                  {one.format(item.totalScore)}
                  <span className="font-sans text-lg font-semibold"> / 100</span>
                </b>
                {bestTotal.includes(i) && result.items.length > 1 && (
                  <p className="mt-1 text-sm font-bold">★ En yüksek toplam puan</p>
                )}
              </>
            ) : (
              <p role="alert" className="mt-2 font-bold">
                ✖ Puanlanamadı
                <span className="block text-sm font-normal">{item.error}</span>
              </p>
            )}
          </li>
        ))}
      </ul>

      <div className="card">
        <h3 className="text-xl">Kriter kriter karşılaştırma</h3>
        <p className="text-muted mb-3">
          Puanlar rubrikteki ham ölçektedir (en çok {scaleMax}); kalın yazılan, o kriterde en yüksek
          puandır.
        </p>
        <ScrollRegion label="Metinlerin kriter bazında ham puanları">
          <table className="table-plain">
            <caption className="sr-only">Metinlerin kriter bazında ham puanları</caption>
            <thead>
              <tr>
                <th scope="col">Kriter (ağırlık)</th>
                {names.map((n, i) => (
                  <th key={result.items[i]!.textId} scope="col" className="num">
                    {n}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.rubric.criteria.map((criterion, c) => {
                const scores = result.items.map((item) => rawScore(item, criterion.key));
                const best = bestIndexes(scores);
                return (
                  <tr key={criterion.key}>
                    <th scope="row">
                      {criterion.label}{' '}
                      <span className="text-muted text-xs font-normal">
                        (%{pct.format(weights[c]!)})
                      </span>
                    </th>
                    {scores.map((score, i) => (
                      <td key={result.items[i]!.textId} className="num">
                        {score === null ? (
                          <>
                            <span aria-hidden="true">-</span>
                            <span className="sr-only">puan yok</span>
                          </>
                        ) : best.includes(i) && result.items.length > 1 ? (
                          <strong>
                            {score} / {scaleMax}
                            <span className="sr-only"> (en yüksek)</span>
                          </strong>
                        ) : (
                          `${score} / ${scaleMax}`
                        )}
                      </td>
                    ))}
                  </tr>
                );
              })}
              <tr>
                <th scope="row">Toplam (0-100)</th>
                {totals.map((total, i) => (
                  <td key={result.items[i]!.textId} className="num font-bold">
                    {total === null ? '-' : one.format(total)}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </ScrollRegion>
      </div>

      {radar.hasData && (
        <div className="card">
          <h3 className="text-xl">Kriter profili</h3>
          <p className="text-muted mb-3">
            Her metin bir çokgen; puanlar rubrikteki ham ölçektedir (en çok {scaleMax}). Aynı
            değerler yukarıdaki tabloda yazılıdır.
          </p>
          <ModelLegend authors={radar.authors} />
          <ChartCanvas
            config={radar.config}
            label="Radar grafik: puanlanan metinlerin kriter başına ham puanı. Aynı değerler yukarıdaki kriter tablosunda yazılıdır."
          />
        </div>
      )}

      <div className="card">
        <h3 className="text-xl">Hakemin gerekçeleri</h3>
        <div className="mt-3 space-y-2">
          {result.items.map((item, i) =>
            item.status === 'succeeded' ? (
              <details key={item.textId}>
                <summary className="cursor-pointer font-semibold">{names[i]}</summary>
                <dl className="mt-2 space-y-2 pl-4">
                  {result.rubric.criteria.map((criterion) => {
                    const scored = item.scores.find((s) => s.key === criterion.key);
                    return scored ? (
                      <div key={criterion.key}>
                        <dt className="font-semibold">
                          {criterion.label}: {scored.score} / {scaleMax}
                        </dt>
                        <dd>{scored.comment}</dd>
                      </div>
                    ) : null;
                  })}
                </dl>
              </details>
            ) : null,
          )}
        </div>
      </div>
    </section>
  );
}
