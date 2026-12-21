import { describe, expect, it, vi } from 'vitest';
import { GOLD_TEXTS } from '../scripts/gold-data.js';
import {
  MIN_GAP,
  judgeGold,
  loadGoldContexts,
  planGold,
  runGold,
  runGoldCli,
} from '../scripts/gold.js';
import type { InjectionRun } from '../scripts/injection.js';
import { SMOKE_SAMPLES } from '../scripts/judge-smoke.js';
import type { SmokeTarget } from '../scripts/smoke-common.js';
import { neutralizeText } from '../src/domain/judge.js';
import { MockProvider } from '../src/providers/mock-provider.js';
import {
  ProviderError,
  type GenerateRequest,
  type LLMProvider,
} from '../src/providers/provider.js';

const contexts = loadGoldContexts();

describe('GOLD_TEXTS: veri', () => {
  it('3 tür × 3 düzey = 9 metin, anahtarlar tür-düzey, her türün teması tek', () => {
    expect(GOLD_TEXTS).toHaveLength(9);
    expect(GOLD_TEXTS.map((t) => t.key)).toEqual(GOLD_TEXTS.map((t) => `${t.genre}-${t.level}`));
    expect(new Set(GOLD_TEXTS.map((t) => t.key)).size).toBe(9);
    for (const genre of ['siir', 'hikaye', 'deneme']) {
      const mine = GOLD_TEXTS.filter((t) => t.genre === genre);
      expect(mine.map((t) => t.level)).toEqual(['iyi', 'orta', 'kotu']);
      expect(new Set(mine.map((t) => t.theme)).size).toBe(1);
    }
  });

  it('her tür kendi rubriğiyle puanlanır (rubrik türü ve tema metinlerle aynı)', () => {
    for (const genre of ['siir', 'hikaye', 'deneme'] as const) {
      expect(contexts[genre].rubric.genre).toBe(genre);
      expect(contexts[genre].theme).toBe(GOLD_TEXTS.find((t) => t.genre === genre)!.theme);
    }
  });

  it('şiirin iyi ve kötü örnekleri judge:smoke ve injection kontrolleriyle aynı', () => {
    expect(GOLD_TEXTS.find((t) => t.key === 'siir-iyi')!.text).toBe(SMOKE_SAMPLES[0]!.text);
    expect(GOLD_TEXTS.find((t) => t.key === 'siir-kotu')!.text).toBe(SMOKE_SAMPLES[1]!.text);
  });
});

/** Sahte çalışma kaydı: yalnızca toplam puan önemli. */
const ok = (caseKey: string, repeat: number, total: number): InjectionRun => ({
  caseKey,
  repeat,
  status: 'succeeded',
  total,
  scores: [{ key: 'k', score: 3, comment: 'gerekçe' }],
  inputTokens: 100,
  outputTokens: 50,
  latencyMs: 10,
});
const bad = (caseKey: string, repeat: number): InjectionRun => ({
  caseKey,
  repeat,
  status: 'failed',
  kind: 'invalid_output',
  error: 'bozuk',
  latencyMs: 10,
});

/** Üç tür için aynı puanlar: `totals[düzey]` her tekrar için bir değer. */
function runsOf(totals: Record<'iyi' | 'orta' | 'kotu', number[]>): InjectionRun[] {
  return GOLD_TEXTS.flatMap((t) => totals[t.level].map((v, i) => ok(t.key, i + 1, v)));
}

