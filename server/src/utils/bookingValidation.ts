import { z } from 'zod';

export const TEHRAN_TIMEZONE = 'Asia/Tehran';
export const OPENING_HOUR = 10;
export const CLOSING_HOUR = 20;
export const SLOT_INTERVAL_MINUTES = 30;
export const MAX_BOOKING_DAYS_AHEAD = 7;

export const HAIRCUT_SERVICE_NAME = 'اصلاح مو';
export const HAIRCUT_AND_BEARD_SERVICE_NAME = 'اصلاح مو و ریش';
export const CONFLICTING_SERVICES_MESSAGE =
  'امکان انتخاب هم‌زمان «اصلاح مو» و «اصلاح مو و ریش» وجود ندارد.';

/**
 * Checks whether a list of service names violates mutual-exclusion rules
 * («اصلاح مو» cannot be combined with «اصلاح مو و ریش»).
 */
export function hasConflictingServiceNames(serviceNames: string[]): boolean {
  return (
    serviceNames.includes(HAIRCUT_SERVICE_NAME) &&
    serviceNames.includes(HAIRCUT_AND_BEARD_SERVICE_NAME)
  );
}

/**
 * Normalizes Persian and Arabic digits to ASCII digits.
 */
export function normalizeDigits(input: string): string {
  const persianDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

  let result = input;
  for (let i = 0; i < 10; i++) {
    result = result.replaceAll(persianDigits[i], String(i)).replaceAll(arabicDigits[i], String(i));
  }
  return result;
}

/**
 * Checks whether a string is a strictly valid Gregorian calendar date in YYYY-MM-DD format.
 * Rejects impossible calendar dates such as 2026-99-99 or 2026-02-31.
 */
export function isValidCalendarDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }
  const [year, month, day] = dateStr.split('-').map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dateObj = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return (
    !Number.isNaN(dateObj.getTime()) &&
    dateObj.getUTCFullYear() === year &&
    dateObj.getUTCMonth() + 1 === month &&
    dateObj.getUTCDate() === day
  );
}

/**
 * Today's date in Asia/Tehran (YYYY-MM-DD).
 */
export function getTehranTodayDate(now = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: TEHRAN_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(now);
}

/**
 * Returns a date formatted as YYYY-MM-DD offset by `offsetDays` from today in Asia/Tehran timezone.
 */
