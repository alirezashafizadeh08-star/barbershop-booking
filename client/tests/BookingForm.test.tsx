import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BookingForm } from '../src/features/booking/components/BookingForm.tsx';
import type { Service } from '../src/features/services/types.ts';

// Saturday 2026-01-03 08:30 in Asia/Tehran
const NOW_UTC = '2026-01-03T05:00:00Z';

const SERVICES: Service[] = [
  { id: 's1', name: 'اصلاح مو', durationMinutes: 30, priceToman: 250000 },
  { id: 's2', name: 'اصلاح مو و ریش', durationMinutes: 60, priceToman: 350000 },
  { id: 's3', name: 'رنگ مو', durationMinutes: 90, priceToman: 900000 },
  { id: 's4', name: 'شست‌وشو و حالت‌دهی', durationMinutes: 30, priceToman: 150000 },
];

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function confirmation() {
  return {
    id: 'appt-1',
    trackingCode: 'B8K3MN9P',
    customerName: 'علی محمدی',
    phone: '09123456789',
    serviceName: 'اصلاح مو',
    services: [SERVICES[0]],
    durationMinutes: 30,
    priceToman: 250000,
    date: '2026-01-04',
    time: '10:00',
    startAt: '2026-01-04T06:30:00.000Z',
    endAt: '2026-01-04T07:00:00.000Z',
    status: 'CONFIRMED',
    createdAt: NOW_UTC,
  };
}

function toggleService(name: string) {
  // The exact-text match on the name span avoids matching «اصلاح مو و ریش» for «اصلاح مو»
  return userEvent.click(screen.getByText(name, { selector: 'span' }));
}

async function fillValidForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/نام و نام خانوادگی/), 'علی محمدی');
  await user.type(screen.getByLabelText(/شماره موبایل/), '۰۹۱۲۳۴۵۶۷۸۹');
  fireEvent.change(screen.getByLabelText(/تاریخ نوبت/), { target: { value: '2026-01-04' } });
  fireEvent.change(screen.getByLabelText(/ساعت نوبت/), { target: { value: '10:00' } });
}

