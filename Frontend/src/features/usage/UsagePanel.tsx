import { useQuery } from '@tanstack/react-query';
import { ScrollRegion } from '../../components/ScrollRegion';
import { ApiError, apiRequest } from '../../lib/api';
import { genreLabel } from '../analytics/data';
import { CreditForm } from './CreditForm';
import {
  isUsageSummary,
  lastCall,
  roleLabel,
  usd,
  type UsageGroup,
  type UsageSummary,
} from './data';

async function fetchUsage(signal: AbortSignal): Promise<UsageSummary> {
  const summary = await apiRequest<unknown>('/admin/usage', { signal });
  if (!isUsageSummary(summary)) {
    throw new ApiError(200, 'INVALID_RESPONSE', 'Sunucudan geçersiz yanıt alındı.');
  }
  return summary;
}

function GroupTable({
  caption,
  head,
  groups,
  label = (key) => key,
}: {
  caption: string;
  head: string;
  groups: UsageGroup[];
  label?: (key: string) => string;
}) {
  return (
    <ScrollRegion label={caption}>
      <table className="table-plain">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">{head}</th>
            <th scope="col" className="num">
              Çağrı
            </th>
            <th scope="col" className="num">
              Tahmini harcama
            </th>
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => (
            <tr key={g.key}>
              <th scope="row">{label(g.key)}</th>
              <td className="num">{g.calls}</td>
              <td className="num">{usd(g.costUsd)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </ScrollRegion>
  );
}

/** Yönetici paneli: ücretli çağrı defterinin özeti (kim, ne kadar çağrı yaptı, tahmini ne harcadı, kalan kredi) ve kredi verme. */
export function UsagePanel() {
  const usage = useQuery({
    queryKey: ['admin-usage'],
    queryFn: ({ signal }) => fetchUsage(signal),
  });
  const data = usage.data;

  return (
    <section aria-labelledby="kullanim-baslik" className="space-y-6">
      <h2 id="kullanim-baslik" className="text-2xl">
        Kullanım özeti
      </h2>

      {usage.isPending && <p role="status">Kullanım özeti yükleniyor…</p>}

      {usage.isError && (
        <div role="alert" className="card">
          <p className="text-bad font-bold">✖ Kullanım özeti alınamadı</p>
          <p>
            {usage.error instanceof ApiError ? usage.error.message : 'Beklenmeyen bir hata oluştu.'}
          </p>
          <button type="button" className="btn mt-3" onClick={() => void usage.refetch()}>
            Tekrar dene
          </button>
        </div>
      )}

      {data && (
        <>
          <ul className="grid gap-4 sm:grid-cols-2">
            <li className="stat">
              <b>{data.totals.calls}</b>
              <span className="text-muted">Toplam çağrı</span>
            </li>
            <li className="stat">
              <b>{usd(data.totals.costUsd)}</b>
              <span className="text-muted">Tahmini toplam harcama</span>
            </li>
          </ul>
          <p className="text-muted text-sm">
            Dolar değerleri tahmindir, fatura değildir. Maliyeti ölçülemeyen çağrı 0 sayılır. Günler
            UTC'dir.
          </p>

          {data.totals.calls === 0 && (
            <div className="card text-center">
              <p className="text-lg font-bold">Henüz ücretli çağrı yapılmadı</p>
              <p className="text-muted">
                Karşılaştır ya da Yazdır kullanıldıkça çağrılar burada görünür.
              </p>
            </div>
          )}

          {data.users.length > 0 && (
            <ScrollRegion label="Kullanıcı başına çağrı ve tahmini harcama">
              <table className="table-plain">
                <caption className="sr-only">Kullanıcı başına çağrı ve tahmini harcama</caption>
                <thead>
                  <tr>
                    <th scope="col">Hesap</th>
                    <th scope="col">Rol</th>
                    <th scope="col" className="num">
                      Çağrı
                    </th>
                    <th scope="col" className="num">
                      Tahmini harcama
                    </th>
                    <th scope="col" className="num">
                      Kalan kredi
                    </th>
                    <th scope="col">Son çağrı</th>
                  </tr>
                </thead>
                <tbody>
                  {data.users.map((u) => (
                    <tr key={u.userId}>
                      <th scope="row">{u.email}</th>
                      <td>{roleLabel(u.role)}</td>
                      <td className="num">{u.calls}</td>
                      <td className="num">{usd(u.costUsd)}</td>
                      <td className="num">{usd(u.balanceUsd)}</td>
                      <td>{lastCall(u.lastAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollRegion>
          )}

          {data.users.length > 0 && <CreditForm users={data.users} />}

          {data.totals.calls > 0 && (
            <div className="grid gap-6 lg:grid-cols-3">
              <GroupTable
                caption="Türe göre çağrı ve harcama"
                head="Tür"
                groups={data.byGenre}
                label={genreLabel}
              />
              <GroupTable
                caption="Modele göre çağrı ve harcama"
                head="Model"
                groups={data.byModel}
              />
              <GroupTable
                caption="Güne göre çağrı ve harcama"
                head="Gün (UTC)"
                groups={data.byDay}
              />
            </div>
          )}
        </>
      )}
    </section>
  );
}
