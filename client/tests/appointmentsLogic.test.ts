import { describe, expect, it, vi } from 'vitest';
import {
  AdminApiError,
  requestAdminAppointments,
} from '../src/features/appointments/api/adminAppointmentsApi.ts';
import {
  clearStoredAdminSession,
  getStoredAdminToken,
  getStoredAdminUsername,
  isUnauthorizedAdminError,
  setStoredAdminSession,
} from '../src/features/appointments/model/adminSession.ts';
import {
  applyCancelledStatusLocally,
  normalizeAdminSelectedDate,
  resolveInitialAdminDate,
  summarizeAppointments,
} from '../src/features/appointments/model/appointmentsLogic.ts';
import type { AdminAppointmentItem } from '../src/features/appointments/types.ts';

const NOW = new Date('2026-01-03T08:00:00Z'); // 2026-01-03 in Asia/Tehran

const SAMPLE_ITEMS: AdminAppointmentItem[] = [
  {
    id: 'a1',
    trackingCode: 'B2345678',
    customerName: 'علی محمدی',
    phone: '09123456789',
    serviceName: 'اصلاح مو',
    durationMinutes: 30,
    priceToman: 250000,
    status: 'CONFIRMED',
    startAt: '2026-01-04T06:30:00.000Z',
    endAt: '2026-01-04T07:00:00.000Z',
    startTime: '10:00',
    endTime: '10:30',
    cancelledAt: null,
    createdAt: '2026-01-03T08:00:00.000Z',
  },
  {
    id: 'a2',
    trackingCode: 'B9876543',
    customerName: 'رضا حسینی',
    phone: '09121112233',
    serviceName: 'رنگ مو',
    durationMinutes: 90,
    priceToman: 900000,
    status: 'CANCELLED',
    startAt: '2026-01-04T08:30:00.000Z',
    endAt: '2026-01-04T10:00:00.000Z',
    startTime: '12:00',
    endTime: '13:30',
    cancelledAt: '2026-01-03T09:00:00.000Z',
    createdAt: '2026-01-03T08:00:00.000Z',
  },
];

describe('appointmentsLogic (extracted pure logic)', () => {
  it('resolves initial date from query string or falls back to Tehran today', () => {
    expect(resolveInitialAdminDate('?date=2026-01-05', NOW)).toBe('2026-01-05');
    expect(resolveInitialAdminDate('?date=2026-02-31', NOW)).toBe('2026-01-03');
    expect(resolveInitialAdminDate('', NOW)).toBe('2026-01-03');
    expect(normalizeAdminSelectedDate('invalid', NOW)).toBe('2026-01-03');
  });

  it('summarizes counts and applies R4 cancellation without deleting records', () => {
    expect(summarizeAppointments(SAMPLE_ITEMS)).toEqual({
      total: 2,
      confirmedCount: 1,
      cancelledCount: 1,
      completedCount: 0,
    });

    const updated = applyCancelledStatusLocally(SAMPLE_ITEMS, 'a1', '2026-01-03T10:00:00.000Z');
    expect(updated).toHaveLength(2);
    expect(updated[0].status).toBe('CANCELLED');
    expect(updated[0].cancelledAt).toBe('2026-01-03T10:00:00.000Z');
    expect(summarizeAppointments(updated).confirmedCount).toBe(0);
    expect(summarizeAppointments(updated).cancelledCount).toBe(2);
  });
});

describe('adminSession & pure fetch separation', () => {
  it('manages session storage keys and detects 401 AdminApiError', () => {
    setStoredAdminSession('tok-abc', 'admin');
    expect(getStoredAdminToken()).toBe('tok-abc');
    expect(getStoredAdminUsername()).toBe('admin');

    expect(isUnauthorizedAdminError(new AdminApiError('unauthorized', 401))).toBe(true);
    expect(isUnauthorizedAdminError(new AdminApiError('server error', 500))).toBe(false);

    clearStoredAdminSession();
    expect(getStoredAdminToken()).toBeNull();
    expect(getStoredAdminUsername()).toBeNull();
  });

  it('requestAdminAppointments performs pure HTTP fetch without mutating localStorage directly', async () => {
    setStoredAdminSession('tok-keep', 'admin');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ message: 'نشست منقضی شد' }), {
          status: 401,
          headers: { 'content-type': 'application/json' },
        }),
      ),
    );

    await expect(requestAdminAppointments('2026-01-04', 'tok-keep')).rejects.toMatchObject({
      name: 'AdminApiError',
      status: 401,
    });
    // Transport layer did NOT touch localStorage on its own
    expect(getStoredAdminToken()).toBe('tok-keep');
  });
});
