import { scryptSync } from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.ts';
import { createAdminToken, verifyAdminToken } from '../../src/utils/auth.ts';
import { prismaMock, resetPrismaMock } from '../helpers/prismaMock.ts';

const app = createApp();

const ADMIN = { id: 'admin-1', username: 'admin' };
const PASSWORD = 'S3cret-pass';
const SALT = 'testsalt';
const PASSWORD_HASH = `scrypt:${SALT}:${scryptSync(PASSWORD, SALT, 64).toString('hex')}`;
const NOW_UTC = '2026-01-03T05:00:00Z'; // Saturday 08:30 Asia/Tehran

function authHeader(): [string, string] {
  return ['Authorization', `Bearer ${createAdminToken(ADMIN)}`];
}

function mockAuthenticatedAdmin() {
  prismaMock.admin.findUnique.mockResolvedValue({ id: ADMIN.id, isActive: true });
}

function appointmentRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: 'appt-1',
    trackingCode: 'B8K3MN9P',
    customerNameSnapshot: 'علی محمدی',
    serviceNameSnapshot: 'اصلاح مو',
    durationMinutesSnapshot: 30,
    priceTomanSnapshot: 250000,
    status: 'CONFIRMED',
    startAt: new Date('2026-01-04T06:30:00.000Z'), // 10:00 Tehran
    endAt: new Date('2026-01-04T07:00:00.000Z'), // 10:30 Tehran
    cancelledAt: null,
    createdAt: new Date('2026-01-03T05:00:00.000Z'),
    customer: { phone: '09123456789' },
    ...overrides,
  };
}

beforeEach(() => {
  resetPrismaMock();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(NOW_UTC));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('POST /api/admin/login', () => {
  it('returns a verifiable token for valid credentials', async () => {
    prismaMock.admin.findUnique.mockResolvedValue({
      ...ADMIN,
      isActive: true,
      passwordHash: PASSWORD_HASH,
    });

    const res = await request(app).post('/api/admin/login').send({ username: 'admin', password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.username).toBe('admin');
    expect(verifyAdminToken(res.body.token)).toMatchObject({ adminId: 'admin-1', username: 'admin' });
  });

  it('returns 401 for a wrong password, unknown user, and inactive admin', async () => {
    const message = 'نام کاربری یا رمز عبور اشتباه است.';

    prismaMock.admin.findUnique.mockResolvedValue({ ...ADMIN, isActive: true, passwordHash: PASSWORD_HASH });
    const wrongPassword = await request(app).post('/api/admin/login').send({ username: 'admin', password: 'bad' });
    expect(wrongPassword.status).toBe(401);
    expect(wrongPassword.body).toEqual({ message });

    prismaMock.admin.findUnique.mockResolvedValue(null);
    const unknownUser = await request(app).post('/api/admin/login').send({ username: 'nobody', password: PASSWORD });
    expect(unknownUser.status).toBe(401);
    expect(unknownUser.body).toEqual({ message });

    prismaMock.admin.findUnique.mockResolvedValue({ ...ADMIN, isActive: false, passwordHash: PASSWORD_HASH });
    const inactive = await request(app).post('/api/admin/login').send({ username: 'admin', password: PASSWORD });
    expect(inactive.status).toBe(401);
    expect(inactive.body).toEqual({ message });
  });

  it('returns 400 when credentials are empty', async () => {
    const res = await request(app).post('/api/admin/login').send({ username: '', password: 'x' });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('نام کاربری الزامی است.');
    expect(prismaMock.admin.findUnique).not.toHaveBeenCalled();
  });
});

describe('NFR-6: /api/admin/* requires authentication', () => {
  it.each([
    ['GET', '/api/admin/me'],
    ['GET', '/api/admin/appointments'],
    ['PATCH', '/api/admin/appointments/appt-1/cancel'],
    ['POST', '/api/admin/appointments/appt-1/cancel'],
  ])('%s %s without a token returns 401', async (method, url) => {
    const res = await request(app)[method.toLowerCase() as 'get' | 'patch' | 'post'](url);
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('دسترسی غیرمجاز. لطفاً ابتدا وارد حساب مدیریت شوید.');
  });

  it('returns 401 for an invalid token', async () => {
    const res = await request(app).get('/api/admin/me').set('Authorization', 'Bearer fake.token');
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('نشست کاربری شما منقضی یا نامعتبر است. لطفاً دوباره وارد شوید.');
  });

  it('GET /api/admin/me returns the current admin', async () => {
    mockAuthenticatedAdmin();
    const res = await request(app).get('/api/admin/me').set(...authHeader());
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ username: 'admin' });
  });
});

