import { vi } from 'vitest';

// Safety guard: tests must never reach a real database (Supabase or otherwise).
// Real connection strings are removed from the environment BEFORE any app module is imported.
process.env.NODE_ENV = 'test';
delete process.env.DATABASE_URL;
delete process.env.TEST_DATABASE_URL;

// Fake secret (>= 32 chars) required by `src/utils/auth.ts` at import time.
process.env.ADMIN_SESSION_SECRET = 'test-only-admin-session-secret-0123456789abcdef';

// Replace the Prisma client globally. `src/lib/prisma.ts` is never executed in tests,
// so `requireDatabaseUrl()` and the pg Pool are never reached.
vi.mock('../src/lib/prisma.ts', async () => {
  const { prismaMock } = await import('./helpers/prismaMock.ts');
  return { prisma: prismaMock, disconnectPrisma: vi.fn() };
});
