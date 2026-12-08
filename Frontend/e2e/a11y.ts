import { createRequire } from 'node:module';
import { expect, type Page } from '@playwright/test';
import type axe from 'axe-core';

const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');

/**
 * Sayfayı gerçek tarayıcıda axe-core ile denetler. src/test/axe.ts ile aynı kural etiketleri; farkı:
 * jsdom'da kapalı olan renk kontrastı ve kaydırılabilir alan kuralları burada **açıktır** (rapor 3.14).
 */
export async function expectNoA11yViolations(page: Page): Promise<void> {
  await page.addScriptTag({ path: axePath });
  const results = await page.evaluate(() =>
    (window as unknown as { axe: typeof axe }).axe.run(document, {
      runOnly: {
        type: 'tag',
        values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'],
      },
    }),
  );
  const messages = results.violations.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.help}\n${v.nodes.map((n) => `    ${n.html.slice(0, 120)}`).join('\n')}`,
  );
  // Başarısızlıkta ihlaller okunur biçimde görünsün.
  expect(messages, `\n${messages.join('\n')}`).toEqual([]);
}
