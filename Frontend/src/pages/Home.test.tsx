import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '../lib/query-client';
import { stubAuth } from '../test/auth-fixture';
import { Home } from './Home';

afterEach(() => vi.unstubAllGlobals());

// Ana sayfa site ayarlarını okur (F4B dilim 3): sorgu istemcisi ve sahte ağ gerekir. Ayar gelene dek
// (ya da hiç gelmezse) varsayılan metinler görünür; bu testler o varsayılanları doğrular.
function renderHome() {
  stubAuth();
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter>
        <Home />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Ana sayfa', () => {
  it('başlık tek kez okunur: vurgunun görünmez kopyası ekran okuyucudan gizlidir', () => {
    renderHome();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Üç kalem, tek hakem.' }),
    ).toBeInTheDocument();
  });

  it('iki eylem düğmesi Karşılaştır sayfasına, ikincil bağlantı örnek analize götürür', () => {
    renderHome();
    for (const link of screen.getAllByRole('link', { name: /Karşılaştırmaya başla/ })) {
      expect(link).toHaveAttribute('href', '/karsilastir');
    }
    expect(screen.getByRole('link', { name: 'Örnek analizi gör' })).toHaveAttribute(
      'href',
      '#ornek',
    );
  });

  it('kayan yazılarda her öğe bir kez okunur; döngü için yazılan ikinci kopya gizlidir', () => {
    renderHome();
    const strip = screen.getByRole('group', {
      name: 'Türler, temalar, modeller ve yöntemler',
    });
    expect(within(strip).getAllByText('Şiir')).toHaveLength(2);
    expect(within(strip).getAllByText('Şiir', { ignore: '[aria-hidden="true"]' })).toHaveLength(1);
    expect(within(strip).getAllByText('Cliff δ', { ignore: '[aria-hidden="true"]' })).toHaveLength(
      1,
    );
  });

  it('örnek analiz kartı şiir rubriğinin beş ölçütünü ve eşit ağırlıklı ortalamayı gösterir; temsilî olduğu yazar', () => {
    renderHome();
    const card = screen.getByRole('heading', { name: 'Rubrik puanları' }).closest('article')!;
    for (const criterion of [
      'İmge Gücü',
      'Ritim ve Ahenk',
      'Duygu Aktarımı',
      'Özgünlük',
      'Anlam Bütünlüğü',
    ]) {
      expect(within(card).getByText(criterion)).toBeInTheDocument();
    }
    // (4 + 3 + 4 + 4 + 4) × 0,2 = 3,8
    expect(within(card).getByText('3,8 / 5')).toBeInTheDocument();
    expect(within(card).getByText(/gerçek bir model çıktısı değildir/)).toBeInTheDocument();
  });

  it('sık sorulanlar açılıp kapanır ve ismin anlamını da anlatır', async () => {
    renderHome();
    const question = screen.getByText('Neden adı Nazire?');
    const details = question.closest('details')!;
    expect(details.open).toBe(false);
    await userEvent.click(question);
    expect(details.open).toBe(true);
    expect(within(details).getByText(/Divan edebiyatında/)).toBeVisible();
    expect(screen.getAllByRole('group').length).toBeGreaterThan(0);
  });
});
