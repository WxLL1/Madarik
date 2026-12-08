import type { Metadata } from "next";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { MADARIK_DISCLAIMER } from "@/lib/disclaimer";
import { buildPageMetadata } from "@/lib/seo";

const DESCRIPTION =
  "عن مدارك: منصّة عربية ترفيهية تقدّم لغز اليوم السداسي المتوازن، والتحدّي السريع مع لوحة الصدارة، وستّ ألعاب ذهنية متاحة دائمًا، بحفظ التقدّم عند تسجيل الدخول.";

export const metadata: Metadata = buildPageMetadata({
  title: "عن مدارك",
  description: DESCRIPTION,
  path: "/about",
});

export default function AboutPage() {
  return (
    <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-12 sm:py-16">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,32.5rem)_minmax(0,1fr)] lg:items-start lg:gap-12">
        {/* 32.5rem is the rendered width of the design token max-w-prose (65ch)
            at IBM Plex Sans Arabic — fixed in rem so the font swap cannot
            re-measure the container and shift the column (M10.3: CLS 0.108 → 0). */}
        <div className="flex max-w-[32.5rem] flex-col gap-8">
          <div className="flex flex-col gap-3">
            <h1 className="text-3xl font-bold leading-snug sm:text-4xl">عن مدارك</h1>
            <p className="leading-relaxed text-muted-foreground">
              منصّة عربية ترفيهية للتحدّي الذهني القصير بالعربية الفصحى: لغز يومي مشترك من{" "}
              <bdi>6</bdi> مراحل، والتحدّي السريع الأسبوعي، وستّ ألعاب ذهنية متاحة متى
              شئت. يمكنك اللعب زائرًا فورًا، أو تسجيل الدخول لحفظ تقدّمك.
            </p>
          </div>

          <section className="flex flex-col gap-3">
            <h2 className="text-xl font-semibold leading-snug">
              لغز اليوم والتحدّي السريع
            </h2>
            <p className="leading-relaxed">
              <strong className="font-semibold">لغز اليوم:</strong> جولة يومية واحدة
              مشتركة لجميع اللاعبين تتكوّن من <bdi>6</bdi> مراحل متسلسلة تجمع ألعاب
              الموقع الست بصعوبة موزونة (<bdi>2</bdi> سهل، <bdi>2</bdi> متوسط،{" "}
              <bdi>2</bdi> صعب بترتيب متبادل). يتجدّد اللغز عند منتصف الليل بتوقيت
              الرياض، ويُحفظ تقدّم المسجّلين مرحلةً بمرحلة؛ وبعد الإنهاء يمكنك مشاركة نتيجتك
              دون كشف أي حل.
            </p>
            <p className="leading-relaxed">
              <strong className="font-semibold">التحدّي السريع ولوحة الصدارة:</strong>{" "}
              جولة <bdi>90</bdi> ثانية متواصلة بنظام الكومبو، وتقتصر لوحة الصدارة في
              المنصّة على أعلى <bdi>20</bdi> نتيجة أسبوعيًا في التحدّي السريع وأعلى{" "}
              <bdi>20</bdi> لاعبًا في مجموع نقاط الخبرة التراكمية.
            </p>
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="text-xl font-semibold leading-snug">
              تحديات الدماغ الدائمة الإتاحة
            </h2>
            <p className="leading-relaxed">
              تضمّ المنصّة ستّ ألعاب مستقلّة متاحة في أي وقت:{" "}
              <strong className="font-semibold">الربط اللغوي</strong> (<bdi>16</bdi>{" "}
              كلمة في أربع مجموعات من بنك الألغاز المتجدّد)، و
              <strong className="font-semibold">ذاكرة المصفوفة</strong>، و
              <strong className="font-semibold">سودوكو</strong>، و
              <strong className="font-semibold">الألغاز المنطقية</strong>، و
              <strong className="font-semibold">
                <bdi>N-Back</bdi>
              </strong>
              ، و<strong className="font-semibold">الاستدعاء العكسي</strong>.
            </p>
            <p className="leading-relaxed">
              عند تسجيل الدخول تُحتسَب جولاتك في السلسلة اليومية، ونقاط الخبرة، والرتب،
              والتحدّي اليومي المتغيّر كل يوم، والإنجازات، ولوحة الصدارة.
            </p>
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="text-xl font-semibold leading-snug">
              الحسابات، ومزامنة البيانات، والخصوصية
            </h2>
            <p className="leading-relaxed">
              يمكنك اللعب زائرًا في جميع الألعاب فورًا دون حفظ أي تقدّم؛ وإعادة تحميل
              الصفحة تعيد ضبط جلسة الزائر. أمّا عند تسجيل الدخول عبر حساب{" "}
              <bdi>Google</bdi> أو <bdi>GitHub</bdi>، فتُحفَظ نتائجك، ومراحل لغز اليوم
              المنجزة، وسلسلتك، ونقاط الخبرة، والرتبة، والإنجازات في قاعدة البيانات
              وتُزامَن بين أجهزتك.
            </p>
            <p className="leading-relaxed">
              تقتصر بيانات الحساب على ما يلزم للمصادقة والملف الشخصي: البريد الإلكتروني،
              والاسم الظاهر، والمنطقة الزمنية لعرض التوقيت المحلّي فقط. وتُدار الجلسات
              بملفّات تعريف ارتباط محمية لا تصل إليها نصوص المتصفح، مع التحقّق من الهوية
              على الخادم في كل طلب، ولا تُرسَل حلول ألغاز سودوكو أو المنطق أو إجابات
              التحدّي السريع إلى جهازك.
            </p>
            <p className="leading-relaxed">
              ولا يُخزَّن أي تقدّم أو رصيد أو بيانات حساب في تخزين المتصفح المحلّي؛ إذ يقتصر
              على معرّف التحليلات العشوائي وتفضيلات العرض غير الأساسية، مع إتاحة استيراد
              تقدّم النسخة السابقة مرّة واحدة عند أول تسجيل دخول إن وُجد على جهازك. كما
              يمكنك من ملفك الشخصي تنزيل نسخة من بياناتك بصيغة <bdi>JSON</bdi>، أو إنهاء
              الجلسات على أجهزتك الأخرى، أو حذف حسابك وجميع بياناتك نهائيًا في أي وقت.
            </p>
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="text-xl font-semibold leading-snug">
              تحليلات مجهولة الهوية
            </h2>
            <p className="leading-relaxed">
              لقياس الإقبال نجمع أحداثًا بسيطة: زيارة أولى، بدء لغز، إنهاؤه، مشاركة
              نتيجة، وجولة تدريب مكتملة. يرتبط كل حدث تحليلي بمعرّف عشوائي يُنشأ ويُخزَّن على
              جهازك فقط دون أي اسم أو بريد أو بيانات شخصية، ودون ملفّات تعريف ارتباط
              للتحليلات؛ ولا يغيّر تسجيل الدخول هذا النموذج المجهول.
            </p>
          </section>
        </div>

        <aside
          aria-label="ملخّص المنصّة وروابط البدء"
          className="flex flex-col gap-4 lg:sticky lg:top-8"
        >
          <div className="rounded-xl border bg-card p-5">
            <p className="leading-relaxed text-muted-foreground">
              {MADARIK_DISCLAIMER}
            </p>
          </div>

          <div className="flex flex-col gap-3 rounded-xl border bg-card p-5">
            <h2 className="text-xl font-semibold leading-snug">جاهز لتجربة اليوم؟</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              ابدأ بلعبة اليوم الموحّدة أو انتقل مباشرة إلى أحد تحدّيات الدماغ.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button asChild size="lg" className="h-11 min-w-36">
                <Link href="/daily">العب لغز اليوم</Link>
              </Button>
              <Button asChild variant="outline" size="lg" className="h-11 min-w-32">
                <Link href="/speed-blitz">التحدّي السريع</Link>
              </Button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
