import { readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

/** `:id` ve `{id}` yazımlarını aynı biçime getirir. */
export const norm = (path: string) => path.replace(/:([A-Za-z]+)/g, '{$1}');

// shortcut: uçlar kaynak metinden okunur (router.get('/yol', ...)), değişkenle ya da şablonla kurulan yol görünmez;
// uçlar dinamik kurulmaya başlarsa Express yönlendiricisinden okunur.
/** `src/routes` altındaki uçlar, `YÖNTEM /yol` biçiminde. */
export function routesInCode(): Set<string> {
  const dir = resolve(here, '../src/routes');
  const found = new Set<string>();
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.ts'))) {
    const text = readFileSync(resolve(dir, file), 'utf8');
    for (const m of text.matchAll(/\brouter\.(get|post|put|patch|delete)\(\s*'([^']+)'/g)) {
      found.add(`${m[1]!.toUpperCase()} ${norm(m[2]!)}`);
    }
  }
  return found;
}