describe('GET /api/admin/appointments', () => {
  it('lists the Tehran-day appointments with summary and Tehran times', async () => {
    mockAuthenticatedAdmin();
    prismaMock.appointment.findMany.mockResolvedValue([
      appointmentRecord(),
      appointmentRecord({ id: 'appt-2', status: 'CANCELLED', cancelledAt: new Date(NOW_UTC) }),
    ]);

    const res = await request(app).get('/api/admin/appointments?date=2026-01-04').set(...authHeader());

    expect(res.status).toBe(200);
    expect(res.body.date).toBe('2026-01-04');
    expect(res.body.summary).toEqual({ total: 2, confirmed: 1, cancelled: 1, completed: 0 });
    expect(res.body.appointments[0]).toMatchObject({
      id: 'appt-1',
      customerName: 'علی محمدی',
      phone: '09123456789',
      startTime: '10:00',
      endTime: '10:30',
      status: 'CONFIRMED',
    });

    // Full Tehran day [00:00+03:30, 23:59:59.999+03:30]
    const { where } = prismaMock.appointment.findMany.mock.calls[0][0];
    expect(where.startAt.gte.toISOString()).toBe('2026-01-03T20:30:00.000Z');
    expect(where.startAt.lte.toISOString()).toBe('2026-01-04T20:29:59.999Z');
  });

  it('defaults to today in Asia/Tehran', async () => {
    mockAuthenticatedAdmin();
    prismaMock.appointment.findMany.mockResolvedValue([]);

    const res = await request(app).get('/api/admin/appointments').set(...authHeader());

    expect(res.status).toBe(200);
    expect(res.body.date).toBe('2026-01-03');
  });

  it('returns 400 for an invalid date', async () => {
    mockAuthenticatedAdmin();
    const res = await request(app).get('/api/admin/appointments?date=2026-02-31').set(...authHeader());
    expect(res.status).toBe(400);
    expect(prismaMock.appointment.findMany).not.toHaveBeenCalled();
  });
});

describe('cancel appointment (R4: cancel without physical delete)', () => {
  it.each(['patch', 'post'] as const)('%s cancels a CONFIRMED appointment and records cancelledAt', async (method) => {
    mockAuthenticatedAdmin();
    prismaMock.appointment.findUnique.mockResolvedValue(appointmentRecord());
    prismaMock.appointment.update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) =>
      appointmentRecord(data),
    );

    const res = await request(app)[method]('/api/admin/appointments/appt-1/cancel').set(...authHeader());

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('نوبت با موفقیت لغو شد و بازه زمانی آن آزاد گردید.');
    expect(res.body.appointment.status).toBe('CANCELLED');
    expect(res.body.appointment.cancelledAt).toBe(new Date(NOW_UTC).toISOString());
    expect(prismaMock.appointment.update).toHaveBeenCalledWith({
      where: { id: 'appt-1' },
      data: { status: 'CANCELLED', cancelledAt: new Date(NOW_UTC) },
    });
  });

  it('returns 404 for an unknown appointment', async () => {
    mockAuthenticatedAdmin();
    prismaMock.appointment.findUnique.mockResolvedValue(null);

    const res = await request(app).patch('/api/admin/appointments/missing/cancel').set(...authHeader());

    expect(res.status).toBe(404);
    expect(res.body.message).toBe('نوبت موردنظر یافت نشد.');
  });

  it('returns 400 when the appointment is already cancelled', async () => {
    mockAuthenticatedAdmin();
    prismaMock.appointment.findUnique.mockResolvedValue(appointmentRecord({ status: 'CANCELLED' }));

    const res = await request(app).patch('/api/admin/appointments/appt-1/cancel').set(...authHeader());

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('این نوبت قبلاً لغو شده است و امکان لغو مجدد آن وجود ندارد.');
    expect(prismaMock.appointment.update).not.toHaveBeenCalled();
  });

  it('returns 400 when the appointment is already completed', async () => {
    mockAuthenticatedAdmin();
    prismaMock.appointment.findUnique.mockResolvedValue(appointmentRecord({ status: 'COMPLETED' }));

    const res = await request(app).patch('/api/admin/appointments/appt-1/cancel').set(...authHeader());

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('این نوبت قبلاً تکمیل شده است و امکان لغو آن وجود ندارد.');
    expect(prismaMock.appointment.update).not.toHaveBeenCalled();
  });

  it('exposes no physical DELETE route for appointments', async () => {
    mockAuthenticatedAdmin();

    const res = await request(app).delete('/api/admin/appointments/appt-1').set(...authHeader());

    expect(res.status).toBe(404);
    expect(prismaMock.appointment).not.toHaveProperty('delete');
  });
});
