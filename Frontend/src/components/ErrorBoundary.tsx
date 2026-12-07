import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface State {
  error: Error | null;
}

/**
 * Hata sınırı: bir sayfa çizilirken beklenmedik bir hata çıkarsa boş sayfa yerine anlaşılır bir ekran gösterir;
 * menü ve alt bilgi ayakta kalır. Layout bunu `key={pathname}` ile kurar: başka sayfaya geçince sınır sıfırlanır.
 * Ağ ve sunucu hataları burada yakalanmaz (onları sayfalar kendi durumlarıyla gösterir); bu yalnızca çizim hatası içindir.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Ayrıntı yalnızca geliştirici konsoluna gider (kişisel veri içermez, yığın izi sayfada gösterilmez).
    console.error('Sayfa çizilirken hata:', error, info.componentStack);
  }

  render(): ReactNode {
    if (!this.state.error) return this.props.children;
    return (
      <section role="alert" className="mx-auto max-w-2xl py-16 text-center">
        <p className="eyebrow">Bir şeyler ters gitti</p>
        <h1 className="mt-3 text-4xl sm:text-5xl">Bu sayfa gösterilemedi</h1>
        <p className="text-muted mt-4 text-lg">
          Beklenmedik bir hata oluştu. Sayfayı yeniden yüklemeyi ya da ana sayfaya dönmeyi deneyin;
          hata sürerse lütfen bildirin.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => window.location.reload()}
          >
            Sayfayı yeniden yükle
          </button>
          <Link to="/" className="btn">
            Ana sayfaya dön
          </Link>
        </div>
        <details className="text-muted mt-8 text-left text-sm">
          <summary className="cursor-pointer">Hata ayrıntısı</summary>
          <p className="mt-2 font-mono break-words">{this.state.error.message}</p>
        </details>
      </section>
    );
  }
}
