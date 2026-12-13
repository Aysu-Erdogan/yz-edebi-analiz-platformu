import { describe, expect, it } from 'vitest';
import { withPublicKeyRetrieval } from '../src/lib/prisma.js';

describe('withPublicKeyRetrieval', () => {
  it('seçenek yoksa allowPublicKeyRetrieval=true ekler', () => {
    const url = new URL(withPublicKeyRetrieval('mysql://app:gizli@db:3306/yz_edebi'));
    expect(url.searchParams.get('allowPublicKeyRetrieval')).toBe('true');
    expect(url.hostname).toBe('db');
    expect(url.pathname).toBe('/yz_edebi');
  });

  it('adreste açıkça verilen değere dokunmaz', () => {
    const url = new URL(
      withPublicKeyRetrieval('mysql://app:gizli@db:3306/yz_edebi?allowPublicKeyRetrieval=false'),
    );
    expect(url.searchParams.get('allowPublicKeyRetrieval')).toBe('false');
  });

  it('parolanın özel karakterlerini ve diğer seçenekleri korur', () => {
    const url = new URL(
      withPublicKeyRetrieval('mysql://app:p%40ss%2Fw@db:3306/yz_edebi?connectionLimit=5'),
    );
    expect(url.password).toBe('p%40ss%2Fw');
    expect(url.searchParams.get('connectionLimit')).toBe('5');
  });

  it('geçersiz adresi olduğu gibi bırakır (adaptör kendi hatasını verir)', () => {
    expect(withPublicKeyRetrieval('adres değil')).toBe('adres değil');
  });
});
