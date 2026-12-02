import { normalizeDigits } from '../../../utils/digits.ts';
import { formatDuration, formatPersianDate, formatPrice } from '../../../utils/formatters.ts';
import {
  getTehranCurrentTime,
  getTehranDateWithOffset,
  getTehranMaxBookingDate,
  getTehranTodayDate,
  isValidCalendarDate,
} from '../../../utils/tehranDate.ts';
import type { BookingFormData, BookingValidationErrors } from '../types.ts';

export {
  normalizeDigits,
  isValidCalendarDate,
  getTehranTodayDate,
  getTehranDateWithOffset,
  getTehranMaxBookingDate,
  getTehranCurrentTime,
  formatPrice,
  formatDuration,
  formatPersianDate,
};

/**
 * Validates customer name:
 * - Must not be empty.
 * - Minimum 2, maximum 100 characters.
 * - Only Persian or Latin letters, spaces, and Persian half-space (ZWNJ).
 * - No numbers or special symbols.
 */
export function validateFullName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) {
    return 'لطفاً نام و نام خانوادگی خود را وارد کنید.';
  }

  if (trimmed.length < 2) {
    return 'نام و نام خانوادگی باید حداقل ۲ حرف باشد.';
  }

  if (trimmed.length > 100) {
    return 'نام و نام خانوادگی نمی‌تواند بیش از ۱۰۰ حرف باشد.';
  }

  const nameRegex = /^[a-zA-Z\u0600-\u06FF\uFB8A\u067E\u0686\u06AF\u200C\s]+$/;
  if (!nameRegex.test(trimmed)) {
    return 'نام فقط باید شامل حروف فارسی یا انگلیسی و فاصله باشد (بدون عدد یا علامت).';
  }

  return null;
}

/**
 * Validates Iranian mobile phone number:
 * - Must be 11 digits.
 * - Must start with 09.
 * - Digits only.
 */
export function validatePhone(phone: string): string | null {
  const normalized = normalizeDigits(phone).trim();
  if (!normalized) {
    return 'لطفاً شماره موبایل خود را وارد کنید.';
  }

  if (!normalized.startsWith('09')) {
    return 'شماره موبایل باید با ۰۹ شروع شود (مثال: ۰۹۱۲۳۴۵۶۷۸۹).';
  }

  if (!/^\d+$/.test(normalized)) {
    return 'شماره موبایل فقط می‌تواند شامل ارقام باشد.';
  }

  if (normalized.length !== 11) {
    return 'شماره موبایل باید دقیقاً ۱۱ رقم باشد.';
  }

  return null;
}

/**
 * Calculates the latest allowed start time (HH:mm) so that
 * (start_time + duration) <= 20:00 (closing time).
 */
