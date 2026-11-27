# راهنمای مستندات (Documentation Guide)

این فایل مرجع سریع مستندات پروژه سیستم نوبت‌دهی آرایشگاه است.
برای هر نوع کار، سند مناسب را در جدول زیر پیدا کنید.

---

## راهنمای سریع

| اگر می‌خواهید... | این سند را بخوانید |
|-----------------|-------------------|
| هدف، نقش‌ها و نیازمندی‌های کلی محصول را بفهمید | [`docs/product/PRD.md`](product/PRD.md) |
| قوانین رزرو، اعتبارسنجی و خطاهای مربوطه را بدانید | [`docs/features/booking/FRD.md`](features/booking/FRD.md) |
| لیست خدمات، قیمت‌ها و قوانین انتخاب را بدانید | [`docs/features/services/FRD.md`](features/services/FRD.md) |
| پنل مدیریت، احراز هویت و لغو نوبت را بفهمید | [`docs/features/appointments/FRD.md`](features/appointments/FRD.md) |
| معماری فنی، APIها و ساختار پروژه را بفهمید | [`docs/architecture/overview.md`](architecture/overview.md) |
| نحوه راه‌اندازی و اجرای پروژه را بدانید | [`README.md`](../README.md) |
| قوانین کاری عامل‌های هوش مصنوعی و پروتکل پنج‌مرحله‌ای را بدانید | [`AGENTS.md`](../AGENTS.md) |
| جزئیات اجرایی و چک‌لیست همکاری با ایجنت را بدانید | [`docs/AGENT_RULES.md`](AGENT_RULES.md) |

---

## ساختار مستندات

```
docs/
├── README.md                        ← همین فایل (راهنمای مستندات)
├── AGENT_RULES.md                   ← آیین‌نامه تفصیلی همکاری با ایجنت
├── product/
│   └── PRD.md                       ← سند نیازمندی‌های محصول
├── features/
│   ├── booking/
│   │   └── FRD.md                   ← قابلیت رزرو نوبت
│   ├── services/
│   │   └── FRD.md                   ← قابلیت نمایش خدمات
│   └── appointments/
│       └── FRD.md                   ← قابلیت مدیریت نوبت‌ها (پنل مدیر)
└── architecture/
    └── overview.md                  ← معماری فنی پروژه
```

---

## اصل «یک منبع حقیقت»

| موضوع | محل نگهداری |
|-------|------------|
| هدف و محدوده محصول | `docs/product/PRD.md` |
| قوانین کسب‌وکار (R1–R4) | `docs/product/PRD.md` (تعریف اولیه)، `docs/features/*/FRD.md` (جزئیات پیاده‌سازی) |
| APIها و endpointها | `docs/features/*/FRD.md` (کاربرد)، `docs/architecture/overview.md` (فهرست کامل) |
| ساختار فنی و معماری | `docs/architecture/overview.md` |
| قوانین عامل AI و پشته فنی | `AGENTS.md` (نقطه ورود و پروتکل)، `docs/AGENT_RULES.md` (جزئیات اجرایی) |
| راه‌اندازی و اجرا | `README.md` |
| سؤالات باز | `docs/product/PRD.md` بخش ۹ |

---

> **نکته:** این مستندات وضعیت پیاده‌سازی **سطح ۱** پروژه را منعکس می‌کنند.
> قابلیت‌های برنامه‌ریزی‌شده برای سطح ۲ در بخش «فعلاً پشتیبانی نمی‌شود» هر FRD ذکر شده‌اند.
