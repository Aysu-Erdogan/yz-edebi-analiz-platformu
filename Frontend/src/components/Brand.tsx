import { useState } from 'react';
import TechText from './TechText';

/** Tema değişkenini canvas'ın anlayacağı düz renge çevirir (canvas CSS değişkeni okuyamaz). */
function themeColor(name: string): string | undefined {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || undefined;
}

/**
 * Site adı: React Bits TechText ile harf harf yazılır, bir çerçeve harflerin üstünde kendi kendine gezer.
 * Seçili harfin içi boşalır. 1 piksellik çizgide "z"nin çapraz çizgisi griye kaynaşıp okunmuyordu: çizgi 1,6
 * piksel, logo biraz daha büyük. Kesik çizgi küçük boyutta harfleri bozuk gösterdiği için çizgi düz.
 * Canvas çizilemezse (eski tarayıcı, testler) yazı görünmez ama bağlantının adı yine "Nazire"dir.
 */
export function Brand() {
  const [colors] = useState(() => ({
    ink: themeColor('--color-ink'),
    info: themeColor('--color-info'),
  }));
  return (
    <TechText
      text="Nazire"
      fontFamily="'Lora Variable', Georgia, serif"
      fontWeight={600}
      fontSize={32}
      letterSpacing={0.01}
      color={colors.ink}
      accentColor={colors.info}
      reveal="letter"
      lineStyle="solid"
      strokeWidth={1.6}
      specks={3}
      labels={false}
      intro="type"
      introDuration={1.2}
      speed={0.35}
    />
  );
}
