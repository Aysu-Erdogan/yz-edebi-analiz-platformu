import { Link, Navigate } from 'react-router-dom';
import { Marker } from '../components/Marker';
import { PageHeader } from '../components/PageHeader';
import { BatchJobs } from '../features/jobs/BatchJobs';
import { RubricAdmin } from '../features/rubric/RubricAdmin';
import { SiteSettingsForm } from '../features/settings/SiteSettingsForm';
import { UsagePanel } from '../features/usage/UsagePanel';
import { useAuth } from '../lib/auth';

/** Yönetim sayfası: yalnızca yöneticiye açık. Kullanım özeti ve kredi, site ayarları, rubrik yükleme, toplu üretim. */
export function Admin() {
  const { user } = useAuth();

  if (user === undefined)
    return (
      <p role="status" className="text-muted py-16 text-center">
        Oturum kontrol ediliyor…
      </p>
    );
  if (user === null) return <Navigate to="/giris" replace />;

  if (user.role !== 'admin')
    return (
      <div className="page space-y-8">
        <PageHeader eyebrow="Yönetim" title={<Marker>Yetki yok</Marker>}>
          Bu sayfa yalnızca yöneticiler içindir.
        </PageHeader>
        <Link to="/karsilastir" className="btn btn-info">
          Karşılaştır'a dön
        </Link>
      </div>
    );

  return (
    <div className="page space-y-8">
      <PageHeader eyebrow="Yönetim" title={<Marker>Yönetim</Marker>}>
        Giriş yapan yönetici: <strong>{user.email}</strong>
      </PageHeader>
      <UsagePanel />
      <SiteSettingsForm />
      <RubricAdmin />
      <BatchJobs />
    </div>
  );
}