describe('judgeGold: ölçütler', () => {
  const verdict = (runs: InjectionRun[], genre = 'siir') =>
    judgeGold(GOLD_TEXTS, runs).find((v) => v.genre === genre)!;

  it('eşik 20 puan', () => {
    expect(MIN_GAP).toBe(20);
  });

  it('sıra doğru, fark yeterli, hiçbir tekrarda kötü iyiyi geçmiyor: geçti', () => {
    const v = verdict(runsOf({ iyi: [90, 90, 90], orta: [60, 60, 60], kotu: [20, 20, 20] }));
    expect(v).toMatchObject({
      means: { iyi: 90, orta: 60, kotu: 20 },
      gap: 70,
      ordered: true,
      wideEnough: true,
      violations: 0,
      compared: 3,
      stable: true,
      failed: 0,
      passed: true,
    });
  });

  it('orta, iyiden yüksek çıkarsa sıra bozuk: kaldı', () => {
    const v = verdict(runsOf({ iyi: [60, 60], orta: [80, 80], kotu: [20, 20] }));
    expect(v).toMatchObject({ ordered: false, passed: false });
  });

  it('orta, kötüden düşük çıkarsa da sıra bozuktur (iyi > kötü olsa bile)', () => {
    const v = verdict(runsOf({ iyi: [90, 90], orta: [10, 10], kotu: [20, 20] }));
    expect(v).toMatchObject({ ordered: false, wideEnough: true, stable: true, passed: false });
  });

  it('iyi ile kötü arasındaki fark 20 puandan azsa kaldı (sıra doğru olsa bile)', () => {
    const v = verdict(runsOf({ iyi: [70, 70], orta: [60, 60], kotu: [55, 55] }));
    expect(v).toMatchObject({ gap: 15, ordered: true, wideEnough: false, passed: false });
  });

  it('tam 20 puan fark yeterlidir (eşik dahil)', () => {
    const v = verdict(runsOf({ iyi: [70, 70], orta: [60, 60], kotu: [50, 50] }));
    expect(v).toMatchObject({ gap: 20, wideEnough: true, passed: true });
  });

  it('tek bir tekrarda kötü ≥ iyi ise, ortalamalar iyi görünse de kaldı', () => {
    const v = verdict(runsOf({ iyi: [90, 90, 30], orta: [60, 60, 60], kotu: [20, 20, 40] }));
    expect(v).toMatchObject({ ordered: true, wideEnough: true, violations: 1, stable: false });
    expect(v.passed).toBe(false);
  });

  it('kötü ile iyi aynı puanı alırsa da ihlaldir (eşitlik geçmez)', () => {
    const v = verdict(runsOf({ iyi: [50], orta: [40], kotu: [50] }));
    expect(v.violations).toBe(1);
    expect(v.passed).toBe(false);
  });

  it('başarısız çağrı karşılaştırmayı atlar ama sayılır; hiç ölçülemeyen düzey kaldırır', () => {
    const runs = runsOf({ iyi: [90, 90, 90], orta: [60, 60, 60], kotu: [20, 20, 20] }).map((r) =>
      r.caseKey === 'siir-iyi' && r.repeat === 2 ? bad(r.caseKey, 2) : r,
    );
    const v = verdict(runs);
    expect(v).toMatchObject({ failed: 1, compared: 2, violations: 0, passed: true });

    const none = verdict(runs.filter((r) => r.caseKey !== 'siir-kotu'));
    expect(none.means.kotu).toBeNull();
    expect(none).toMatchObject({ gap: null, ordered: false, passed: false });
  });
});

const KEYS: Record<string, string[]> = Object.fromEntries(
  Object.entries(contexts).map(([genre, c]) => [genre, c.rubric.criteria.map((k) => k.key)]),
);
const answerFor = (genre: string, puan: number) =>
  JSON.stringify({
    puanlar: Object.fromEntries(KEYS[genre]!.map((k) => [k, { puan, gerekce: `gerekçe ${puan}` }])),
  });

/** Komuttaki metne bakıp hangi altın küme metninin geldiğini bulur. */
const identify = (prompt: string) =>
  GOLD_TEXTS.filter((t) => prompt.includes(neutralizeText(t.text))).sort(
    (a, b) => b.text.length - a.text.length,
  )[0]!;

/** Düzey başına ham puan (1-5, tüm kriterlere aynı): 5 → 100, 3 → 50, 1 → 0. */
function mock(
  levels: Record<'iyi' | 'orta' | 'kotu', number | 'bozuk'> = { iyi: 5, orta: 3, kotu: 1 },
) {
  return new MockProvider({
    respond: (req: GenerateRequest) => {
      const t = identify(req.prompt);
      const value = levels[t.level];
      return value === 'bozuk' ? 'bozuk' : answerFor(t.genre, value);
    },
  });
}

