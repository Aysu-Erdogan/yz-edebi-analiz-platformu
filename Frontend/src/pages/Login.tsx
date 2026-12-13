import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { Marker } from '../components/Marker';
import { PageHeader } from '../components/PageHeader';
import { homeFor, useAuth, useLogin } from '../lib/auth';

export function Login() {
  const { user } = useAuth();
  const login = useLogin();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Girişten sonra (ya da zaten girişliyse) rolüne uygun sayfaya geçer.
  if (user) return <Navigate to={homeFor(user)} replace />;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!login.isPending) login.mutate({ email, password });
  }

  return (
    <div className="page space-y-8">
      <PageHeader eyebrow="Hesabınızla girin" title={<Marker>Giriş</Marker>}>
        Metin karşılaştırma ve yazdırma ücretli yapay zekâ çağrıları yaptığı için yalnızca giriş
        yapmış kullanıcılar içindir. Hesapları yönetici açar.
      </PageHeader>

      <form onSubmit={submit} className="card max-w-md space-y-4">
        <div>
          <label htmlFor="eposta" className="mb-1 block text-sm font-semibold">
            E-posta
          </label>
          <input
            id="eposta"
            type="email"
            autoComplete="username"
            required
            className="field w-full"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="parola" className="mb-1 block text-sm font-semibold">
            Parola
          </label>
          <input
            id="parola"
            type="password"
            autoComplete="current-password"
            required
            className="field w-full"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        {login.isError && (
          <p role="alert" className="text-bad font-bold">
            ✖ {login.error.message}
          </p>
        )}
        <button type="submit" className="btn btn-primary" aria-disabled={login.isPending}>
          {login.isPending ? 'Giriş yapılıyor…' : 'Giriş yap'}
        </button>
      </form>
    </div>
  );
}
