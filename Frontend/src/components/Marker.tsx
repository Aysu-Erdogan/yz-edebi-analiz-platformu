import { animate } from 'animejs';
import { useLayoutEffect, useRef } from 'react';
import { canAnimate } from '../lib/motion';

/**
 * Fosforlu kalem vurgusu: sarı bantlı, yazısı görünmez bir kopya metnin arkasında durur; anime.js kopyanın
 * görünen alanını soldan sağa açar (bant "çizilir"). Hareket yoksa bant baştan tam görünür. Kopya ekran
 * okuyucudan gizlidir, metin bir kez okunur. Metin satır sonunda bölünebilir: kopya aynı genişlikte durur.
 *
 * `onView`: sayfa açılışında değil, metin ekrana girince çizilir (sayfanın aşağısındaki vurgular için).
 */
export function Marker({ children, onView = false }: { children: string; onView?: boolean }) {
  const ink = useRef<HTMLSpanElement>(null);
  const box = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const el = ink.current;
    if (!el || !canAnimate()) return undefined;
    el.style.clipPath = 'inset(0 100% 0 0)';
    let anim: ReturnType<typeof animate> | undefined;
    const draw = () => {
      anim = animate(el, {
        clipPath: ['inset(0 100% 0 0)', 'inset(0 0% 0 0)'],
        duration: 1000,
        delay: onView ? 150 : 450,
        ease: 'inOutQuart',
      });
    };
    let observer: IntersectionObserver | undefined;
    if (onView && box.current) {
      observer = new IntersectionObserver(
        ([entry]) => {
          if (!entry?.isIntersecting) return;
          observer?.disconnect();
          draw();
        },
        { threshold: 0.6 },
      );
      observer.observe(box.current);
    } else {
      draw();
    }
    return () => {
      observer?.disconnect();
      anim?.revert();
      el.style.clipPath = '';
    };
  }, [onView]);

  return (
    <mark ref={box} className="relative inline-block bg-transparent text-inherit">
      <span
        ref={ink}
        aria-hidden="true"
        className="highlight pointer-events-none absolute inset-0 text-transparent select-none"
      >
        {children}
      </span>
      <span className="relative">{children}</span>
    </mark>
  );
}
