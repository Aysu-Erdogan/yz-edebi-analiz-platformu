import { describe, expect, it } from 'vitest';
import { contrastRatio } from '../src/lib/contrast.js';

describe('contrastRatio (WCAG 2.x)', () => {
  it('siyah ve beyaz 21:1, aynı renk 1:1; sıra fark etmez', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 5);
    expect(contrastRatio('#336699', '#336699')).toBeCloseTo(1, 5);
  });

  it("sitenin düğme rengi beyaz yazıyla 4,90:1 (ADR 0012); asıl turuncu 4,5'in altında", () => {
    expect(contrastRatio('#b4561a', '#ffffff')).toBeCloseTo(4.9, 1);
    expect(contrastRatio('#ce6618', '#ffffff')).toBeLessThan(4.5);
  });

  it('büyük ve küçük harf aynı sonucu verir', () => {
    expect(contrastRatio('#B4561A', '#FFFFFF')).toBeCloseTo(contrastRatio('#b4561a', '#ffffff'), 8);
  });
});
