# مدارك — خطة التوسّع اللانهائي وتكبير بنوك الألغاز (`tasks2.md`)

خطة عمل منظّمة لتوسيع ثلاث ألعاب أساسية في مدارك دون استخدام أي AI API ودون إرهاق حدود Supabase (500 MB تخزين، 5 GB نقل بيانات غير مخبّأ على الخطة المجانية):

1. **سودوكو الصغير (`sudoku`):** تحويله إلى **توليد لا نهائي لحظي** على الخادم بتوكن موقّع (صفر نمو في جدول `sudoku_puzzles`).
2. **التحدّي السريع (`speed_blitz`):** توسيعه إلى **بنك بالآلاف (3,000+ سؤال معتمد)** مع سحب عشوائي في Postgres بـ `LIMIT` لتثبيت الأداء وتقليل الـ Egress.
3. **الألغاز المنطقية (`logic_grid`):** بناء **مكتبة كبيرة (60–100+ لغز معتمد)** مؤلّفة أوفلاين بمساعدة الذكاء الاصطناعي (دون AI API) مع مولّد هياكل منطقية حتمي وتحسين استعلام الكتالوج وواجهة الاختيار.

> **القاعدة الذهبية:** تبقى قاعدة البيانات والحسابات الموثّقة مصدر الحقيقة الوحيد لتقدّم المستخدم (XP، الرتب، السلاسل، الإنجازات، فتح المستويات)، وتُكتب الاختبارات الوحدوية لمنطق `lib/` قبل ربطه بالمسارات والواجهات.

---

## القرارات المعمارية المقفلة (قبل التنفيذ)

| اللعبة | الاستراتيجية المختارة | لماذا هي الأنسب لـ Supabase والأمان؟ |
|---|---|---|
| **سودوكو الصغير** | توليد لحظي لا نهائي عبر `lib/game/sudoku-generator.ts` + توكن HMAC موقّع (`challenge_token`) + منع إعادة الإرسال بـ `challenge_nonce` | السودوكو أرقام فقط (لا يحتاج مراجعة لغة عربية)، والمحلّل يثبت تفرد الحل رياضيًا (`countSolutions === 1`). التوكن الموقّع يحفظ الحل مخفيًا عن المتصفح ويمنع تضخّم جدول `sudoku_puzzles` بصفوف مهجورة من الضيوف أو إعادة التحديث. |
| **التحدّي السريع** | بنك ضخم **3,000+ سؤال معتمد** (1,000 لكل درجة × 250 لكل نوع) + دالة SQL `draw_blitz_questions` بـ `LIMIT` | الجولة تسحب 160 سؤالًا بحد أقصى (60/40/60) مع حد 12 جولة يوميًا. بنك من آلاف الأسئلة يمنح تنوعًا عمليًا لا نهائيًا مع حجم لا يتجاوز بضعة ميغابايت، وصفر نمو غير منضبط للجدول، وتوافق كامل مع `record_blitz_answer`. |
| **الألغاز المنطقية** | مكتبة كبيرة **60–100+ لغز معتمد** (30–50 لكل مقاس 3×3 و4×4) مؤلّفة أوفلاين دون AI API عبر مولّد هياكل حتمي + فحص تطابق النص والعلاقة + استعلام كتالوج خفيف | تحافظ على جودة الفصحى ومتعة السياق، وتضمن التفرد المنطقي آليًا عبر `countSolutions === 1`، وتستهلك ~1–2 MB فقط على Supabase مع كتالوج سريع وقابل للبحث. |

**ترتيب الاعتماديات:** `C0 → (C1 ∥ C2 ∥ C3) → C4 → C5`
لا تبدأ أي مرحلة قبل استيفاء شرط الخروج (**Exit**) للمرحلة التي تعتمد عليها.

