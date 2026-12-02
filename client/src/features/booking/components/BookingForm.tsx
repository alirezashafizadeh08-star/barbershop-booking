import { useId, useState, type FormEvent } from 'react';
import { Card } from '../../../ui/Card.tsx';
import { Input } from '../../../ui/Input.tsx';
import { ServiceSelector } from '../../services/components/ServiceSelector.tsx';
import {
  calculateServicesTotals,
  toggleServiceSelection,
} from '../../services/model/serviceRules.ts';
import type { Service } from '../../services/types.ts';
import { BookingApiError, submitBooking } from '../api/bookingApi.ts';
import {
  buildBookingPayload,
  formatDuration,
  formatPersianDate,
  formatPrice,
  getAvailableTimeSlots,
  getLatestStartTime,
  getTehranMaxBookingDate,
  getTehranTodayDate,
  normalizeDigits,
  validateBookingDate,
  validateBookingDraft,
  validateBookingTime,
  validateFullName,
  validatePhone,
} from '../model/bookingValidation.ts';
import type {
  AppointmentConfirmation,
  BookingFormData,
  BookingValidationErrors,
} from '../types.ts';

interface BookingFormProps {
  services: Service[];
  onSubmit?: (data: BookingFormData) => void;
}

export function BookingForm({ services, onSubmit }: BookingFormProps) {
  const fullNameId = useId();
  const phoneId = useId();
  const dateId = useId();
  const timeId = useId();

  const todayTehran = getTehranTodayDate();
  const maxBookingDateTehran = getTehranMaxBookingDate(7);

  // Form State
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>(
    services.length > 0 ? [services[0].id] : [],
  );
  const [date, setDate] = useState(todayTehran);
  const [time, setTime] = useState('');

  // Validation State
  const [errors, setErrors] = useState<BookingValidationErrors>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  // Submission State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmedAppointment, setConfirmedAppointment] =
    useState<AppointmentConfirmation | null>(null);

  const { selectedServices, totalDurationMinutes, totalPriceToman } = calculateServicesTotals(
    services,
    selectedServiceIds,
  );

  const availableSlots = getAvailableTimeSlots(date, totalDurationMinutes);
  const latestStartTime = getLatestStartTime(totalDurationMinutes);
  const isToday = date === todayTehran;
  const noSlotsAvailableToday = isToday && availableSlots.length === 0;

  const minTime = isToday ? availableSlots[0] : '10:00';
  const maxTime = latestStartTime;

  function handleToggleService(serviceId: string) {
    setSelectedServiceIds((prev) => {
      const { selectedIds: next, error: serviceError } = toggleServiceSelection(
        services,
        prev,
        serviceId,
      );
      setErrors((e) => ({ ...e, serviceIds: serviceError }));

      const { totalDurationMinutes: nextDuration } = calculateServicesTotals(services, next);
      if (time) {
        const timeErr = validateBookingTime(date, time, nextDuration);
        if (timeErr) {
          setTime('');
          setErrors((e) => ({ ...e, time: undefined }));
        }
      }

      return next;
    });
  }

  function handleFullNameChange(value: string) {
    setFullName(value);
    if (touched.fullName) {
      setErrors((prev) => ({
        ...prev,
        fullName: validateFullName(value) ?? undefined,
      }));
    }
  }

  function handleFullNameBlur() {
    setTouched((prev) => ({ ...prev, fullName: true }));
    setErrors((prev) => ({
      ...prev,
      fullName: validateFullName(fullName) ?? undefined,
    }));
  }

  function handlePhoneChange(value: string) {
    const normalized = normalizeDigits(value);
    setPhone(normalized);
    if (touched.phone) {
      setErrors((prev) => ({
        ...prev,
        phone: validatePhone(normalized) ?? undefined,
      }));
    }
  }

  function handlePhoneBlur() {
    setTouched((prev) => ({ ...prev, phone: true }));
    setErrors((prev) => ({
      ...prev,
      phone: validatePhone(phone) ?? undefined,
    }));
  }

  function handleDateChange(newDate: string) {
    setDate(newDate);
    const dateErr = validateBookingDate(newDate);
    setErrors((prev) => ({
      ...prev,
      date: dateErr ?? undefined,
    }));

    if (time) {
      const timeErr = validateBookingTime(newDate, time, totalDurationMinutes);
      if (timeErr) {
        setTime('');
        setErrors((prev) => ({ ...prev, time: undefined }));
      }
    }
  }

  function handleTimeChange(newTime: string) {
    setTime(newTime);
    const timeErr = validateBookingTime(date, newTime, totalDurationMinutes);
    setErrors((prev) => ({
      ...prev,
      time: timeErr ?? undefined,
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const draft: BookingFormData = {
      fullName,
      phone,
      serviceIds: selectedServiceIds,
      date,
      time,
    };

    const validation = validateBookingDraft(draft, totalDurationMinutes);
    setErrors(validation.errors);
    setTouched({
      fullName: true,
      phone: true,
      date: true,
      time: true,
      serviceIds: true,
    });

    if (!validation.isValid) {
      return;
    }

    const payload = buildBookingPayload(draft);

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const result = await submitBooking(payload);
      setConfirmedAppointment(result);
      if (onSubmit) {
        onSubmit(payload);
      }
    } catch (err: unknown) {
      if (err instanceof BookingApiError && Object.keys(err.fieldErrors).length > 0) {
        setErrors((prev) => ({ ...prev, ...err.fieldErrors }));
        const serverTouched: Record<string, boolean> = {};
        for (const key of Object.keys(err.fieldErrors)) {
          serverTouched[key] = true;
        }
        setTouched((prev) => ({ ...prev, ...serverTouched }));

        const shownInline = Object.values(err.fieldErrors).includes(err.message);
        if (!shownInline) {
          setSubmitError(err.message);
        }
      } else {
        const message = err instanceof Error ? err.message : 'خطای نامشخصی در ثبت نوبت رخ داد.';
        setSubmitError(message);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleResetToNewBooking() {
    setConfirmedAppointment(null);
    setSubmitError(null);
    setFullName('');
    setPhone('');
    setTime('');
    setDate(todayTehran);
    setSelectedServiceIds(services.length > 0 ? [services[0].id] : []);
    setErrors({});
    setTouched({});
  }

  if (confirmedAppointment) {
    return (
      <Card variant="subtle" className="space-y-4 p-4 sm:p-5">
        <div className="flex items-center gap-2 border-b border-stone-200 pb-3">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-600 text-sm text-white">
            ✓
          </span>
          <div>
            <h3 className="font-bold text-stone-900">نوبت شما با موفقیت ثبت شد!</h3>
            <p className="text-xs text-stone-500">اطلاعات نوبت در سامانه ثبت گردید.</p>
          </div>
        </div>

        {/* کد پیگیری برجسته */}
        <div className="rounded-xl border border-emerald-300 bg-emerald-50/80 p-4 text-center">
          <span className="text-xs font-medium text-emerald-800">کد پیگیری اختصاصی نوبت:</span>
          <div className="mt-1 font-mono text-2xl font-extrabold tracking-widest text-emerald-950">
            {confirmedAppointment.trackingCode}
          </div>
          <p className="mt-1 text-[11px] text-emerald-700">
            لطفاً این کد پیگیری را جهت مراجعه حضوری یا لغو نوبت یادداشت فرمایید.
          </p>
        </div>

        <div className="divide-y divide-stone-200 text-sm">
          <div className="flex justify-between items-start gap-3 py-2 text-stone-700">
            <span className="text-stone-500 shrink-0">نام مشتری:</span>
            <span className="font-semibold text-stone-900 break-words text-left">
              {confirmedAppointment.customerName}
            </span>
          </div>

          <div className="flex justify-between py-2 text-stone-700">
            <span className="text-stone-500">شماره موبایل:</span>
            <span dir="ltr" className="font-mono font-medium text-stone-900">
              {confirmedAppointment.phone}
            </span>
          </div>

          <div className="flex justify-between py-2 text-stone-700">
            <span className="text-stone-500">تاریخ نوبت:</span>
            <span className="font-medium text-stone-900">
              {formatPersianDate(confirmedAppointment.date)} ({confirmedAppointment.date})
            </span>
          </div>

          <div className="flex justify-between py-2 text-stone-700">
            <span className="text-stone-500">ساعت نوبت:</span>
            <span className="font-semibold text-stone-900">{confirmedAppointment.time}</span>
          </div>

          <div className="py-2">
            <span className="text-stone-500">
              خدمات رزروشده ({confirmedAppointment.services.length} مورد):
            </span>
            <ul className="mt-1.5 space-y-1">
              {confirmedAppointment.services.map((service) => (
                <li
                  key={service.id}
                  className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 text-xs border border-stone-200"
                >
                  <span className="font-medium text-stone-800">{service.name}</span>
                  <div className="flex items-center gap-3">
                    <span className="text-stone-500">{formatDuration(service.durationMinutes)}</span>
                    <span className="font-semibold text-emerald-700">
                      {formatPrice(service.priceToman)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex justify-between py-2.5 font-semibold text-stone-900">
            <span>مجموع مدت‌زمان:</span>
            <span>{formatDuration(confirmedAppointment.durationMinutes)}</span>
          </div>

          <div className="flex justify-between py-2.5 text-base font-bold text-emerald-800">
            <span>مبلغ قابل پرداخت (حضوری):</span>
            <span>{formatPrice(confirmedAppointment.priceToman)}</span>
          </div>
        </div>

        <div className="rounded-lg bg-stone-100 p-2.5 text-center text-xs text-stone-600">
          پرداخت هزینه صرفاً به‌صورت حضوری در محل آرایشگاه انجام خواهد شد.
        </div>

        <div className="pt-2">
          <button
            type="button"
            onClick={handleResetToNewBooking}
            className="w-full cursor-pointer rounded-xl bg-stone-900 py-2.5 text-sm font-medium text-white transition hover:bg-stone-800 focus:outline-none"
          >
            ثبت نوبت جدید
          </button>
        </div>
      </Card>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {submitError && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
          {submitError}
        </div>
      )}

      {/* ۱. انتخاب خدمات */}
      <ServiceSelector
        services={services}
        selectedServiceIds={selectedServiceIds}
        selectedServices={selectedServices}
        totalDurationMinutes={totalDurationMinutes}
        totalPriceToman={totalPriceToman}
        error={errors.serviceIds}
        onToggleService={handleToggleService}
      />

      <hr className="border-stone-100" />

      {/* ۲. نام و نام خانوادگی */}
      <Input
        id={fullNameId}
        label="نام و نام خانوادگی"
        requiredMark
        type="text"
        placeholder="مثال: علی محمدی"
        value={fullName}
        onChange={(e) => handleFullNameChange(e.target.value)}
        onBlur={handleFullNameBlur}
        error={errors.fullName}
      />

      {/* ۳. شماره موبایل */}
      <Input
        id={phoneId}
        label="شماره موبایل"
        requiredMark
        type="tel"
        dir="ltr"
        placeholder="09123456789"
        value={phone}
        onChange={(e) => handlePhoneChange(e.target.value)}
        onBlur={handlePhoneBlur}
        error={errors.phone}
        inputClassName="text-right font-mono"
      />

      {/* ۴. تاریخ و ساعت نوبت */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Input
          id={dateId}
          label="تاریخ نوبت"
          requiredMark
          type="date"
          min={todayTehran}
          max={maxBookingDateTehran}
          value={date}
          onChange={(e) => handleDateChange(e.target.value)}
          error={errors.date}
        >
          {date && !errors.date && (
            <p className="mt-1 text-[11px] text-stone-500 font-medium">{formatPersianDate(date)}</p>
          )}
        </Input>

        <Input
          id={timeId}
          label="ساعت نوبت"
          requiredMark
          type="time"
          list="available-time-slots"
          min={minTime}
          max={maxTime}
          step="1800"
          disabled={noSlotsAvailableToday}
          value={time}
          onChange={(e) => handleTimeChange(e.target.value)}
          error={errors.time}
        >
          <datalist id="available-time-slots">
            {availableSlots.map((slot) => (
              <option key={slot} value={slot} />
            ))}
          </datalist>
          {noSlotsAvailableToday ? (
            <p className="mt-1 text-xs text-amber-700 font-medium">
              تمامی نوبت‌های مجاز امروز به پایان رسیده‌اند. لطفاً روز دیگری را انتخاب کنید.
            </p>
          ) : (
            <p className="mt-1 text-[11px] text-stone-400">
              ساعت کاری: ۱۰:۰۰ تا ۲۰:۰۰ (آخرین سانس مجاز: {latestStartTime})
            </p>
          )}
        </Input>
      </div>

      {/* ۵. دکمه ارسال */}
      <button
        type="submit"
        disabled={noSlotsAvailableToday || isSubmitting}
        className={`w-full rounded-xl py-3 sm:py-3.5 text-sm font-semibold text-white transition focus:outline-none focus:ring-2 focus:ring-stone-900/20 flex items-center justify-center gap-2 ${
          noSlotsAvailableToday || isSubmitting
            ? 'cursor-not-allowed bg-stone-400'
            : 'cursor-pointer bg-stone-900 hover:bg-stone-800 active:scale-[0.99]'
        }`}
      >
        {isSubmitting ? (
          <>
            <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
            <span>در حال ثبت نوبت…</span>
          </>
        ) : (
          'ثبت نوبت'
        )}
      </button>
    </form>
  );
}