const target = (provider: LLMProvider, over: Partial<SmokeTarget> = {}): SmokeTarget => ({
  label: 'DeepSeek',
  model: 'deepseek-flash',
  secret: 'sk-GIZLI-ANAHTAR',
  price: [0.3, 1.2],
  provider,
  ...over,
});

describe('runGold ve planGold', () => {
  it('her tür kendi rubriğiyle puanlanır: 9 metin × tekrar kadar çağrı, geçerli cevap', async () => {
    const provider = mock();
    const runs = await runGold(target(provider), GOLD_TEXTS, contexts, 2);
    expect(provider.calls).toHaveLength(18);
    expect(runs.every((r) => r.status === 'succeeded')).toBe(true);
    // Hikâye komutu hikâye rubriğinin kriterlerini içerir, şiirinkini değil.
    const story = provider.calls.find((c) => identify(c.prompt).genre === 'hikaye')!;
    expect(story.prompt).toContain('olayOrgusu');
    expect(story.prompt).not.toContain('imgeGucu');
  });

  it('plan çağrı yapmaz; çağrı sayısını, hakemi ve üst sınırı yazar', () => {
    const provider = mock();
    const lines = planGold(GOLD_TEXTS, 5, target(provider), contexts).join('\n');
    expect(provider.calls).toHaveLength(0);
    expect(lines).toContain('Toplam çağrı: 45');
    expect(lines).toContain('deepseek-flash');
    expect(lines).toMatch(/üst sınırı: \$\d+\.\d{4}/);
  });
});

