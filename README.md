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
4. **انتشار:** تغییرها push می‌شوند به GitHub (`git push`). Cloudflare خودش آن را می‌بیند و در حدود یک دقیقه سایت را دوباره منتشر می‌کند.

   پسرتان بازخوردها را در تب **Coach notes** می‌بیند و سؤال‌های جدید هم فوراً در دسترس‌اند. سؤال‌های هفته‌های قبل که حل نکرده هم سر جایشان می‌مانند.

---

## راه‌اندازی اولیه (یک بار، همه از داشبورد Cloudflare)

نیازی به نصب چیزی روی کامپیوتر نیست. همه چیز از داشبورد Cloudflare (dash.cloudflare.com) انجام می‌شود و در پلن رایگان است.

### ۱. ساختن دیتابیس D1
1. **Storage & Databases** ← **D1 SQL Database** ← **Create** ← اسم: `thinkforge` ← **Create**.
2. در صفحه دیتابیس، **Database ID** را کپی کنید. این شناسه رمز نیست و می‌تواند در GitHub باشد.
3. تب **Console** را باز کنید، کل محتوای فایل `schema.sql` را paste کنید و **Execute** را بزنید. جدول‌ها ساخته می‌شوند.
4. Database ID را در `wrangler.jsonc` جای `REPLACE_WITH_YOUR_D1_DATABASE_ID` بگذارید (یا به Claude بدهید تا بگذارد) و push کنید.

### ۲. وصل کردن GitHub به Cloudflare (انتشار خودکار)
1. **Workers & Pages** ← **Create** ← **Import a repository**.
2. حساب GitHub را وصل کنید و مخزن `thinkforge` را انتخاب کنید.
3. تنظیمات:
   - **Project name:** `thinkforge` (باید با `name` در `wrangler.jsonc` یکی باشد)
   - **Build command:** خالی
   - **Deploy command:** `npx wrangler deploy`

   (لازم نیست build command بگذارید: `wrangler deploy` خودش طبق `build` در `wrangler.jsonc` اول `npm run build` را اجرا می‌کند و برنامه را در پوشه `dist/` می‌سازد.)
   - **Production branch:** `main`
4. **Deploy** را بزنید. از این به بعد هر push به `main` خودکار منتشر می‌شود.

### ۳. رمزها
**Workers & Pages** ← **thinkforge** ← **Settings** ← **Variables and Secrets** ← **Add**، نوع **Secret**:
- `KID_PASSWORD`: رمز پسرتان
- `PARENT_PASSWORD`: رمز شما (باید با رمز پسرتان فرق داشته باشد)

رمزها هرگز در GitHub نمی‌روند و با هر انتشار هم پاک نمی‌شوند.

### ۴. وصل کردن دامنه
**Workers & Pages** ← **thinkforge** ← **Settings** ← **Domains & Routes** ← **Add** ← **Custom domain**، و مثلاً `learn.yourdomain.com` را وارد کنید. Cloudflare خودش DNS و گواهی HTTPS را می‌سازد.

### سهمیه رایگان (برای یک دانش‌آموز خیلی بیشتر از نیاز)
- Workers: روزی ۱۰۰ هزار درخواست.
- D1: تا ۵ گیگابایت فضا، روزی ۵ میلیون خواندن و ۱۰۰ هزار نوشتن ردیف.
- Workers Builds (انتشار خودکار از GitHub): در پلن رایگان هم هست.

---

## اجرای محلی برای تست

یک بار:

```bash
npm install
```

```bash
cp .dev.vars.example .dev.vars
```

```bash
npm run db:init:local
```

بعد:

```bash
npm run dev
```

این دستور اول برنامه را می‌سازد (`npm run build`، خروجی در `dist/`) و بعد سایت و API را با `wrangler dev` روی `http://localhost:8787` بالا می‌آورد، با همان هدرهای امنیتی سایت اصلی. با هر تغییر در `src/`، `public/` یا `index.html` دوباره ساخته می‌شود. رمزهای تست داخل `.dev.vars` هستند.

برای کار روی ظاهر سایت با بارگذاری فوری (HMR): `npm run dev` را باز نگه دارید و در ترمینال دیگری `npm run dev:ui` را اجرا کنید، بعد آدرسی را که Vite نشان می‌دهد (معمولاً `http://localhost:5173`) باز کنید. درخواست‌های `/api` به `wrangler dev` روی پورت 8787 فرستاده می‌شوند.

دستورهای دیگر:
- `npm run typecheck`: چک کردن تایپ‌ها (TypeScript).
- `npm test`: تست‌ها، از جمله چک کردن جواب همه سؤال‌های ریاضی `public/bank/week-01` با تصحیح‌کننده.
- `npm run build`: چک تایپ و ساختن نسخه نهایی در `dist/`.

## ساختار پروژه

- `index.html` و `src/client/`: برنامه سایت (React + TypeScript، ساخته‌شده با Vite).
  - `components/`: صفحه‌ها (ورود، امروز، حل مسئله، مهارت‌ها، دفترچه اصلاح خطا، یادداشت‌های مربی، داشبورد والدین، ...).
  - `checker.ts`: چک کردن جواب‌های عددی. `bank.ts`: خواندن بانک سؤال. `coach.ts`: یادداشت‌های مربی. `export.ts`: فایل خروجی هفتگی. `styles.css`: ظاهر سایت.
- `src/worker/index.ts`: سرور (API ورود و ذخیره پیشرفت در D1).
- `public/`: فایل‌هایی که بدون تغییر در `dist/` کپی می‌شوند: `bank/` (سؤال‌ها)، `feedback/` (بازخوردها)، آیکون‌ها و `_headers` (هدرهای امنیتی).
- `tests/`: تست‌ها. `tools/validate_bank.py`: چک کردن فایل‌های بانک.
- `dist/`: خروجی ساخته‌شده؛ در GitHub نمی‌رود.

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
