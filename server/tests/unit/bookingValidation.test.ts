import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CONFLICTING_SERVICES_MESSAGE,
  bookingRequestSchema,
  getLatestStartTime,
  getTehranCurrentTime,
  getTehranDateWithOffset,
  getTehranMaxBookingDate,
  getTehranTodayDate,
  hasConflictingServiceNames,
  isValidCalendarDate,
  normalizeDigits,
} from '../../src/utils/bookingValidation.ts';

// Saturday 2026-01-03 11:30 in Asia/Tehran (UTC+03:30) == 08:00 UTC (inside working hours)
const NOW_UTC = '2026-01-03T08:00:00Z';
const SERVICE_ID = '11111111-1111-4111-8111-111111111111';
const SECOND_SERVICE_ID = '22222222-2222-4222-8222-222222222222';

function buildPayload(overrides: Record<string, unknown> = {}) {
  return {
    fullName: 'علی محمدی',
    phone: '09123456789',
    serviceIds: [SERVICE_ID],
    date: '2026-01-04',
    time: '10:00',
    ...overrides,
  };
}

function firstIssue(payload: Record<string, unknown>): string | undefined {
  const result = bookingRequestSchema.safeParse(payload);
  return result.success ? undefined : result.error.issues[0]?.message;
}

describe('Asia/Tehran date helpers', () => {
  it('computes today in Tehran across the UTC date boundary', () => {
    // 21:00 UTC on Jan 3 is already 00:30 on Jan 4 in Tehran
    expect(getTehranTodayDate(new Date('2026-01-03T21:00:00Z'))).toBe('2026-01-04');
    expect(getTehranTodayDate(new Date(NOW_UTC))).toBe('2026-01-03');
  });

  it('returns the current Tehran time as HH:mm', () => {
    expect(getTehranCurrentTime(new Date(NOW_UTC)).timeString).toBe('11:30');
  });

  it('computes offsets and the 7-day booking window', () => {
    const now = new Date(NOW_UTC);
    expect(getTehranDateWithOffset(1, now)).toBe('2026-01-04');
    expect(getTehranMaxBookingDate(7, now)).toBe('2026-01-10');
  });

  it('validates strict calendar dates', () => {
    expect(isValidCalendarDate('2026-01-31')).toBe(true);
    expect(isValidCalendarDate('2026-02-31')).toBe(false);
    expect(isValidCalendarDate('2026-99-99')).toBe(false);
    expect(isValidCalendarDate('2026/01/01')).toBe(false);
  });

  it('normalizes Persian and Arabic digits', () => {
    expect(normalizeDigits('۰۹۱۲۳۴۵۶۷۸۹')).toBe('09123456789');
    expect(normalizeDigits('٠٩١٢٣٤٥٦٧٨٩')).toBe('09123456789');
  });
});

describe('R1: latest allowed start time', () => {
  it.each([
    [30, '19:30'],
    [60, '19:00'],
    [90, '18:30'],
  ])('duration %i minutes -> %s', (duration, expected) => {
    expect(getLatestStartTime(duration)).toBe(expected);
  });
});

describe('C2/D3: service mutual exclusion without hardcoded UUIDs', () => {
  it('detects conflict purely by real service names', () => {
    expect(hasConflictingServiceNames(['اصلاح مو', 'اصلاح مو و ریش'])).toBe(true);
    expect(hasConflictingServiceNames(['اصلاح مو', 'رنگ مو'])).toBe(false);
    expect(hasConflictingServiceNames(['اصلاح مو و ریش', 'شست‌وشو و حالت‌دهی'])).toBe(false);
    expect(CONFLICTING_SERVICES_MESSAGE).toBe(
      'امکان انتخاب هم‌زمان «اصلاح مو» و «اصلاح مو و ریش» وجود ندارد.',
    );
  });
});

