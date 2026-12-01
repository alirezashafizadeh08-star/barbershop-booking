import { defineConfig } from 'vitest/config';

// Backend tests: unit + API (Supertest). The database layer is always mocked
// (see tests/setup.ts); no test connects to a real PostgreSQL / Supabase instance.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    setupFiles: ['./tests/setup.ts'],
    restoreMocks: false,
  },
});
