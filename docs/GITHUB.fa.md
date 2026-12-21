# انتشار FolioMark روی GitHub

این پوشه آمادهٔ اولین commit است و تاریخچه یا remote از پیش‌ساخته‌ای ندارد. `style.zip`، فایل `.env`، کلیدها و داده‌های محلی را به آن اضافه نکنید.

## اولین push

1. یک ریپازیتوری **Private** و خالی به نام `FolioMark` بسازید. هنگام ساخت، گزینهٔ افزودن README یا لایسنس را نزنید تا تاریخچهٔ جدا ایجاد نشود.
2. ZIP را استخراج کنید. در پوشه‌ای که `README.md` و `pyproject.toml` دارد ترمینال را باز کنید.
3. در دستور زیر `YOUR-USERNAME` را با نام حساب یا سازمان خود جایگزین کنید. خروجی `git status --short` را پیش از commit بررسی کنید.

```sh
git init -b main
git add .
git status --short
git commit -m "Release FolioMark 1.3.0"
git remote add origin https://github.com/YOUR-USERNAME/FolioMark.git
git push -u origin main
```

در تب **Actions** اجرای CI را بررسی کنید. پس از موفقیت، از **Settings** محدودیت push مستقیم روی `main` و بررسی‌های اجباری را فعال کنید. متن معرفی، موضوع‌ها و روند تگ‌گذاری در [راهنمای انتشار](RELEASING.md) آماده‌اند.

**پیش از عمومی‌کردن:** وضعیت حق انتشار کد اولیه، متن و دارایی‌ها را مشخص کنید و فقط با مجوز دارندهٔ حقوق، فایل `LICENSE` بگذارید. [جزئیات](LICENSING.md)
