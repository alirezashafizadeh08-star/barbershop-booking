import type { AdminAppointmentsResponse, LoginResponse } from '../types.ts';

export class AdminApiError extends Error {
  public readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'AdminApiError';
    this.status = status;
  }
}

/**
 * Pure HTTP call for POST /api/admin/login (does not touch localStorage).
 */
export async function requestAdminLogin(
  username: string,
  password: string,
): Promise<LoginResponse> {
  const response = await fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });

  const body = (await response.json()) as { message?: string } & Partial<LoginResponse>;

  if (!response.ok) {
    throw new AdminApiError(body.message || 'خطا در ورود به پنل مدیریت.', response.status);
  }

  if (!body.token || !body.username) {
    throw new AdminApiError('پاسخ نامعتبر از سرور دریافت شد.', response.status);
  }

  return { token: body.token, username: body.username };
}

/**
 * Pure HTTP call for GET /api/admin/appointments (does not touch localStorage).
 */
export async function requestAdminAppointments(
  date: string,
  token: string,
  signal?: AbortSignal,
): Promise<AdminAppointmentsResponse> {
  const url = date
    ? `/api/admin/appointments?date=${encodeURIComponent(date)}`
    : '/api/admin/appointments';
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
    signal,
  });

  const body = (await response.json()) as { message?: string } & Partial<AdminAppointmentsResponse>;

  if (!response.ok) {
    throw new AdminApiError(
      body.message || `خطا در دریافت نوبت‌ها (${response.status})`,
      response.status,
    );
  }

  return body as AdminAppointmentsResponse;
}

/**
 * Pure HTTP call for PATCH /api/admin/appointments/:id/cancel (does not touch localStorage).
 */
export async function requestCancelAdminAppointment(
  appointmentId: string,
  token: string,
): Promise<void> {
  const response = await fetch(`/api/admin/appointments/${appointmentId}/cancel`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  const body = (await response.json()) as { message?: string };

  if (!response.ok) {
    throw new AdminApiError(
      body.message || `خطا در لغو نوبت (${response.status})`,
      response.status,
    );
  }
}