describe('BookingForm', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(NOW_UTC));
  });

  it('lists the services and selects the first one by default', () => {
    render(<BookingForm services={SERVICES} />);

    for (const service of SERVICES) {
      expect(screen.getByText(service.name, { selector: 'span' })).toBeInTheDocument();
    }
    expect(screen.getByText(/خدمت انتخاب‌شده/)).toHaveTextContent('1 خدمت انتخاب‌شده');
    expect(screen.getByText(/مجموع:/)).toHaveTextContent('30 دقیقه');
  });

  it('does not allow «اصلاح مو» and «اصلاح مو و ریش» together', async () => {
    render(<BookingForm services={SERVICES} />);
    const summary = () => screen.getByText(/مجموع:/);

    // «اصلاح مو» is selected by default; choosing «اصلاح مو و ریش» replaces it (1 service, 60 min)
    await toggleService('اصلاح مو و ریش');
    expect(screen.getByText(/خدمت انتخاب‌شده/)).toHaveTextContent('1 خدمت انتخاب‌شده');
    expect(summary()).toHaveTextContent('1 ساعت');

    // Adding another service accumulates the duration (60 + 90 = 150 minutes)
    await toggleService('رنگ مو');
    expect(screen.getByText(/خدمت انتخاب‌شده/)).toHaveTextContent('2 خدمت انتخاب‌شده');
    expect(summary()).toHaveTextContent('2 ساعت و 30 دقیقه');

    // Choosing «اصلاح مو» removes «اصلاح مو و ریش» (30 + 90 = 120 minutes)
    await toggleService('اصلاح مو');
    expect(screen.getByText(/خدمت انتخاب‌شده/)).toHaveTextContent('2 خدمت انتخاب‌شده');
    expect(summary()).toHaveTextContent('2 ساعت');
  });

  it('requires at least one service', async () => {
    render(<BookingForm services={SERVICES} />);

    await toggleService('اصلاح مو'); // deselect the default one
    expect(screen.getByText('حداقل یک خدمت باید انتخاب شود.')).toBeInTheDocument();
  });

  it('shows Persian validation errors and does not call the API for an empty form', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(<BookingForm services={SERVICES} />);

    await userEvent.click(screen.getByRole('button', { name: 'ثبت نوبت' }));

    expect(screen.getByText('لطفاً نام و نام خانوادگی خود را وارد کنید.')).toBeInTheDocument();
    expect(screen.getByText('لطفاً شماره موبایل خود را وارد کنید.')).toBeInTheDocument();
    expect(screen.getByText('لطفاً ساعت نوبت را انتخاب کنید.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('submits a valid booking and shows the confirmation with tracking code and in-person payment notice', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(201, confirmation()));
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    render(<BookingForm services={SERVICES} />);

    await fillValidForm(user);
    await user.click(screen.getByRole('button', { name: 'ثبت نوبت' }));

    expect(await screen.findByText('نوبت شما با موفقیت ثبت شد!')).toBeInTheDocument();
    expect(screen.getByText('B8K3MN9P')).toBeInTheDocument();
    expect(screen.getByText(/پرداخت هزینه صرفاً به‌صورت حضوری/)).toBeInTheDocument();

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/appointments');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({
      fullName: 'علی محمدی',
      phone: '09123456789',
      serviceIds: ['s1'],
      date: '2026-01-04',
      time: '10:00',
    });
  });

  it('shows the server error message when the slot is already booked (409)', async () => {
    const message = 'این بازه زمانی قبلاً رزرو شده است. لطفاً ساعت یا تاریخ دیگری را انتخاب کنید.';
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(409, { message })));
    const user = userEvent.setup();
    render(<BookingForm services={SERVICES} />);

    await fillValidForm(user);
    await user.click(screen.getByRole('button', { name: 'ثبت نوبت' }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.queryByText('نوبت شما با موفقیت ثبت شد!')).not.toBeInTheDocument();
  });

  it('renders HTTP 422 field errors from the server directly next to their corresponding inputs', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(422, {
          message: 'شماره موبایل باید با ۰۹ شروع شود و دقیقاً ۱۱ رقم باشد.',
          errors: {
            fullName: ['نام و نام خانوادگی باید حداقل ۲ حرف باشد.'],
            phone: ['شماره موبایل باید با ۰۹ شروع شود و دقیقاً ۱۱ رقم باشد.'],
            date: ['آرایشگاه در روزهای جمعه تعطیل است. لطفاً روز دیگری را انتخاب کنید.'],
            time: ['با توجه به مدت‌زمان خدمت (60 دقیقه)، آخرین ساعت شروع مجاز 19:00 است.'],
            serviceIds: ['یک یا چند خدمت انتخاب‌شده معتبر نیستند یا غیرفعال شده‌اند.'],
          },
        }),
      ),
    );
    const user = userEvent.setup();
    render(<BookingForm services={SERVICES} />);

    await fillValidForm(user);
    await user.click(screen.getByRole('button', { name: 'ثبت نوبت' }));

    expect(
      await screen.findByText('نام و نام خانوادگی باید حداقل ۲ حرف باشد.'),
    ).toBeInTheDocument();

    const nameFieldWrapper = screen.getByLabelText(/نام و نام خانوادگی/).closest('div');
    const phoneFieldWrapper = screen.getByLabelText(/شماره موبایل/).closest('div');
    const dateFieldWrapper = screen.getByLabelText(/تاریخ نوبت/).closest('div');
    const timeFieldWrapper = screen.getByLabelText(/ساعت نوبت/).closest('div');

    expect(nameFieldWrapper).toHaveTextContent('نام و نام خانوادگی باید حداقل ۲ حرف باشد.');
    expect(phoneFieldWrapper).toHaveTextContent(
      'شماره موبایل باید با ۰۹ شروع شود و دقیقاً ۱۱ رقم باشد.',
    );
    expect(dateFieldWrapper).toHaveTextContent(
      'آرایشگاه در روزهای جمعه تعطیل است. لطفاً روز دیگری را انتخاب کنید.',
    );
    expect(timeFieldWrapper).toHaveTextContent(
      'با توجه به مدت‌زمان خدمت (60 دقیقه)، آخرین ساعت شروع مجاز 19:00 است.',
    );
    expect(
      screen.getByText('یک یا چند خدمت انتخاب‌شده معتبر نیستند یا غیرفعال شده‌اند.'),
    ).toBeInTheDocument();
  });

  it('preserves general banner message alongside field errors when 422 includes a distinct top-level message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(422, {
          message: 'اطلاعات ارسالی نامعتبر است.',
          errors: {
            phone: ['شماره موبایل باید با ۰۹ شروع شود و دقیقاً ۱۱ رقم باشد.'],
          },
        }),
      ),
    );
    const user = userEvent.setup();
    render(<BookingForm services={SERVICES} />);

    await fillValidForm(user);
    await user.click(screen.getByRole('button', { name: 'ثبت نوبت' }));

    expect(await screen.findByText('اطلاعات ارسالی نامعتبر است.')).toBeInTheDocument();
    expect(screen.getByLabelText(/شماره موبایل/).closest('div')).toHaveTextContent(
      'شماره موبایل باید با ۰۹ شروع شود و دقیقاً ۱۱ رقم باشد.',
    );
  });
});
