<div align="center">

<img src="public/opengraph-image.png" alt="مدارك — منصّة عربية مجانية للتحدّي الذهني اليومي القصير" width="760" />

# مدارك — Madarik

**مدارك منصّة عربية مجانية للتحدّي الذهني اليومي القصير**

تحدٍّ ذهني ترفيهي قصير، جديد كل يوم، بالعربية الفصحى

<p>
  <a href="https://madarik-two.vercel.app/">
    <img src="https://img.shields.io/badge/Live_Site-madarik--two.vercel.app-1f6feb?style=for-the-badge&logo=vercel&logoColor=white" alt="زيارة الموقع المباشر madarik-two.vercel.app" />
  </a>
</p>

<p>
  <img src="https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs&logoColor=white" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/React-19-149eca?style=flat-square&logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178c6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-06b6d4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Supabase-PostgreSQL-3ecf8e?style=flat-square&logo=supabase&logoColor=white" alt="Supabase" />
  <img src="https://img.shields.io/badge/Better_Auth-OAuth-111827?style=flat-square" alt="Better Auth" />
  <img src="https://img.shields.io/badge/Vitest-Tested-6e9f18?style=flat-square&logo=vitest&logoColor=white" alt="Vitest" />
  <img src="https://img.shields.io/badge/Arabic-RTL-0f766e?style=flat-square" alt="العربية RTL" />
</p>

