import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Marker } from './Marker';

const mocks = vi.hoisted(() => ({ animate: vi.fn(), revert: vi.fn() }));
vi.mock('animejs', () => ({ animate: mocks.animate }));
vi.mock('../lib/motion', () => ({ canAnimate: () => true }));

/** Hareket açıkken (gerçek tarayıcıdaki yol): animasyon kütüphanesi ve görünürlük gözlemcisi sahtedir. */
const observers: {
  callback: (entries: { isIntersecting: boolean }[]) => void;
  disconnect: () => void;
}[] = [];

beforeEach(() => {
  mocks.animate.mockReturnValue({ revert: mocks.revert });
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      disconnect = vi.fn();
      observe = vi.fn();
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        observers.push({ callback, disconnect: this.disconnect });
      }
    },
  );
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  observers.length = 0;
});

describe('Marker: hareket açıkken', () => {
  it('sayfa açılırken bandı çizer; kaldırılınca animasyonu geri alıp kırpmayı temizler', () => {
    const { getAllByText, unmount } = render(<Marker>tek hakem.</Marker>);
    const copy = getAllByText('tek hakem.')[0]!;
    expect(copy.style.clipPath).toBe('inset(0px 100% 0px 0px)'); // jsdom 0'ları px yazar
    expect(mocks.animate).toHaveBeenCalledTimes(1);
    expect(mocks.animate).toHaveBeenCalledWith(copy, expect.objectContaining({ delay: 450 }));
    unmount();
    expect(mocks.revert).toHaveBeenCalledTimes(1);
    expect(copy.style.clipPath).toBe('');
  });

  it('onView: metin ekrana girene kadar çizmez, girince bir kez çizer ve gözlemi bırakır', () => {
    render(<Marker onView>aşağıdaki vurgu</Marker>);
    expect(mocks.animate).not.toHaveBeenCalled();
    const [observer] = observers;
    observer!.callback([{ isIntersecting: false }]);
    expect(mocks.animate).not.toHaveBeenCalled();
    observer!.callback([{ isIntersecting: true }]);
    expect(mocks.animate).toHaveBeenCalledTimes(1);
    expect(mocks.animate).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ delay: 150 }),
    );
    expect(observer!.disconnect).toHaveBeenCalled();
  });
});
