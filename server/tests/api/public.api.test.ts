import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.ts';
import { prismaMock, resetPrismaMock } from '../helpers/prismaMock.ts';

const app = createApp();

// Saturday 2026-01-03 11:30 in Asia/Tehran (inside working hours)
const NOW_UTC = '2026-01-03T08:00:00Z';
const SERVICE_ID = '11111111-1111-4111-8111-111111111111';

function service(durationMinutes: number) {
  return { id: SERVICE_ID, name: 'اصلاح مو', durationMinutes, priceToman: 250000 };
}

function mockActiveBarber(durationMinutes = 30) {
  prismaMock.barber.findFirst.mockResolvedValue({
    id: 'barber-1',
    branchId: 'branch-1',
    branch: { services: [service(durationMinutes)] },
  });
}

function mockCreateEchoesData() {
  prismaMock.customer.upsert.mockResolvedValue({ id: 'customer-1', phone: '09123456789' });
  prismaMock.appointment.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
    id: 'appointment-1',
    createdAt: new Date(NOW_UTC),
    ...data,
  }));
}

function bookingBody(overrides: Record<string, unknown> = {}) {
  return {
    fullName: 'علی محمدی',
    phone: '۰۹۱۲۳۴۵۶۷۸۹',
    serviceIds: [SERVICE_ID],
    date: '2026-01-04',
    time: '10:00',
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

describe('GET /api/health', () => {
  it('returns ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});

describe('GET /api/services', () => {
  it('returns only the active services', async () => {
    const services = [service(30)];
    prismaMock.service.findMany.mockResolvedValue(services);

    const res = await request(app).get('/api/services');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ services });
    expect(prismaMock.service.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { isActive: true } }),
    );
  });

  it('returns 500 when fetching services fails', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    prismaMock.service.findMany.mockRejectedValue(new Error('db unavailable'));

    try {
      const res = await request(app).get('/api/services');
      expect(res.status).toBe(500);
      expect(res.body).toEqual({ message: 'خطای داخلی سرور رخ داد. لطفاً دوباره تلاش کنید.' });
    } finally {
      errorSpy.mockRestore();
    }
  });
});

describe('unknown routes and malformed bodies', () => {
  it('returns 404 JSON for unknown /api routes', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ message: 'مسیر موردنظر یافت نشد.' });
  });

  it('returns 400 for malformed JSON', async () => {
    const res = await request(app)
      .post('/api/appointments')
      .set('Content-Type', 'application/json')
      .send('{bad json');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: 'بدنه درخواست JSON نامعتبر است.' });
  });
});