🔗 **الرابط المباشر للمنصّة:** [https://madarik-two.vercel.app/](https://madarik-two.vercel.app/)

[نظرة عامة](#overview) · [الألعاب والتحدّيات](#games) · [التقدّم والمنافسة](#progression) · [التقنيات المستخدمة](#stack) · [التشغيل المحلّي](#setup) · [الأوامر البرمجية](#scripts) · [خطوط المحتوى](#pipelines) · [الأمان وواجهات البرمجة](#security) · [هيكل المشروع](#structure)

</div>

---

<a id="overview"></a>

## نظرة عامة

**مدارك** منصّة ويب عربية خالصة (`lang="ar" dir="rtl"`) تضمّ تحدّيًا يوميًا مشتركًا وباقة من الألعاب الذهنية القصيرة بالعربية الفصحى، مصمّمة لتجربة سريعة وملائمة للهواتف المحمولة والحاسوب على حدّ سواء، مع دعم الوضع الفاتح والداكن وتطبيق الويب التقدّمي (`PWA`) وصفحة عدم الاتّصال (`/offline`).

- **لعب فوري للزائرين وحفظ موثوق للمسجّلين:** يمكن للزائر بدء أي لعبة فورًا، ومع تسجيل الدخول المجاني عبر **Better Auth** (بمزوّدي `Google` و`GitHub`) تُحفَظ النتائج ونقاط الخبرة والرتب والسلاسل والإنجازات في قاعدة بيانات **Supabase / PostgreSQL** وتُزامَن عبر الأجهزة؛ كما يمكن للمسجّلين الجدد اعتماد جولة الزائر الأخيرة عند تسجيل الدخول عبر `/api/games/claim-guest-run` خلال `15` دقيقة.
- **مرجعية زمنية موحّدة:** تتجدّد الألغاز اليومية، والتحدّي اليومي، وحساب السلاسل، وأسبوع لوحات الصدارة وفق منتصف الليل بتوقيت الرياض (`Asia/Riyadh` — `UTC+3`) لجميع اللاعبين دون الاعتماد على ساعة المتصفّح.
- **بيانات متصفّح محدودة:** لا يُخزَّن أي تقدّم أو رصيد أو سجلّ لعب في `localStorage`؛ إذ يقتصر المفتاح `madarik:v1` (الإصدار `2`) على معرّف التحليلات العشوائي (`anonId`) وتفضيلات العرض غير الأساسية.

> [!NOTE]
> مدارك منصّة ترفيهية خالصة؛ وتُعرَض النتائج فيها بوصفها مؤشّرات أداء داخل اللعبة فقط (السلسلة اليومية، نقاط الخبرة، الرتبة، أفضل مستوى، زمن الحلّ، والنتيجة).

---

<a id="games"></a>

## الألعاب والتحدّيات

تجمع المنصّة بين جولة يومية موحّدة وتحدّي سرعة أسبوعي وسبع ألعاب مستقلة متاحة في أي وقت:

| التحدّي / اللعبة | المسار | الفكرة والآلية | نظام الحفظ والتحقّق |
| :--- | :--- | :--- | :--- |
| **لغز اليوم** | `/daily` | جولة يومية مشتركة من `6` مراحل تجمع ست ألعاب بتدرّج متوازن (`2` سهل، `2` متوسط، `2` صعب) مع أوسمة إتمام (برونزي، فضي، ذهبي، إتقان تام) ومشاركة خالية من الحرق. | مزامنة مسوّدة التقدّم مرحلةً بمرحلة (`daily_drafts`) ونتيجة نهائية واحدة في اليوم (`daily_puzzle`). |
| **التحدّي السريع** | `/speed-blitz` | سباق `90` ثانية من الأسئلة الذهنية المتواصلة (حساب، متتاليات، كلمة مختلفة، أنماط) مع نظام الكومبو الذي يرفع الفئة (`+2` / `+3` / `+5` نقاط) من بنك معتمد يضمّ `3,180` سؤالًا. | سحب محدود على الخادم (`≤ 160` سؤالًا/جولة)، وتصحيح فوري على الخادم لكل إجابة، بحدّ `12` جولة يوميًا. |
| **الربط اللغوي** | `/word-connections` | تصنيف `16` كلمة عربية في `4` مجموعات مترابطة دلاليًا عبر `4` مستويات صعوبة (مميزة باللون والرمز)، مع تنبيه «قريب جدًا» وحدّ أقصى `4` أخطاء. | بنك معتمد من المجموعات الفصحى وألغاز الأيام السابقة دون كشف لغز اليوم أو المستقبل. |
| **ذاكرة المصفوفة** | `/matrix` | مراقبة البلاطات المضيئة لمدة ثانيتين ثم استرجاعها؛ تبدأ من شبكة `3×3` (`3` بلاطات) وتتوسّع عند المستويات `4` و`9` و`14` حتى `6×6` (الحدّ الأقصى `34`) مع `3` أرواح. | توليد بصري على العميل وإرسال النتيجة عبر رمز جلسة موقّع على الخادم. |
| **سودوكو** | `/sudoku` | شبكات `4×4` ← `6×6` ← `9×9`؛ تُفتح `6×6` بعد حلّ `3` ألغاز من `4×4`، وتُفتح `9×9` بعد حلّ `3` من `6×6`، مع تنبيه فوري للتعارضات وتمييز بصري واضح للخانات الثابتة. | توليد فوري على الخادم مع إثبات وحدانية الحلّ (`countSolutions === 1`) ورمز تحدٍّ موقّع بـ `HMAC-SHA256`. |
| **الألغاز المنطقية** | `/logic-grid` | استنتاج العلاقات بين فئات متعدّدة بحجم `3×3` أو `4×4` عبر جداول ثلاثية الحالة (غير محدّد / ✓ / ✕) ومعطيات فصحى دقيقة، مع بحث بالعنوان وتصفية المحلول. | بنك معتمد من `60` لغزًا (`30` من `3×3` و`30` من `4×4`)؛ الحلول محفوظة على الخادم فقط. |
| **N-Back** | `/n-back` | جلسة من `24` خطوة لحروف عربية متتابعة (~ثانيتان لكل خطوة) لتحديد التطابق قبل خطوتين (`2-Back`) أو ثلاث (`3-Back` عند تحقيق دقّة `≥ 80%` في `3` جلسات). | تسلسل مولّد على العميل، وفرض فتح مستوى `3-Back` على الخادم، وتقييم الجلسة عبر رمز موقّع. |
| **الاستدعاء العكسي** | `/reverse-recall` | عرض متتالية أرقام من `3` إلى `9` خانات لمدة `600` مللي ثانية للرقم (بحدّ أدنى `1.5` ثانية) ثم إدخالها بالترتيب المعكوس، مع `3` أرواح. | تحقّق من التطابق العكسي وتسجيل أطول متتالية مكتملة في الخادم. |
| **شبكة الجذور** | `/roots` | تحدٍّ لغوي عربي من `3` مراحل متدرّجة؛ في كل مرحلة `9` كلمات لاختيار المشتقّات الخمسة الأصيلة للجذر الثلاثي وتجنّب الكلمات الدخيلة، مع كشف الوزن الصرفي والمعنى و`3` أرواح. | بنك معتمد من الجذور الثلاثية والمشتقّات الفصحى مع تحقّق خادمي من الإجابات. |

---

<a id="progression"></a>

## نظام التقدّم والمنافسة الاجتماعية

- **نقاط الخبرة (`XP`) والسقف اليومي:** تُحتسَب نقاط الخبرة ذرّيًا داخل الخادم عبر دالّة `record_game_result` في PostgreSQL دون قبول أي قيم من المتصفّح، وبسقف يومي قدره `1,000` نقطة خبرة في اليوم بتوقيت الرياض.
- **سلّم الرتب (`10` رتب):** يبدأ من **مبتدئ** (`0` نقطة)، مرورًا بـ **متدرّب** (`300`)، **ناشط** (`800`)، **متنبّه** (`1,500`)، **فطِن** (`2,500`)، **بارع** (`4,000`)، **ماهر** (`6,000`)، **محترف** (`9,000`)، **خبير** (`13,000`)، وصولًا إلى **أسطورة** (`18,000`).
- **السلاسل والتحدّي اليومي والإنجازات:**
  - تُعاد حسبة السلسلة اليومية تلقائيًا عند كل نتيجة مسجّلة مع مكافآت المعالم: `3` أيام (`+25 XP`)، `7` أيام (`+50 XP`)، `14` يومًا (`+100 XP`)، `30` يومًا (`+200 XP`).
  - يتجدّد التحدّي اليومي حتميًا حسب يوم الأسبوع في الرياض بخيارين يوميًا (`+50 XP` مرّة واحدة في اليوم).
  - كتالوج من `20` إنجازًا يُفتح مرّة واحدة على الخادم داخل `user_achievements`.
- **لوحات الصدارة (`/api/leaderboards`):** تعرض أفضل `20` لاعبًا بالاسم الظاهر فقط (دون كشف المعرّفات) عبر ثلاث لوحات: **التحدّي السريع الأسبوعي** (`speed_blitz`)، **نقاط الخبرة الأسبوعية** (`weekly_xp`)، و**نقاط الخبرة التراكمية** (`xp`)؛ مع إعادة ضبط أسبوعية تلقائية (من الأحد `00:00` إلى السبت `24:00` بتوقيت الرياض) ونقطة `/api/leaderboards/me` لعرض ترتيب اللاعب الحالي.
- **تحدّيات الأصدقاء والأندية الخاصة:**
  - **تحدّي صديق (`/c/[code]`):** مشاركة رابط تحدٍّ غير متزامن للعب اللغز نفسه ومقارنة النتيجة في `الربط اللغوي` و`سودوكو` و`الألغاز المنطقية` و`التحدّي السريع`.
  - **الأندية الخاصة (`/leagues`):** إنشاء أندية مغلقة بالدعوة للتنافس الأسبوعي بين الأصدقاء والعائلة.
- **الملف الشخصي والإشعارات (`/profile`):** لوحة أداء شخصية، وتعديل الاسم الظاهر والمنطقة الزمنية للعرض المحلّي، وتصدير نسخة من بيانات الحساب بصيغة `JSON` (`/api/me/export`)، وإدارة الجلسات، وحذف الحساب نهائيًا، والاشتراك الاختياري في تنبيهات التذكير عبر الويب (`Web Push` / `VAPID`).

---

<a id="stack"></a>

## التقنيات المستخدمة

| الطبقة | التقنيات المعتمدة |
| :--- | :--- |
| **الواجهة وإطار العمل** | `Next.js 16` (App Router + Cache Components)، `React 19`، `TypeScript 5` |
| **التصميم والحركة** | `Tailwind CSS 4` (بخصائص منطقية `RTL`)، `shadcn/ui`، `Radix UI`، `Lucide`، `Motion`، `canvas-confetti`، `next-themes` |
| **إدارة الحالة والبيانات** | `TanStack Query 5` لبيانات الخادم، و`Zustand 5` مع `persist` لتفضيلات الواجهة ومعرّف التحليلات فقط |
| **المصادقة** | `Better Auth 1.7` مع `Kysely` و`pg` (دخول عبر `Google` و`GitHub` `OAuth` فقط، مع تعطيل كلمة المرور) |
| **قاعدة البيانات والحدّ من الطلبات** | `Supabase` + `PostgreSQL` (`27` جدولًا و`39` إجراءً مخزّنًا)، مع `Upstash Redis` (`@upstash/ratelimit`) وبديل تلقائي عبر جدول `api_rate_limits` |
| **التحقّق والاختبار والتنسيق** | `Zod 4`، `Vitest 5`، `Testing Library`، `ESLint 9`، `Prettier 3`، و`Puppeteer Core` لاختبارات المتصفّح |

---

<a id="setup"></a>

## المتطلّبات والتشغيل المحلّي

### المتطلّبات الأساسية

- `Node.js 20+` (تعتمد بيئة التكامل المستمر `CI` على `Node.js 22`)
- `npm`
- مشروع `Supabase / PostgreSQL` مطبَّقة عليه ملفّات التهجير (`30` ملفًا في [`supabase/migrations/`](supabase/migrations))

### خطوات التشغيل

1. **استنساخ المستودع وتثبيت الحزم:**

```bash
git clone https://github.com/WxLL1/Madarik.git
cd Madarik
npm install
```

2. **إعداد متغيّرات البيئة:**

انسخ ملف المثال إلى `.env.local` واملأ القيم المطلوبة (راجع [`.env.example`](.env.example)):

```bash
cp .env.example .env.local
```

3. **تطبيق تهجيرات قاعدة البيانات وتشغيل خادم التطوير:**

طبّق ملفّات [`supabase/migrations/`](supabase/migrations) على مشروع Supabase لديك، ثم شغّل التطبيق:

```bash
npm run dev
```

افتح [http://localhost:3000](http://localhost:3000) في المتصفّح؛ وتعمل الواجهة كاملة باللغة العربية واتّجاه `RTL`.

### متغيّرات البيئة

تُفحَص أسرار الخادم عند الحاجة عبر `lib/env.server.ts` مع حماية `server-only` بحيث لا يصل أي سرّ إلى حزمة المتصفّح:

| المتغيّر | الوصف | الحتمية |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_SITE_URL` | النطاق العام للموقع المستخدم في البيانات الوصفية والروابط المطلقة | مطلوب |
| `SUPABASE_URL`، `SUPABASE_ANON_KEY`، `SUPABASE_SERVICE_ROLE_KEY` | مفاتيح اتّصال Supabase على الخادم فقط | مطلوب |
| `AUTH_DATABASE_URL` | رابط `Postgres` المباشر لـ Better Auth (يُستخدَم **Session Pooler** في Supabase لأن وضع Transaction يعطّل Prepared Statements) | مطلوب |
| `BETTER_AUTH_SECRET` | مفتاح توقيع جلسات Better Auth (`openssl rand -base64 32`) | مطلوب |
| `MADARIK_GAME_SIGNING_SECRET` | مفتاح `HMAC` مستقلّ لرموز الجلسات وتحدّيات سودوكو وبذور التحدّي اليومي (يرجع إلى `BETTER_AUTH_SECRET` عند عدم تعيينه) | اختياري (موصى به للإنتاج) |
| `MADARIK_LAUNCH_DATE` | تاريخ اللغز اليومي رقم `#1` بصيغة `YYYY-MM-DD` بتوقيت الرياض | مطلوب |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`، `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | بيانات مزوّدي تسجيل الدخول الاجتماعي `OAuth` (يُفعَّل كل مزوّد عند توفّر قيمتيه معًا) | اختياري |
| `UPSTASH_REDIS_REST_URL`، `UPSTASH_REDIS_REST_TOKEN` | تحديد معدّل الطلبات الموزّع عبر Upstash Redis (عند غيابهما يعمل البديل الذرّي عبر `check_rate_limit` في Postgres) | اختياري |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`، `VAPID_PRIVATE_KEY`، `VAPID_SUBJECT`، `CRON_SECRET` | مفاتيح إشعارات `Web Push` ومهمّة التذكير الساعية (`GET /api/cron/push-reminders`) | اختياري |
| `SUPABASE_AUTHENTICATED_JWT` | رمز `JWT` لدور `authenticated` لاستخدامه في فحوصات `verify:rls` | اختياري |

---

<a id="scripts"></a>

## الأوامر البرمجية

### أوامر التطوير والفحص الأساسية

| الأمر | الوظيفة |
| :--- | :--- |
| `npm run dev` | تشغيل خادم التطوير في Next.js |
| `npm run build` | بناء نسخة الإنتاج والتحقّق من الحزم |
| `npm run start` | تشغيل نسخة الإنتاج المبنية |
| `npm run lint` | فحص القواعد البرمجية عبر ESLint |
| `npm run typecheck` | فحص الأنواع الصارم عبر TypeScript (`tsc --noEmit`) |
| `npm test` | تشغيل اختبارات Vitest لمرّة واحدة |
| `npm run test:watch` | تشغيل اختبارات Vitest في وضع المراقبة |
| `npm run verify:rls` | التحقّق من حجب القراءة والكتابة وتنفيذ الـ RPCs عن `anon` و`authenticated` |
| `npm run format` | تنسيق الشيفرة عبر Prettier |
| `npm run format:check` | التحقّق من مطابقة تنسيق Prettier دون تعديل |

<details>
<summary><strong>أوامر خطوط إنتاج المحتوى (20 أمرًا) وفحوصات المتصفّح (<code>QA</code>)</strong></summary>

#### 1. الربط اللغوي ولغز اليوم (`scripts/puzzles/README.md`)

| الأمر | الوظيفة |
| :--- | :--- |
| `npm run puzzles:new` | إنشاء قالب مسوّدة فارغ للعبة الربط اللغوي |
| `npm run puzzles:generate` | تجميع مسوّدات متحقَّق منها دون اتصال من بنك المجموعات المعتمد (`scripts/puzzles/bank.ts`) |
| `npm run puzzles:validate` | التحقّق الآلي من ملفّ واحد أو مجلّد المسوّدات (Zod + التطبيع العربي) |
| `npm run puzzles:import` | استيراد المسوّدات إلى Supabase بحالة `draft` (`--usage bank` افتراضيًا أو `--usage daily`) |
| `npm run puzzles:review` | مراجعة واعتماد المسوّدات وفق قائمة الفحص الخماسية |
| `npm run puzzles:publish` | إسناد تواريخ النشر (`publish_date`) لألغاز `daily` المعتمدة غير المجدولة |
| `npm run puzzles:check-buffer` | التحقّق من توفّر رصيد ألغاز يومية مجدولة ومعتمدة يكفي `14` يومًا على الأقل |

#### 2. سودوكو التشخيصية والأرشيفية (`scripts/sudoku/README.md`)

| الأمر | الوظيفة |
| :--- | :--- |
| `npm run sudoku:generate` | توليد مسوّدات سودوكو فريدة الحلّ دون اتصال |
| `npm run sudoku:validate` | التحقّق من المسوّدات (`countSolutions = 1` ونوافذ الخانات المعطاة) |
| `npm run sudoku:import` | استيراد مسوّدات سودوكو إلى `sudoku_puzzles` بحالة `draft` |
| `npm run sudoku:review` | مراجعة واعتماد مسوّدات سودوكو |

#### 3. الألغاز المنطقية (`scripts/logic-grid/README.md`)

| الأمر | الوظيفة |
| :--- | :--- |
| `npm run logic-grid:new` | إنشاء قالب مسوّدة فارغ للّغز المنطقي |
| `npm run logic-grid:skeleton` | توليد هياكل منطقية حتمية فريدة الحلّ قبل صياغة المعطيات الفصحى |
| `npm run logic-grid:validate` | التحقّق من البنية، وتطابق المصطلحات، واستيفاء المعطيات، ووحدانية الحلّ |
| `npm run logic-grid:import` | استيراد المسوّدات إلى `logic_puzzles` بحالة `draft` |
| `npm run logic-grid:review` | مراجعة واعتماد مسوّدات الألغاز المنطقية |

#### 4. التحدّي السريع (`scripts/speed-blitz/README.md`)

| الأمر | الوظيفة |
| :--- | :--- |
| `npm run speed-blitz:generate` | توليد مسوّدات أسئلة التحدّي السريع دون اتصال |
| `npm run speed-blitz:validate` | التحقّق المستقلّ من الإجابة (`recomputeAnswer`) ومطابقة الفئة والتفرّد |
| `npm run speed-blitz:import` | استيراد المسوّدات إلى `blitz_questions` بحالة `draft` |
| `npm run speed-blitz:review` | مراجعة واعتماد أسئلة التحدّي السريع (يدعم `--approve-batch` بشروط صريحة) |

#### 5. فحوصات المتصفّح (`scripts/qa/`)

تتوفّر اختبارات Chromium الموجّهة في المجلّد [`scripts/qa/`](scripts/qa):
`failure-states.mjs` · `matrix-timer.mjs` · `mobile-rtl-sweep.mjs` · `perf-lab.mjs`

</details>

---

<a id="pipelines"></a>

## خطوط المحتوى وحالة البنك

- **لا توليد بالذكاء الاصطناعي أثناء اللعب:** تعتمد ألغاز `الربط اللغوي` و`الألغاز المنطقية` و`التحدّي السريع` و`شبكة الجذور` على بنوك محتوى فصحى مُعدّة ومراجَعة دون اتصال، ولا يُنشر أي عنصر غير معتمد (`approved`).
- **الاستثناء الوحيد المقيّد (`سودوكو`):** تُولَّد شبكات الأرقام فقط لحظيًا على الخادم عبر `lib/game/sudoku-generator.ts` بعد إثبات وجود حلّ وحيد (`countSolutions(givens, size, 2) === 1`) دون قراءة أو كتابة على جدول `sudoku_puzzles`.

### لقطة من قاعدة البيانات الحية

| الجدول / السطح | العناصر المعتمدة | الحجم (`pg_total_relation_size`) |
| :--- | :--- | :--- |
| `puzzles` (`word_connections`: يومي وبنك) | `150` | `304 kB` |
| `sudoku_puzzles` (سجلّ أرشيفي فقط؛ اللعب يولّد لحظيًا) | `63` (`21` لكل حجم) | `176 kB` |
| `blitz_questions` | `3,180` (`1,060` لكل فئة) | `2,376 kB` |
| `logic_puzzles` | `60` (`30` × `3×3`، `30` × `4×4`) | `240 kB` |

إجمالي حجم قاعدة البيانات (`pg_database_size`): **`18 MB`** من سقف الطبقة المجانية البالغ `500 MB`.

---

<a id="security"></a>

## الأمان، والخصوصية، وواجهات البرمجة

### 1. التحقّق من سياسات أمان الصفوف (`RLS`)

لا يمنح المشروع أي صلاحية `SELECT` أو `INSERT` أو `UPDATE` أو `DELETE` عامّة عبر مفاتيح `anon` أو `authenticated`؛ إذ تمرّ جميع عمليات البيانات عبر Route Handlers على الخادم باستخدام عميل `service_role` أو اتّصال Better Auth المحمي. عند تشغيل:

```bash
npm run verify:rls
```

يتحقّق السكربت [`scripts/verify-supabase-rls.mjs`](scripts/verify-supabase-rls.mjs) من:
- رفض الوصول المباشر عبر REST API إلى جميع الجداول الـ **`27`** برمز خطأ PostgreSQL `42501`.
- إخفاء أو رفض جميع الإجراءات المخزّنة الـ **`39`** (`SECURITY DEFINER` مع تثبيت `search_path = ''` وقصر `EXECUTE` على `service_role`).
- فحص كتالوج PostgreSQL مباشرة ومحاكاة `SET LOCAL ROLE anon` / `authenticated` للتأكّد من تفعيل RLS وانعدام السياسات العامّة.

### 2. واجهة اللغز اليومي وواجهة التحليلات المجهولة

- **`GET /api/daily`:** يُعيد حزمة اليوم المكوّنة من `6` مراحل بتوقيت الرياض (`{ number, date, stages }`) دون قبول تاريخ من العميل ودون تسريب أي لغز مستقبلي أو حلول سودوكو والألغاز المنطقية (يُتحقَّق منها عبر `POST /api/games/daily/verify` و`finish`). تُضبط ترويسة `Cache-Control` (`max-age` و`s-maxage`) و`Expires` لتنتهي قبل منتصف ليل الرياض التالي، وتُعاد رموز أخطاء موحّدة (`DAILY_PUZZLE_NOT_FOUND`، `DAILY_PUZZLE_UNAVAILABLE`، `INTERNAL_ERROR`).
- **`POST /api/events`:** يستقبل `19` نوعًا من أحداث التحليلات الخالية من البيانات الشخصية (`zod.strictObject`) بعد حدّ معدّل الطلبات (`30` طلبًا / IP كل `60` ثانية) ويعيد `204` عند النجاح، أو غلاف الخطأ الموحّد (`INVALID_EVENT` `400`، `RATE_LIMITED` `429` مع `Retry-After`، `EVENT_UNAVAILABLE` `502`، `INTERNAL_ERROR` `500`).

### 3. مهام التكامل المستمر والأتمتة (`.github/workflows/`)

- [`ci.yml`](.github/workflows/ci.yml) — تشغيل `lint` و`typecheck` و`format:check` و`test` و`build` عند كل دفع إلى `main` أو طلب سحب.
- [`supabase-rls-verify.yml`](.github/workflows/supabase-rls-verify.yml) — فحص دوري يومي لـ `npm run verify:rls`.
- [`daily-puzzle-buffer.yml`](.github/workflows/daily-puzzle-buffer.yml) — تحقّق يومي من توفّر رصيد الألغاز اليومية لـ `14` يومًا قادمة (`npm run puzzles:check-buffer`).
- [`push-reminders.yml`](.github/workflows/push-reminders.yml) — تفعيل دوري ساعي لإشعارات التذكير عبر `/api/cron/push-reminders`.

---

<a id="structure"></a>

## هيكل المشروع والوثائق المرجعية

```text
Madarik/
├── app/                # صفحات Next.js App Router وواجهات /api وخدمة PWA (/sw.js وmanifest.ts)
├── components/         # مكونات الواجهة والألعاب ولوحات الصدارة والملف الشخصي وshadcn/ui
├── lib/                # المنطق الصرف للألعاب (lib/game/) والتقدّم (lib/progression/) والأمان وZod
├── scripts/            # أدوات إنتاج ومراجعة المحتوى وفحص RLS واختبارات المتصفح QA
├── supabase/
│   ├── migrations/     # 30 ملف تهجير لقاعدة البيانات والسياسات والـ RPCs
│   └── queries/        # استعلامات فحص الاحتفاظ باللاعبين (D7 Retention)
├── public/             # الأيقونات وصورة Open Graph
└── docs/               # الوثائق المرجعية للمنتج والتصميم
```

### الوثائق المرجعية

- **متطلّبات المنتج الكاملة:** [`docs/PRD.md`](docs/PRD.md)
- **دليل الهوية البصرية ونظام التصميم:** [`docs/design.md`](docs/design.md)
- **إرشادات التطوير والوكلاء:** [`AGENTS.md`](AGENTS.md)

---

<div align="center">

**مدارك منصّة عربية مجانية للتحدّي الذهني اليومي القصير**

[جرّب مدارك الآن على https://madarik-two.vercel.app/](https://madarik-two.vercel.app/)

</div>