describe('bookingRequestSchema', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(NOW_UTC));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('accepts valid Persian/English names and R10 phones (English, Persian, Arabic digits)', () => {
    for (const phone of ['09123456789', '۰۹۱۲۳۴۵۶۷۸۹', '٠٩١٢٣٤٥٦٧٨٩']) {
      const result = bookingRequestSchema.safeParse(
        buildPayload({ fullName: 'نرگس‌خاتون رضایی', phone }),
      );
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.phone).toBe('09123456789');
      }
    }
  });

  it('rejects empty and invalid customer names with clear Persian messages', () => {
    expect(firstIssue(buildPayload({ fullName: '' }))).toBe(
      'لطفاً نام و نام خانوادگی خود را وارد کنید.',
    );
    expect(firstIssue(buildPayload({ fullName: '   ' }))).toBe(
      'لطفاً نام و نام خانوادگی خود را وارد کنید.',
    );
    expect(firstIssue(buildPayload({ fullName: 'ع' }))).toBe(
      'نام و نام خانوادگی باید حداقل ۲ حرف باشد.',
    );
    expect(firstIssue(buildPayload({ fullName: 'Ali 123' }))).toBe(
      'نام فقط باید شامل حروف فارسی یا انگلیسی و فاصله باشد (بدون عدد یا علامت).',
    );
  });

  it('R10: rejects empty or invalid mobile numbers', () => {
    expect(firstIssue(buildPayload({ phone: '   ' }))).toBe(
      'لطفاً شماره موبایل خود را وارد کنید.',
    );
    for (const badPhone of ['08123456789', '0912345678', '091234567890', '0912abc6789', '۰۸۱۲۳۴۵۶۷۸۹']) {
      expect(firstIssue(buildPayload({ phone: badPhone }))).toBe(
        'شماره موبایل باید با ۰۹ شروع شود و دقیقاً ۱۱ رقم باشد.',
      );
    }
  });

  it('rejects empty, malformed, and duplicate serviceIds without hardcoding service UUIDs', () => {
    expect(firstIssue(buildPayload({ serviceIds: [] }))).toBe('حداقل یک خدمت باید انتخاب شود.');
    expect(firstIssue(buildPayload({ serviceIds: ['not-a-uuid'] }))).toBe(
      'شناسه خدمت نامعتبر است.',
    );
    expect(firstIssue(buildPayload({ serviceIds: [SERVICE_ID, SERVICE_ID] }))).toBe(
      'شناسه خدمات انتخابی نباید تکراری باشد.',
    );
    // Schema itself does not block arbitrary valid UUID pairs; DB-level name check handles mutual exclusion
    expect(
      bookingRequestSchema.safeParse(buildPayload({ serviceIds: [SERVICE_ID, SECOND_SERVICE_ID] }))
        .success,
    ).toBe(true);
  });

  it('rejects impossible calendar dates', () => {
    expect(firstIssue(buildPayload({ date: '2026-02-31' }))).toBe(
      'تاریخ واردشده در تقویم معتبر نیست.',
    );
  });

  it('R3: rejects dates in the past', () => {
    expect(firstIssue(buildPayload({ date: '2026-01-02' }))).toBe(
      'امکان انتخاب تاریخ در گذشته وجود ندارد.',
    );
  });

  it('R3: rejects today times that already started (Asia/Tehran)', () => {
    // Current Tehran time is 11:30 -> 11:30 itself and earlier are rejected, 12:00 is allowed
    const pastMessage = 'امکان انتخاب ساعت در گذشته یا زمان فعلی وجود ندارد.';
    expect(firstIssue(buildPayload({ date: '2026-01-03', time: '11:30' }))).toBe(pastMessage);
    expect(firstIssue(buildPayload({ date: '2026-01-03', time: '11:00' }))).toBe(pastMessage);
    expect(firstIssue(buildPayload({ date: '2026-01-03', time: '12:00' }))).toBeUndefined();
  });

  it('rejects bookings further than 7 days ahead but accepts the last allowed day', () => {
    expect(firstIssue(buildPayload({ date: '2026-01-11' }))).toBe(
      'رزرو نوبت حداکثر تا ۷ روز آینده مجاز است.',
    );
    expect(firstIssue(buildPayload({ date: '2026-01-10' }))).toBeUndefined();
  });

  it('R1: rejects Fridays', () => {
    // 2026-01-09 is a Friday and is inside the 7-day window
    expect(firstIssue(buildPayload({ date: '2026-01-09' }))).toBe(
      'آرایشگاه در روزهای جمعه تعطیل است. لطفاً روز دیگری را انتخاب کنید.',
    );
  });

  it('R1: rejects start minutes other than 00 or 30', () => {
    expect(firstIssue(buildPayload({ time: '10:15' }))).toBe(
      'نوبت‌ها فقط در فاصله‌های ۳۰ دقیقه‌ای (دقیقه ۰۰ یا ۳۰) قابل رزرو هستند.',
    );
  });

  it('R1: rejects times outside 10:00-20:00 and accepts the 10:00 and 19:30 starts', () => {
    const hoursMessage = 'ساعت کاری آرایشگاه از ۱۰:۰۰ تا ۲۰:۰۰ است.';
    expect(firstIssue(buildPayload({ time: '09:30' }))).toBe(hoursMessage);
    expect(firstIssue(buildPayload({ time: '20:00' }))).toBe(hoursMessage);
    expect(firstIssue(buildPayload({ time: '10:00' }))).toBeUndefined();
    expect(firstIssue(buildPayload({ time: '19:30' }))).toBeUndefined();
  });
});
