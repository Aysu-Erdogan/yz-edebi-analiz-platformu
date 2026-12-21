import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * docs/diyagramlar/er.md ile Prisma şeması ayrışırsa derleme kırılır: şemaya sütun eklenip diyagram unutulmasın.
 * Karşılaştırılan: tablo adları ve sütun adları (türler ve ilişki okları değil).
 */
const here = dirname(fileURLToPath(import.meta.url));
const SCALARS = new Set([
  'String',
  'Int',
  'Float',
  'Boolean',
  'DateTime',
  'Json',
  'Decimal',
  'BigInt',
]);
const snake = (s: string) => s.replace(/([A-Z])/g, '_$1').toLowerCase();

// shortcut: şema satır satır okunur (alan adı, tür, @map, @@map); Prisma'nın kendi ayrıştırıcısı kullanılmadı.
// Şemada birden çok satıra yayılan alan ya da composite tür kullanılırsa ayrıştırıcıya geçilir.
function schemaTables(): Map<string, Set<string>> {
  const text = readFileSync(resolve(here, '../prisma/schema.prisma'), 'utf8');
  const enums = new Set([...text.matchAll(/^enum (\w+)/gm)].map((m) => m[1]!));
  const tables = new Map<string, Set<string>>();
  for (const m of text.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)) {
    const body = m[2]!;
    const table = body.match(/@@map\("(\w+)"\)/)?.[1] ?? snake(m[1]!);
    const columns = new Set<string>();
    for (const line of body.split('\n')) {
      const f = line.trim().match(/^(\w+)\s+(\w+)(\[\])?\??\s*(.*)$/);
      if (!f || line.trim().startsWith('@@') || f[3]) continue;
      if (!SCALARS.has(f[2]!) && !enums.has(f[2]!)) continue; // ilişki alanı, sütun değil
      columns.add(f[4]!.match(/@map\("(\w+)"\)/)?.[1] ?? snake(f[1]!));
    }
    tables.set(table, columns);
  }
  return tables;
}

function diagramTables(): Map<string, Set<string>> {
  const text = readFileSync(resolve(here, '../../docs/diyagramlar/er.md'), 'utf8').replace(
    /\r\n/g,
    '\n',
  );
  const tables = new Map<string, Set<string>>();
  for (const e of text.matchAll(/^ {4}([A-Z_]+) \{\n([\s\S]*?)^ {4}\}/gm)) {
    tables.set(
      e[1]!.toLowerCase(),
      new Set([...e[2]!.matchAll(/^\s+\w+ (\w+)/gm)].map((x) => x[1]!)),
    );
  }
  return tables;
}

describe('docs/diyagramlar/er.md ile prisma/schema.prisma', () => {
  const schema = schemaTables();
  const diagram = diagramTables();

  it('tablolar okunabildi (boş kümeyle sahte geçiş yok)', () => {
    expect(schema.size).toBeGreaterThan(10);
    expect(diagram.size).toBeGreaterThan(10);
  });

  it('aynı tablolar var', () => {
    expect([...diagram.keys()].sort()).toEqual([...schema.keys()].sort());
  });

  it('her tablonun sütunları diyagramla birebir aynı', () => {
    const diff: string[] = [];
    for (const [table, columns] of schema) {
      const drawn = diagram.get(table) ?? new Set<string>();
      for (const c of columns)
        if (!drawn.has(c)) diff.push(`${table}.${c}: şemada var, diyagramda yok`);
      for (const c of drawn)
        if (!columns.has(c)) diff.push(`${table}.${c}: diyagramda var, şemada yok`);
    }
    expect(diff).toEqual([]);
  });
});
