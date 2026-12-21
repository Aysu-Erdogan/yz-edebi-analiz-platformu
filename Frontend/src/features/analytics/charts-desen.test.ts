import { beforeEach, describe, expect, it, vi } from 'vitest';
import { condition } from '../../test/analytics-fixture';
import { barConfig, modelStyle } from './charts';
import { heatTable } from './data';

/** Gerçek tarayıcıda canvas vardır; desen çizimini sahte bir 2B bağlamla gözlemler. */
const pattern = {} as CanvasPattern;
const ctx = {
  fillRect: vi.fn(),
  beginPath: vi.fn(),
  moveTo: vi.fn(),
  lineTo: vi.fn(),
  stroke: vi.fn(),
  arc: vi.fn(),
  fill: vi.fn(),
  createPattern: vi.fn(() => pattern),
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    ctx as unknown as CanvasRenderingContext2D,
  );
});

describe('barConfig: model desenleri', () => {
  it('ilk model düz renk, ikincisi çizgi, üçüncüsü nokta deseni alır', () => {
    const heat = heatTable(condition, 'tür ');
    heat.rows.push({ ...heat.rows[0]!, author: 'openai/gpt-c' });
    const [first, second, third] = barConfig(heat).data.datasets;
    expect(first!.backgroundColor).toBe(modelStyle(0).color);
    expect(second!.backgroundColor).toBe(pattern);
    expect(third!.backgroundColor).toBe(pattern);
    expect(ctx.lineTo).toHaveBeenCalledTimes(1);
    expect(ctx.arc).toHaveBeenCalledTimes(1);
  });
});
