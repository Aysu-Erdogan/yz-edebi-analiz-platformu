import { defineConfig, devices } from '@playwright/test';

const ci = Boolean(process.env.CI);

// Arayüz gerçek üretim paketiyle (vite build + preview) açılır; API istekleri testlerde sahte yanıtlanır.
export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  outputDir: '../test-results',
  fullyParallel: true,
  retries: 0,
  workers: ci ? 2 : undefined,
  reporter: ci
    ? [['list'], ['html', { open: 'never', outputFolder: '../playwright-report' }]]
    : 'list',
  expect: { timeout: 10_000 },
  use: {
    baseURL: 'http://localhost:4173',
    locale: 'tr-TR',
    // Animasyon yolu kapanır (canAnimate() yanlış döner): testler kararlı kalır.
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
  ],
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    cwd: '..',
    url: 'http://localhost:4173',
    reuseExistingServer: !ci,
    timeout: 180_000,
  },
});
