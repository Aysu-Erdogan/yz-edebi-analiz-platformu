import { readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * docs/openapi.yaml ile sunucudaki gerçek uçlar ayrışırsa derleme kırılır: belgede olup kodda olmayan uç jüriye
 * 404 verir, kodda olup belgede olmayan uç kimsenin bilmediği bir uçtur.
 */
const here = dirname(fileURLToPath(import.meta.url));

const norm = (path: string) => path.replace(/:([A-Za-z]+)/g, '{$1}');

// shortcut: uçlar kaynak metinden okunur (router.get('/yol', ...)), değişkenle ya da şablonla kurulan yol görünmez;
// uçlar dinamik kurulmaya başlarsa Express yönlendiricisinden okunur.
function routesInCode(): Set<string> {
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

// shortcut: OpenAPI satır satır okunur (iki boşluk girintili yol, dört boşluk girintili yöntem); YAML ayrıştırıcısı
// eklenmedi. Belge biçimi değişir ve yollar görünmez olursa ayrıştırıcı eklenir (boş küme koruması bunu yakalar).
function routesInDoc(): Set<string> {
  const lines = readFileSync(resolve(here, '../../docs/openapi.yaml'), 'utf8').split(/\r?\n/);
  const found = new Set<string>();
  let path = '';
  let inPaths = false;
  for (const line of lines) {
    if (/^paths:/.test(line)) inPaths = true;
    else if (/^\S/.test(line)) inPaths = false;
    if (!inPaths) continue;
    const p = line.match(/^ {2}(\/\S*):\s*$/);
    if (p) path = p[1]!;
    const method = line.match(/^ {4}(get|post|put|patch|delete):\s*$/);
    if (method && path) found.add(`${method[1]!.toUpperCase()} ${norm(path)}`);
  }
  return found;
}

// Aynı bileşen adı iki kez tanımlanırsa YAML geçersizdir (eski belgede `Job` iki kez vardı) ve araçlar sessizce
// sonuncuyu alır. Bileşenler `components:` altında dört boşluk girintilidir.
function duplicateComponents(): string[] {
  const lines = readFileSync(resolve(here, '../../docs/openapi.yaml'), 'utf8').split(/\r?\n/);
  const seen = new Set<string>();
  const dup: string[] = [];
  let section = '';
  let inComponents = false;
  for (const line of lines) {
    if (/^components:/.test(line)) inComponents = true;
    else if (/^\S/.test(line)) inComponents = false;
    if (!inComponents) continue;
    const s = line.match(/^ {2}([A-Za-z]+):\s*$/);
    if (s) section = s[1]!;
    const c = line.match(/^ {4}([A-Za-z]+):/);
    if (c) {
      const name = `${section}/${c[1]}`;
      if (seen.has(name)) dup.push(name);
      seen.add(name);
    }
  }
  return dup;
}

describe('docs/openapi.yaml ile sunucu uçları', () => {
  const code = routesInCode();
  const doc = routesInDoc();

  it('uçlar gerçekten okunabildi (boş kümeyle sahte geçiş yok)', () => {
    expect(code.size).toBeGreaterThan(20);
    expect(doc.size).toBeGreaterThan(20);
  });

  it('kodda bağlı her uç belgede var', () => {
    expect([...code].filter((r) => !doc.has(r)).sort()).toEqual([]);
  });

  it('belgedeki her uç kodda bağlı (404 veren uç yok)', () => {
    expect([...doc].filter((r) => !code.has(r)).sort()).toEqual([]);
  });

  it('hiçbir bileşen adı iki kez tanımlanmaz', () => {
    expect(duplicateComponents()).toEqual([]);
  });
});