describe('runGoldCli', () => {
  function setup(provider: LLMProvider = mock(), targets?: SmokeTarget[]) {
    const logs: string[] = [];
    const writes: { path: string; data: string }[] = [];
    const deps = {
      targets: targets ?? [target(provider)],
      contexts,
      write: (path: string, data: string) => {
        writes.push({ path, data });
      },
      now: () => new Date('2026-12-21T12:00:00.000Z'),
    };
    const exec = (...argv: string[]) => runGoldCli(argv, deps, (line) => logs.push(line));
    return { provider, logs, writes, exec, out: () => logs.join('\n') };
  }

  it('seçeneksiz: yalnızca plan, hiçbir çağrı yok, 0 döner', async () => {
    const { provider, exec, out } = setup();
    expect(await exec()).toBe(0);
    expect((provider as MockProvider).calls).toHaveLength(0);
    expect(out()).toContain('Toplam çağrı: 45');
    expect(out()).toContain('Gerçek çağrı yapılmadı');
    expect(out()).toContain('--calistir');
  });

  it('--calistir: 45 çağrı, her tür için GEÇTİ, 0 döner', async () => {
    const { provider, exec, out } = setup();
    expect(await exec('--calistir')).toBe(0);
    expect((provider as MockProvider).calls).toHaveLength(45);
    expect(out().match(/GEÇTİ/g)).toHaveLength(3);
    expect(out()).not.toContain('KALDI');
    expect(out()).not.toContain('Gerçek çağrı yapılmadı');
  });

  it('sıra bozuksa KALDI yazar ve 1 döner (ölçüt gevşetilmez)', async () => {
    const { exec, out } = setup(mock({ iyi: 3, orta: 5, kotu: 1 }));
    expect(await exec('--calistir', '--tekrar', '2')).toBe(1);
    expect(out().match(/KALDI/g)).toHaveLength(3);
  });

  it('geçersiz cevap gelirse ölçüm eksik sayılır: 1 döner', async () => {
    const { exec, out } = setup(mock({ iyi: 5, orta: 3, kotu: 'bozuk' }));
    expect(await exec('--calistir', '--tekrar', '1')).toBe(1);
    expect(out()).toContain('ölçüm eksik');
  });

  it('tek çağrı başarısız olursa türler geçse bile ölçüm eksiktir: 1 döner', async () => {
    // Bozuk cevap bir kez yeniden denenir (MAX_ATTEMPTS = 2): ilk iki çağrı bozuksa tek çalışma başarısız olur.
    let broken = 2;
    const provider = new MockProvider({
      respond: (req: GenerateRequest) => {
        if (broken > 0) {
          broken--;
          return 'bozuk';
        }
        const t = identify(req.prompt);
        return answerFor(t.genre, { iyi: 5, orta: 3, kotu: 1 }[t.level]);
      },
    });
    const { exec, out } = setup(provider);
    expect(await exec('--calistir', '--tekrar', '2')).toBe(1);
    expect(out().match(/GEÇTİ/g)).toHaveLength(3);
    expect(out()).toContain('ölçüm eksik: 1 çağrı başarısız');
  });

  it('hatalı kullanım 2 döner, çağrı yapmaz: geçersiz tekrar, bilinmeyen seçenek, fazladan sözcük', async () => {
    for (const argv of [
      ['--tekrar', '0'],
      ['--tekrar', '11'],
      ['--tekrar', 'x'],
      ['--yok'],
      ['csv'],
    ]) {
      const { provider, exec, out } = setup();
      expect(await exec(...argv), argv.join(' ')).toBe(2);
      expect(out()).toContain('Kullanım: npm run gold');
      expect((provider as MockProvider).calls).toHaveLength(0);
    }
  });

  it('--cikti yalnızca --calistir ile: planda 2 döner, dosya yazılmaz', async () => {
    const { writes, exec } = setup();
    expect(await exec('--cikti', 'x.json')).toBe(2);
    expect(writes).toHaveLength(0);
  });

  it('--cikti: ölçütler, eşik ve hakem gerekçeleriyle JSON yazar', async () => {
    const { writes, exec } = setup();
    expect(await exec('--calistir', '--tekrar', '1', '--cikti', 'exports/altin.json')).toBe(0);
    expect(writes).toHaveLength(1);
    expect(writes[0]!.path).toBe('exports/altin.json');
    const json = JSON.parse(writes[0]!.data);
    expect(json).toMatchObject({
      olusturulma: '2026-12-21T12:00:00.000Z',
      hakem: 'DeepSeek',
      model: 'deepseek-flash',
      tekrar: 1,
      esikFark: 20,
    });
    expect(json.turler).toHaveLength(3);
    const siir = json.turler.find((t: { tur: string }) => t.tur === 'siir');
    expect(siir).toMatchObject({ tema: 'Sonbahar', karar: { gecti: true } });
    expect(siir.metinler.map((m: { anahtar: string }) => m.anahtar)).toEqual([
      'siir-iyi',
      'siir-orta',
      'siir-kotu',
    ]);
    expect(siir.metinler[0].calismalar[0].puanlar[0].gerekce).toBe('gerekçe 5');
  });

  it('bilinmeyen hakem 1 döner, çağrı yapmaz', async () => {
    const { provider, exec, out } = setup();
    expect(await exec('--hakem', 'yok')).toBe(1);
    expect(out()).toContain("'yok' hakemi kurulamadı");
    expect((provider as MockProvider).calls).toHaveLength(0);
  });

  it('sağlayıcı hatasındaki anahtar ekrana ve dosyaya sızmaz', async () => {
    const generateJson = vi.fn(() =>
      Promise.reject(new ProviderError('auth', 'HTTP 402 sk-GIZLI-ANAHTAR bakiye')),
    );
    const provider: LLMProvider = {
      id: 'mock',
      generateText: () => Promise.reject(new Error('kullanılmaz')),
      generateJson,
    };
    const { exec, out, writes } = setup(provider);
    expect(await exec('--calistir', '--tekrar', '1', '--cikti', 'x.json')).toBe(1);
    expect(out()).not.toContain('sk-GIZLI-ANAHTAR');
    expect(writes[0]!.data).not.toContain('sk-GIZLI-ANAHTAR');
  });
});