export function getLatestStartTime(durationMinutes = 30): string {
  const closingMinutes = 20 * 60;
  const latestStartMinutes = Math.max(10 * 60, closingMinutes - durationMinutes);
  const hours = Math.floor(latestStartMinutes / 60);
  const minutes = latestStartMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/**
 * Generates all valid 30-minute time slots (HH:mm) between 10:00 and 20:00 for a given date.
 * If date is today in Tehran, excludes any slot that has already started or is currently now.
 */
export function getAvailableTimeSlots(
  dateStr: string,
  durationMinutes = 30,
  now = new Date(),
): string[] {
  const today = getTehranTodayDate(now);
  const latestStart = getLatestStartTime(durationMinutes);
  const nowTehran = getTehranCurrentTime(now).timeString;

  const allSlots: string[] = [];
  for (let h = 10; h < 20; h++) {
    for (const m of [0, 30]) {
      const slot = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      if (slot <= latestStart) {
        allSlots.push(slot);
      }
    }
  }

  if (dateStr === today) {
    return allSlots.filter((slot) => slot > nowTehran);
  }

  return allSlots;
}

/**
 * Validates that the selected date is not in the past and within the allowed 7-day future window.
 */
export function validateBookingDate(dateStr: string, now = new Date()): string | null {
  if (!dateStr || !dateStr.trim()) {
    return 'لطفاً تاریخ نوبت را انتخاب کنید.';
  }

  if (!isValidCalendarDate(dateStr.trim())) {
    return 'تاریخ انتخاب‌شده معتبر نیست.';
  }

  const today = getTehranTodayDate(now);
  const maxDate = getTehranMaxBookingDate(7, now);

  if (dateStr < today) {
    return 'امکان انتخاب تاریخ در گذشته وجود ندارد.';
  }

  if (dateStr > maxDate) {
    return 'رزرو نوبت حداکثر تا ۷ روز آینده مجاز است.';
  }

  const [year, month, day] = dateStr.split('-').map(Number);
  const dateObj = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  if (dateObj.getUTCDay() === 5) {
    return 'آرایشگاه در روزهای جمعه تعطیل است. لطفاً روز دیگری را انتخاب کنید.';
  }

  return null;
}

/**
 * Validates the selected booking time (R1 & R3).
 */
export function validateBookingTime(
  dateStr: string,
  timeStr: string,
  durationMinutes = 30,
  now = new Date(),
): string | null {
  if (!timeStr || !timeStr.trim()) {
    return 'لطفاً ساعت نوبت را انتخاب کنید.';
  }

  if (!/^([01]\d|20):[0-5]\d$/.test(timeStr)) {
    return 'ساعت نوبت نامعتبر است.';
  }

  const [hours, minutes] = timeStr.split(':').map(Number);

  if (minutes !== 0 && minutes !== 30) {
    return 'نوبت‌ها فقط در فاصله‌های ۳۰ دقیقه‌ای (دقیقه ۰۰ یا ۳۰) قابل رزرو هستند.';
  }

  if (hours < 10) {
    return 'ساعت کاری آرایشگاه از ۱۰:۰۰ شروع می‌شود.';
  }

  const latestStart = getLatestStartTime(durationMinutes);
  if (timeStr > latestStart) {
    return `با توجه به مدت‌زمان خدمت (${durationMinutes} دقیقه)، آخرین ساعت شروع مجاز ${latestStart} است.`;
  }

  const today = getTehranTodayDate(now);
  if (dateStr === today) {
    const currentTehran = getTehranCurrentTime(now).timeString;
    if (timeStr <= currentTehran) {
      return 'امکان انتخاب ساعت در گذشته یا زمان فعلی وجود ندارد.';
    }
  }

  return null;
}

/**
 * Pure whole-form validation for a booking draft.
 */
export function validateBookingDraft(
  draft: BookingFormData,
  totalDurationMinutes: number,
  now = new Date(),
): { isValid: boolean; errors: BookingValidationErrors } {
  const nameError = validateFullName(draft.fullName);
  const phoneError = validatePhone(draft.phone);
  const dateError = validateBookingDate(draft.date, now);
  const serviceError = draft.serviceIds.length === 0 ? 'حداقل یک خدمت باید انتخاب شود.' : null;
  const timeError = validateBookingTime(draft.date, draft.time, totalDurationMinutes, now);

  return {
    isValid: !nameError && !phoneError && !dateError && !serviceError && !timeError,
    errors: {
      fullName: nameError ?? undefined,
      phone: phoneError ?? undefined,
      date: dateError ?? undefined,
      serviceIds: serviceError ?? undefined,
      time: timeError ?? undefined,
    },
  };
}

/**
 * Normalizes and trims booking draft values into the API request payload.
 */
export function buildBookingPayload(draft: BookingFormData): BookingFormData {
  return {
    fullName: draft.fullName.trim(),
    phone: normalizeDigits(draft.phone).trim(),
    serviceIds: draft.serviceIds,
    date: draft.date,
    time: draft.time,
  };
}

const BOOKING_ERROR_FIELDS: Array<keyof BookingValidationErrors> = [
  'fullName',
  'phone',
  'serviceIds',
  'date',
  'time',
];

/**
 * Extracts per-field Persian validation messages from a server HTTP 422 `errors` object.
 */
export function mapServerErrorsToFieldErrors(
  serverErrors?: Record<string, unknown>,
): BookingValidationErrors {
  if (!serverErrors || typeof serverErrors !== 'object') {
    return {};
  }

  const mapped: BookingValidationErrors = {};
  for (const field of BOOKING_ERROR_FIELDS) {
    const raw = serverErrors[field];
    if (Array.isArray(raw)) {
      const firstMsg = raw.find(
        (item): item is string => typeof item === 'string' && item.trim().length > 0,
      );
      if (firstMsg) {
        mapped[field] = firstMsg;
      }
    } else if (typeof raw === 'string' && raw.trim().length > 0) {
      mapped[field] = raw;
    }
  }

  return mapped;
}
