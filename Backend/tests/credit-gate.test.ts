import type { Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { creditGate } from '../src/routes/credit-gate.js';
import type { CreditService } from '../src/services/credit.service.js';

function setup(hold: { settle: () => Promise<void>; release: () => Promise<void> }) {
  const logError = vi.fn();
  const credit = { hold: vi.fn(async () => hold) } as unknown as CreditService;
  const req = { log: { error: logError } } as unknown as Request;
  const res = { locals: { user: { id: 7 } } } as unknown as Response;
  return { gate: creditGate(credit, req, res, 'Karşılaştır'), credit, logError };
}

describe('creditGate: rezerv, düşüm ve iade', () => {
  it('rezervi giriş yapan kullanıcının kimliğiyle ayırır; düşüm ve iade servise iletilir', async () => {
    const settle = vi.fn(async () => {});
    const release = vi.fn(async () => {});
    const { gate, credit } = setup({ settle, release });
    const hold = await gate(0.05);
    expect(credit.hold).toHaveBeenCalledWith(7, 0.05, 'Karşılaştır');
    await hold.settle(0.01);
    await hold.release();
    expect(settle).toHaveBeenCalledWith(0.01);
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('düşüm yazılamazsa hata yutulur ve günlüğe gider: kullanıcı sonucunu yine alır', async () => {
    const failure = new Error('db yok');
    const { gate, logError } = setup({
      settle: vi.fn().mockRejectedValue(failure),
      release: vi.fn(async () => {}),
    });
    const hold = await gate(0.05);
    await expect(hold.settle(0.01)).resolves.toBeUndefined();
    expect(logError).toHaveBeenCalledWith({ err: failure }, 'kredi kaydı yazılamadı');
  });

  it('iade yazılamazsa da hata yutulur ve günlüğe gider', async () => {
    const failure = new Error('db yok');
    const { gate, logError } = setup({
      settle: vi.fn(async () => {}),
      release: vi.fn().mockRejectedValue(failure),
    });
    const hold = await gate(0.05);
    await expect(hold.release()).resolves.toBeUndefined();
    expect(logError).toHaveBeenCalledWith({ err: failure }, 'kredi kaydı yazılamadı');
  });
});
