import type { ReactNode } from 'react';

/**
 * Sayfa başlığı (ana sayfanın dilinde): küçük etiket, serif h1 ve tek cümlelik açıklama.
 * `title` içinde bir sözcük `<Marker>` (components/Marker) ile vurgulanabilir; h1'in erişilebilir adı değişmez.
 */
export function PageHeader({
  eyebrow,
  title,
  children,
  actions,
}: {
  eyebrow: string;
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section aria-labelledby="sayfa-baslik" className="max-w-3xl pt-4 pb-2">
      <p className="eyebrow">{eyebrow}</p>
      <h1 id="sayfa-baslik" className="mt-3 text-4xl leading-[1.12] sm:text-5xl lg:text-6xl">
        {title}
      </h1>
      {children && <p className="text-muted mt-4 text-lg sm:text-xl">{children}</p>}
      {actions && <div className="mt-6 flex flex-wrap items-center gap-3">{actions}</div>}
    </section>
  );
}
