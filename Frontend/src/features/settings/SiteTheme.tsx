import { useEffect } from 'react';
import { useSiteSettings } from './useSiteSettings';

/** Kayıtlı iki rengi CSS değişkenlerine yazar; ayar yoksa değişkeni kaldırır (`index.css` varsayılanı geçer). */
export function SiteTheme() {
  const { dugmeRengi, vurguRengi } = useSiteSettings();
  useEffect(() => {
    const style = document.documentElement.style;
    const set = (name: string, value?: string) =>
      value ? style.setProperty(name, value) : style.removeProperty(name);
    set('--color-accent', dugmeRengi);
    set('--color-highlight', vurguRengi);
  }, [dugmeRengi, vurguRengi]);
  return null;
}
