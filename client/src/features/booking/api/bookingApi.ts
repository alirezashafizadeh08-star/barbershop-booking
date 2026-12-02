import { mapServerErrorsToFieldErrors } from '../model/bookingValidation.ts';
import type {
  AppointmentConfirmation,
  BookingFormData,
  BookingValidationErrors,
} from '../types.ts';

export class BookingApiError extends Error {
  public readonly status: number;
  public readonly fieldErrors: BookingValidationErrors;

  constructor(message: string, status: number, fieldErrors: BookingValidationErrors = {}) {
    super(message);
    this.name = 'BookingApiError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

export async function submitBooking(
  data: BookingFormData,
  signal?: AbortSignal,
): Promise<AppointmentConfirmation> {
  let response: Response;

  try {
    response = await fetch('/api/appointments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
      signal,
    });
  } catch (networkErr) {
    if (networkErr instanceof DOMException && networkErr.name === 'AbortError') {
      throw networkErr;
    }
    throw new Error('خطا در اتصال به سرور. لطفاً اتصال اینترنت خود را بررسی کنید.');
  }

  // Safe JSON parsing: some error responses may have an empty or non-JSON body
  let body:
    | ({ message?: string; errors?: Record<string, unknown> } & Partial<AppointmentConfirmation>)
    | null = null;
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    const text = await response.text();
    if (text.trim().length > 0) {
      try {
        body = JSON.parse(text) as {
          message?: string;
          errors?: Record<string, unknown>;
        } & Partial<AppointmentConfirmation>;
      } catch {
        // body stays null — handled below
      }
    }
  }

  if (!response.ok) {
    const fieldErrors = mapServerErrorsToFieldErrors(body?.errors);
    const firstFieldMessage = Object.values(fieldErrors).find(Boolean);
    const message =
      body?.message ?? firstFieldMessage ?? `خطا در ثبت نوبت (${response.status.toString()})`;
    throw new BookingApiError(message, response.status, fieldErrors);
  }

  if (!body) {
    throw new Error('پاسخ نامعتبر از سرور دریافت شد. لطفاً دوباره تلاش کنید.');
  }

  return body as AppointmentConfirmation;
}
