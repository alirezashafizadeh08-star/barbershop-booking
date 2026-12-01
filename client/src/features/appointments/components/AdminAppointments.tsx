import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Card } from '../../../ui/Card.tsx';
import { Input } from '../../../ui/Input.tsx';
import { Modal } from '../../../ui/Modal.tsx';
import { getTehranDateWithOffset, getTehranTodayDate } from '../../../utils/tehranDate.ts';
import {
  requestAdminAppointments,
  requestAdminLogin,
  requestCancelAdminAppointment,
} from '../api/adminAppointmentsApi.ts';
import {
  clearStoredAdminSession,
  getStoredAdminToken,
  getStoredAdminUsername,
  isUnauthorizedAdminError,
  setStoredAdminSession,
} from '../model/adminSession.ts';
import {
  applyCancelledStatusLocally,
  normalizeAdminSelectedDate,
  resolveInitialAdminDate,
  summarizeAppointments,
} from '../model/appointmentsLogic.ts';
import type { AdminAppointmentItem } from '../types.ts';

interface AdminAppointmentsProps {
  onBackToBooking: () => void;
}

export function AdminAppointments({ onBackToBooking }: AdminAppointmentsProps) {
  // Auth state
  const [token, setToken] = useState<string | null>(getStoredAdminToken());
  const [username, setUsername] = useState<string>(getStoredAdminUsername() || '');
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Appointments state
  const todayTehran = getTehranTodayDate();
  const tomorrowTehran = getTehranDateWithOffset(1);
  const dayAfterTomorrowTehran = getTehranDateWithOffset(2);

  const [selectedDate, setSelectedDate] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return resolveInitialAdminDate(window.location.search);
    }
    return todayTehran;
  });
  const [appointments, setAppointments] = useState<AdminAppointmentItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Concurrency / Race-condition protection refs
  const abortControllerRef = useRef<AbortController | null>(null);
  const latestRequestIdRef = useRef<number>(0);

  // Cancellation modal state
  const [appointmentToCancel, setAppointmentToCancel] = useState<AdminAppointmentItem | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const loadAppointments = useCallback((dateToLoad: string, authToken: string) => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const requestId = ++latestRequestIdRef.current;
    setIsLoading(true);
    setLoadError(null);

    requestAdminAppointments(dateToLoad, authToken, controller.signal)
      .then((res) => {
        if (requestId !== latestRequestIdRef.current || controller.signal.aborted) {
          return;
        }
        setAppointments(res.appointments);
        setIsLoading(false);
      })
      .catch((err: unknown) => {
        if (
          (err instanceof DOMException && err.name === 'AbortError') ||
          requestId !== latestRequestIdRef.current ||
          controller.signal.aborted
        ) {
          return;
        }
        const msg = err instanceof Error ? err.message : 'خطا در بارگذاری نوبت‌ها';
        setLoadError(msg);
        setIsLoading(false);
        if (isUnauthorizedAdminError(err)) {
          clearStoredAdminSession();
          setToken(null);
        }
      });
  }, []);

  // Sync URL query param with validated selectedDate and load appointments
  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.pathname === '/admin') {
      window.history.replaceState({}, '', `/admin?date=${selectedDate}`);
    }
    if (!token) return;
    loadAppointments(selectedDate, token);

    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [token, selectedDate, loadAppointments]);

  async function handleLoginSubmit(e: FormEvent) {
    e.preventDefault();
    setLoginError(null);
    setIsLoggingIn(true);

    try {
      const res = await requestAdminLogin(loginUsername.trim(), loginPassword);
      setStoredAdminSession(res.token, res.username);
      setToken(res.token);
      setUsername(res.username);
    } catch (err: unknown) {
      setLoginError(err instanceof Error ? err.message : 'نام کاربری یا رمز عبور اشتباه است.');
    } finally {
      setIsLoggingIn(false);
    }
  }

  function handleLogout() {
    clearStoredAdminSession();
    setToken(null);
    setUsername('');
    setAppointments([]);
  }

  async function confirmCancel() {
    if (!appointmentToCancel || !token || isCancelling) return;

    setIsCancelling(true);
    setCancelError(null);
    setSuccessMessage(null);

    try {
      await requestCancelAdminAppointment(appointmentToCancel.id, token);
      setAppointments((prev) => applyCancelledStatusLocally(prev, appointmentToCancel.id));
      setSuccessMessage('نوبت با موفقیت لغو شد.');
      setAppointmentToCancel(null);
    } catch (err: unknown) {
      if (isUnauthorizedAdminError(err)) {
        clearStoredAdminSession();
      }
      setCancelError(err instanceof Error ? err.message : 'خطا در لغو نوبت.');
    } finally {
      setIsCancelling(false);
    }
  }

  function handleDateChange(newDate: string) {
    setSuccessMessage(null);
    const validDate = normalizeAdminSelectedDate(newDate);
    setSelectedDate(validDate);
    if (typeof window !== 'undefined') {
      window.history.replaceState({}, '', `/admin?date=${validDate}`);
    }
  }

  function changeDateOffset(offsetDays: number) {
    handleDateChange(getTehranDateWithOffset(offsetDays));
  }

  function handleRefresh() {
    if (!token) return;
    setSuccessMessage(null);
    loadAppointments(selectedDate, token);
  }

  if (!token) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between border-b border-stone-200 pb-3">
          <h2 className="text-lg font-bold text-stone-900">ورود به پنل مدیریت آرایشگاه</h2>
          <button
            type="button"
            onClick={onBackToBooking}
            className="text-xs font-medium text-stone-600 hover:text-stone-900"
          >
            ← بازگشت به رزرو
          </button>
        </div>

        {loginError && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            {loginError}
          </div>
        )}

        <form onSubmit={handleLoginSubmit} className="space-y-4">
          <Input
            variant="admin"
            label="نام کاربری"
            type="text"
            required
            value={loginUsername}
            onChange={(e) => setLoginUsername(e.target.value)}
            placeholder="admin"
            dir="ltr"
          />

          <Input
            variant="admin"
            label="رمز عبور"
            type="password"
            required
            value={loginPassword}
            onChange={(e) => setLoginPassword(e.target.value)}
            placeholder="••••••••"
            dir="ltr"
          />

          <button
            type="submit"
            disabled={isLoggingIn}
            className="w-full cursor-pointer rounded-xl bg-stone-900 py-2.5 text-sm font-semibold text-white transition hover:bg-stone-800 disabled:opacity-50"
          >
            {isLoggingIn ? 'در حال ورود…' : 'ورود به پنل'}
          </button>
        </form>
      </div>
    );
  }

  const { total, confirmedCount, cancelledCount } = summarizeAppointments(appointments);

  return (
    <div className="space-y-5">
      {/* Top Bar: Title & User Info */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-3">
        <div>
          <h2 className="text-lg font-bold text-stone-900">مدیریت نوبت‌های آرایشگاه</h2>
          <p className="text-xs text-stone-500">
            مدیر: <span className="font-semibold text-stone-700">{username}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBackToBooking}
            className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
          >
            صفحه رزرو مشتریان
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-lg bg-stone-200 px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-300"
          >
            خروج
          </button>
        </div>
      </div>

      {/* 1. Date Selection Controls */}
      <Card variant="subtle" className="p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs font-bold text-stone-800">انتخاب روز:</label>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => changeDateOffset(0)}
              className={`rounded-lg px-2.5 py-1 font-medium transition ${
                selectedDate === todayTehran
                  ? 'bg-stone-900 text-white'
                  : 'bg-white text-stone-700 hover:bg-stone-200'
              }`}
            >
              امروز
            </button>
            <button
              type="button"
              onClick={() => changeDateOffset(1)}
              className={`rounded-lg px-2.5 py-1 font-medium transition ${
                selectedDate === tomorrowTehran
                  ? 'bg-stone-900 text-white'
                  : 'bg-white text-stone-700 hover:bg-stone-200'
              }`}
            >
              فردا
            </button>
            <button
              type="button"
              onClick={() => changeDateOffset(2)}
              className={`rounded-lg px-2.5 py-1 font-medium transition ${
                selectedDate === dayAfterTomorrowTehran
                  ? 'bg-stone-900 text-white'
                  : 'bg-white text-stone-700 hover:bg-stone-200'
              }`}
            >
              پس‌فردا
            </button>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={isLoading}
              className="cursor-pointer rounded-lg border border-stone-300 bg-white px-2 py-1 font-medium text-stone-700 transition hover:bg-stone-100 disabled:opacity-50 flex items-center gap-1"
              title="به‌روزرسانی نوبت‌ها"
            >
              <span className={isLoading ? 'animate-spin inline-block' : ''}>↻</span>
              <span>به‌روزرسانی</span>
            </button>
          </div>
        </div>

        <Input
          variant="bare"
          type="date"
          value={selectedDate}
          onChange={(e) => handleDateChange(e.target.value)}
        />

        <div className="flex items-center gap-3 pt-1 text-xs text-stone-600">
          <span>
            کل نوبت‌ها: <strong>{total}</strong>
          </span>
          <span className="text-emerald-700 font-medium">
            فعال: <strong>{confirmedCount}</strong>
          </span>
          <span className="text-stone-500">
            لغوشده: <strong>{cancelledCount}</strong>
          </span>
        </div>
      </Card>

      {loadError && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
          {loadError}
        </div>
      )}

      {successMessage && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs text-emerald-900 shadow-xs">
          <div className="flex items-center gap-2">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white font-bold text-xs">
              ✓
            </span>
            <span className="font-semibold text-sm">{successMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMessage(null)}
            className="cursor-pointer text-emerald-700 hover:text-emerald-950 px-1 font-bold text-xs"
            aria-label="بستن"
          >
            ✕
          </button>
        </div>
      )}

      {/* 2. Appointments List */}
      <div>
        {isLoading ? (
          <div className="py-12 text-center text-sm text-stone-500">در حال دریافت نوبت‌ها…</div>
        ) : appointments.length === 0 ? (
          <div className="rounded-xl border border-dashed border-stone-300 py-10 text-center text-xs text-stone-500">
            هیچ نوبتی برای تاریخ {selectedDate} ثبت نشده است.
          </div>
        ) : (
          <div className="space-y-2.5">
            {appointments.map((appt) => {
              const isConfirmed = appt.status === 'CONFIRMED';
              const isCancelled = appt.status === 'CANCELLED';
              const isCompleted = appt.status === 'COMPLETED';

              return (
                <Card
                  key={appt.id}
                  variant={isCancelled ? 'muted' : 'surface'}
                  className="p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-2.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-bold text-stone-900">
                        {appt.startTime} تا {appt.endTime}
                      </span>
                      {isConfirmed && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                          فعال
                        </span>
                      )}
                      {isCancelled && (
                        <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[11px] font-semibold text-stone-700">
                          لغوشده
                        </span>
                      )}
                      {isCompleted && (
                        <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-semibold text-blue-800">
                          انجام‌شده
                        </span>
                      )}
                    </div>

                    <span className="font-mono text-xs text-stone-400">
                      کد: {appt.trackingCode}
                    </span>
                  </div>

                  <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-stone-500">مشتری: </span>
                      <span className="font-semibold text-stone-900 break-words">
                        {appt.customerName}
                      </span>
                    </div>
                    <div>
                      <span className="text-stone-500">شماره موبایل: </span>
                      <span className="font-mono font-medium text-stone-800" dir="ltr">
                        {appt.phone}
                      </span>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-stone-500">خدمت: </span>
                      <span className="font-medium text-stone-800">{appt.serviceName}</span>
                      <span className="text-stone-400 mr-1.5">({appt.durationMinutes} دقیقه)</span>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-end gap-2 border-t border-stone-100 pt-2.5">
                    {isConfirmed && (
                      <button
                        type="button"
                        onClick={() => {
                          setSuccessMessage(null);
                          setCancelError(null);
                          setAppointmentToCancel(appt);
                        }}
                        className="cursor-pointer rounded-lg border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-700 transition hover:bg-red-100"
                      >
                        لغو نوبت
                      </button>
                    )}

                    {isCancelled && (
                      <span className="text-[11px] text-stone-500">لغو شده (بازه آزاد است)</span>
                    )}

                    {isCompleted && (
                      <span className="text-[11px] text-stone-500">تکمیل‌شده (غیرقابل لغو)</span>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Confirmation Modal for Cancellation */}
      <Modal open={Boolean(appointmentToCancel)}>
        {appointmentToCancel && (
          <>
            <div className="flex items-center gap-2 border-b border-stone-100 pb-3">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-red-100 text-red-600 font-bold text-sm">
                !
              </span>
              <h3 className="text-base font-bold text-stone-900">تأیید لغو نوبت</h3>
            </div>

            <p className="text-sm font-semibold text-stone-900 leading-relaxed">
              آیا مطمئن هستید که می‌خواهید این نوبت را لغو کنید؟
            </p>

            <Card variant="subtle" className="p-3 space-y-1.5 text-xs text-stone-700">
              <div className="flex justify-between items-start gap-2">
                <span className="text-stone-500 shrink-0">نام مشتری:</span>
                <span className="font-semibold text-stone-900 break-words text-left">
                  {appointmentToCancel.customerName}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">ساعت نوبت:</span>
                <span className="font-mono font-medium text-stone-900">
                  {appointmentToCancel.startTime} تا {appointmentToCancel.endTime}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">خدمت:</span>
                <span className="font-medium text-stone-900">{appointmentToCancel.serviceName}</span>
              </div>
            </Card>

            <div className="rounded-lg bg-amber-50 border border-amber-200 p-2.5 text-[11px] text-amber-800 leading-relaxed">
              طبق قانون R4، نوبت از دیتابیس حذف فیزیکی نمی‌شود و به وضعیت «لغوشده» تغییر می‌یابد. این بازه زمانی مجدداً برای رزرو آزاد خواهد شد.
            </div>

            {cancelError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-700 font-medium">
                {cancelError}
              </div>
            )}

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={confirmCancel}
                disabled={isCancelling}
                className="flex-1 cursor-pointer rounded-xl bg-red-600 py-2.5 text-xs font-bold text-white transition hover:bg-red-700 disabled:opacity-50 flex items-center justify-center gap-1.5"
              >
                {isCancelling ? (
                  <>
                    <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    <span>در حال لغو نوبت…</span>
                  </>
                ) : (
                  'بله، لغو نوبت'
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (isCancelling) return;
                  setAppointmentToCancel(null);
                  setCancelError(null);
                }}
                disabled={isCancelling}
                className="flex-1 cursor-pointer rounded-xl border border-stone-300 bg-white py-2.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
              >
                انصراف
              </button>
            </div>
          </>
        )}
      </Modal>
    </div>
  );
}
