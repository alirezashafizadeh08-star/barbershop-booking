# معماری فنی پروژه (Architecture Overview)

> **وضعیت:** این سند معماری پیاده‌سازی‌شده در **سطح ۱** پروژه را مستند می‌کند.
> **مرجع نیازمندی‌ها:** [`docs/product/PRD.md`](../product/PRD.md)

---

## ۱. نمای کلی

پروژه از یک معماری **جداسازی فرانت‌اند / بک‌اند** (Decoupled SPA + REST API) استفاده می‌کند:

```
مرورگر (React SPA)
       |
       | /api/* → پروکسی Vite (توسعه) یا تنظیم مستقیم (تولید)
       ↓
بک‌اند Express (پورت 3000)
       |
       ↓
Prisma ORM
       |
       ↓
Supabase PostgreSQL (Session Pooler)
```

---

## ۲. فرانت‌اند

| ابزار | نقش |
|-------|-----|
| React 19 | UI و مدیریت state |
| Vite 8 | Build tool و dev server (پورت ۵۱۷۳) |
| Tailwind CSS 4 | استایل‌دهی |
| Vazirmatn | فونت فارسی |
| TypeScript 5 | زبان برنامه‌نویسی |

### ساختار فایل‌های کلیدی فرانت‌اند

```
client/src/
├── ui/           → اجزای بصری عمومی مشترک (Card، Input، Modal)
├── features/     → ماژول‌های هر قابلیت با تفکیک Fetch (api/) از منطق کسب‌وکار (model/):
│   ├── services/       → کاتالوگ خدمات، قوانین انتخاب خدمت و ServiceSelector
│   ├── booking/        → ارسال رزرو، قوانین اعتبارسنجی رزرو و BookingForm
│   └── appointments/   → API پنل مدیریت، مدیریت نشست و منطق نوبت‌ها، AdminAppointments
└── utils/        → توابع خالص مشترک تاریخ/ساعت Asia/Tehran، ارقام و فرمت‌دهی فارسی
```

### پروکسی توسعه

در محیط توسعه، Vite تمام درخواست‌های `/api/*` را به `http://localhost:3000` پروکسی می‌کند.
(تنظیمات در `client/vite.config.ts`)

### ذخیره توکن مدیر

توکن احراز هویت مدیر در `localStorage` با کلید `barbershop_admin_token` ذخیره می‌شود.

---

## ۳. بک‌اند

| ابزار | نقش |
|-------|-----|
| Node.js ≥ 26.13.1 | Runtime |
| Express 5 | فریم‌ورک HTTP |
| Prisma 7 | ORM و مدیریت پایگاه داده |
| `@prisma/adapter-pg` + `pg` | اتصال به PostgreSQL |
| Zod | اعتبارسنجی ورودی |
| `node:crypto` | احراز هویت مدیر |

### لایه‌بندی بک‌اند

```
درخواست HTTP
     ↓
routes/     → تعریف endpointها و میدل‌ورها
     ↓
services/   → منطق کسب‌وکار و تراکنش‌ها
     ↓
Prisma Client → پایگاه داده
```

### ساختار فایل‌های کلیدی بک‌اند

```
server/src/
├── config/   → اعتبارسنجی متغیرهای محیطی
├── errors/   → کلاس‌های خطای دامنه
├── lib/      → نمونه Prisma Client
├── routes/   → endpointهای API
├── services/ → منطق کسب‌وکار
└── utils/    → احراز هویت، اعتبارسنجی، کد رهگیری
```

---

## ۴. پایگاه داده

**موتور:** Supabase PostgreSQL (از طریق Session Pooler)

### مدل‌های اصلی (Prisma Schema)

| مدل | توضیح |
|-----|-------|
| `Barbershop` | اطلاعات پایه آرایشگاه |
| `Branch` | شعبه (فعلاً یک شعبه) |
| `Barber` | آرایشگر (فعلاً یک آرایشگر) |
| `Service` | خدمات قابل ارائه |
| `Customer` | اطلاعات مشتری (نام، شماره تماس) |
| `Appointment` | نوبت رزروشده |
| `Admin` | مدیر سیستم |

### قید جلوگیری از تداخل (FR-9)

قید PostgreSQL در مایگریشن اولیه:

```sql
EXCLUDE USING gist (
  barber_id WITH =,
  tstzrange(start_at, end_at, '[)') WITH &&
) WHERE (status <> 'CANCELLED')
```

این قید تضمین می‌کند که دو نوبت فعال (غیرلغوشده) برای یک آرایشگر در یک بازه زمانی وجود نداشته باشند.
در صورت تداخل هم‌زمان، PostgreSQL خطا می‌دهد و بک‌اند `409 Conflict` برمی‌گرداند.

### وضعیت‌های نوبت

```
CONFIRMED → CANCELLED (توسط مدیر)
CONFIRMED → COMPLETED (پیاده‌سازی‌نشده در سطح ۱)
```

---

## ۵. احراز هویت مدیر

```
مدیر → POST /api/admin/login
         ↓
    بررسی رمز با scrypt
         ↓
    صدور توکن HMAC-SHA256 (اعتبار ۲۴ ساعت)
         ↓
    ذخیره در localStorage
         ↓
درخواست‌های بعدی → هدر Authorization: Bearer <token>
                         ↓
                   requireAdminAuth (میدل‌ور)
                         ↓
              بررسی توکن + بررسی فعال‌بودن مدیر در DB
```

---

## ۶. کد رهگیری نوبت

- طول: ۸ کاراکتر
- پیشوند: `B`
- کاراکترهای مجاز: حروف بزرگ و اعداد، بدون کاراکترهای مبهم (`0, O, 1, I`)
- مثال: `B8K3MN9P`
- تولید در: `server/src/utils/trackingCode.ts`

---

## ۷. مسیرهای API

| مسیر | متد | دسترسی | توضیح |
|------|-----|---------|-------|
| `/api/health` | GET | عمومی | بررسی سلامت سرور |
| `/api/services` | GET | عمومی | لیست خدمات فعال |
| `/api/appointments` | POST | عمومی | ایجاد نوبت جدید |
| `/api/admin/login` | POST | عمومی | ورود مدیر |
| `/api/admin/me` | GET | مدیر | اطلاعات مدیر جاری |
| `/api/admin/appointments` | GET | مدیر | نوبت‌های یک روز |
| `/api/admin/appointments/:id/cancel` | PATCH/POST | مدیر | لغو نوبت |

---

## ۸. محدودیت‌های سطح ۱ (پیاده‌سازی‌نشده)

- CORS، rate limiting، Helmet: پیکربندی‌نشده.
- دریافت ساعت‌های اشغال از سرور: پیاده‌سازی‌نشده.
- ابزار تست خودکار: Vitest + Supertest + Testing Library + jsdom برای تست‌های واحد، API (با دیتابیس موک‌شده) و فرانت‌اند راه‌اندازی شده؛ تست‌های یکپارچگی دیتابیس واقعی تا زمان تنظیم دیتابیس آزمایشی مجزا غیرفعال هستند.
