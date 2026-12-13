import { describe, expect, it } from 'vitest';
import { assertLocalUrl, percentile } from '../scripts/load-stats.js';

describe('percentile', () => {
  const samples = Array.from({ length: 100 }, (_, i) => i + 1);

  it('en yakın sıra yöntemiyle yüzdeliği bulur', () => {
    expect(percentile(samples, 50)).toBe(50);
    expect(percentile(samples, 95)).toBe(95);
    expect(percentile(samples, 99)).toBe(99);
    expect(percentile(samples, 100)).toBe(100);
  });

  it('sıralı olmayan örnekte de çalışır ve girdiyi değiştirmez', () => {
    const shuffled = [30, 10, 20];
    expect(percentile(shuffled, 50)).toBe(20);
    expect(shuffled).toEqual([30, 10, 20]);
  });

  it('tek örnekte o örneği, boş örnekte 0 döner', () => {
    expect(percentile([7], 99)).toBe(7);
    expect(percentile([], 95)).toBe(0);
  });
});

describe('assertLocalUrl', () => {
  it.each(['http://127.0.0.1:3000', 'http://localhost:3100/', 'http://[::1]:3000'])(
    'yerel adresi kabul eder: %s',
    (value) => {
      expect(assertLocalUrl(value).hostname.length).toBeGreaterThan(0);
    },
  );

  it.each(['http://example.com', 'http://192.168.1.5:3000', 'https://api.nazire.example'])(
    'yerel olmayan adresi reddeder: %s',
    (value) => {
      expect(() => assertLocalUrl(value)).toThrow('yalnızca yerel');
    },
  );

  it('geçersiz adresi reddeder', () => {
    expect(() => assertLocalUrl('adres değil')).toThrow('geçerli bir adres');
  });
});
