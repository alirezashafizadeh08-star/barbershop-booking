import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Frontend tests: validation utils + React components (Testing Library + jsdom).
// All network calls are mocked in the tests; no backend or database is used.
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.{ts,tsx}'],
    setupFiles: ['./tests/setup.ts'],
    css: false,
  },
});
