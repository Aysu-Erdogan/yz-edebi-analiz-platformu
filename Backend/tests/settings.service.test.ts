import { describe, expect, it } from 'vitest';
import { createSettingsService, trashMonthsOf } from '../src/services/settings.service.js';
import { fakeSettingsRepo } from './settings-helpers.js';

const setup = (initial = {}) => {
  const repo = fakeSettingsRepo(initial);
  return { repo, service: createSettingsService({ settings: repo }) };
};

describe('site ayarları: yazma', () => {
  it('metinleri kırpıp, renkleri küçük harfe çevirip saklar; yanıt tüm ayarları verir', async () => {
    const { service, repo } = setup();
    const out = await service.update({
      baslik: '  Dört kalem, ',
      vurguluKisim: 'tek hakem!',
      dugmeRengi: '#B4561A',
    });
    expect(repo.stored).toEqual({
      baslik: 'Dört kalem,',
      vurguluKisim: 'tek hakem!',
      dugmeRengi: '#b4561a',
    });
    expect(out).toEqual(repo.stored);
  });

  it('gönderilmeyen ayara dokunmaz', async () => {
    const { service, repo } = setup({ ustYazi: 'Eski', vurguRengi: '#eded1c' });
    await service.update({ baslik: 'Yeni' });
    expect(repo.stored).toEqual({ ustYazi: 'Eski', vurguRengi: '#eded1c', baslik: 'Yeni' });
  });

  it('null ya da boş metin ayarı siler (varsayılana döner)', async () => {
    const { service, repo } = setup({ baslik: 'A', aciklama: 'B', dugmeRengi: '#b4561a' });
    await service.update({ baslik: null, aciklama: '   ', dugmeRengi: null });
    expect(repo.stored).toEqual({});
  });

  it('düz metindir: HTML olduğu gibi saklanır (arayüz kaçırarak basar)', async () => {
    const { service, repo } = setup();
    await service.update({ baslik: '<b>kalın</b> & "tırnak"' });
    expect(repo.stored.baslik).toBe('<b>kalın</b> & "tırnak"');
  });

  it('izin verilmeyen anahtar, boş gövde ve metin olmayan değer reddedilir; hiçbir şey yazılmaz', async () => {
    const { service, repo } = setup({ baslik: 'Eski' });
    for (const body of [
      { arkaplan: '#000000' },
      { baslik: 'Yeni', css: 'body{}' },
      {},
      { baslik: 5 },
      { baslik: ['a'] },
      null,
      'metin',
    ]) {
      await expect(service.update(body)).rejects.toThrow();
    }
    expect(repo.stored).toEqual({ baslik: 'Eski' });
  });

  it('metin uzunluk sınırını ve satır sonu / denetim karakterini reddeder', async () => {
    const { service, repo } = setup();
    await expect(service.update({ baslik: 'a'.repeat(81) })).rejects.toThrow();
    await expect(service.update({ aciklama: 'a'.repeat(301) })).rejects.toThrow();
    await expect(service.update({ baslik: 'iki\nsatır' })).rejects.toThrow();
    await expect(service.update({ aciklama: 'sekme\there' })).rejects.toThrow();
    await service.update({ baslik: 'a'.repeat(80), aciklama: 'b'.repeat(300) });
    expect(repo.stored.baslik).toHaveLength(80);
    expect(repo.stored.aciklama).toHaveLength(300);
  });

  it('renk #rrggbb olmalı', async () => {
    const { service, repo } = setup();
    for (const color of ['red', '#fff', '#12345g', '#1234567', 'b4561a', 'rgb(0,0,0)', '']) {
      await expect(service.update({ dugmeRengi: color })).rejects.toThrow();
    }
    expect(repo.stored).toEqual({});
  });

  it('düğme rengi beyaz yazıyla en az 4,5:1 olmalı; vurgu rengi koyu yazıyla', async () => {
    const { service, repo } = setup();
    // Sarı düğme beyaz yazıyla okunmaz; koyu mavi vurgu koyu yazıyla okunmaz.
    await expect(service.update({ dugmeRengi: '#ffcc00' })).rejects.toThrow(/kontrast/i);
    await expect(service.update({ dugmeRengi: '#ce6618' })).rejects.toThrow(/kontrast/i);
    await expect(service.update({ vurguRengi: '#000080' })).rejects.toThrow(/kontrast/i);
    expect(repo.stored).toEqual({});
    // Sitenin kendi renkleri geçer: varsayılana dönerken kaydetmek reddedilmez.
    await service.update({ dugmeRengi: '#b4561a', vurguRengi: '#eded1c' });
    expect(repo.stored).toEqual({ dugmeRengi: '#b4561a', vurguRengi: '#eded1c' });
  });

  it('çöp süresi (ay) yalnızca 1, 3 ya da 6 olabilir; null varsayılana döndürür (ADR 0016)', async () => {
    const { service, repo } = setup();
    for (const months of ['1', '3', '6']) {
      await service.update({ copSuresiAy: months });
      expect(repo.stored.copSuresiAy).toBe(months);
    }
    for (const bad of ['2', '12', '0', '', 'altı', 3, ['3']]) {
      await expect(service.update({ copSuresiAy: bad })).rejects.toThrow();
    }
    expect(repo.stored.copSuresiAy).toBe('6'); // reddedilenler dokunmadı
    await service.update({ copSuresiAy: null });
    expect(repo.stored).toEqual({});
  });

  it('bir alan geçersizse hiçbiri yazılmaz (hepsi ya da hiçbiri)', async () => {
    const { service, repo } = setup();
    await expect(service.update({ baslik: 'Geçerli', dugmeRengi: '#ffcc00' })).rejects.toThrow();
    expect(repo.stored).toEqual({});
  });
});

describe('çöp süresi okuma', () => {
  it('kayıtlı süreyi sayıya çevirir; ayar yoksa ya da bozuksa varsayılanı verir', () => {
    expect(trashMonthsOf({ copSuresiAy: '6' }, 3)).toBe(6);
    expect(trashMonthsOf({ copSuresiAy: '1' }, 3)).toBe(1);
    expect(trashMonthsOf({}, 3)).toBe(3);
    expect(trashMonthsOf({ copSuresiAy: '99' }, 3)).toBe(3);
  });
});

describe('site ayarları: okuma ve sıfırlama', () => {
  it('yalnızca kaydedilmiş ayarları verir (varsayılanlar arayüzdedir)', async () => {
    const { service } = setup({ baslik: 'A' });
    expect(await service.get()).toEqual({ baslik: 'A' });
    expect(await setup().service.get()).toEqual({});
  });

  it('sıfırlama tüm ayarları siler', async () => {
    const { service, repo } = setup({ baslik: 'A', dugmeRengi: '#b4561a' });
    await service.reset();
    expect(repo.stored).toEqual({});
  });
});
