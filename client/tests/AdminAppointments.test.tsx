import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminAppointments } from '../src/features/appointments/components/AdminAppointments.tsx';

const APPOINTMENT = {
  id: 'appt-1',
  trackingCode: 'B8K3MN9P',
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
  createdAt: '2026-01-03T05:00:00.000Z',
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function listBody() {
  return {
    date: '2026-01-04',
    summary: { total: 1, confirmed: 1, cancelled: 0, completed: 0 },
    appointments: [APPOINTMENT],
  };
}

describe('AdminAppointments', () => {
  const onBack = vi.fn();

  beforeEach(() => {
    onBack.mockReset();
  });

  it('shows the login form when there is no stored session', () => {
    vi.stubGlobal('fetch', vi.fn());
    render(<AdminAppointments onBackToBooking={onBack} />);

    expect(screen.getByText('ورود به پنل مدیریت آرایشگاه')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'ورود به پنل' })).toBeInTheDocument();
  });

  it('shows the server error message for wrong credentials', async () => {
    const message = 'نام کاربری یا رمز عبور اشتباه است.';
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(401, { message })));
    const user = userEvent.setup();
    render(<AdminAppointments onBackToBooking={onBack} />);

    await user.type(screen.getByPlaceholderText('admin'), 'admin');
    await user.type(screen.getByPlaceholderText('••••••••'), 'wrong');
    await user.click(screen.getByRole('button', { name: 'ورود به پنل' }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(localStorage.getItem('barbershop_admin_token')).toBeNull();
  });

  it('logs in, stores the token and lists the appointments', async () => {
    const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
      if (url === '/api/admin/login') {
        return jsonResponse(200, { token: 'tok-123', username: 'admin' });
      }
      return jsonResponse(200, listBody());
    });
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    render(<AdminAppointments onBackToBooking={onBack} />);

    await user.type(screen.getByPlaceholderText('admin'), 'admin');
    await user.type(screen.getByPlaceholderText('••••••••'), 'secret');
    await user.click(screen.getByRole('button', { name: 'ورود به پنل' }));

    expect(await screen.findByText('مدیریت نوبت‌های آرایشگاه')).toBeInTheDocument();
    expect(await screen.findByText('علی محمدی')).toBeInTheDocument();
    expect(screen.getByText('10:00 تا 10:30')).toBeInTheDocument();
    expect(localStorage.getItem('barbershop_admin_token')).toBe('tok-123');

    const calls = fetchMock.mock.calls as Array<[string, RequestInit?]>;
    const listCall = calls.find(([url]) => String(url).startsWith('/api/admin/appointments'));
    expect(listCall).toBeDefined();
    expect(listCall?.[1]?.headers).toEqual({ Authorization: 'Bearer tok-123' });
  });

  it('cancels an appointment after confirmation without removing it (R4)', async () => {
    localStorage.setItem('barbershop_admin_token', 'tok-123');
    localStorage.setItem('barbershop_admin_username', 'admin');
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'PATCH') {
        return jsonResponse(200, { message: 'نوبت با موفقیت لغو شد و بازه زمانی آن آزاد گردید.' });
      }
      return jsonResponse(200, listBody());
    });
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    render(<AdminAppointments onBackToBooking={onBack} />);

    await user.click(await screen.findByRole('button', { name: 'لغو نوبت' }));
    expect(screen.getByText('تأیید لغو نوبت')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'بله، لغو نوبت' }));

    expect(await screen.findByText('نوبت با موفقیت لغو شد.')).toBeInTheDocument();
    // The record stays in the list and is marked as cancelled
    expect(screen.getByText('علی محمدی')).toBeInTheDocument();
    expect(screen.getByText('لغو شده (بازه آزاد است)')).toBeInTheDocument();

    const patchCall = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH');
    expect(patchCall?.[0]).toBe('/api/admin/appointments/appt-1/cancel');
  });

  it('returns to the login screen when the session has expired (401)', async () => {
    localStorage.setItem('barbershop_admin_token', 'expired-token');
    localStorage.setItem('barbershop_admin_username', 'admin');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(401, { message: 'نشست کاربری شما منقضی یا نامعتبر است. لطفاً دوباره وارد شوید.' }),
      ),
    );
    render(<AdminAppointments onBackToBooking={onBack} />);

    await waitFor(() => {
      expect(screen.getByText('ورود به پنل مدیریت آرایشگاه')).toBeInTheDocument();
    });
    expect(localStorage.getItem('barbershop_admin_token')).toBeNull();
  });
});
