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
 * Returns today's date formatted as YYYY-MM-DD based on Asia/Tehran timezone.
 */
export function getTehranTodayDate(now = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(now);
}

/**
 * Returns a date formatted as YYYY-MM-DD offset by `offsetDays` from today in Asia/Tehran timezone.
 * Uses pure calendar arithmetic on the Asia/Tehran date without hardcoded UTC offsets.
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
 * Returns the maximum allowed booking date (by default 7 days from today) in Asia/Tehran timezone.
 */
export function getTehranMaxBookingDate(daysAhead = 7, now = new Date()): string {
  return getTehranDateWithOffset(daysAhead, now);
}

/**
 * Returns the current time in Asia/Tehran timezone as { hours, minutes, timeString: 'HH:mm' }.
 */
export function getTehranCurrentTime(now = new Date()): {
  hours: number;
  minutes: number;
  timeString: string;
} {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tehran',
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
