import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createAppointment } from '../../src/services/appointment.service.ts';
import { prismaMock, resetPrismaMock } from '../helpers/prismaMock.ts';

const SERVICE_ID = '11111111-1111-4111-8111-111111111111';

describe('createAppointment tracking-code collisions', () => {
  beforeEach(() => {
    resetPrismaMock();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-01-03T05:00:00Z'));

    prismaMock.barber.findFirst.mockResolvedValue({
      id: 'barber-1',
      branchId: 'branch-1',
      branch: {
        services: [{ id: SERVICE_ID, name: 'اصلاح مو', durationMinutes: 30, priceToman: 250000 }],
      },
    });
    prismaMock.appointment.findFirst.mockResolvedValue(null);
    prismaMock.customer.upsert.mockResolvedValue({ id: 'customer-1', phone: '09123456789' });

    return () => {
      vi.useRealTimers();
    };
  });

  const input = {
    fullName: 'علی محمدی',
    phone: '09123456789',
    serviceIds: [SERVICE_ID],
    date: '2026-01-04',
    time: '10:00',
  };

  it('retries with a new code when the tracking_code UNIQUE constraint fails', async () => {
    prismaMock.appointment.create
      .mockRejectedValueOnce({ code: 'P2002', meta: { target: ['tracking_code'] }, message: 'Unique constraint failed' })
      .mockImplementationOnce(async ({ data }: { data: Record<string, unknown> }) => ({
        id: 'appointment-1',
        createdAt: new Date(),
        ...data,
      }));
    const codeGenerator = vi.fn().mockReturnValueOnce('BAAAAAAA').mockReturnValueOnce('BBBBBBBB');

    const result = await createAppointment(input, codeGenerator);

    expect(codeGenerator).toHaveBeenCalledTimes(2);
    expect(result.trackingCode).toBe('BBBBBBBB');
  });

  it('does not swallow unrelated database errors', async () => {
    prismaMock.appointment.create.mockRejectedValue(new Error('connection lost'));

    await expect(createAppointment(input, () => 'BAAAAAAA')).rejects.toThrow('connection lost');
    expect(prismaMock.appointment.create).toHaveBeenCalledOnce();
  });
});
