import { describe, expect, it } from 'vitest';
import {
  formatDuration,
  getAvailableTimeSlots,
  getLatestStartTime,
  getTehranDateWithOffset,
  getTehranMaxBookingDate,
  getTehranTodayDate,
  isValidCalendarDate,
  normalizeDigits,
  validateBookingDate,
  validateBookingTime,
  validateFullName,
  validatePhone,
} from '../src/features/booking/model/bookingValidation.ts';

// Saturday 2026-01-03 11:30 in Asia/Tehran (UTC+03:30) == 08:00 UTC (inside working hours)
const NOW = new Date('2026-01-03T08:00:00Z');

describe('normalizeDigits', () => {
  it('converts Persian and Arabic digits to ASCII', () => {
    expect(normalizeDigits('۰۹۱۲۳۴۵۶۷۸۹')).toBe('09123456789');
    expect(normalizeDigits('٠٩١٢٣٤٥٦٧٨٩')).toBe('09123456789');
    expect(normalizeDigits('abc 123')).toBe('abc 123');
  });
});

describe('validateFullName', () => {
  it('accepts Persian names (including ZWNJ) and Latin names', () => {
    expect(validateFullName('علی محمدی')).toBeNull();
    expect(validateFullName('نرگس‌خاتون رضایی')).toBeNull();
    expect(validateFullName('Ali Reza')).toBeNull();
  });

  it('rejects empty, too short, too long and invalid names', () => {
    expect(validateFullName('   ')).toBe('لطفاً نام و نام خانوادگی خود را وارد کنید.');
    expect(validateFullName('ع')).toBe('نام و نام خانوادگی باید حداقل ۲ حرف باشد.');
    expect(validateFullName('ع'.repeat(101))).toBe('نام و نام خانوادگی نمی‌تواند بیش از ۱۰۰ حرف باشد.');
    expect(validateFullName('Ali 123')).toBe(
      'نام فقط باید شامل حروف فارسی یا انگلیسی و فاصله باشد (بدون عدد یا علامت).',
    );
  });
});

describe('validatePhone', () => {
  it('accepts valid Iranian mobile numbers, including Persian digits', () => {
    expect(validatePhone('09123456789')).toBeNull();
    expect(validatePhone('۰۹۱۲۳۴۵۶۷۸۹')).toBeNull();
  });

  it('rejects invalid numbers with Persian messages', () => {
    expect(validatePhone('')).toBe('لطفاً شماره موبایل خود را وارد کنید.');
    expect(validatePhone('08123456789')).toBe('شماره موبایل باید با ۰۹ شروع شود (مثال: ۰۹۱۲۳۴۵۶۷۸۹).');
    expect(validatePhone('09abc456789')).toBe('شماره موبایل فقط می‌تواند شامل ارقام باشد.');
    expect(validatePhone('0912345678')).toBe('شماره موبایل باید دقیقاً ۱۱ رقم باشد.');
  });
});

describe('Asia/Tehran helpers', () => {
  it('computes today, offsets and the 7-day window', () => {
    expect(getTehranTodayDate(NOW)).toBe('2026-01-03');
    expect(getTehranTodayDate(new Date('2026-01-03T21:00:00Z'))).toBe('2026-01-04');
    expect(getTehranDateWithOffset(2, NOW)).toBe('2026-01-05');
    expect(getTehranMaxBookingDate(7, NOW)).toBe('2026-01-10');
  });

  it('validates calendar dates strictly', () => {
    expect(isValidCalendarDate('2026-01-31')).toBe(true);
    expect(isValidCalendarDate('2026-02-31')).toBe(false);
  });
});

describe('R1: working hours', () => {
  it.each([
    [30, '19:30'],
    [60, '19:00'],
    [90, '18:30'],
  ])('latest start for %i minutes is %s', (duration, expected) => {
    expect(getLatestStartTime(duration)).toBe(expected);
  });

  it('generates 30-minute slots from 10:00 up to the latest start', () => {
    const slots = getAvailableTimeSlots('2026-01-04', 60, NOW);
    expect(slots[0]).toBe('10:00');
    expect(slots.at(-1)).toBe('19:00');
    expect(slots).toHaveLength(19);
    expect(slots.every((slot) => slot.endsWith(':00') || slot.endsWith(':30'))).toBe(true);
  });

  it('R3: removes slots that already started today (Asia/Tehran)', () => {
    const slots = getAvailableTimeSlots('2026-01-03', 30, NOW);
    expect(slots[0]).toBe('12:00');
    expect(slots).not.toContain('11:30');
  });

  it('validateBookingTime enforces boundaries per duration', () => {
    expect(validateBookingTime('2026-01-04', '19:30', 30, NOW)).toBeNull();
    expect(validateBookingTime('2026-01-04', '19:30', 60, NOW)).toBe(
      'با توجه به مدت‌زمان خدمت (60 دقیقه)، آخرین ساعت شروع مجاز 19:00 است.',
    );
    expect(validateBookingTime('2026-01-04', '18:30', 90, NOW)).toBeNull();
    expect(validateBookingTime('2026-01-04', '19:00', 90, NOW)).not.toBeNull();
    expect(validateBookingTime('2026-01-04', '10:15', 30, NOW)).toBe(
      'نوبت‌ها فقط در فاصله‌های ۳۰ دقیقه‌ای (دقیقه ۰۰ یا ۳۰) قابل رزرو هستند.',
    );
    expect(validateBookingTime('2026-01-04', '09:30', 30, NOW)).toBe('ساعت کاری آرایشگاه از ۱۰:۰۰ شروع می‌شود.');
    expect(validateBookingTime('2026-01-04', '', 30, NOW)).toBe('لطفاً ساعت نوبت را انتخاب کنید.');
  });

  it('R3: validateBookingTime rejects past and current time today', () => {
    const message = 'امکان انتخاب ساعت در گذشته یا زمان فعلی وجود ندارد.';
    expect(validateBookingTime('2026-01-03', '11:30', 30, NOW)).toBe(message);
    expect(validateBookingTime('2026-01-03', '11:00', 30, NOW)).toBe(message);
    expect(validateBookingTime('2026-01-03', '12:00', 30, NOW)).toBeNull();
  });
});

describe('validateBookingDate', () => {
  it('accepts today and the last allowed day', () => {
    expect(validateBookingDate('2026-01-03', NOW)).toBeNull();
    expect(validateBookingDate('2026-01-10', NOW)).toBeNull();
  });

  it('rejects past, too-far, invalid and Friday dates', () => {
    expect(validateBookingDate('2026-01-02', NOW)).toBe('امکان انتخاب تاریخ در گذشته وجود ندارد.');
    expect(validateBookingDate('2026-01-11', NOW)).toBe('رزرو نوبت حداکثر تا ۷ روز آینده مجاز است.');
    expect(validateBookingDate('2026-02-31', NOW)).toBe('تاریخ انتخاب‌شده معتبر نیست.');
    expect(validateBookingDate('', NOW)).toBe('لطفاً تاریخ نوبت را انتخاب کنید.');
    expect(validateBookingDate('2026-01-09', NOW)).toBe(
      'آرایشگاه در روزهای جمعه تعطیل است. لطفاً روز دیگری را انتخاب کنید.',
    );
  });
});

describe('formatDuration', () => {
  it('formats minutes in Persian text', () => {
    expect(formatDuration(30)).toBe('30 دقیقه');
    expect(formatDuration(60)).toBe('1 ساعت');
    expect(formatDuration(90)).toBe('1 ساعت و 30 دقیقه');
  });
});
