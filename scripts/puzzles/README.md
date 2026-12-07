# مسار بنك ألغاز الربط اللغوي

يحتوي هذا المجلد على أدوات إعداد بنك ألغاز الربط اللغوي دون اتصال ودون أي اعتماد على واجهات الذكاء الاصطناعي، وفق `docs/PRD.md` §6.

## بنك المجموعات المحلّي (`bank.ts`)

يضم `scripts/puzzles/bank.ts` بنكًا محررًا ومراجعًا من مجموعات الكلمات العربية الفصحى (`WORD_CONNECTIONS_GROUP_BANK`) موزعةً على المستويات الأربعة (`1`–`4`) ومصنّفةً بمجالات دلالية (`domain`) متباينة. عند التوليد من البنك:

- يُركّب كل لغز من 4 مجموعات بمستويات 1 إلى 4 من مجالات دلالية مختلفة لمنع تداخل الفئات داخل اللغز الواحد.
- تُستبعد تلقائيًا أي مجموعة تتقاطع كلماتها المطبّعة مع المسودات الموجودة في مجلد الإخراج.
- لا يُستدعى أي نموذج ذكاء اصطناعي ولا يلزم أي مفتاح واجهة خارجية (`API key`).

## التوليد من البنك والتأليف اليدوي

```bash
npm run puzzles:generate -- --count 10 --seed bank-batch-1
npm run puzzles:generate -- --count 5 --output <directory>
npm run puzzles:new
```

- `puzzles:generate`: يركّب ألغازًا فريدة من `WORD_CONNECTIONS_GROUP_BANK` ويكتب ملف `<uuid>.json` لكل لغز في `scripts/puzzles/drafts/` (أو `--output`). يقبل `--count` (الافتراضي `10`) و`--seed` للتوليد الحتمي. لا يكتب أي ملف إذا لم تتوافر مجموعات كافية غير متصادمة.
- `puzzles:new`: ينشئ قالب مسودة فارغًا (`<uuid>.json`) بعناوين وكلمات فارغة تفشل التحقق عمدًا حتى يُحرر يدويًا بالعربية الفصحى.

## التحقق

```bash
npm run puzzles:validate
npm run puzzles:validate -- --path scripts/puzzles/drafts
```

يتحقق الأمر افتراضيًا من `scripts/puzzles/drafts/`، ويقبل ملف JSON واحدًا أو مجلدًا عبر `--path`. يطبق مخطط Zod الكامل، ثم يفحص:

- العدد الدقيق للمجموعات (4) والكلمات (4 لكل مجموعة)، وعدم تكرار الكلمات داخل اللغز.
- تطابق الكلمات بعد تطبيع العربية، سواء داخل اللغز أو بين ملفات المجلد.
- ترتيب مستويات الصعوبة 1 إلى 4، وتكرار UUID بين الملفات.
- صلاحية JSON وإمكانية قراءة كل ملف؛ يعيد رمز خروج غير صفري عند وجود أي مشكلة.

## الاستيراد إلى البنك

```bash
npm run puzzles:import
npm run puzzles:import -- --usage bank --skip-approved
npm run puzzles:import -- --usage daily --skip-approved --path <directory>
```

يتحقق الأمر من جميع المسودات بالفحوص نفسها أولًا، ثم يتصل بـSupabase عبر `SUPABASE_URL` و`SUPABASE_SERVICE_ROLE_KEY` من `.env.local` (ويرفض مفاتيح `anon` أو publishable).

- `--usage` يحدّد وجهة الألغاز المستوردة: `bank` (الافتراضي، لبنك `/word-connections`) أو `daily` (للجدولة اليومية).
- تُدرج المسودات في دفعات مجزّأة (`25` صفًا لكل طلب) بحالة `draft` و`publish_date = NULL` دائمًا.
- يرفض الأمر الكتابة فوق أي لغز معتمد ما لم يُمرَّر `--skip-approved` لتخطّي الصفوف المعتمدة مسبقًا.

## المراجعة والاعتماد

```bash
npm run puzzles:review
npm run puzzles:review -- --summary
npm run puzzles:review -- --list --usage bank
npm run puzzles:review -- --approve <uuid> --confirm-msa --confirm-grouping --confirm-labels --confirm-difficulty --confirm-safety
```

يعرض الأمر كل ألغاز `word_connections` التي حالتها `draft` وموعدها `NULL` (مع بيان `[bank]` أو `[daily]`)، ويدعم `--summary` لملخص الدفعة، و`--usage` للتصفية. الاعتماد يتم لغزًا واحدًا في كل مرة بتأكيد البنود الخمسة بأعلام منفصلة، وينقل الحالة من `draft` إلى `approved` فقط.

## الجدولة والنشر اليومي

```bash
npm run puzzles:publish
npm run puzzles:check-buffer
```

يجدول `puzzles:publish` ألغاز `word_connections` ذات `usage = 'daily'` وحالة `approved` وموعد `NULL` فقط بالتتابع من `MADARIK_LAUNCH_DATE`. ألغاز البنك (`usage = 'bank'`) لا تُجدول بموعد نشر وتبقى متاحةً دائمًا عبر `/api/games/word-connections/next`.

ويفحص `puzzles:check-buffer` تغطية اليوم الحالي والأيام المستقبلية المتصلة بتوقيت الرياض (`Asia/Riyadh`) للتأكّد من وجود مخزون يومي معتمد يكفي 14 يومًا على الأقل وفق PRD §6.