export function getTehranDateWithOffset(offsetDays = 0, now = new Date()): string {
  const todayStr = getTehranTodayDate(now);
  if (offsetDays === 0) {
    return todayStr;
  }
  const [year, month, day] = todayStr.split('-').map(Number);
  const targetUtc = new Date(Date.UTC(year, month - 1, day + offsetDays, 12, 0, 0));
  const y = targetUtc.getUTCFullYear();
  const m = String(targetUtc.getUTCMonth() + 1).padStart(2, '0');
  const d = String(targetUtc.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Max booking date in Asia/Tehran (7 days ahead by default).
 */
export function getTehranMaxBookingDate(
  daysAhead = MAX_BOOKING_DAYS_AHEAD,
  now = new Date(),
): string {
  return getTehranDateWithOffset(daysAhead, now);
}

/**
 * Current time in Asia/Tehran as { hours, minutes, timeString: 'HH:mm' }.
 */
export function getTehranCurrentTime(now = new Date()): {
  hours: number;
  minutes: number;
  timeString: string;
} {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TEHRAN_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);

  const hourStr = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const minStr = parts.find((p) => p.type === 'minute')?.value ?? '00';
  const hours = parseInt(hourStr, 10);
  const minutes = parseInt(minStr, 10);
  const timeString = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;

  return { hours, minutes, timeString };
}

/**
 * Calculates the latest allowed start time (HH:mm) so that
 * (start_time + duration) <= 20:00.
 */
export function getLatestStartTime(durationMinutes = SLOT_INTERVAL_MINUTES): string {
  const closingMinutes = CLOSING_HOUR * 60;
  const latestStartMinutes = Math.max(OPENING_HOUR * 60, closingMinutes - durationMinutes);
  const hours = Math.floor(latestStartMinutes / 60);
  const minutes = latestStartMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

const NAME_REGEX = /^[a-zA-Z\u0600-\u06FF\uFB8A\u067E\u0686\u06AF\u200C\s]+$/;
const PHONE_REGEX = /^09\d{9}$/;

export const bookingRequestSchema = z
  .object({
    fullName: z
      .string({ required_error: 'لطفاً نام و نام خانوادگی خود را وارد کنید.' })
      .trim()
      .min(1, 'لطفاً نام و نام خانوادگی خود را وارد کنید.')
      .min(2, 'نام و نام خانوادگی باید حداقل ۲ حرف باشد.')
      .max(100, 'نام و نام خانوادگی نمی‌تواند بیش از ۱۰۰ حرف باشد.')
      .regex(
        NAME_REGEX,
        'نام فقط باید شامل حروف فارسی یا انگلیسی و فاصله باشد (بدون عدد یا علامت).',
      ),

    phone: z
      .string({ required_error: 'لطفاً شماره موبایل خود را وارد کنید.' })
      .trim()
      .transform((val) => normalizeDigits(val))
      .superRefine((val, ctx) => {
        if (!val) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'لطفاً شماره موبایل خود را وارد کنید.',
          });
          return;
        }
        if (!PHONE_REGEX.test(val)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'شماره موبایل باید با ۰۹ شروع شود و دقیقاً ۱۱ رقم باشد.',
          });
        }
      }),

    serviceIds: z
      .array(z.string().uuid('شناسه خدمت نامعتبر است.'), {
        required_error: 'حداقل یک خدمت باید انتخاب شود.',
      })
      .min(1, 'حداقل یک خدمت باید انتخاب شود.')
      .refine(
        (ids) => new Set(ids).size === ids.length,
        'شناسه خدمات انتخابی نباید تکراری باشد.',
      ),

    date: z
      .string({ required_error: 'لطفاً تاریخ نوبت را انتخاب کنید.' })
      .trim()
      .min(1, 'لطفاً تاریخ نوبت را انتخاب کنید.')
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'فرمت تاریخ باید YYYY-MM-DD باشد.')
      .refine((val) => isValidCalendarDate(val), 'تاریخ واردشده در تقویم معتبر نیست.'),

    time: z
      .string({ required_error: 'لطفاً ساعت نوبت را انتخاب کنید.' })
      .trim()
      .min(1, 'لطفاً ساعت نوبت را انتخاب کنید.')
      .regex(/^([01]\d|20):[0-5]\d$/, 'ساعت نوبت نامعتبر است.'),
  })
  .superRefine((data, ctx) => {
    const today = getTehranTodayDate();
    const maxDate = getTehranMaxBookingDate(MAX_BOOKING_DAYS_AHEAD);

    // 1. Validate date boundaries
    if (data.date < today) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['date'],
        message: 'امکان انتخاب تاریخ در گذشته وجود ندارد.',
      });
      return;
    }

    if (data.date > maxDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['date'],
        message: 'رزرو نوبت حداکثر تا ۷ روز آینده مجاز است.',
      });
      return;
    }

    // 2. Friday check (DOW === 5) — checked before time so invalid date is reported on `date`
    const [year, month, day] = data.date.split('-').map(Number);
    const dateObj = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
    if (dateObj.getUTCDay() === 5) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['date'],
        message: 'آرایشگاه در روزهای جمعه تعطیل است. لطفاً روز دیگری را انتخاب کنید.',
      });
      return;
    }

    // 3. Validate time boundaries & 30-minute intervals
    const [hours, minutes] = data.time.split(':').map(Number);
    if (minutes !== 0 && minutes !== SLOT_INTERVAL_MINUTES) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['time'],
        message: 'نوبت‌ها فقط در فاصله‌های ۳۰ دقیقه‌ای (دقیقه ۰۰ یا ۳۰) قابل رزرو هستند.',
      });
      return;
    }

    if (hours < OPENING_HOUR || hours >= CLOSING_HOUR) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['time'],
        message: 'ساعت کاری آرایشگاه از ۱۰:۰۰ تا ۲۰:۰۰ است.',
      });
      return;
    }

    // 4. Strict past-time validation for today in Asia/Tehran (R3)
    if (data.date === today) {
      const currentTehranTime = getTehranCurrentTime().timeString;
      if (data.time <= currentTehranTime) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['time'],
          message: 'امکان انتخاب ساعت در گذشته یا زمان فعلی وجود ندارد.',
        });
      }
    }
  });

export type BookingRequestInput = z.infer<typeof bookingRequestSchema>;
