# راهنمای فارسی FolioMark

FolioMark یک فضای کاری محلی و تک‌کاربره برای ثبت، تطبیق و بازبینی نسخه‌های اسناد است. رابط انگلیسی است و برای اجرا به کلید API، Node یا فضای ابری نیاز نیست. نصب اولیهٔ وابستگی‌ها معمولاً به اینترنت نیاز دارد.

## راه‌اندازی در CMD ویندوز

بعد از استخراج ZIP، داخل پوشه‌ای که `pyproject.toml` دارد CMD را باز کنید. به Python 3.10 یا جدیدتر نیاز دارید:

```bat
py -3 -m venv .venv
.venv\Scripts\python.exe -m pip install .
.venv\Scripts\python.exe -m foliomark.app --demo
```

مرورگر را به `http://127.0.0.1:8080` ببرید. برای پورت دیگر، `--port 8081` اضافه کنید. برای بستن سرور `Ctrl+C` بزنید.

## مسیر دمو

1. در **Verify a file** فایل نمونه را دانلود کنید و روی **Partner agreement → Version 1** تطبیق بدهید.
2. یک کپی از فایل را تغییر دهید. مقایسه با نسخهٔ قبلی باید **Mismatch** نشان دهد.
3. در **Document library** روی نام سند بزنید و فایل تغییرکرده را با **Register next version** به‌عنوان نسخهٔ جدید ثبت کنید.
4. از **Review queue** نسخهٔ جدید را با یادداشت بررسی کنید. نتیجه را در **Activity log** ببینید و از **Reports** خروجی بگیرید.

برای فضای خالی، دستور اجرا را بدون `--demo` بزنید. دو حالت پیش‌فرض، پایگاه دادهٔ جدا در پوشهٔ `.foliomark` داخل خانهٔ کاربر دارند. فایل اصلی در مرورگر می‌ماند؛ نام فایل، اثرانگشت، طبقه‌بندی و یادداشت می‌توانند حساس باشند. برنامه احراز هویت و استقرار شبکه‌ای ندارد و تطابق، اصالت نویسنده را ثابت نمی‌کند.

## پشتیبان‌گیری و بازیابی

دستورهای زیر را بعد از نصب بزنید و مسیر واقعی فایل را جایگزین کنید. نسخهٔ پشتیبان فایل اصلی را تغییر نمی‌دهد و بازیابی روی یک مسیر تازه انجام می‌شود.

```bat
.venv\Scripts\python.exe -m foliomark.workspace doctor workspace.sqlite3
.venv\Scripts\python.exe -m foliomark.workspace backup workspace.sqlite3 backup.sqlite3
.venv\Scripts\python.exe -m foliomark.workspace restore backup.sqlite3 recovered.sqlite3
.venv\Scripts\python.exe -m foliomark.app --db recovered.sqlite3
```

جزئیات نگهداری در [راهنمای عملیات](OPERATIONS.md) آمده است.

## امضای آفلاین نسخهٔ مرجع

در **Verify a file** سند و نسخه را انتخاب کن و **Download baseline for signing** را بزن. امضا با Node.js 24.7 یا جدیدتر و بدون نصب بستهٔ npm انجام می‌شود:

```text
node scripts/pq.mjs keygen pq-keys
node scripts/pq.mjs sign pq-keys/private.pem foliomark-baseline-1-v1.json signed-baseline.json
node scripts/pq.mjs verify pq-keys/public.pem signed-baseline.json partner-agreement.txt
```

کلید خصوصی تولیدشده رمزگذاری نشده است؛ آن را آفلاین، با دسترسی محدود و خارج از ریپازیتوری نگه دار. گیرنده باید کلید عمومی معتبر را از مسیری مستقل بگیرد. امضای ML-DSA-65 روی اطلاعات نسخهٔ مرجع است، نه روی رسید مقایسه. فایل اصلی رمزگذاری نمی‌شود. برای مرکل، امضای ریشه و اثبات دانش صفر، [راهنمای مرکز اثبات](PROOF-CENTER.fa.md) را ببین. جزئیات امضای نسخهٔ منفرد در [راهنمای امضا](POST-QUANTUM.md) آمده‌اند.

اگر کلید API داخل فایل اولیه واقعی بوده، آن را در حساب ارائه‌دهنده لغو کنید و در صورت نیاز کلید تازه بسازید. پروژه به آن کلید نیاز ندارد.