### المهارات المطلوبة لكل مرحلة (وفق `tasks.md`)
- `arabic-rtl`: إلزامية قبل أي تعديل في الواجهات أو الأنماط أو النصوص العربية (`C1.5`، `C3.5`، `C4.4`).
- `impeccable`: لتطوير الشاشات القائمة فقط (`C1.5`، `C3.5`) — لا يُستخدم `hallmark` على شاشات موجودة.
- `supabase-postgres-best-practices`: قبل كل migration أو دالة SQL أو فهرس (`C1.3`، `C2.1`، `C3.4`، `C4.3`).
- `vitest`: اختبارات المنطق والمسارات والسكربتات (`C1`–`C4`).
- `accessibility` + `core-web-vitals`: للتحقق من القوائم الطويلة والأداء في `C3.5` و`C4`.
- `code-review`: للمراجعة النهائية في `C5.1`.

---

## C0 — تحديث المواصفات والوثائق (بدون تعديل كود)

تعديل قاعدة «لا توليد أثناء اللعب» في `docs/PRD.md` و`AGENTS.md` بشكل منضبط ومحصور بسودوكو الصغير فقط، وتوثيق سياسة البنوك الكبيرة لبقية الألعاب قبل كتابة أي سطر كود.

- [x] **C0.1** تحديث `docs/PRD.md` (§5.12، §5.13، §5.16، §6، §7، §8):
  - **سودوكو الصغير:** استثناء صريح للتوليد اللحظي الحتمي (`countSolutions = 1`) بتوكن HMAC موقّع ومنع تكرار `challenge_nonce`، مع بقاء الحل مخفيًا عن المتصفح وبقاء قواعد فتح المقاسات (4×4 → 6×6 → 9×9) كما هي.
  - **التحدّي السريع:** اعتماد هدف بنك بالآلاف (≥ 3,000 سؤال معتمد) مع سحب عشوائي في Postgres بـ `LIMIT` وإمكانية الاعتماد الجماعي بعد إثبات `recomputeAnswer` و`blitzTierMatchesDifficulty` ومراجعة قوائم الكلمات والدورات.
  - **الألغاز المنطقية:** توثيق مسار التأليف الهجين أوفلاين (مولّد هياكل منطقية حتمي + صياغة عربية فصيحة دون AI API + فحص تطابق النص والعلاقة + مراجعة بشرية) وكتالوج قابل للبحث والتصفية.
  - **لغز اليوم (`daily_connections`):** توضيح صريح أنه يظل دون تغيير (توليد أوفلاين + مراجعة خماسية + جدول نشر يومي).
- [x] **C0.2** تحديث `AGENTS.md` (§5، §7، §8) و`README.md` وملفات التوثيق في `scripts/sudoku/README.md` و`scripts/speed-blitz/README.md` و`scripts/logic-grid/README.md` لتطابق `docs/PRD.md`.

**Exit:** `docs/PRD.md` و`AGENTS.md` و`tasks2.md` متسقة تمامًا؛ صفر تعديلات تحت `app/` أو `components/` أو `lib/` أو `supabase/`.

---

## C1 — سودوكو الصغير اللانهائي (`sudoku` — Infinite & Zero DB Bloat)

الهدف: توليد لغز سودوكو جديد ذي حل وحيد في كل جولة دون الكتابة في `sudoku_puzzles` ودون سحب الجدول كاملًا ودون تسريب الحل للعميل.

- [x] **C1.1** استخراج المولّد الخالص إلى `lib/game/sudoku-generator.ts`:
  - نقل `generateSolvedGrid` و`digUniqueHoles` و`createSudokuCandidate` من `scripts/sudoku/generation.ts` إلى `lib/game/sudoku-generator.ts` (دون أي استيراد من `node:*` أو React/Next)، وإعادة تصديرها داخل السكربت للحفاظ على توافق الاختبارات القائمة.
  - إضافة دالة `generateUniqueSudoku(size, difficulty?, random?)` مع سقف محاولات آمن وتنويع مستويات الصعوبة (1–3) وإثبات `countSolutions(givens, size, 2) === 1`.
  - كتابة اختبارات `lib/game/sudoku-generator.test.ts` (تفرد الحل، نوافذ المعطيات، الحتمية مع RNG محقون، وقياس زمن التوليد لمقاسات 4×4 و6×6 و9×9 للتأكد من مناسبته للاستجابة الفورية) + التأكد من نجاح `lib/game/purity.test.ts`.