describe('POST /api/appointments', () => {
  it('creates a CONFIRMED appointment with a tracking code (201)', async () => {
    mockActiveBarber(30);
    prismaMock.appointment.findFirst.mockResolvedValue(null);
    mockCreateEchoesData();

    const res = await request(app).post('/api/appointments').send(bookingBody());

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      status: 'CONFIRMED',
      customerName: 'علی محمدی',
      phone: '09123456789',
      serviceName: 'اصلاح مو',
      durationMinutes: 30,
      priceToman: 250000,
      date: '2026-01-04',
      time: '10:00',
      // 10:00 Tehran == 06:30 UTC, 30-minute service
      startAt: '2026-01-04T06:30:00.000Z',
      endAt: '2026-01-04T07:00:00.000Z',
    });
    expect(res.body.trackingCode).toMatch(/^B[2-9A-HJ-NP-Z]{7}$/);
    expect(prismaMock.appointment.create).toHaveBeenCalledOnce();
  });

  it('R2: checks overlaps with half-open [start, end) semantics', async () => {
    mockActiveBarber(60);
    prismaMock.appointment.findFirst.mockResolvedValue(null);
    mockCreateEchoesData();

    await request(app).post('/api/appointments').send(bookingBody({ time: '14:00' }));

    const start = new Date('2026-01-04T10:30:00.000Z'); // 14:00 Tehran
    const end = new Date('2026-01-04T11:30:00.000Z'); // 15:00 Tehran
    expect(prismaMock.appointment.findFirst).toHaveBeenCalledWith({
      where: {
        barberId: 'barber-1',
        status: { not: 'CANCELLED' },
        startAt: { lt: end },
        endAt: { gt: start },
      },
    });
  });

  it('returns 409 when an active appointment overlaps', async () => {
    mockActiveBarber(30);
    prismaMock.appointment.findFirst.mockResolvedValue({ id: 'existing' });

    const res = await request(app).post('/api/appointments').send(bookingBody());

    expect(res.status).toBe(409);
    expect(res.body.message).toBe(
      'این بازه زمانی قبلاً رزرو شده است. لطفاً ساعت یا تاریخ دیگری را انتخاب کنید.',
    );
    expect(prismaMock.appointment.create).not.toHaveBeenCalled();
  });

  it.each(['23P01', 'appointments_no_overlap_active'])(
    'FR-9: maps the PostgreSQL exclusion violation (%s) to 409',
    async (marker) => {
      mockActiveBarber(30);
      prismaMock.appointment.findFirst.mockResolvedValue(null);
      prismaMock.customer.upsert.mockResolvedValue({ id: 'customer-1', phone: '09123456789' });
      prismaMock.appointment.create.mockRejectedValue(new Error(`conflict ${marker}`));

      const res = await request(app).post('/api/appointments').send(bookingBody());

      expect(res.status).toBe(409);
      expect(res.body.message).toBe(
        'این بازه زمانی قبلاً رزرو شده است. لطفاً ساعت یا تاریخ دیگری را انتخاب کنید.',
      );
    },
  );

  it('returns 400 for invalid input without touching the database', async () => {
    const res = await request(app).post('/api/appointments').send(bookingBody({ phone: '123' }));

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('شماره موبایل باید با ۰۹ شروع شود و دقیقاً ۱۱ رقم باشد.');
    expect(res.body.errors.phone).toBeDefined();
    expect(prismaMock.barber.findFirst).not.toHaveBeenCalled();
  });

  it('R1: rejects Fridays', async () => {
    const res = await request(app).post('/api/appointments').send(bookingBody({ date: '2026-01-09' }));
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('آرایشگاه در روزهای جمعه تعطیل است. لطفاً روز دیگری را انتخاب کنید.');
  });

  it('R3: rejects past dates and past times today', async () => {
    const pastDate = await request(app).post('/api/appointments').send(bookingBody({ date: '2026-01-02' }));
    expect(pastDate.status).toBe(400);
    expect(pastDate.body.message).toBe('امکان انتخاب تاریخ در گذشته وجود ندارد.');

    const pastTime = await request(app)
      .post('/api/appointments')
      .send(bookingBody({ date: '2026-01-03', time: '11:00' }));
    expect(pastTime.status).toBe(400);
    expect(pastTime.body.message).toBe('امکان انتخاب ساعت در گذشته یا زمان فعلی وجود ندارد.');
  });

  it('R1: rejects a 60-minute service that would end after 20:00', async () => {
    mockActiveBarber(60);

    const res = await request(app).post('/api/appointments').send(bookingBody({ time: '19:30' }));

    expect(res.status).toBe(400);
    expect(res.body.message).toContain('آخرین ساعت شروع مجاز 19:00 است.');
    expect(prismaMock.appointment.create).not.toHaveBeenCalled();
  });

  it('accepts the last valid start for a 60-minute service (19:00)', async () => {
    mockActiveBarber(60);
    prismaMock.appointment.findFirst.mockResolvedValue(null);
    mockCreateEchoesData();

    const res = await request(app).post('/api/appointments').send(bookingBody({ time: '19:00' }));

    expect(res.status).toBe(201);
  });

  it('returns 400 when a selected service is unknown or inactive', async () => {
    prismaMock.barber.findFirst.mockResolvedValue({
      id: 'barber-1',
      branchId: 'branch-1',
      branch: { services: [] },
    });

    const res = await request(app).post('/api/appointments').send(bookingBody());

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('یک یا چند خدمت انتخاب‌شده معتبر نیستند یا غیرفعال شده‌اند.');
  });
});
