import type {
  SettingKey,
  SettingsRepository,
  SiteSettings,
} from '../src/repositories/settings.repository.js';

/** Bellekte çalışan ayar deposu; saklanan değerler `stored` içinde görülür. */
export function fakeSettingsRepo(initial: SiteSettings = {}): SettingsRepository & {
  stored: SiteSettings;
} {
  const stored: SiteSettings = { ...initial };
  return {
    stored,
    all: async () => ({ ...stored }),
    apply: async (set: SiteSettings, remove: SettingKey[]) => {
      Object.assign(stored, set);
      for (const key of remove) delete stored[key];
    },
    clear: async () => {
      for (const key of Object.keys(stored)) delete stored[key as SettingKey];
    },
  };
}