- [x] **C1.2** إنشاء توكن التحدي الموقّع في `lib/api/sudoku-challenge-token.ts` (`server-only`) + اختبارات `lib/api/sudoku-challenge-token.test.ts`:
  - توقيع HMAC-SHA256 باستخدام `BETTER_AUTH_SECRET` (على نمط `lib/api/speed-blitz-guest-token.ts`).
  - الحمولة: `{ v: 1, nonce: uuid, userId: string | null, size: 4 | 6 | 9, solutionHash: sha256(canonicalJson(solution)), issuedAtMs: number }`.
  - صلاحية التوكن (مثلًا 24 ساعة لإتاحة إكمال ألغاز 9×9 براحة) والتحقق بـ `timingSafeEqual` ورفض التوكن المزوّر أو المنتهي أو الخاص بمستخدم/مقاس مختلف.
  - عدم تسريب `solution` أو أي معطى يكشفه في التوكن أو الاستجابة.
- [x] **C1.3** Migration في `supabase/migrations/` لتحديث قاعدة البيانات (`supabase-postgres-best-practices`):
  - إضافة فهرس فريد جزئي على `public.game_results (user_id, (payload ->> 'challenge_nonce')) WHERE game = 'sudoku' AND payload ? 'challenge_nonce'` لمنع إعادة إرسال نفس اللغز المولّد لكسب XP متكرر.
  - تحديث `public.record_game_result` لحالة `sudoku`: قبول `payload.challenge_nonce` (UUID صالح، مع رفض التكرار برمز خطأ ثابت `SUDOKU_ALREADY_SUBMITTED`) إلى جانب إبقاء دعم `payload.puzzle_id` للسجلات القديمة/البنك.
  - التأكد من بقاء `SECURITY DEFINER` و`search_path = ''` ومنع `anon`/`authenticated` من التنفيذ (`verify:rls`).
- [x] **C1.4** تحديث مسارات API وعقود البيانات:
  - تحديث `lib/api/sudoku.ts` و`lib/api/game-payloads.ts` و`lib/api/game-errors.ts` لدعم `challenge_token` ورمز الخطأ `SUDOKU_ALREADY_SUBMITTED`.
  - تحديث `app/api/games/sudoku/next/route.ts`:
    - **الضيف:** يولّد لغز 4×4 لحظيًا عبر `generateUniqueSudoku` تحت IP Rate Limit مع **صفر استعلامات وصفر كتابات** على Supabase (ومقاسا 6×6 و9×9 يبقيان `ADAPTIVE_LOCKED`).
    - **المسجّل:** يتحقق من فتح المقاس عبر `game_results` فقط (دون قراءة جدول `sudoku_puzzles` كاملًا)، ثم يولّد لغزًا فريدًا لحظيًا ويعيد `{ puzzle: { challenge_token, size, payload: { givens } }, repeat: false, unlocks }`.
  - تحديث `app/api/games/sudoku/submit/route.ts`:
    - التحقق من `challenge_token` (التوقيع، الانتهاء، `userId`, `size`) ومطابقة `sha256(canonicalJson(body.solution))` مع `solutionHash`، ثم استدعاء `record_game_result` مع `payload: { challenge_nonce: token.nonce }`.
  - تحديث وتوسيع `app/api/games/sudoku/routes.test.ts` لتغطية الضيف، المسجّل، فتح المقاسات، تزوير/انتهاء التوكن، حل خاطئ (`SOLUTION_MISMATCH`)، وإعادة إرسال نفس التوكن (`SUDOKU_ALREADY_SUBMITTED`).
- [x] **C1.5** تحديث عميل وواجهة `/sudoku` (`impeccable` + `arabic-rtl`):
  - تحديث `lib/sudoku/fetch-sudoku-next.ts` و`lib/sudoku/use-sudoku-submit.ts` و`components/sudoku/sudoku-screen.tsx` لاستخدام `challenge_token` (ومفتاح الحالة المحلية للوحة على `challenge_token` بدل `id`).
  - إزالة حالة/لافتة «تكرار الألغاز عند انتهاء البنك» لأن التوليد صار لانهائيًا، والتأكد من أن زر «لغز جديد» يعرض لغزًا جديدًا فوريًا في كل مرة.

