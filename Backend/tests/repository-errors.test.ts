import { describe, expect, it, vi } from 'vitest';
import { Prisma } from '../src/generated/prisma/client.js';
import type { Db } from '../src/lib/prisma.js';
import { PrismaPromptTemplateRepository } from '../src/repositories/prisma-prompt-template.repository.js';
import { PrismaProviderModelRepository } from '../src/repositories/prisma-provider-model.repository.js';
import { PrismaUserRepository } from '../src/repositories/prisma-user.repository.js';

/** Veritabanı yok: yalnızca depoların hata yollarını, elle kurulmuş sahte Db ile dener. */
const stub = (parts: object) => parts as unknown as Db;
/** "Yinelenen kayıt" (P2002) dışında bir Prisma hatası. */
const other = new Prisma.PrismaClientKnownRequestError('başka hata', {
  code: 'P2025',
  clientVersion: 'test',
});

describe('veri depoları: hata yolları (sahte Db ile)', () => {
  it('kullanıcı: yinelenen dışındaki hata olduğu gibi yukarı atılır', async () => {
    const repo = new PrismaUserRepository(
      stub({ user: { create: vi.fn().mockRejectedValue(other) } }),
    );
    await expect(
      repo.create({ email: 'a@example.com', passwordHash: 'özet', role: 'member' }),
    ).rejects.toBe(other);
  });

  it('kullanıcı: findAll kimliğe göre artan sırayla getirir', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    await new PrismaUserRepository(stub({ user: { findMany } })).findAll();
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ orderBy: { id: 'asc' } }));
  });

  it('komut şablonu: yinelenen dışındaki hata olduğu gibi yukarı atılır', async () => {
    const repo = new PrismaPromptTemplateRepository(
      stub({ promptTemplate: { create: vi.fn().mockRejectedValue(other) } }),
    );
    await expect(
      repo.create({ kind: 'judge', version: 1, body: 'metin' } as unknown as Parameters<
        PrismaPromptTemplateRepository['create']
      >[0]),
    ).rejects.toBe(other);
  });

  const row = (over: object) => ({
    id: 1,
    provider: 'anthropic',
    modelId: 'm',
    displayName: 'Model',
    active: true,
    defaultParams: {},
    ...over,
  });
  const models = (rows: object[]) =>
    new PrismaProviderModelRepository(
      stub({ providerModel: { findMany: vi.fn().mockResolvedValue(rows) } }),
    );

  it('model: bilinmeyen sağlayıcılı kayıt sessizce geçilmez, hata verir', async () => {
    await expect(models([row({ provider: 'bilinmeyen' })]).findByIds([1])).rejects.toThrow(
      'bilinmeyen sağlayıcı',
    );
  });

  it('model: geçersiz varsayılan ayarlı kayıt sessizce geçilmez, hata verir', async () => {
    await expect(
      models([row({ defaultParams: { maxTokens: 'çok' } })]).findActiveByProvider('anthropic'),
    ).rejects.toThrow('varsayılan ayarlar geçersiz');
  });
});
