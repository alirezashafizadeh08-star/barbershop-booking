import { vi } from 'vitest';

/**
 * In-memory replacement for the Prisma client used by every backend test.
 * It guarantees that no test ever opens a connection to a real database.
 */
export const prismaMock = {
  admin: { findUnique: vi.fn() },
  appointment: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  barber: { findFirst: vi.fn() },
  customer: { upsert: vi.fn() },
  service: { findMany: vi.fn() },
  $transaction: vi.fn(),
};

/** Resets all mock functions and re-installs the default `$transaction` behaviour. */
export function resetPrismaMock(): void {
  for (const model of [
    prismaMock.admin,
    prismaMock.appointment,
    prismaMock.barber,
    prismaMock.customer,
    prismaMock.service,
  ]) {
    for (const fn of Object.values(model)) {
      fn.mockReset();
    }
  }

  prismaMock.$transaction.mockReset();
  prismaMock.$transaction.mockImplementation(async (callback: (tx: typeof prismaMock) => unknown) =>
    callback(prismaMock),
  );
}