**Exit:** توليد سودوكو لا نهائي للمقاسات 4×4 و6×6 و9×9؛ صفر كتابات في `sudoku_puzzles` للضيوف والمسجلين؛ منع replay مضمون على مستوى الفهرس الفريد؛ كل اختبارات Vitest و`typecheck` و`build` و`verify:rls` ناجحة.

> C1 notes: التوليد اللحظي في `lib/game/sudoku-generator.ts` مع توكن HMAC-SHA256 الموقّع في `lib/api/sudoku-challenge-token.ts` والفهرس الفريد الجزئي `game_results_sudoku_nonce_unique` ودالة `record_game_result` في `20261201000000_sudoku_on_demand_nonce.sql`. اللعب الحي ينفّذ `0` قراءة و`0` كتابة على جدول `sudoku_puzzles` التراثي (`63` صفًا محتفظًا بها للتوافق فقط).

---

## C2 — التحدّي السريع ببنك بالآلاف + سحب محسّن من Supabase (`speed_blitz`)

الهدف: توسيع بنك `blitz_questions` إلى **3,000+ سؤال معتمد** وتعديل السحب ليتم في Postgres بـ `LIMIT` فلا ينتقل من قاعدة البيانات سوى 160 سؤالًا للجولة مهما كبر البنك.

- [x] **C2.1** Migration + دالة SQL `draw_blitz_questions(p_t1 int, p_t2 int, p_t3 int)` (`supabase-postgres-best-practices`):
  - دالة `SECURITY DEFINER` (`search_path = ''`) تسحب عشوائيًا بـ `LIMIT` لكل درجة باستخدام فهرس `blitz_questions_serving_idx (tier, status)` (عبر استعلام فرعي لكل درجة و`UNION ALL`) وتعيد `id, tier, payload` فقط (دون `answer`).
  - سحب صلاحية `EXECUTE` من `public`/`anon`/`authenticated` ومنحها لـ `service_role` فقط.
  - إضافة `draw_blitz_questions` إلى `progressionFunctions` في `scripts/verify-supabase-rls.mjs`.
- [x] **C2.2** تحديث `lib/api/speed-blitz-bank.ts` لاستدعاء `draw_blitz_questions` RPC بدل سحب كل صفوف الجدول بدون `LIMIT`:
  - الحفاظ على تعقيم الـ `payload` عبر `sanitizeBlitzQuestionPayload` قبل إرجاعه، والتحقق من توفر أسئلة لكل درجة قبل بدء الجولة.
  - تحديث اختبارات `app/api/games/speed-blitz/routes.test.ts` و`app/api/games/speed-blitz/guest-state.test.ts`.
- [x] **C2.3** توسيع تنوّع المولّد في `lib/game/speed-blitz.ts` و`scripts/speed-blitz/generation.ts`:
  - **الكلمة الشاذة (`odd_one_out`):** توسيع `BLITZ_ODD_ONE_OUT_CATEGORY_TIERS` و`ODD_ONE_OUT_WORDS` من 12 فئة إلى **36+ فئة عربية فصيحة** (≥ 12 فئة لكل درجة × 10–12 كلمة غير متداخلة المعنى بين الفئات في الدرجة الواحدة).
  - **الأنماط (`pattern`):** توسيع `PATTERN_CYCLES` من 11 دورة إلى **60+ دورة عربية فصيحة** متنوعة (أطوال 2 و3 و4) مع توسيع `PATTERN_DISTRACTOR_WORDS` وتنويع `shownCount` (4–7).
  - **الحساب (`arithmetic`) والمتتاليات (`sequence`):** مراجعة نوافذ `BLITZ_ARITHMETIC_TIER_RULES` و`BLITZ_SEQUENCE_TIER_RULES` وتوسيع النوافذ الضيقة قليلًا (خاصة الدرجة 1) مع الحفاظ على وضوح التدرّج والسرعة الذهنية (وإتاحة حدود القسمة/المتتاليات التنازلية عند الحاجة).
  - رفع سقف `--per-tier` في `scripts/speed-blitz/generation.ts` (من 500 إلى 2,000) وتحسين deduplication، وتعديل `scripts/speed-blitz/import-drafts.ts` و`scripts/speed-blitz/import-puzzles.ts` للإدراج على دفعات مجزّأة (Chunked inserts، مثل 250 صفًا لكل طلب) لتفادي حدود حجم طلب PostgREST.
  - تحديث اختبارات `lib/game/speed-blitz.test.ts` و`scripts/speed-blitz/*.test.ts`.
