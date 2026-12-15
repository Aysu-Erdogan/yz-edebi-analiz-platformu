/**
 * WCAG göreli parlaklık (sRGB). `hex`: `#rrggbb`.
 * shortcut: Backend/src/lib/contrast.ts ile aynı formül (iki kopya, aynı testlerle); sunucu esastır, burası
 * yalnızca kaydetmeden önce uyarır. Üçüncü bir kullanım çıkarsa ortak pakete taşı.
 */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** İki `#rrggbb` rengin WCAG kontrast oranı (1 ile 21 arası); sıra fark etmez. */
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
}
