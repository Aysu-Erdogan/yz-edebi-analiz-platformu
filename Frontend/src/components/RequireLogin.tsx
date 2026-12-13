import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { Marker } from './Marker';
import { PageHeader } from './PageHeader';

/**
 * Ücretli işlemlerin sayfasını girişsiz kullanıcıdan saklar: form hiç kurulmaz, yerine giriş uyarısı çıkar.
 * Asıl kilit sunucudadır (ücretli uçlar girişsiz 401 verir); bu yalnızca boş bir formu göstermemek içindir.
 */
export function RequireLogin({ title, children }: { title: string; children: ReactNode }) {
  const { user } = useAuth();

  if (user === undefined)
    return (
      <p role="status" className="text-muted py-16 text-center">
        Oturum kontrol ediliyor…
      </p>
    );
  if (user) return <>{children}</>;

  return (
    <div className="page space-y-8">
      <PageHeader eyebrow="Giriş gerekli" title={<Marker>{title}</Marker>}>
        Bu sayfa ücretli yapay zekâ çağrıları yaptığı için yalnızca giriş yapmış kullanıcılar
        içindir.
      </PageHeader>
      <div className="card space-y-4">
        <p role="status" className="font-bold">
          Devam etmek için giriş yapın.
        </p>
        <Link to="/giris" className="btn btn-primary">
          Giriş yap
        </Link>
      </div>
    </div>
  );
}