- [x] **C2.4** دعم المراجعة والاعتماد بالدفعات في `scripts/speed-blitz/review-puzzles.ts` و`scripts/speed-blitz/review.ts`:
  - إضافة وضع عرض ملخّص الدفعة + عينة مراجعة + اعتماد جماعي (`--approve-batch --confirm-msa --confirm-answer --confirm-tier`) يعيد التحقق الكامل من كل صف (`blitzQuestionContentSchema` + `recomputeAnswer` + `blitzTierMatchesDifficulty`) قبل نقله من `draft` إلى `approved`.
  - تغطية الوضع الجديد باختبارات في `scripts/speed-blitz/review-puzzles.test.ts`.
- [x] **C2.5** توليد وبذر الدفعة الكبرى في قاعدة البيانات:
  - توليد **3,000 سؤال** (`npm run speed-blitz:generate -- --per-tier 1000 --tier all --type all`) — بواقع 1,000 سؤال لكل درجة (250 لكل نوع).
  - تشغيل `npm run speed-blitz:validate` (صفر أخطاء) ← `npm run speed-blitz:import` ← مراجعة الفئات/العينات والاعتماد إلى `approved`.

**Exit:** 3,000+ سؤال معتمد في `blitz_questions`؛ `draw_blitz_questions` RPC يعيد ≤ 160 صفًا فقط لكل جولة؛ `verify:rls` يحجب الدالة الجديدة عن `anon`؛ جميع الاختبارات خضراء.

> C2 notes: يضمّ `blitz_questions` فعليًا **3,180 سؤالًا معتمدًا** (`1,060` لكل درجة × `265` لكل نوع في الدرجة الواحدة عبر `arithmetic` و`sequence` و`odd_one_out` و`pattern`، وجميع ملفات المسودات الـ`3,180` اجتازت `npm run speed-blitz:validate` بصفر أخطاء)، مع الفهرس التغطوي الجزئي `blitz_questions_approved_covering_idx` ودالة `draw_blitz_questions(p_t1, p_t2, p_t3)` المحمية بصلاحية `service_role` فقط (≤ 160 صفًا/جولة).

---

## C3 — مكتبة الألغاز المنطقية الكبيرة دون AI API (`logic_grid`)

الهدف: بناء مكتبة متنوعة وغنية من **60 إلى 100 لغز منطقي معتمد** (30–50 بمقاس 3×3 و30–50 بمقاس 4×4) مؤلّفة أوفلاين بمساعدة الذكاء الاصطناعي دون أي AI API، مع أدوات تمنع أخطاء الفهارس وتُحسّن أداء Supabase وواجهة الاختيار.

- [x] **C3.1** بناء مولّد الهياكل المنطقية الحتمي أوفلاين (`scripts/logic-grid/skeleton-generator.ts` + `scripts/logic-grid/generate-skeleton.ts` + أمر `npm run logic-grid:skeleton`):
  - يولّد `solution` عشوائيًا غير مكرر ضد المسودات الموجودة في `scripts/logic-grid/drafts/`.
  - يبني مجموعة `relations` (`is`, `isNot`, `together`, `apart`) ويقلّصها بحيث يثبت `countSolutions(..., 2) === 1` وأن كل بند يساهم فعليًا في الحل (لا بنود مكررة أو متناقضة)، ضمن نافذة البنود (3–9 لـ 3×3، و4–16 لـ 4×4).
  - يولّد ملف مسودة + وصفًا مقروءًا واضحًا لكل `relation` لتعبئة الموضوع والفئات والجمل العربية بمساعدة AI أوفلاين دون احتمال خلط الفهارس.
  - اختبارات وحدة في `scripts/logic-grid/skeleton-generator.test.ts`.
