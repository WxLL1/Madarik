import type { Metadata } from "next";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { MADARIK_DISCLAIMER } from "@/lib/disclaimer";
import { pageOpenGraph } from "@/lib/open-graph";

const DESCRIPTION =
  "منصّة مدارك: تحدٍّ ذهني ترفيهي يومي بالعربية، بلا تسجيل. بياناتك على جهازك، وتحليلات مجهولة الهوية فقط.";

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
          مدارك منصّة عربية مجانية للتحدّي الذهني اليومي القصير: لغز واحد جديد كل يوم،
          ولعبة تدريب قصيرة متى شئت. يبدأ كل شيء فورًا بلا تسجيل، وينتهي في دقيقتين إلى
          خمس دقائق.
        </p>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold leading-snug">
          لعبتان، ومحاولة واحدة كل يوم
        </h2>
        <p className="leading-relaxed">
          <strong className="font-semibold">لغز ربط الكلمات:</strong> لغز واحد مشترك
          لجميع اللاعبين في اليوم نفسه، <bdi>16</bdi> كلمة في أربع مجموعات خفية، ولكل
          لاعب محاولة واحدة فقط. تنتهي المحاولة بنجاح أو بخسارة، وتُنشر نتيجتك كرموز
          تعبيرية تشاركها دون أن يُفشى اللغز.
        </p>
        <p className="leading-relaxed">
          <strong className="font-semibold">ذاكرة المصفوفة:</strong> تدريب ترفيهي غير
          محدود على تتبّع الأنماط، يبدأ بشبكة صغيرة ويتوسّع كلما أتقنتَ المستويات.
        </p>
        <p className="leading-relaxed">
          يُنشر لغز جديد عند منتصف الليل بتوقيت الرياض، ويبقى تقدّمك محفوظًا في المتصفح حتى
          لو أغلقت الصفحة.
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold leading-snug">بياناتك على جهازك فقط</h2>
        <p className="leading-relaxed">
          سلسلتك، وأفضل مستوى في المصفوفة، ومحاولتك الجارية: كلها تُحفظ على جهازك داخل
          متصفحك، ولا تُرسل إلى أي خادم. إذا مسحت بيانات الموقع من إعدادات المتصفح، تفقد
          هذه الأرقام نهائيًا.
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold leading-snug">تحليلات مجهولة الهوية</h2>
        <p className="leading-relaxed">
          لقياس الإقبال نجمع أحداثًا بسيطة: زيارة أولى، بدء لغز، إنهاؤه، مشاركة نتيجة،
          وجولة تدريب مكتملة. كل حدث يرتبط بمعرّف عشوائي يُنشأ ويُخزَّن على جهازك فقط؛ لا
          اسم، لا بريد، لا أي بيانات شخصية، ولا ملفات تعريف ارتباط.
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
