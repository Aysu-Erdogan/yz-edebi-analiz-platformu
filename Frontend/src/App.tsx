import { lazy } from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { RequireLogin } from './components/RequireLogin';
import { SiteTheme } from './features/settings/SiteTheme';
import { Home } from './pages/Home';

// Ana sayfa dışındaki sayfalar ilk açılışta yüklenmez; Chart.js yalnızca Analiz ve Karşılaştır'ın
// parçasındadır. Yüklenirken Layout'taki Suspense bekleme notunu gösterir.
const Admin = lazy(() => import('./pages/Admin').then((m) => ({ default: m.Admin })));
const Login = lazy(() => import('./pages/Login').then((m) => ({ default: m.Login })));
const Analysis = lazy(() => import('./pages/Analysis').then((m) => ({ default: m.Analysis })));
const Compare = lazy(() => import('./pages/Compare').then((m) => ({ default: m.Compare })));
const Library = lazy(() => import('./pages/Library').then((m) => ({ default: m.Library })));
const RubricPage = lazy(() => import('./pages/Rubric').then((m) => ({ default: m.RubricPage })));
const TextDetail = lazy(() =>
  import('./pages/TextDetail').then((m) => ({ default: m.TextDetail })),
);

function NotFound() {
  return (
    <section className="py-10 text-center">
      <h1 className="text-4xl sm:text-5xl">Sayfa bulunamadı</h1>
      <p className="text-muted mt-3 text-lg">Aradığınız sayfa yok ya da taşınmış olabilir.</p>
      <Link to="/" className="btn btn-primary mt-6">
        Ana sayfaya dön
      </Link>
    </section>
  );
}

export default function App() {
  return (
    <>
      <SiteTheme />
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route
            path="karsilastir"
            element={
              <RequireLogin title="Karşılaştır">
                <Compare />
              </RequireLogin>
            }
          />
          <Route path="giris" element={<Login />} />
          <Route path="yonetim" element={<Admin />} />
          <Route path="uretim" element={<Library />} />
          <Route path="uretim/:id" element={<TextDetail />} />
          <Route path="analiz" element={<Analysis />} />
          <Route path="rubrik" element={<RubricPage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </>
  );
}