- [x] **C3.2** تقوية المدقق الآلي وأدوات الاستيراد/المراجعة:
  - تحديث `scripts/logic-grid/validation.ts` لإضافة:
    1. **تفرد العنوان (`payload.title`)** بعد `normalizeArabic` عبر جميع ملفات المكتبة (منع تكرار العناوين في القائمة).
    2. **فحص مطابقة النص العربي للعلاقة الآلية (`relation`):** التحقق من ورود نص العنصرين المقصودين في `clue.text` بعد `normalizeArabic` (أو تنبيه/رفض واضح عند غياب أحدهما) لالتقاط أخطاء عكس الأسماء أو الفهارس قبل المراجعة البشرية.
    3. التحقق من الأرقام الغربية وخلوّ النصوص من التشكيل الزائد أو الإنجليزية.
  - دعم الإدراج المجزّأ في `scripts/logic-grid/import-drafts.ts` و`scripts/logic-grid/import-puzzles.ts` وإضافة خيار مراجعة واعتماد الدفعة (`--approve-batch` مع عرض ملخّص كل لغز والبنود والحل) في `scripts/logic-grid/review-puzzles.ts` و`scripts/logic-grid/review.ts` + اختبارات.
- [x] **C3.3** تأليف واعتماد المكتبة الكبيرة (بمساعدة AI أوفلاين على دفعات — دون AI API):
  - **الدفعة 1 (+24 لغزًا):** 12 بمقاس 3×3 + 12 بمقاس 4×4 (الإجمالي مع الحالية 12 يصبح **36 لغزًا**).
  - **الدفعة 2 (+24 لغزًا):** 12 بمقاس 3×3 + 12 بمقاس 4×4 (الإجمالي **60 لغزًا معتمدًا**: 30 بمقاس 3×3 + 30 بمقاس 4×4).
  - **الدفعة 3 الاختيارية للتوسعة (+40 لغزًا):** غير مطلوبة بعد بلوغ هدف 60 لغزًا (ملاحظة: الحد الرياضي لمصفوفات حل 3×3 الفريدة هو `3!² = 36`، ويتبقى 6 مصفوفات 3×3 غير مستخدمة مقابل 13,824 لمقاس 4×4).
  - مواضيع عربية فصيحة متنوعة ومتجددة (السفر، الكتب، العلوم، الفنون، الحرف، المطبخ، الرياضة، الفلك، العمارة، الحدائق، المسابقات، إلخ) مع تمرير كل دفعة عبر `npm run logic-grid:validate` ← مراجعة الفصحى ومطابقة الجمل ← `npm run logic-grid:import` ← الاعتماد `approved`.
- [x] **C3.4** تحسين استعلام `/api/games/logic/next` لتقليل استهلاك Supabase (`supabase-postgres-best-practices`):
  - تعديل `app/api/games/logic/next/route.ts` (مع دالة SQL خفيفة أو استعلامين مستهدفين: الأول يجلب `id, size, title:payload->>title` فقط لبناء `catalog`، والثاني يجلب `payload` الكامل للغز الواحد المختار فقط بدل جلب JSONB الكامل لجميع ألغاز المكتبة في كل طلب!).
  - إذا أُنشئت دالة SQL جديدة، تُقفل بـ `SECURITY DEFINER` + `service_role` فقط وتُضاف إلى `scripts/verify-supabase-rls.mjs`.
  - تحديث اختبارات `app/api/games/logic/routes.test.ts`.
- [x] **C3.5** ترقية واجهة اختيار الألغاز في `components/logic-grid/logic-puzzle-picker.tsx` (`impeccable` + `arabic-rtl` + `accessibility`):
  - إضافة شريط بحث بالعنوان (بالتطبيع العربي عبر `normalizeArabic`).
  - إضافة تصفية «غير المحلولة فقط / الكل» للمستخدمين المسجّلين، وعداد التقدم (`حللت X من Y`).
  - تحسين عرض القائمة الطويلة (تجميع أو تصفح خفيف `عرض المزيد` / صفحات) وضمان أهداف لمس ≥ 44px وعدم حدوث overflow أفقي على 360px.

**Exit:** 60–100 لغز منطقي معتمد في `logic_puzzles`؛ مسار `/api/games/logic/next` ينقل `payload` لغز واحد فقط + عناوين خفيفة للكتالوج؛ واجهة اختيار سريعة ومريحة على الجوال RTL؛ جميع الاختبارات خضراء.

