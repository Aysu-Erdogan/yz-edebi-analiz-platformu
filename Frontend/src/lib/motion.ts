/** Hareket ancak tarayıcı destekliyorsa ve kullanıcı "hareketi azalt" demediyse; testlerde (jsdom) hep kapalı. */
export const canAnimate = (): boolean =>
  typeof window.matchMedia === 'function' &&
  typeof IntersectionObserver === 'function' &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
