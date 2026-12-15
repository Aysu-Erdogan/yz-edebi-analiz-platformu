import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { ApiError, apiRequest } from '../../lib/api';
import { roleLabel, usd, type UsageUserRow } from './data';

/**
 * Yönetici: bir hesaba kredi verir ya da geri alır (kredi birimi tahmini dolardır). Ücretli çağrılar
 * kullanıcının kendi bakiyesinden düşer; bakiye bitince Karşılaştır ve Yazdır 402 verir.
 */
export function CreditForm({ users }: { users: UsageUserRow[] }) {
  const client = useQueryClient();
  const [userId, setUserId] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const adjust = useMutation({
    mutationFn: (input: { userId: string; amountUsd: number; reason: string }) =>
      apiRequest<{ balanceUsd: number }>(`/admin/users/${input.userId}/credit`, {
        method: 'POST',
        json: { amountUsd: input.amountUsd, reason: input.reason },
      }),
    onSuccess: (out, input) => {
      setDone(
        `${input.amountUsd > 0 ? 'Kredi verildi' : 'Kredi geri alındı'}. Yeni bakiye: ${usd(out.balanceUsd)}`,
      );
      setAmount('');
      setReason('');
      void client.invalidateQueries({ queryKey: ['admin-usage'] });
    },
  });

  /** `sign`: 1 kredi verir, -1 geri alır. Sunucu da doğrular; burada yalnızca açık hataları erkenden söyler. */
  function send(sign: 1 | -1) {
    if (adjust.isPending) return;
    setDone(null);
    const value = Number(amount);
    if (!userId) return setFormError('Önce bir hesap seçin.');
    if (!Number.isFinite(value) || value <= 0)
      return setFormError('Tutar sıfırdan büyük bir sayı olmalı.');
    if (!reason.trim()) return setFormError('Bir neden yazın.');
    setFormError(null);
    adjust.mutate({ userId, amountUsd: sign * value, reason: reason.trim() });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    send(1);
  }

  return (
    <form onSubmit={submit} aria-labelledby="kredi-baslik" className="card space-y-4">
      <h3 id="kredi-baslik" className="text-xl">
        Kredi ver ya da geri al
      </h3>
      <p className="text-muted text-sm">
        Kullanıcılar yalnızca kendi kredisiyle ücretli çağrı yapar; kredi bitince Karşılaştır ve
        Yazdır reddedilir. Tutar tahmini dolardır (tek seferde en çok 1000).
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="kredi-hesap" className="mb-1 block text-sm font-semibold">
            Kredi verilecek hesap
          </label>
          <select
            id="kredi-hesap"
            className="field w-full"
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
          >
            <option value="">Hesap seçin</option>
            {users.map((u) => (
              <option key={u.userId} value={u.userId}>
                {u.email} ({roleLabel(u.role)}, kalan {usd(u.balanceUsd)})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="kredi-tutar" className="mb-1 block text-sm font-semibold">
            Tutar (dolar)
          </label>
          <input
            id="kredi-tutar"
            type="number"
            min="0"
            step="any"
            autoComplete="off"
            className="field w-full"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="kredi-neden" className="mb-1 block text-sm font-semibold">
            Neden
          </label>
          <input
            id="kredi-neden"
            type="text"
            maxLength={190}
            autoComplete="off"
            className="field w-full"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
      </div>

      {formError && (
        <p role="alert" className="text-bad font-bold">
          ✖ {formError}
        </p>
      )}
      {adjust.isError && (
        <p role="alert" className="text-bad font-bold">
          ✖{' '}
          {adjust.error instanceof ApiError ? adjust.error.message : 'Beklenmeyen bir hata oluştu.'}
        </p>
      )}
      {done && !adjust.isError && (
        <p role="status" className="text-good font-bold">
          <span aria-hidden="true">✔ </span>
          {done}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <button type="submit" className="btn btn-primary" aria-disabled={adjust.isPending}>
          Kredi ver
        </button>
        <button
          type="button"
          className="btn"
          aria-disabled={adjust.isPending}
          onClick={() => send(-1)}
        >
          Geri al
        </button>
      </div>
    </form>
  );
}
