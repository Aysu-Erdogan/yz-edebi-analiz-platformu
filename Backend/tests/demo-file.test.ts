import { readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { demoSchema } from '../src/seed/demo-data.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../prisma/seed-data');
const read = (path: string): unknown => JSON.parse(readFileSync(resolve(root, path), 'utf8'));
const readDir = (dir: string): unknown[] =>
  readdirSync(resolve(root, dir))
    .filter((f) => f.endsWith('.json'))
    .map((f) => read(`${dir}/${f}`));

const rawDemo = read('demo/demo-veri.json');
const demo = demoSchema.parse(rawDemo);
const models = read('models.json') as { provider: string; modelId: string }[];
const prompts = readDir('prompts') as { kind: string; version: string }[];
const rubrics = readDir('rubrics/v0.1-taslak') as {
  genre: string;
  version: string;
  criteria: { key: string }[];
}[];

describe('demo veri dosyası (prisma/seed-data/demo/demo-veri.json)', () => {
  it('çekirdek veri seti tam: her tür ve Aşk/Doğa/Teknoloji teması için üç yazar model, her biri üç metin', () => {
    for (const genre of ['siir', 'hikaye', 'deneme']) {
      for (const theme of ['Aşk', 'Doğa', 'Teknoloji']) {
        const mine = demo.texts.filter((t) => t.genre === genre && t.theme === theme);
        const authors = new Set(
          mine.map((t) => `${t.generation.provider}/${t.generation.modelId}`),
        );
        expect(mine, `${genre}/${theme}`).toHaveLength(3);
        expect(authors.size, `${genre}/${theme}`).toBe(3);
      }
    }
  });

  it('başvurduğu model, şablon ve rubrik tohumda vardır (yüklemede "tohum yok" hatası çıkmaz)', () => {
    const modelKeys = new Set(models.map((m) => `${m.provider}/${m.modelId}`));
    const promptKeys = new Set(prompts.map((p) => `${p.kind}:${p.version}`));
    const rubricKeys = new Set(rubrics.map((r) => `${r.genre}:${r.version}`));
    for (const t of demo.texts) {
      expect(modelKeys).toContain(`${t.generation.provider}/${t.generation.modelId}`);
      expect(promptKeys).toContain(`generate:${t.generation.promptVersion}`);
      for (const e of t.evaluations) {
        expect(promptKeys).toContain(`judge:${e.promptVersion}`);
        expect(rubricKeys).toContain(`${t.genre}:${e.rubricVersion}`);
      }
    }
  });

  it("her değerlendirmenin puan anahtarları rubriğin kriterleriyle birebir aynı, toplam 0-100'dür", () => {
    for (const t of demo.texts) {
      for (const e of t.evaluations) {
        const rubric = rubrics.find((r) => r.genre === t.genre && r.version === e.rubricVersion)!;
        expect(e.scores.map((s) => s.criterionKey).sort()).toEqual(
          rubric.criteria.map((c) => c.key).sort(),
        );
        expect(e.totalScore).toBeGreaterThanOrEqual(0);
        expect(e.totalScore).toBeLessThanOrEqual(100);
      }
    }
  });

  it('aynı tür, tema ve gövdeli iki metin yoktur (yükleme tekrarında biri atlanırdı)', () => {
    const keys = demo.texts.map((t) => `${t.genre}|${t.theme}|${t.body}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('API anahtarı ya da e-posta benzeri bir şey içermez', () => {
    expect(JSON.stringify(rawDemo)).not.toMatch(/sk-[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|@/);
  });
});
