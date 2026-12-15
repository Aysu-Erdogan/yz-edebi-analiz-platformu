import type { Db } from '../lib/prisma.js';
import {
  SETTING_KEYS,
  type SettingKey,
  type SettingsRepository,
  type SiteSettings,
} from './settings.repository.js';

/** MySQL (Prisma) site ayarları: anahtar başına bir satır. */
export class PrismaSettingsRepository implements SettingsRepository {
  constructor(private readonly db: Db) {}

  async all(): Promise<SiteSettings> {
    const rows = await this.db.siteSetting.findMany({ where: { key: { in: [...SETTING_KEYS] } } });
    return Object.fromEntries(rows.map((r) => [r.key, r.value])) as SiteSettings;
  }

  async apply(set: SiteSettings, remove: SettingKey[]): Promise<void> {
    await this.db.$transaction([
      ...Object.entries(set).map(([key, value]) =>
        this.db.siteSetting.upsert({
          where: { key },
          create: { key, value },
          update: { value },
        }),
      ),
      this.db.siteSetting.deleteMany({ where: { key: { in: remove } } }),
    ]);
  }

  async clear(): Promise<void> {
    await this.db.siteSetting.deleteMany({});
  }
}
