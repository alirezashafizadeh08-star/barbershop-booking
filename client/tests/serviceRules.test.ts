import { describe, expect, it } from 'vitest';
import {
  calculateServicesTotals,
  toggleServiceSelection,
} from '../src/features/services/model/serviceRules.ts';
import {
  buildBookingPayload,
  mapServerErrorsToFieldErrors,
  validateBookingDraft,
} from '../src/features/booking/model/bookingValidation.ts';
import type { Service } from '../src/features/services/types.ts';

const SERVICES: Service[] = [
  { id: 's1', name: 'اصلاح مو', durationMinutes: 30, priceToman: 250000 },
  { id: 's2', name: 'اصلاح مو و ریش', durationMinutes: 60, priceToman: 350000 },
  { id: 's3', name: 'رنگ مو', durationMinutes: 90, priceToman: 900000 },
  { id: 's4', name: 'شست‌وشو و حالت‌دهی', durationMinutes: 30, priceToman: 150000 },
];

describe('serviceRules (extracted pure logic)', () => {
  it('enforces mutual exclusion when switching between «اصلاح مو» and «اصلاح مو و ریش»', () => {
    const step1 = toggleServiceSelection(SERVICES, ['s1', 's3'], 's2');
    expect(step1.selectedIds).toEqual(['s3', 's2']);
    expect(step1.error).toBeUndefined();

    const step2 = toggleServiceSelection(SERVICES, step1.selectedIds, 's1');
    expect(step2.selectedIds).toEqual(['s3', 's1']);
    expect(step2.error).toBeUndefined();
  });

  it('returns Persian error when deselecting the last remaining service', () => {
    const res = toggleServiceSelection(SERVICES, ['s1'], 's1');
    expect(res.selectedIds).toEqual([]);
    expect(res.error).toBe('حداقل یک خدمت باید انتخاب شود.');
  });

  it('calculates combined duration and price totals accurately', () => {
    const totals = calculateServicesTotals(SERVICES, ['s2', 's4']);
    expect(totals.selectedServices.map((s) => s.id)).toEqual(['s2', 's4']);
    expect(totals.totalDurationMinutes).toBe(90);
    expect(totals.totalPriceToman).toBe(500000);
  });
});

describe('bookingValidation draft helpers (extracted pure logic)', () => {
  const NOW = new Date('2026-01-03T08:00:00Z'); // Saturday 11:30 Tehran

  it('validates whole draft and normalizes payload digits/whitespace', () => {
    const draft = {
      fullName: '  علی محمدی  ',
      phone: ' ۰۹۱۲۳۴۵۶۷۸۹ ',
      serviceIds: ['s1'],
      date: '2026-01-04',
      time: '10:00',
    };

    const check = validateBookingDraft(draft, 30, NOW);
    expect(check.isValid).toBe(true);
    expect(buildBookingPayload(draft)).toEqual({
      fullName: 'علی محمدی',
      phone: '09123456789',
      serviceIds: ['s1'],
      date: '2026-01-04',
      time: '10:00',
    });
  });

  it('flags missing service selection in draft validation', () => {
    const check = validateBookingDraft(
      {
        fullName: 'علی محمدی',
        phone: '09123456789',
        serviceIds: [],
        date: '2026-01-04',
        time: '10:00',
      },
      0,
      NOW,
    );
    expect(check.isValid).toBe(false);
    expect(check.errors.serviceIds).toBe('حداقل یک خدمت باید انتخاب شود.');
  });

  it('maps HTTP 422 server error arrays to per-field Persian strings', () => {
    expect(
      mapServerErrorsToFieldErrors({
        fullName: ['لطفاً نام و نام خانوادگی خود را وارد کنید.'],
        phone: ['شماره موبایل باید با ۰۹ شروع شود و دقیقاً ۱۱ رقم باشد.'],
        unknownField: ['نادیده گرفته شود'],
      }),
    ).toEqual({
      fullName: 'لطفاً نام و نام خانوادگی خود را وارد کنید.',
      phone: 'شماره موبایل باید با ۰۹ شروع شود و دقیقاً ۱۱ رقم باشد.',
    });
  });
});
