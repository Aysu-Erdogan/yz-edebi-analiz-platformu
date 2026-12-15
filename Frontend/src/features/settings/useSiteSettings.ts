import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../../lib/api';
import { parseSettings, type SiteSettings } from './data';

export const SETTINGS_KEY = ['site-settings'] as const;

/** Herkese açık uçtan okur. Başarısızlık sorgu hatası olur (panel gösterir); site kendisi `useSiteSettings` ile varsayılana düşer. */
export function useSettingsQuery() {
  return useQuery({
    queryKey: SETTINGS_KEY,
    queryFn: async ({ signal }) =>
      parseSettings((await apiRequest<{ settings?: unknown }>('/settings', { signal })).settings),
  });
}

/** Kaydedilmiş ayarlar; yüklenirken ya da okunamazsa boş (varsayılanlar çalışır, site açılışı bloke olmaz). */
export function useSiteSettings(): SiteSettings {
  return useSettingsQuery().data ?? {};
}
