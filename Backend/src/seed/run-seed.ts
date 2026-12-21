import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../lib/prisma.js';
import { PrismaPromptTemplateRepository } from '../repositories/prisma-prompt-template.repository.js';
import { PrismaRubricRepository } from '../repositories/prisma-rubric.repository.js';
import { createPromptTemplateService } from '../services/prompt-template.service.js';
import { createRubricService } from '../services/rubric.service.js';
import { loadDemo } from './demo-data.js';
import { seedModels } from './model-seed.js';
import { seedPrompts } from './prompt-seed.js';
import { seedRubrics } from './rubric-seed.js';

// src/seed ve dist/seed aynı derinlikte: iki yerden de prisma/seed-data'ya çıkar (Docker'da /app/prisma).
const SEED_DIR = fileURLToPath(new URL('../../prisma/seed-data/', import.meta.url));
export const DEMO_FILE = join(SEED_DIR, 'demo', 'demo-veri.json');

const readJsonDir = (dir: string): unknown[] =>
  readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as unknown);

export interface SeedResult {
  rubrics: { created: number; skipped: number };
  models: { created: number; skipped: number };
  prompts: { created: number; skipped: number };
  demo?: { created: number; skipped: number };
}

/**
 * Taslak rubrik v0.1'i (şiir, hikâye, deneme), karşılaştırılan model listesini (ADR 0010) ve komut şablonlarını
 * yükler; `demo` istenirse demo verisini de (ADR 0018). Hepsi tekrar çalıştırılabilir ve var olan kayda dokunmaz.
 */
export async function runSeeds(
  db: Db,
  options: { demo?: boolean } = {},
  log: (line: string) => void = () => {},
): Promise<SeedResult> {
  const rubrics = await seedRubrics(
    createRubricService(new PrismaRubricRepository(db)),
    readJsonDir(join(SEED_DIR, 'rubrics', 'v0.1-taslak')),
  );
  log(`Rubrik seed: ${rubrics.created} yüklendi, ${rubrics.skipped} zaten vardı.`);

  const models = await seedModels(
    db,
    JSON.parse(readFileSync(join(SEED_DIR, 'models.json'), 'utf8')) as unknown[],
  );
  log(`Model seed: ${models.created} yüklendi, ${models.skipped} zaten vardı.`);

  const prompts = await seedPrompts(
    createPromptTemplateService(new PrismaPromptTemplateRepository(db)),
    readJsonDir(join(SEED_DIR, 'prompts')),
  );
  log(`Şablon seed: ${prompts.created} yüklendi, ${prompts.skipped} zaten vardı.`);

  const result: SeedResult = { rubrics, models, prompts };
  if (options.demo) {
    result.demo = await loadDemo(db, JSON.parse(readFileSync(DEMO_FILE, 'utf8')));
    log(`Demo verisi: ${result.demo.created} metin yüklendi, ${result.demo.skipped} zaten vardı.`);
  }
  return result;
}
