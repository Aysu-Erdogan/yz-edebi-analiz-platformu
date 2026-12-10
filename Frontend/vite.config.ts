import { readFileSync } from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Geliştirmede /api istekleri backend'e yönlendirilir (CORS ve sabit adres gerekmez).
const backend = process.env.VITE_PROXY_TARGET ?? 'http://localhost:3000';

// Playwright arayüzü nginx'siz, `vite preview` ile açar. CSP satırı nginx'in kullandığı dosyadan okunur,
// böylece testler gerçek ortamdaki kuralla çalışır ve kural iki yerde yazılmaz.
const securityHeaders = readFileSync(
  new URL('./nginx-security-headers.conf', import.meta.url),
  'utf8',
);
const csp = /add_header Content-Security-Policy "([^"]+)"/.exec(securityHeaders)?.[1];
if (!csp) throw new Error('nginx-security-headers.conf içinde Content-Security-Policy satırı yok');

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: { '/api': { target: backend, changeOrigin: true } },
  },
  preview: { headers: { 'Content-Security-Policy': csp } },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/main.tsx', 'src/test/**', 'src/**/*.test.{ts,tsx}'],
      reporter: ['text', 'lcov'],
    },
  },
});
