import { describe, expect, it } from 'vitest';
import {
  POLL_MS,
  buildTopics,
  durationText,
  isUnfinished,
  pollInterval,
  progressPercent,
} from './data';

describe('toplu iş yardımcıları', () => {
  it('konular, seçilen türler ile satır satır yazılan temaların çarpımıdır', () => {
    expect(buildTopics(['siir', 'hikaye'], 'Aşk\nDoğa')).toEqual([
      { genre: 'siir', theme: 'Aşk' },
      { genre: 'siir', theme: 'Doğa' },
      { genre: 'hikaye', theme: 'Aşk' },
      { genre: 'hikaye', theme: 'Doğa' },
    ]);
  });

  it('boş satırlar ve baştaki sondaki boşluklar atılır, yinelenen tema bir kez sayılır', () => {
    expect(buildTopics(['deneme'], '  Aşk  \n\n   \nAşk\r\nDoğa\n')).toEqual([
      { genre: 'deneme', theme: 'Aşk' },
      { genre: 'deneme', theme: 'Doğa' },
    ]);
  });

  it('tür ya da tema yoksa konu da yoktur', () => {
    expect(buildTopics([], 'Aşk')).toEqual([]);
    expect(buildTopics(['siir'], '  \n ')).toEqual([]);
  });

  it('ilerleme yüzdesi biten ve başarısız öğeleri sayar, 0-100 arasında kalır', () => {
    expect(progressPercent({ done: 3, failed: 1, total: 8 })).toBe(50);
    expect(progressPercent({ done: 0, failed: 0, total: 8 })).toBe(0);
    expect(progressPercent({ done: 0, failed: 0, total: 0 })).toBe(0);
    expect(progressPercent({ done: 9, failed: 3, total: 8 })).toBe(100);
    // %99,9 gibi değerler 100'e yuvarlanıp bitmemiş işi bitmiş göstermesin.
    expect(progressPercent({ done: 999, failed: 0, total: 1000 })).toBe(99);
  });

  it('yalnızca sırada ve çalışan iş bitmemiş sayılır', () => {
    expect(isUnfinished({ status: 'pending' })).toBe(true);
    expect(isUnfinished({ status: 'running' })).toBe(true);
    expect(isUnfinished({ status: 'succeeded' })).toBe(false);
    expect(isUnfinished({ status: 'failed' })).toBe(false);
  });

  it('liste yalnızca bitmemiş iş varken yoklanır (bitince ağa gereksiz istek gitmez)', () => {
    const job = (status: 'pending' | 'running' | 'succeeded' | 'failed') => ({ status });
    expect(pollInterval([job('succeeded'), job('running')])).toBe(POLL_MS);
    expect(pollInterval([job('pending')])).toBe(POLL_MS);
    expect(pollInterval([job('succeeded'), job('failed')])).toBe(false);
    expect(pollInterval([])).toBe(false);
    expect(pollInterval(undefined)).toBe(false);
  });

  it('süre metni bilinmeyeni saklamaz, saniye ve dakikayı ayırır', () => {
    expect(durationText(null)).toBe('bilinmiyor');
    expect(durationText(17_272.8)).toBe('yaklaşık 17 sn');
    expect(durationText(400)).toBe('1 saniyeden kısa');
    expect(durationText(150_000)).toBe('yaklaşık 3 dk');
    expect(durationText(3_900_000)).toBe('yaklaşık 1 sa 5 dk');
  });
});
