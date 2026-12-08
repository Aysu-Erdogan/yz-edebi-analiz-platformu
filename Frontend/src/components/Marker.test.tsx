import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Marker } from './Marker';

describe('Marker (fosforlu kalem vurgusu)', () => {
  it('metin ekran okuyucuya bir kez okunur: çizilen kopya gizlidir', () => {
    render(
      <h1>
        Sonuçlar ve <Marker>Analiz</Marker>
      </h1>,
    );
    expect(screen.getAllByText('Analiz')).toHaveLength(2);
    expect(screen.getAllByText('Analiz', { ignore: '[aria-hidden="true"]' })).toHaveLength(1);
    expect(screen.getByRole('heading', { name: 'Sonuçlar ve Analiz' })).toBeInTheDocument();
  });

  it('hareket yokken (testlerde) bant baştan tam görünür: kopya kırpılmaz', () => {
    render(<Marker>tek hakem.</Marker>);
    const copy = screen.getAllByText('tek hakem.')[0]!;
    expect(copy).toHaveAttribute('aria-hidden', 'true');
    expect(copy.style.clipPath).toBe('');
  });
});
