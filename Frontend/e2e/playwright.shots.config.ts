import { defineConfig } from '@playwright/test';
import base from './playwright.config';

// Kılavuz ekran görüntüleri (docs/kilavuz/img). Yalnızca `npm run kilavuz:ekran` ile çalışır; normal `e2e`
// `*.spec.ts` toplar, `*.shots.ts` dosyalarını görmez.
export default defineConfig({ ...base, testMatch: '*.shots.ts', fullyParallel: false, workers: 1 });
