import { describe, expect, it } from 'vitest';
import { demoSchema } from '../src/seed/demo-data.js';

const evaluation = {
  evaluatorRef: 'deepseek/deepseek-flash',
  rubricVersion: '0.1-taslak',
  promptVersion: 'v1',
  replicateNo: 1,
  totalScore: 75,
  rawResponse: { usage: { latencyMs: 900 } },
  createdAt: '2026-11-24T10:00:00.000Z',
  scores: [{ criterionKey: 'imgeGucu', score: 4, comment: 'iyi' }],
};
const text = {
  genre: 'siir',
  theme: 'Doğa',
  body: 'bir şiir',
  createdAt: '2026-11-24T10:00:00.000Z',
  generation: {
    provider: 'anthropic',
    modelId: 'claude-sonnet-5-5',
    promptVersion: 'v1',
    replicateNo: 1,
    params: {},
    inputTokens: 1,
    outputTokens: 2,
    latencyMs: 3,
    createdAt: '2026-11-24T10:00:00.000Z',
    completedAt: null,
  },
  evaluations: [evaluation],
};
const valid = { version: 1, note: 'not', texts: [text] };

describe('demoSchema', () => {
  it('geçerli demo verisini kabul eder', () => {
    expect(demoSchema.safeParse(valid).success).toBe(true);
  });

  it.each([
    ['bilinmeyen sürüm', { ...valid, version: 2 }],
    ['metin yok', { ...valid, texts: [] }],
    ['bilinmeyen alan (yazım hatası sessizce geçmez)', { ...valid, extra: 1 }],
    ['bilinmeyen tür', { ...valid, texts: [{ ...text, genre: 'roman' }] }],
    ['boş metin', { ...valid, texts: [{ ...text, body: '' }] }],
    [
      'bilinmeyen sağlayıcı',
      { ...valid, texts: [{ ...text, generation: { ...text.generation, provider: 'x' } }] },
    ],
    ['tarih biçimi bozuk', { ...valid, texts: [{ ...text, createdAt: '24 Kasım' }] }],
    [
      'tekrar numarası 0',
      { ...valid, texts: [{ ...text, evaluations: [{ ...evaluation, replicateNo: 0 }] }] },
    ],
    [
      'puansız değerlendirme',
      { ...valid, texts: [{ ...text, evaluations: [{ ...evaluation, scores: [] }] }] },
    ],
  ])('reddeder: %s', (_name, data) => {
    expect(demoSchema.safeParse(data).success).toBe(false);
  });
});
