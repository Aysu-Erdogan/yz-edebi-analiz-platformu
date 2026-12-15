/** Kredi defteri satır türü (bkz. schema.prisma `CreditKind`). */
export type CreditKind = 'grant' | 'revoke' | 'reserve' | 'release';

export interface NewCreditEntry {
  userId: number;
  kind: CreditKind;
  /** İşaretli tutar, mikro dolar (1 dolar = 1 000 000). Verme ve iade pozitif, geri alma ve rezerv negatif. */
  amountMicro: number;
  reason: string;
}

export interface CreditPosting {
  /** Satır eklendi mi: korumalı satır bakiyeyi sıfırın altına indirecekse eklenmez. */
  ok: boolean;
  /** Ekleme başarılıysa eklemeden sonraki, değilse mevcut bakiye (mikro dolar). */
  balanceMicro: number;
}

/** Kredi defteri: bakiye, kullanıcının tüm satırlarının toplamıdır. */
export interface CreditRepository {
  /** Bakiye (mikro dolar). Satırı olmayan kullanıcı için 0. */
  balance(userId: number): Promise<number>;
  /** Satırı olan her kullanıcının bakiyesi (mikro dolar). */
  balances(): Promise<Map<number, number>>;
  /**
   * Satır ekler. `guard` doğruysa ve satır bakiyeyi sıfırın altına indirecekse eklemez (`ok: false`).
   * Bakiye okuma ile ekleme tek kilitli işlemde yapılır: aynı kullanıcıya aynı anda gelen iki rezervden
   * ikisi birden geçemez (çift harcama olmaz).
   */
  post(entry: NewCreditEntry, guard: boolean): Promise<CreditPosting>;
}
