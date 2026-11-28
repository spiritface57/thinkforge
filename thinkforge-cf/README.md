# Thinkforge روی Cloudflare (کاملاً رایگان، بدون هوش مصنوعی در سایت)

این سایت به هیچ API هوش مصنوعی وصل نیست و هزینه‌ای ندارد:
- **میزبانی:** Cloudflare Workers.
- **دیتابیس:** Cloudflare D1. پلن رایگان روزی ۱۰۰ هزار درخواست می‌دهد، که برای یک دانش‌آموز خیلی بیشتر از نیاز است.
- **بانک سؤال هفتگی:** حدود ۱۳۰ سؤال تشریحی در ریاضی، علوم و زبان انگلیسی، که Claude هر هفته می‌نویسد و جواب‌هایش را با کد چک می‌کند.
- **تصحیح:** جواب‌های عددی خودکار چک می‌شوند. توضیح‌ها و انشاها اول با چک‌لیست روبریک و جواب نمونه خودارزیابی می‌شوند، بعد شما در داشبورد بازبینی‌شان می‌کنید، و بعد Claude هر هفته بازخورد اختصاصی می‌نویسد.

## چرخه هفتگی (هر هفته حدود ۱۰ دقیقه کار)

1. **دانلود خروجی:** در سایت با رمز والدین وارد شوید. در داشبورد، **«دانلود فایل خروجی»** را بزنید. فایل `thinkforge-export-YYYY-MM-DD.json` دانلود می‌شود. این فایل جواب‌ها و توضیح‌های کامل پسرتان، نتیجه خودارزیابی‌ها، زمان تمرین و سطح هر مهارت را دارد.
2. **فرستادن برای Claude:** فایل را در یک گفتگو با Claude (Claude Code، داخل پوشه همین پروژه) بفرستید و بنویسید: «بازخورد این هفته و بانک هفته بعد را بنویس».
3. **نوشتن بانک و بازخورد:** Claude دو چیز اضافه می‌کند:
   - `public/bank/week-NN/` و یک خط در `public/bank/index.json`: سؤال‌های هفته بعد، متمرکز روی ضعف‌ها، با سختی بالاتر در مهارت‌هایی که خوب بوده.
   - `public/feedback/YYYY-MM-DD.json` و یک خط در `public/feedback/index.json`: بازخورد اختصاصی روی توضیح‌ها و نوشته‌هایش.
4. **انتشار:**

   ```bash
   npm run deploy
   ```

   پسرتان بازخوردها را در تب **Coach notes** می‌بیند و سؤال‌های جدید هم فوراً در دسترس‌اند. سؤال‌های هفته‌های قبل که حل نکرده هم سر جایشان می‌مانند.

---

## راه‌اندازی اولیه (یک بار)

### ۱. پیش‌نیاز
- Node.js نسخه ۲۰ یا بالاتر.
- دامنه‌ای که در Cloudflare اضافه شده.

### ۲. نصب و ورود
داخل پوشه `thinkforge-cf`:

```bash
npm install
```

```bash
npx wrangler login
```

### ۳. ساختن دیتابیس

```bash
npx wrangler d1 create thinkforge
```

`database_id` چاپ‌شده را در فایل `wrangler.jsonc` جای `REPLACE_WITH_YOUR_D1_DATABASE_ID` بگذارید. بعد:

```bash
npm run db:init
```

### ۴. رمزها
هر دستور مقدار را از شما می‌پرسد. دو رمز باید با هم فرق داشته باشند.

```bash
npx wrangler secret put KID_PASSWORD
```

```bash
npx wrangler secret put PARENT_PASSWORD
```

### ۵. انتشار

```bash
npm run deploy
```

### ۶. وصل کردن دامنه
در داشبورد Cloudflare بروید به: **Workers & Pages** ← **thinkforge** ← **Settings** ← **Domains & Routes** ← **Add** ← **Custom domain**، و مثلاً `learn.yourdomain.com` را وارد کنید. Cloudflare خودش DNS و گواهی HTTPS را می‌سازد.

---

## اجرای محلی برای تست

```bash
cp .dev.vars.example .dev.vars
```

```bash
npm run db:init:local
```

```bash
npm run dev
```

بعد `http://localhost:8787` را باز کنید. رمزهای تست داخل `.dev.vars` هستند.

## پشتیبان‌گیری

```bash
npx wrangler d1 export thinkforge --remote --output=backup.sql
```

---

## فرمت فایل‌ها (برای Claude)

**سؤال:** هر فایل در `public/bank/week-NN/` یک آرایه JSON است، و هر عنصرش این کلیدها را دارد: `id, skill, diff (1-5), boss, title, prompt (markdown), answerType (number|short|explain|writing), answerLabel, finalAnswer, accept[], hints[3], solution, rubric[2-4], funFact, diagramSvg`.

برای چک کردن یک هفته:

```bash
python3 tools/validate_bank.py public/bank/week-01
```

**بازخورد:** هر فایل در `public/feedback/` این شکل را دارد:

```json
{
  "id": "2026-12-04",
  "date": "2026-12-04",
  "notes": [{ "title": "This week", "text": "General note (markdown)" }],
  "attempts": [
    {
      "attemptId": "from the export",
      "problemId": "w01-ma-03",
      "title": "Problem title",
      "strength": "What he did well",
      "feedback": "Specific feedback on his explanation (markdown)",
      "nextStep": "One concrete thing to try",
      "misconception": "short error-pattern tag",
      "score": 75
    }
  ]
}
```

اسم فایل را در `public/feedback/index.json` زیر `"files"` اضافه کنید.

## امنیت
- رمزها به صورت secret روی Cloudflare ذخیره می‌شوند و در کد نیستند.
- بعد از ۸ رمز اشتباه، ورود از آن IP برای ۱۵ دقیقه بسته می‌شود.
- دانش‌آموز نمی‌تواند تنظیمات را عوض کند یا خروجی بگیرد. خروجی گرفتن فقط از داشبورد والدین است.
- **محدودیت:** فایل‌های بانک سؤال (شامل جواب‌ها) عمومی سرو می‌شوند، تا سایت بدون سرور هوش مصنوعی کار کند. پس کسی که ابزار برنامه‌نویسی مرورگر را بلد باشد، می‌تواند جواب‌ها را ببیند. اگر لازم شد، می‌توان جواب‌ها را پشت سرور نگه داشت.
