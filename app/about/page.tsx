import type { Metadata } from "next";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { MADARIK_DISCLAIMER } from "@/lib/disclaimer";
import { pageOpenGraph } from "@/lib/open-graph";

const DESCRIPTION =
  "عن مدارك: تحدّيات ذهنية ترفيهية يومية بالعربية الفصحى؛ لعب فوري للزائرين وحفظ للتقدّم في الحسابات، مع تحليلات مجهولة الهوية.";

export const metadata: Metadata = {
  title: "عن مدارك",
  description: DESCRIPTION,
  openGraph: pageOpenGraph({
    title: "عن مدارك",
    description: DESCRIPTION,
    url: "/about",
  }),
};

export default function AboutPage() {
  return (
    <div className="mx-auto flex w-full max-w-[32.5rem] flex-1 flex-col gap-8 px-4 py-12 sm:py-16">
      {/* 32.5rem is the rendered width of the design token max-w-prose (65ch)
          at IBM Plex Sans Arabic — fixed in rem so the font swap cannot
          re-measure the container and shift the centered column (M10.3: CLS
          0.108 → 0). */}

      <div className="flex flex-col gap-3">
        <h1 className="text-3xl font-bold leading-snug sm:text-4xl">عن مدارك</h1>
        <p className="leading-relaxed text-muted-foreground">
          منصّة عربية ترفيهية تقدّم تحدّيات ذهنية قصيرة تستغرق من دقيقتين إلى خمس دقائق:
          لغز يومي مشترك، وستّ ألعاب متنوّعة متاحة متى شئت. يمكنك اللعب زائرًا فورًا، أو
          تسجيل الدخول لحفظ تقدّمك.
        </p>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold leading-snug">الألعاب والتحدّي اليومي</h2>
        <p className="leading-relaxed">
          <strong className="font-semibold">لغز ربط الكلمات:</strong> لغز واحد مشترك
          لجميع اللاعبين في اليوم نفسه، <bdi>16</bdi> كلمة في أربع مجموعات خفية. يُنشر
          لغز جديد عند منتصف الليل بتوقيت الرياض، ولكل حساب محاولة واحدة في اليوم، بينما
          يلعب الزائر داخل جلسته دون حفظ؛ وبعد الإنهاء يمكنك مشاركة نتيجتك كرموز تعبيرية
          دون أن يُفشى اللغز.
        </p>
        <p className="leading-relaxed">
          <strong className="font-semibold">ألعاب دائمة الإتاحة:</strong> ذاكرة
          المصفوفة، وسودوكو الصغير، والألغاز المنطقية، وتحدّي <bdi>N-Back</bdi>،
          والاستدعاء العكسي، والتحدّي السريع (<bdi>90</bdi> ثانية مع لوحة صدارة أسبوعية).
        </p>
        <p className="leading-relaxed">
          عند تسجيل الدخول تُحتسَب جولاتك في السلسلة اليومية، ونقاط الخبرة، والرتب،
          والتحدّي اليومي المتغيّر كل يوم، والإنجازات، ولوحات الصدارة.
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold leading-snug">
          الحسابات، ومزامنة البيانات، والخصوصية
        </h2>
        <p className="leading-relaxed">
          يمكنك اللعب زائرًا في جميع الألعاب فورًا دون حفظ أي تقدّم؛ وإعادة تحميل الصفحة
          تعيد ضبط جلسة الزائر. أمّا عند تسجيل الدخول (بالبريد الإلكتروني وكلمة المرور،
          أو عبر مزوّدي الدخول المفعّلين)، فتُحفَظ نتائجك، ومحاولتك الجارية في لغز اليوم،
          وسلسلتك، ونقاط الخبرة، والرتبة، والإنجازات في قاعدة البيانات وتُزامَن بين
          أجهزتك.
        </p>
        <p className="leading-relaxed">
          تقتصر بيانات الحساب على ما يلزم للمصادقة والملف الشخصي: البريد الإلكتروني،
          والاسم الظاهر، والمنطقة الزمنية لعرض التوقيت المحلّي فقط. وتُدار الجلسات بملفّات
          تعريف ارتباط محمية لا تصل إليها نصوص المتصفح، مع التحقّق من الهوية على الخادم
          في كل طلب، ولا تُرسَل حلول ألغاز سودوكو أو المنطق أو إجابات التحدّي السريع إلى
          جهازك.
        </p>
        <p className="leading-relaxed">
          ولا يُخزَّن أي تقدّم أو رصيد أو بيانات حساب في تخزين المتصفح المحلّي؛ إذ يقتصر على
          معرّف التحليلات العشوائي وتفضيلات العرض غير الأساسية، مع إتاحة استيراد تقدّم
          النسخة السابقة مرّة واحدة عند أول تسجيل دخول إن وُجد على جهازك.
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold leading-snug">تحليلات مجهولة الهوية</h2>
        <p className="leading-relaxed">
          لقياس الإقبال نجمع أحداثًا بسيطة: زيارة أولى، بدء لغز، إنهاؤه، مشاركة نتيجة،
          وجولة تدريب مكتملة. يرتبط كل حدث تحليلي بمعرّف عشوائي يُنشأ ويُخزَّن على جهازك فقط
          دون أي اسم أو بريد أو بيانات شخصية، ودون ملفّات تعريف ارتباط للتحليلات؛ ولا
          يغيّر تسجيل الدخول هذا النموذج المجهول.
        </p>
      </section>

      <div className="rounded-lg border bg-card px-4 py-3">
        <p className="leading-relaxed text-muted-foreground">{MADARIK_DISCLAIMER}</p>
      </div>

      <div className="flex flex-col items-start gap-2">
        <h2 className="text-xl font-semibold leading-snug">جاهز لتجربة اليوم؟</h2>
        <Button asChild size="lg" className="h-11 min-w-32">
          <Link href="/daily">العب لغز اليوم</Link>
        </Button>
      </div>
    </div>
  );
}