> C3 notes: تضمّ `logic_puzzles` فعليًا **60 لغزًا معتمدًا** (`30` بمقاس 3×3 بمكافأة `50 XP` + `30` بمقاس 4×4 بمكافأة `90 XP`، وجميع ملفات المسودات الـ`60` اجتازت `npm run logic-grid:validate` بصفر أخطاء)، مع مولّد الهياكل الحتمي (`scripts/logic-grid/skeleton-generator.ts`)، ودالة `get_logic_catalog` المحمية بصلاحية `service_role` فقط فوق الفهرسين `logic_puzzles_approved_catalog_idx` و`game_results_logic_user_puzzle_idx`، وترقية `LogicPuzzlePicker` بالبحث المطبّع والتصفية.

---

## C4 — التحقق الشامل وقياسات Supabase والأداء

- [x] **C4.1** بوابات الكود الكاملة:
  - `npm test` (كل اختبارات Vitest خضراء).
  - `npm run typecheck` و`npm run lint` و`npm run format:check` و`npm run build`.
- [x] **C4.2** بوابة أمان Supabase:
  - تشغيل `npm run verify:rls` ضد قاعدة البيانات الحية والتأكد من حجب جميع الجداول والدوال الجديدة (`draw_blitz_questions` وأي RPC أُضيف) عن مفتاح `anon`.
- [x] **C4.3** قياس حي لاستهلاك Supabase والأداء:
  - فحص `pg_database_size` وأحجام الجداول (`sudoku_puzzles`, `blitz_questions`, `logic_puzzles`, `game_results`) بعد بذر كل الدفعات والتأكد من البقاء بمسافة آمنة جدًا تحت 500 MB.
  - تشغيل `EXPLAIN ANALYZE` على `draw_blitz_questions` واستعلام كتالوج `logic_puzzles` واستعلام فتح مقاسات `sudoku` للتحقق من استخدام الفهارس وسرعة التنفيذ (< 20 ms).
  - التحقق من أن لعب الضيف والمسجّل في `/sudoku` لا يضيف أي صف إلى `sudoku_puzzles`.
- [x] **C4.4** اختبار حي في المتصفح + جوال RTL (360px):
  - `/sudoku`: حل عدة ألغاز متتالية (4×4 ← فتح 6×6 ← 9×9)، التحقق من «لغز جديد» لا نهائي، ورفض إعادة إرسال التوكن، ولعب الضيف دون تسجيل.
  - `/speed-blitz`: جولات متعددة للمسجّل والضيف، تأكيد تنوع الأسئلة وسرعة البداية وتحديث الكومبو ولوحة الصدارة.
  - `/logic-grid`: البحث في الكتالوج، التصفية، اختيار لغز محدد وعشوائي، الحل وحساب XP (50 / 90)، وعدم وجود overflow على 360px.

**Exit:** كل البوابات والاختبارات الحية وقياسات Supabase والأداء خضراء. ✅ (أُعيد التحقق بعد إصلاحات `C5.1` في 2026-12-01)

> C4 notes (الأرقام الفعلية المُقاسة على المشروع الحي `madarik`):
> - **أحجام البنوك المعتمدة في Supabase:** `puzzles` (`daily_connections`) = **60** معتمدًا (`60` إجمالًا)؛ `sudoku_puzzles` (تراثي، `0` قراءة/كتابة في اللعب الحي) = **63** معتمدًا (`21` × 4×4، `21` × 6×6، `21` × 9×9)؛ `blitz_questions` = **3,180** معتمدًا (`1,060` درجة 1 / `1,060` درجة 2 / `1,060` درجة 3؛ بواقع `265` سؤالًا لكل نوع في كل درجة)؛ `logic_puzzles` = **60** معتمدًا (`30` × 3×3، `30` × 4×4).
> - **استهلاك التخزين في Postgres:** `pg_database_size` الإجمالي = **`17 MB`** (`17,430,195` بايت، أي نحو `3.3%` من حد 500 MB في الخطة المجانية)؛ أحجام الجداول (`pg_total_relation_size`): `blitz_questions` = `3,488 kB` (`3,571,712` بايت)، `events` = `280 kB`، `game_results` = `240 kB`، `logic_puzzles` = `240 kB`، `sudoku_puzzles` = `176 kB`، `puzzles` = `176 kB`.
> - **قياسات `EXPLAIN (ANALYZE, BUFFERS)` الفعلية (< 20 ms):** `draw_blitz_questions(60, 40, 60)` تنفيذ دافئ = **`13.409 ms`** (والاستعلام الداخلي `UNION ALL` = **`2.219 ms`** باستخدام `Index Only Scan` على `blitz_questions_approved_covering_idx` مع `Heap Fetches: 0`)؛ `get_logic_catalog` = **`7.225 ms`** للـRPC (`0.634 ms` للاستعلام الداخلي مع `Index Scan` على `game_results_logic_user_puzzle_idx`)؛ استعلام فتح مقاسات السودوكو في `game_results` = **`0.141 ms`** (`Index Scan` على `game_results_user_day_idx`).
> - **بوابة الأمان (`verify:rls`):** رفض القراءة والكتابة لـ`anon` (`42501`) على جميع الجداول الـ**20**، وحجب/رفض الاستدعاء (`PGRST202`/`401`) لجميع الدوال الخادمية الـ**7** (بما فيها `draw_blitz_questions` و`get_logic_catalog`).

