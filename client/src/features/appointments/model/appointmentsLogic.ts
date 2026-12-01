import { getTehranTodayDate, isValidCalendarDate } from '../../../utils/tehranDate.ts';
import type { AdminAppointmentItem } from '../types.ts';

/**
 * Resolves the initial selected date in the admin panel from `?date=YYYY-MM-DD`,
 * falling back to today's date in Asia/Tehran when missing or invalid.
 */
export function resolveInitialAdminDate(search: string, now = new Date()): string {
  const params = new URLSearchParams(search);
  const urlDate = params.get('date')?.trim() ?? '';
  if (isValidCalendarDate(urlDate)) {
    return urlDate;
  }
  return getTehranTodayDate(now);
}

/**
 * Validates a user-selected date string and falls back to today's date in Asia/Tehran if invalid.
 */
export function normalizeAdminSelectedDate(dateStr: string, now = new Date()): string {
  return isValidCalendarDate(dateStr) ? dateStr : getTehranTodayDate(now);
}

/**
 * Computes summary counts by status for the loaded appointments.
 */
export function summarizeAppointments(appointments: AdminAppointmentItem[]): {
  total: number;
  confirmedCount: number;
  cancelledCount: number;
  completedCount: number;
} {
  return {
    total: appointments.length,
    confirmedCount: appointments.filter((a) => a.status === 'CONFIRMED').length,
    cancelledCount: appointments.filter((a) => a.status === 'CANCELLED').length,
    completedCount: appointments.filter((a) => a.status === 'COMPLETED').length,
  };
}

/**
 * Applies rule R4 (cancel without physical delete) locally on the loaded appointment list.
 */
export function applyCancelledStatusLocally(
  appointments: AdminAppointmentItem[],
  cancelledId: string,
  cancelledAtIso = new Date().toISOString(),
): AdminAppointmentItem[] {
  return appointments.map((item) =>
    item.id === cancelledId
      ? { ...item, status: 'CANCELLED', cancelledAt: cancelledAtIso }
      : item,
  );
}