---

## C5 — المراجعة النهائية وإغلاق الخطة

- [x] **C5.1** تشغيل مراجعة شاملة للتعديلات (`code-review`) وفق معايير المشروع والمواصفات المحدّثة.
- [x] **C5.2** تحديث ملاحظات الإنجاز والأرقام الفعلية النهائية (أحجام البنوك، حجم قاعدة البيانات، نتائج القياسات) في `tasks2.md` و`README.md`.

> C5.1 notes: نُفّذت مراجعة `code-review` ثنائية المحور (`Standards` و`Spec`) عبر وكيلين متوازيين بسياقات منفصلة على نطاق `d89a46d..HEAD` (مع استبعاد ملفات المسودات JSON الـ`3,048` التي فُحصت آليًا بالمدققات، وتمرير سياق `P8` من `tasks.md` للدفعة المجمّعة في `500f417`). أُغلقت جميع المخالفات القياسية والعلل المواصفاتية المؤكدة: إضافة `leading-relaxed` لنصوص العربية في `components/auth/account-menu.tsx`، وإزالة `dir="ltr"` غير المبرّرة في `components/profile/profile-screen.tsx` و`dir="rtl"` الزائدة وعلامة `...` في `components/logic-grid/logic-puzzle-picker.tsx`، وتصحيح اسم `docs/design.md` في `components/sudoku/sudoku-surface.tsx`، وتوحيد صياغة تحدي الأحد في `docs/PRD.md` (§5.9)، ومنع إعادة جلب `/api/games/sudoku/next` المهدور عقب إنهاء اللغز في `SudokuScreen` / `useSudokuNext` / `clearSudokuSessionCache` (تم التحقق حيًا على `360×800` RTL: طلب `1` عند التحميل والحل وطلب `2` عند «لغز جديد»)، وطباعة ملخّص الدفعة الكامل `result.summary` عند `--approve-batch` في `scripts/speed-blitz/review.ts`، وإضافة فحص تفرد العنوان المطبّع عبر قاعدة البيانات في `scripts/logic-grid/import-puzzles.ts` و`scripts/logic-grid/review-puzzles.ts` مع اختبارات وحدوية.
> C5.2 notes: اكتملت جميع البوابات النهائية بعد التعديلات الأخيرة: `npm test` (**102** ملفًا، **1,411** اختبارًا ناجحًا)، `npm run typecheck` و`npm run lint` و`npm run format:check` و`npm run build` (**41/41** صفحة ثابتة)، و`npm run speed-blitz:validate` (`3,180/3,180`)، و`npm run logic-grid:validate` (`60/60`)، و`verify:rls` (`20` جدولًا + `7` دوال RPC)، وفحص خصائص RTL الفيزيائية (`0` تطابقات خارج `components/ui/dropdown-menu.tsx`)، كما حُدّث `README.md` بالأرقام النهائية وحالة الإطلاق الفعلية.

**Exit:** خطة `tasks2.md` مكتملة وموثّقة بالكامل وجاهزة للنشر. ✅ (2026-12-01)
