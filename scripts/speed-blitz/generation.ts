import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import {
  BLITZ_ARITHMETIC_TIER_RULES,
  BLITZ_ODD_ONE_OUT_CATEGORY_TIERS,
  BLITZ_OPTION_COUNT,
  BLITZ_PATTERN_TIER_RULES,
  BLITZ_QUESTION_TYPES,
  BLITZ_SEQUENCE_TIER_RULES,
  blitzBankItemSchema,
  blitzQuestionContentSchema,
  recomputeAnswer,
  type BlitzBankItem,
  type BlitzQuestionContent,
  type BlitzQuestionTier,
} from "../../lib/game/speed-blitz";
import { shuffle, type RandomSource } from "../../lib/game/shuffle";

const BLITZ_TIER_CHOICES = ["all", "1", "2", "3"] as const;

export const BLITZ_MAX_PER_TIER = 2000;

export const DEFAULT_SPEED_BLITZ_DRAFT_DIRECTORY = fileURLToPath(
  new URL("./drafts", import.meta.url),
);

/**
 * Odd-one-out word pools per registered category (BLITZ_ODD_ONE_OUT_CATEGORY_TIERS).
 * Words are what players see — real MSA words; the category keys are machine
 * metadata and are never displayed. The generator draws the three shared words
 * and the odd word from two same-tier pools (12 categories × 12 words per tier).
 */
export const ODD_ONE_OUT_WORDS: Readonly<Record<string, readonly string[]>> = {
  // Tier 1 (12 orthogonal categories × 12 words)
  الحيوانات: [
    "أسد",
    "قط",
    "أرنب",
    "حصان",
    "جمل",
    "نمر",
    "غزال",
    "ذئب",
    "ثعلب",
    "فيل",
    "خروف",
    "ماعز",
  ],
  الفواكه: [
    "تفاح",
    "موز",
    "برتقال",
    "عنب",
    "مانجو",
    "رمان",
    "كمثرى",
    "خوخ",
    "مشمش",
    "تين",
    "فراولة",
    "أناناس",
  ],
  الألوان: [
    "أحمر",
    "أزرق",
    "أخضر",
    "أصفر",
    "بنفسجي",
    "بني",
    "أبيض",
    "أسود",
    "رمادي",
    "وردي",
    "سماوي",
    "كحلي",
  ],
  أجزاء_الجسم: [
    "رأس",
    "يد",
    "قدم",
    "عين",
    "أنف",
    "أذن",
    "فم",
    "سن",
    "كتف",
    "ركبة",
    "ذراع",
    "رقبة",
  ],
  الأشهر_الميلادية: [
    "يناير",
    "فبراير",
    "مارس",
    "أبريل",
    "مايو",
    "يونيو",
    "يوليو",
    "أغسطس",
    "سبتمبر",
    "أكتوبر",
    "نوفمبر",
    "ديسمبر",
  ],
  الملابس: [
    "قميص",
    "سروال",
    "معطف",
    "ثوب",
    "فستان",
    "حذاء",
    "قبعة",
    "جوارب",
    "حزام",
    "وشاح",
    "سترة",
    "عباءة",
  ],
  الأشكال_الهندسية: [
    "مربع",
    "مثلث",
    "دائرة",
    "مستطيل",
    "معين",
    "خماسي",
    "سداسي",
    "بيضاوي",
    "مكعب",
    "هرم",
    "أسطوانة",
    "مخروط",
  ],
  أفراد_الأسرة: [
    "أب",
    "أم",
    "أخ",
    "أخت",
    "جد",
    "جدة",
    "عم",
    "عمة",
    "خال",
    "خالة",
    "ابن",
    "ابنة",
  ],
  أثاث_المنزل: [
    "كرسي",
    "طاولة",
    "سرير",
    "أريكة",
    "خزانة",
    "مكتب",
    "رف",
    "سجادة",
    "ستارة",
    "مصباح",
    "مرآة",
    "وسادة",
  ],
  الطقس_والمناخ: [
    "مطر",
    "ثلج",
    "ريح",
    "ضباب",
    "غيم",
    "برق",
    "رعد",
    "صقيع",
    "ندى",
    "إعصار",
    "جفاف",
    "رطوبة",
  ],
  المشروبات: [
    "ماء",
    "حليب",
    "عصير",
    "قهوة",
    "شاي",
    "لبن",
    "كاكاو",
    "سحلب",
    "عرقسوس",
    "قمر الدين",
    "تمر هندي",
    "شراب التوت",
  ],
  المباني_والمرافق: [
    "مدرسة",
    "مستشفى",
    "مسجد",
    "مكتبة",
    "مطار",
    "محطة",
    "متحف",
    "ملعب",
    "مصنع",
    "سوق",
    "جامعة",
    "حديقة",
  ],

  // Tier 2 (12 orthogonal categories × 12 words)
  المهن: [
    "طبيب",
    "مهندس",
    "معلم",
    "مزارع",
    "حداد",
    "خباز",
    "نجار",
    "طيار",
    "صيدلي",
    "صحفي",
    "محاسب",
    "رسام",
  ],
  الرياضات: [
    "السباحة",
    "التنس",
    "كرة القدم",
    "الجري",
    "الملاكمة",
    "الكاراتيه",
    "كرة السلة",
    "الكرة الطائرة",
    "الفروسية",
    "الرماية",
    "المصارعة",
    "التجديف",
  ],
  وسائل_النقل: [
    "سيارة",
    "حافلة",
    "قطار",
    "دراجة",
    "سفينة",
    "طائرة",
    "شاحنة",
    "قارب",
    "مروحية",
    "عربة",
    "غواصة",
    "مترو",
  ],
  البلدان: [
    "السعودية",
    "مصر",
    "الأردن",
    "قطر",
    "الكويت",
    "البحرين",
    "المغرب",
    "تونس",
    "عمان",
    "العراق",
    "الجزائر",
    "اليمن",
  ],
  الخضروات: [
    "خيار",
    "جزر",
    "بطاطس",
    "بصل",
    "ثوم",
    "خس",
    "باذنجان",
    "كوسة",
    "فلفل",
    "سبانخ",
    "قرنبيط",
    "ملفوف",
  ],
  الطيور: [
    "نسر",
    "صقر",
    "حمامة",
    "عصفور",
    "بومة",
    "نعامة",
    "بطريق",
    "ببغاء",
    "غراب",
    "هدهد",
    "لقلق",
    "طاووس",
  ],
  الآلات_الموسيقية: [
    "عود",
    "بيانو",
    "كمان",
    "ناي",
    "طبل",
    "قانون",
    "قيثارة",
    "دف",
    "مزمار",
    "بوق",
    "أكورديون",
    "سنطور",
  ],
  الأجرام_السماوية: [
    "شمس",
    "قمر",
    "كوكب",
    "نجم",
    "مجرة",
    "مذنب",
    "نيزك",
    "شهاب",
    "المريخ",
    "زحل",
    "المشتري",
    "عطارد",
  ],
  التضاريس_الطبيعية: [
    "جبل",
    "وادي",
    "سهل",
    "صحراء",
    "غابة",
    "جزيرة",
    "شلال",
    "نهر",
    "بحر",
    "محيط",
    "كهف",
    "هضبة",
  ],
  الحشرات: [
    "نحلة",
    "نملة",
    "فراشة",
    "بعوضة",
    "ذبابة",
    "جرادة",
    "خنفساء",
    "يعسوب",
    "صرصور",
    "دعسوقة",
    "زنبور",
    "عثة",
  ],
  المواد_الدراسية: [
    "الرياضيات",
    "الفيزياء",
    "الكيمياء",
    "الأحياء",
    "التاريخ",
    "الجغرافيا",
    "النحو",
    "البلاغة",
    "الأدب",
    "الفلسفة",
    "الحاسوب",
    "الاقتصاد",
  ],
  الوحدات_الزمنية: [
    "ثانية",
    "دقيقة",
    "ساعة",
    "يوم",
    "أسبوع",
    "شهر",
    "سنة",
    "عقد",
    "قرن",
    "ألفية",
    "لحظة",
    "برهة",
  ],

  // Tier 3 (12 orthogonal categories × 12 words)
  أدوات_المطبخ: [
    "ملعقة",
    "سكين",
    "مقلاة",
    "قدر",
    "مصفاة",
    "صحن",
    "شوكة",
    "إبريق",
    "مغرفة",
    "مبشرة",
    "غلاية",
    "خلاط",
  ],
  أدوات_المكتب: [
    "قلم",
    "مسطرة",
    "دفتر",
    "ممحاة",
    "مقص",
    "مشبك",
    "دباسة",
    "حاسبة",
    "ملف",
    "ظرف",
    "خرامة",
    "طابعة",
  ],
  المشاعر: [
    "فرح",
    "حزن",
    "غضب",
    "قلق",
    "خوف",
    "دهشة",
    "أمل",
    "شوق",
    "حنين",
    "اطمئنان",
    "غبطة",
    "ندم",
  ],
  المعادن: [
    "حديد",
    "نحاس",
    "ذهب",
    "فضة",
    "ألومنيوم",
    "رصاص",
    "بلاتين",
    "زنك",
    "قصدير",
    "نيكل",
    "كروم",
    "تيتانيوم",
  ],
  العملات_العالمية: [
    "ريال",
    "درهم",
    "دينار",
    "دولار",
    "يورو",
    "جنيه",
    "ين",
    "فرنك",
    "روبل",
    "ليرة",
    "يوان",
    "بيزو",
  ],
  الأحجار_الكريمة: [
    "ياقوت",
    "زمرد",
    "ألماس",
    "لؤلؤ",
    "مرجان",
    "فيروز",
    "عقيق",
    "زبرجد",
    "كهرمان",
    "توباز",
    "أوبال",
    "جمشت",
  ],
  فروع_المعرفة: [
    "علم الفلك",
    "علم الوراثة",
    "علم النفس",
    "علم الاجتماع",
    "علم النبات",
    "علم الصوتيات",
    "علم المناعة",
    "علم الآثار",
    "علم اللسانيات",
    "علم البيئة",
    "علم البصريات",
    "علم الجيولوجيا",
  ],
  التوابل_والأعشاب: [
    "هيل",
    "قرنفل",
    "زعفران",
    "كركم",
    "كمون",
    "كزبرة",
    "قرفة",
    "زنجبيل",
    "يانسون",
    "بابونج",
    "شمر",
    "سمسم",
  ],
  أدوات_النجارة_والبناء: [
    "مطرقة",
    "منشار",
    "مفك",
    "كماشة",
    "مثقاب",
    "فأس",
    "إزميل",
    "مسمار",
    "برغي",
    "مجرفة",
    "سندان",
    "ملزمة",
  ],
  الفنون_الأدبية: [
    "الشعر",
    "النثر",
    "القصة",
    "الرواية",
    "المسرحية",
    "المقالة",
    "الخطابة",
    "المقامة",
    "السيرة",
    "الخاطرة",
    "القصيدة",
    "الملحمة",
  ],
  الكائنات_البحرية: [
    "حوت",
    "دولفين",
    "قرش",
    "أخطبوط",
    "قنديل",
    "سلطعون",
    "جمبري",
    "محار",
    "تونة",
    "سردين",
    "سلمون",
    "نجم البحر",
  ],
  الأجهزة_التقنية: [
    "شاشة",
    "لوحة مفاتيح",
    "فأرة",
    "ميكروفون",
    "سماعة",
    "كاميرا",
    "شاحن",
    "قرص صلب",
    "هاتف ذكي",
    "جهاز لوحي",
    "ماسح ضوئي",
    "جهاز توجيه",
  ],
};

/**
 * Ready-made MSA pattern cycles per length (280 cycles total: 135 len-2,
 * 80 len-3, 65 len-4); the tier window selects which cycle lengths appear.
 */
export const PATTERN_CYCLES: Readonly<Record<number, readonly (readonly string[])[]>> =
  {
    2: [
      ["شمس", "قمر"],
      ["ليلة", "نهار"],
      ["صيف", "شتاء"],
      ["سحاب", "مطر"],
      ["ربيع", "خريف"],
      ["شرق", "غرب"],
      ["شمال", "جنوب"],
      ["نار", "ماء"],
      ["بر", "بحر"],
      ["سماء", "أرض"],
      ["جبل", "سهل"],
      ["نور", "ظلام"],
      ["فجر", "غسق"],
      ["مد", "جزر"],
      ["ذهب", "فضة"],
      ["حديد", "نحاس"],
      ["برق", "رعد"],
      ["ثلج", "جليد"],
      ["ورد", "شوك"],
      ["نخل", "زيتون"],
      ["خبز", "ملح"],
      ["عسل", "لبن"],
      ["قلم", "دفتر"],
      ["مفتاح", "قفل"],
      ["باب", "نافذة"],
      ["كرسي", "طاولة"],
      ["تاج", "سيف"],
      ["سهم", "قوس"],
      ["سفينة", "مرساة"],
      ["قطار", "سكة"],
      ["نسر", "صقر"],
      ["أسد", "نمر"],
      ["حصان", "جمل"],
      ["نحلة", "فراشة"],
      ["تفاح", "برتقال"],
      ["عنب", "تين"],
      ["قهوة", "شاي"],
      ["حار", "بارد"],
      ["سريع", "بطيء"],
      ["كبير", "صغير"],
      ["طويل", "قصير"],
      ["قريب", "بعيد"],
      ["مرتفع", "منخفض"],
      ["ثقيل", "خفيف"],
      ["صعب", "سهل"],
      ["قديم", "حديث"],
      ["واسع", "ضيق"],
      ["واضح", "غامض"],
      ["صادق", "أمين"],
      ["علم", "عمل"],
      ["فكر", "إبداع"],
      ["أمل", "صبر"],
      ["هدوء", "سكينة"],
      ["فرح", "سرور"],
      ["عود", "ناي"],
      ["طبل", "مزمار"],
      ["مربع", "مثلث"],
      ["دائرة", "نجمة"],
      ["بداية", "نهاية"],
      ["يمين", "يسار"],
      ["أمام", "خلف"],
      ["فوق", "تحت"],
      ["داخل", "خارج"],
      ["صباح", "مساء"],
      ["أمس", "غد"],
      ["ربح", "خسارة"],
      ["سؤال", "جواب"],
      ["سبب", "نتيجة"],
      ["فكرة", "هدف"],
      ["بذرة", "شجرة"],
      ["غصن", "ورقة"],
      ["جذر", "ثمرة"],
      ["قطرة", "نهر"],
      ["نبع", "مصب"],
      ["شاطئ", "موجة"],
      ["منارة", "ميناء"],
      ["غيمة", "ندى"],
      ["هلال", "بدر"],
      ["شروق", "غروب"],
      ["سكون", "حركة"],
      ["حرف", "كلمة"],
      ["جملة", "فقرة"],
      ["سطر", "صفحة"],
      ["كتاب", "مكتبة"],
      ["حبر", "ريشة"],
      ["لوحة", "فرشاة"],
      ["نغمة", "لحن"],
      ["وتر", "قانون"],
      ["حصن", "سور"],
      ["قصر", "حديقة"],
      ["خيمة", "واحة"],
      ["كثيب", "سراب"],
      ["لؤلؤ", "مرجان"],
      ["ياقوت", "زمرد"],
      ["حرير", "قطن"],
      ["صوف", "كتان"],
      ["خشب", "حجر"],
      ["طين", "رخام"],
      ["فخار", "زجاج"],
      ["شمعة", "مصباح"],
      ["جرس", "صدى"],
      ["ساعة", "دقيقة"],
      ["يوم", "أسبوع"],
      ["شهر", "سنة"],
      ["فصل", "موسم"],
      ["نسيم", "عاصفة"],
      ["ضباب", "صقيع"],
      ["ظل", "ضياء"],
      ["شرارة", "لهب"],
      ["رماد", "جمر"],
      ["خطوة", "رحلة"],
      ["جسر", "نفق"],
      ["طريق", "معبر"],
      ["تلة", "وادي"],
      ["غابة", "مرج"],
      ["قمة", "سفح"],
      ["أفق", "فضاء"],
      ["كوكب", "مدار"],
      ["شهاب", "نيزك"],
      ["ثانية", "لحظة"],
      ["شاطئ", "جزيرة"],
      ["طالب", "معلم"],
      ["طبيب", "دواء"],
      ["مهندس", "مخطط"],
      ["خباز", "فرن"],
      ["مزارع", "حقل"],
      ["صياد", "شبكة"],
      ["رسام", "مرسم"],
      ["كاتب", "مقالة"],
      ["شاعر", "قصيدة"],
      ["مطرقة", "سندان"],
      ["إبرة", "خيط"],
      ["قميص", "معطف"],
      ["حذاء", "جورب"],
      ["حوت", "دولفين"],
    ],
    3: [
      ["فجر", "ظهر", "عشاء"],
      ["قهوة", "شاي", "عصير"],
      ["ذهب", "فضة", "نحاس"],
      ["جبل", "بحر", "صحراء"],
      ["أحمر", "أصفر", "أزرق"],
      ["أخضر", "أبيض", "أسود"],
      ["أمس", "اليوم", "غد"],
      ["بذرة", "غرسة", "شجرة"],
      ["ثلج", "ماء", "بخار"],
      ["نهر", "بحيرة", "محيط"],
      ["مربع", "مثلث", "دائرة"],
      ["خشب", "حجر", "حديد"],
      ["تفاح", "موز", "عنب"],
      ["برتقال", "رمان", "تين"],
      ["قط", "أرنب", "غزال"],
      ["أسد", "نمر", "فهد"],
      ["نسر", "صقر", "حمامة"],
      ["سيارة", "حافلة", "قطار"],
      ["قارب", "سفينة", "غواصة"],
      ["رأس", "يد", "قدم"],
      ["عين", "أنف", "أذن"],
      ["قلم", "مسطرة", "دفتر"],
      ["ملعقة", "شوكة", "سكين"],
      ["كوب", "إبريق", "صحن"],
      ["فطور", "غداء", "عشاء"],
      ["فكرة", "خطة", "تنفيذ"],
      ["حرف", "كلمة", "جملة"],
      ["سؤال", "بحث", "جواب"],
      ["ربيع", "صيف", "خريف"],
      ["صباح", "ظهيرة", "مساء"],
      ["شروق", "زوال", "غروب"],
      ["هلال", "بدر", "محاق"],
      ["نحلة", "فراشة", "يعسوب"],
      ["قمح", "شعير", "ذرة"],
      ["تمر", "عسل", "لبن"],
      ["ملح", "سكر", "كمون"],
      ["ياقوت", "زمرد", "ألماس"],
      ["لؤلؤ", "مرجان", "عقيق"],
      ["حرير", "قطن", "صوف"],
      ["فخار", "زجاج", "رخام"],
      ["مطر", "برق", "رعد"],
      ["نسيم", "ريح", "عاصفة"],
      ["وادي", "سهل", "هضبة"],
      ["واحة", "كثيب", "سراب"],
      ["شلال", "نبع", "جدول"],
      ["ساحل", "خليج", "جزيرة"],
      ["أب", "أم", "ابن"],
      ["جد", "عم", "خال"],
      ["طبيب", "مهندس", "معلم"],
      ["نجار", "حداد", "خباز"],
      ["طيار", "بحار", "رحالة"],
      ["عود", "ناي", "كمان"],
      ["طبل", "دف", "مزمار"],
      ["شمس", "أرض", "قمر"],
      ["عطارد", "الزهرة", "المريخ"],
      ["نجم", "كوكب", "مجرة"],
      ["مدرسة", "معهد", "جامعة"],
      ["كتاب", "فهرس", "مكتبة"],
      ["شارع", "جسر", "نفق"],
      ["محطة", "ميناء", "مطار"],
      ["غرفة", "ردهة", "شرفة"],
      ["كرسي", "مكتب", "خزانة"],
      ["سجادة", "ستارة", "وسادة"],
      ["قميص", "سترة", "معطف"],
      ["قبعة", "وشاح", "حزام"],
      ["خيار", "جزر", "بطاطس"],
      ["بصل", "ثوم", "سبانخ"],
      ["هيل", "قرنفل", "زعفران"],
      ["شعر", "نثر", "قصة"],
      ["رواية", "مسرحية", "مقالة"],
      ["ثانية", "دقيقة", "ساعة"],
      ["يوم", "أسبوع", "شهر"],
      ["سنة", "عقد", "قرن"],
      ["فرح", "أمل", "سكينة"],
      ["صدق", "عدل", "أمانة"],
      ["سباحة", "جري", "رماية"],
      ["تنس", "سلة", "طائرة"],
      ["حاسوب", "شاشة", "لوحة"],
      ["مطرقة", "منشار", "مفك"],
      ["أديم", "أفق", "فضاء"],
    ],
    4: [
      ["ربيع", "صيف", "خريف", "شتاء"],
      ["شمال", "جنوب", "شرق", "غرب"],
      ["نار", "ماء", "هواء", "تراب"],
      ["فجر", "ظهر", "عصر", "عشاء"],
      ["أحمر", "أزرق", "أخضر", "أصفر"],
      ["أبيض", "أسود", "رمادي", "بني"],
      ["مربع", "مثلث", "دائرة", "مستطيل"],
      ["خماسي", "سداسي", "مكعب", "هرم"],
      ["أسد", "نمر", "غزال", "حصان"],
      ["قط", "أرنب", "ثعلب", "ذئب"],
      ["تفاح", "موز", "عنب", "رمان"],
      ["برتقال", "خوخ", "مشمش", "تين"],
      ["خيار", "جزر", "بصل", "بطاطس"],
      ["ذهب", "فضة", "نحاس", "حديد"],
      ["ألومنيوم", "رصاص", "قصدير", "زنك"],
      ["ياقوت", "زمرد", "ألماس", "فيروز"],
      ["سيارة", "حافلة", "قطار", "طائرة"],
      ["دراجة", "شاحنة", "سفينة", "قارب"],
      ["طبيب", "مهندس", "معلم", "محاسب"],
      ["نجار", "حداد", "خباز", "مزارع"],
      ["رأس", "عين", "أنف", "أذن"],
      ["يد", "ذراع", "كتف", "قدم"],
      ["قلم", "دفتر", "مسطرة", "ممحاة"],
      ["ملعقة", "شوكة", "سكين", "صحن"],
      ["كرسي", "طاولة", "سرير", "خزانة"],
      ["قميص", "سروال", "معطف", "حذاء"],
      ["ثانية", "دقيقة", "ساعة", "يوم"],
      ["أسبوع", "شهر", "سنة", "قرن"],
      ["نهر", "بحر", "محيط", "شلال"],
      ["جبل", "وادي", "سهل", "هضبة"],
      ["صحراء", "غابة", "جزيرة", "واحة"],
      ["مطر", "ثلج", "برق", "رعد"],
      ["ريح", "غيم", "ضباب", "ندى"],
      ["شمس", "قمر", "كوكب", "نجم"],
      ["عطارد", "الزهرة", "الأرض", "المريخ"],
      ["نسر", "صقر", "حمامة", "عصفور"],
      ["نحلة", "نملة", "فراشة", "يعسوب"],
      ["حوت", "دولفين", "قرش", "أخطبوط"],
      ["عود", "بيانو", "كمان", "ناي"],
      ["طبل", "قانون", "دف", "مزمار"],
      ["حرف", "كلمة", "جملة", "فقرة"],
      ["فكرة", "خطة", "عمل", "نتيجة"],
      ["بذرة", "جذر", "غصن", "ثمرة"],
      ["مدرسة", "مكتبة", "متحف", "جامعة"],
      ["مسجد", "مستشفى", "مطار", "محطة"],
      ["ماء", "حليب", "قهوة", "شاي"],
      ["خبز", "جبن", "عسل", "زيتون"],
      ["هيل", "قرنفل", "كمون", "زعفران"],
      ["حرير", "قطن", "صوف", "كتان"],
      ["خشب", "حجر", "رخام", "زجاج"],
      ["يناير", "فبراير", "مارس", "أبريل"],
      ["مايو", "يونيو", "يوليو", "أغسطس"],
      ["سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"],
      ["أب", "أم", "أخ", "أخت"],
      ["جد", "جدة", "عم", "خال"],
      ["فرح", "أمل", "دهشة", "اطمئنان"],
      ["شعر", "نثر", "رواية", "مسرحية"],
      ["فيزياء", "كيمياء", "أحياء", "رياضيات"],
      ["تاريخ", "جغرافيا", "أدب", "فلسفة"],
      ["سباحة", "تنس", "فروسية", "رماية"],
      ["مطرقة", "منشار", "مفك", "كماشة"],
      ["شاشة", "فأرة", "سماعة", "كاميرا"],
      ["ريال", "درهم", "دينار", "دولار"],
      ["السعودية", "مصر", "الأردن", "قطر"],
      ["الكويت", "البحرين", "عمان", "المغرب"],
    ],
  };

export const PATTERN_DISTRACTOR_WORDS: readonly string[] = [
  "ريح",
  "ثلج",
  "رمل",
  "نار",
  "مطر",
  "سحاب",
  "نجمة",
  "شمس",
  "قمر",
  "زهرة",
  "جبل",
  "نهر",
  "ماء",
  "نور",
  "بحر",
  "غابة",
  "وادي",
  "صحراء",
  "جزيرة",
  "شلال",
  "سماء",
  "أرض",
  "شجرة",
  "ورقة",
  "ثمرة",
  "بذرة",
  "غصن",
  "موجة",
  "شاطئ",
  "ميناء",
  "منارة",
  "كوكب",
  "مجرة",
  "نيزك",
  "شهاب",
  "هلال",
  "بدر",
  "فجر",
  "غسق",
  "صباح",
  "مساء",
  "ربيع",
  "صيف",
  "خريف",
  "شتاء",
  "شرق",
  "غرب",
  "شمال",
  "جنوب",
  "ذهب",
  "فضة",
  "حديد",
  "نحاس",
  "زمرد",
  "ياقوت",
  "لؤلؤ",
  "مرجان",
  "حرير",
  "قطن",
  "صوف",
  "خشب",
  "حجر",
  "رخام",
  "زجاج",
  "قلم",
  "كتاب",
  "دفتر",
  "مصباح",
  "مفتاح",
  "جسر",
  "طريق",
  "واحة",
  "نسيم",
  "ندى",
  "ضباب",
  "برق",
  "رعد",
  "ضياء",
  "ظلام",
];

function randomInt(
  window: { readonly min: number; readonly max: number },
  random: RandomSource,
): number {
  return window.min + Math.floor(random() * (window.max - window.min + 1));
}

function pick<T>(items: readonly T[], random: RandomSource): T {
  return items[Math.floor(random() * items.length)]!;
}

function numericDistractors(
  correct: number,
  candidates: readonly number[],
  random: RandomSource,
): string[] {
  const pool = [
    ...candidates,
    correct + 1,
    correct - 1,
    correct + 2,
    correct - 2,
    correct + 10,
    correct - 10,
  ].filter(
    (value, index, all) =>
      Number.isSafeInteger(value) &&
      value >= 0 &&
      value !== correct &&
      all.indexOf(value) === index,
  );
  return shuffle(pool, random)
    .slice(0, BLITZ_OPTION_COUNT - 1)
    .map(String);
}

function assembleOptions(
  correct: string,
  distractors: readonly string[],
  random: RandomSource,
): {
  readonly options: string[];
  readonly answer: string;
} {
  return {
    options: shuffle([correct, ...distractors], random),
    answer: correct,
  };
}

function createArithmeticContent(
  tier: BlitzQuestionTier,
  random: RandomSource,
): BlitzQuestionContent {
  const rule = BLITZ_ARITHMETIC_TIER_RULES[tier]!;
  const op = pick(rule.operators, random);
  let a: number;
  let b: number;
  let correct: number;

  if (op === "+" || op === "−") {
    a = randomInt(rule.addSubRange, random);
    b = randomInt(rule.addSubRange, random);
    if (op === "−" && b > a) {
      [a, b] = [b, a];
    }
    correct = op === "+" ? a + b : a - b;
  } else if (op === "×") {
    a = randomInt(rule.multiplyRange, random);
    b = randomInt(rule.multiplyRange, random);
    correct = a * b;
  } else {
    b = randomInt(rule.divideRange, random);
    const quotient = randomInt(rule.divideRange, random);
    a = b * quotient;
    correct = quotient;
  }

  const opSpecific =
    op === "×"
      ? [(a + 1) * b, a * (b + 1), Math.max(0, a * (b - 1))]
      : op === "+"
        ? [Math.max(0, a - b), a + b + 1]
        : op === "−"
          ? [a + b, Math.max(0, a - b - 1)]
          : [a + b, Math.max(0, a - b)];

  const distractors = numericDistractors(correct, opSpecific, random);
  const { options, answer } = assembleOptions(String(correct), distractors, random);

  return {
    type: "arithmetic",
    tier,
    payload: { kind: "arithmetic", prompt: `احسب: ${a} ${op} ${b}`, options, a, b, op },
    answer,
  };
}

function createSequenceContent(
  tier: BlitzQuestionTier,
  random: RandomSource,
): BlitzQuestionContent {
  const rule = BLITZ_SEQUENCE_TIER_RULES[tier]!;
  const ruleKind = pick(rule.rules, random);

  let sequenceRule:
    | { readonly kind: "arithmetic"; readonly start: number; readonly step: number }
    | { readonly kind: "geometric"; readonly start: number; readonly ratio: number };
  let termsCount: number;

  if (ruleKind === "arithmetic") {
    termsCount = 4 + Math.floor(random() * 3);
    const start = randomInt(rule.arithmeticStartRange, random);
    const maxDescendingMagnitude = Math.floor(start / (termsCount - 1));
    const canDescend =
      rule.allowDescending && maxDescendingMagnitude >= rule.arithmeticStepRange.min;
    const useDescending = canDescend && random() < 0.45;
    const magnitude = useDescending
      ? randomInt(
          {
            min: rule.arithmeticStepRange.min,
            max: Math.min(rule.arithmeticStepRange.max, maxDescendingMagnitude),
          },
          random,
        )
      : randomInt(rule.arithmeticStepRange, random);

    sequenceRule = {
      kind: "arithmetic",
      start,
      step: useDescending ? -magnitude : magnitude,
    };
  } else {
    const start = randomInt(rule.geometricStartRange, random);
    const ratio = randomInt(rule.geometricRatioRange, random);
    // Cap geometric sequence length on steeper ratios so every term stays fast
    // to compute mentally without multi-thousand values.
    const maxTerms = ratio >= 4 ? 4 : ratio === 3 ? 5 : 6;
    termsCount = 4 + Math.floor(random() * (maxTerms - 4 + 1));
    sequenceRule = { kind: "geometric", start, ratio };
  }

  const missingIndex = Math.floor(random() * termsCount);

  const termAt = (index: number): number =>
    sequenceRule.kind === "arithmetic"
      ? sequenceRule.start + sequenceRule.step * index
      : sequenceRule.start * sequenceRule.ratio ** index;

  const correct = termAt(missingIndex);
  const stepMagnitude =
    sequenceRule.kind === "arithmetic"
      ? Math.abs(sequenceRule.step)
      : sequenceRule.ratio;
  const stepDistractors =
    sequenceRule.kind === "arithmetic"
      ? [correct + stepMagnitude, Math.max(0, correct - stepMagnitude)]
      : [correct + sequenceRule.ratio, correct * sequenceRule.ratio];
  const neighborTerms = [missingIndex + 1, missingIndex - 1]
    .filter((index) => index >= 0 && index !== missingIndex)
    .map(termAt);

  const distractors = numericDistractors(
    correct,
    [...stepDistractors, ...neighborTerms],
    random,
  );
  const { options, answer } = assembleOptions(String(correct), distractors, random);

  const terms = Array.from({ length: termsCount }, (_, index) =>
    index === missingIndex ? "؟" : String(termAt(index)),
  );

  return {
    type: "sequence",
    tier,
    payload: {
      kind: "sequence",
      prompt: `ما العدد الناقص في المتتالية؟ ${terms.join("، ")}`,
      options,
      rule: sequenceRule,
      missingIndex,
      termsCount,
    },
    answer,
  };
}

function tierCategories(tier: BlitzQuestionTier): string[] {
  return Object.entries(BLITZ_ODD_ONE_OUT_CATEGORY_TIERS)
    .filter(([, categoryTier]) => categoryTier === tier)
    .map(([category]) => category);
}

function createOddOneOutContent(
  tier: BlitzQuestionTier,
  random: RandomSource,
): BlitzQuestionContent {
  const [majorityCategory, oddCategory] = shuffle(tierCategories(tier), random);
  const majorityWords = shuffle(ODD_ONE_OUT_WORDS[majorityCategory!]!, random).slice(
    0,
    3,
  );
  const oddWord = pick(ODD_ONE_OUT_WORDS[oddCategory!]!, random);

  const paired = shuffle(
    [
      ...majorityWords.map((word) => ({ word, category: majorityCategory! })),
      { word: oddWord, category: oddCategory! },
    ],
    random,
  );

  const draft: BlitzQuestionContent = {
    type: "odd_one_out",
    tier,
    payload: {
      kind: "odd_one_out",
      prompt: "أيّ كلمة لا تنتمي إلى المجموعة؟",
      options: paired.map((entry) => entry.word),
      categories: paired.map((entry) => entry.category),
    },
    answer: "",
  };
  const answer = recomputeAnswer(draft);
  if (answer === null) {
    throw new Error("Unable to recompute the odd one out of the drawn categories.");
  }
  return { ...draft, answer };
}

function createPatternContent(
  tier: BlitzQuestionTier,
  random: RandomSource,
): BlitzQuestionContent {
  const rule = BLITZ_PATTERN_TIER_RULES[tier]!;
  const cycleLength = randomInt(
    { min: rule.cycleLengthMin, max: rule.cycleLengthMax },
    random,
  );
  const cycle = pick(PATTERN_CYCLES[cycleLength]!, random);
  const shownCount = 4 + Math.floor(random() * 4);
  const correct = cycle[shownCount % cycle.length]!;

  const distractorPool = [
    ...cycle.filter((item) => item !== correct),
    ...PATTERN_DISTRACTOR_WORDS.filter(
      (word) => !cycle.includes(word) && word !== correct,
    ),
  ];
  const distractors = shuffle(distractorPool, random).slice(0, BLITZ_OPTION_COUNT - 1);
  const { options, answer } = assembleOptions(correct, distractors, random);

  const shown = Array.from(
    { length: shownCount },
    (_, index) => cycle[index % cycle.length]!,
  );

  return {
    type: "pattern",
    tier,
    payload: {
      kind: "pattern",
      prompt: `ما العنصر التالي في النمط؟ ${shown.join("، ")}`,
      options,
      cycle: [...cycle],
      shownCount,
    },
    answer,
  };
}

export function createBlitzQuestion(
  type: (typeof BLITZ_QUESTION_TYPES)[number],
  tier: BlitzQuestionTier,
  random: RandomSource,
): BlitzQuestionContent {
  const content =
    type === "arithmetic"
      ? createArithmeticContent(tier, random)
      : type === "sequence"
        ? createSequenceContent(tier, random)
        : type === "odd_one_out"
          ? createOddOneOutContent(tier, random)
          : createPatternContent(tier, random);

  return blitzQuestionContentSchema.parse(content);
}

/**
 * Canonical prompt-level deduplication key so two questions with the same
 * stem/options set (just re-ordered distractors) never pass as distinct items.
 */
export function canonicalQuestionKey(item: BlitzQuestionContent): string {
  const { payload } = item;

  switch (payload.kind) {
    case "arithmetic":
      return `${item.tier}|arithmetic|${payload.a}|${payload.op}|${payload.b}`;
    case "sequence": {
      const param =
        payload.rule.kind === "arithmetic" ? payload.rule.step : payload.rule.ratio;
      return `${item.tier}|sequence|${payload.rule.kind}|${payload.rule.start}|${param}|${payload.termsCount}|${payload.missingIndex}`;
    }
    case "odd_one_out":
      return `${item.tier}|odd_one_out|${item.answer}|${[...payload.options].sort().join("|")}`;
    case "pattern":
      return `${item.tier}|pattern|${payload.cycle.join("|")}|${payload.shownCount}`;
  }
}

export interface BlitzGenerationPlan {
  readonly perTier: number;
  readonly tiers: readonly BlitzQuestionTier[];
  readonly types: readonly (typeof BLITZ_QUESTION_TYPES)[number][];
  /** Optional canonical keys to avoid drawing (e.g. already-banked stems). */
  readonly excludeKeys?: ReadonlySet<string>;
}

/**
 * Splits a per-tier count evenly across the selected question types, handing
 * the remainder to the earlier types so the total is always exact.
 */
export function planGeneration(
  perTier: number,
  tiers: readonly BlitzQuestionTier[],
  types: readonly (typeof BLITZ_QUESTION_TYPES)[number][],
): readonly {
  readonly tier: BlitzQuestionTier;
  readonly type: (typeof BLITZ_QUESTION_TYPES)[number];
}[] {
  const plan: {
    tier: BlitzQuestionTier;
    type: (typeof BLITZ_QUESTION_TYPES)[number];
  }[] = [];
  for (const tier of tiers) {
    const base = Math.floor(perTier / types.length);
    const remainder = perTier % types.length;
    types.forEach((type, index) => {
      for (let count = 0; count < base + (index < remainder ? 1 : 0); count += 1) {
        plan.push({ tier, type });
      }
    });
  }
  return plan;
}

async function readExistingDrafts(directory: string): Promise<BlitzBankItem[]> {
  let fileNames: string[];
  try {
    fileNames = await readdir(directory);
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "ENOENT"
    ) {
      return [];
    }
    throw error;
  }

  const jsonFileNames = fileNames
    .filter((fileName) => fileName.toLowerCase().endsWith(".json"))
    .sort();

  return Promise.all(
    jsonFileNames.map(async (fileName): Promise<BlitzBankItem> => {
      const filePath = path.join(directory, fileName);
      try {
        const input: unknown = JSON.parse(await readFile(filePath, "utf8"));
        return blitzBankItemSchema.parse(input);
      } catch (error) {
        throw new Error(`Invalid existing speed blitz draft: ${filePath}`, {
          cause: error,
        });
      }
    }),
  );
}

/** Bounded retries per question; degenerate draws are discarded, never repaired. */
const MAX_ATTEMPTS_FACTOR = 100;

/**
 * Generates the planned questions with a seeded random source, deduplicating
 * within the batch by canonical prompt key. Every item is Zod-parsed and its
 * answer is produced by the same independent recomputation the validator applies.
 */
export function generateBlitzQuestions(
  plan: BlitzGenerationPlan,
  random: RandomSource,
): BlitzBankItem[] {
  const seenKeys = new Set<string>(plan.excludeKeys);
  const items: BlitzBankItem[] = [];

  for (const { tier, type } of planGeneration(plan.perTier, plan.tiers, plan.types)) {
    let item: BlitzBankItem | null = null;
    for (let attempt = 0; attempt < MAX_ATTEMPTS_FACTOR; attempt += 1) {
      const content = createBlitzQuestion(type, tier, random);
      const key = canonicalQuestionKey(content);
      if (seenKeys.has(key)) {
        continue;
      }
      seenKeys.add(key);
      item = { id: randomUUID(), ...content };
      break;
    }
    if (item === null) {
      throw new Error(
        `Unable to draw a distinct ${type} question for tier ${tier} within the attempt budget.`,
      );
    }
    items.push(item);
  }

  return items;
}

export type GenerationCliOptions =
  | { readonly help: true }
  | {
      readonly help: false;
      readonly perTier: number;
      readonly tier: BlitzQuestionTier | "all";
      readonly type: (typeof BLITZ_QUESTION_TYPES)[number] | "all";
      readonly output?: string;
    };

export function parseGenerationCliArgs(args: readonly string[]): GenerationCliOptions {
  const { values } = parseArgs({
    args,
    options: {
      "per-tier": { type: "string" },
      tier: { type: "string" },
      type: { type: "string" },
      output: { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
    allowPositionals: false,
    strict: true,
  });

  if (values.help) {
    return { help: true };
  }

  const perTier = values["per-tier"] === undefined ? 60 : Number(values["per-tier"]);
  if (!Number.isSafeInteger(perTier) || perTier < 1 || perTier > BLITZ_MAX_PER_TIER) {
    throw new Error(
      `--per-tier must be a positive integer of at most ${BLITZ_MAX_PER_TIER}.`,
    );
  }

  const tier = values.tier ?? "all";
  if (!(BLITZ_TIER_CHOICES as readonly string[]).includes(tier)) {
    throw new Error("--tier must be all, 1, 2, or 3.");
  }

  const type = values.type ?? "all";
  if (type !== "all" && !BLITZ_QUESTION_TYPES.includes(type as never)) {
    throw new Error(`--type must be all or one of ${BLITZ_QUESTION_TYPES.join(", ")}.`);
  }

  const output = values.output?.trim();
  if (output !== undefined && output.length === 0) {
    throw new Error("--output must be a non-empty directory path when provided.");
  }

  return {
    help: false,
    perTier,
    tier: tier as BlitzQuestionTier | "all",
    type: type as (typeof BLITZ_QUESTION_TYPES)[number] | "all",
    output: output === undefined ? undefined : path.resolve(output),
  };
}

/** Writes one draft per question; existing files are never overwritten. */
export async function generateBlitzDrafts(options: {
  readonly perTier: number;
  readonly tier: BlitzQuestionTier | "all";
  readonly type: (typeof BLITZ_QUESTION_TYPES)[number] | "all";
  readonly outputDirectory?: string;
  readonly random?: RandomSource;
}): Promise<string[]> {
  const outputDirectory =
    options.outputDirectory ?? DEFAULT_SPEED_BLITZ_DRAFT_DIRECTORY;
  const existing = await readExistingDrafts(outputDirectory);

  const existingKeys = new Set(existing.map(canonicalQuestionKey));
  const tiers: readonly BlitzQuestionTier[] =
    options.tier === "all" ? [1, 2, 3] : [options.tier];
  const types = options.type === "all" ? [...BLITZ_QUESTION_TYPES] : [options.type];
  const items = generateBlitzQuestions(
    { perTier: options.perTier, tiers, types, excludeKeys: existingKeys },
    options.random ?? Math.random,
  );

  const written: string[] = [];
  await mkdir(outputDirectory, { recursive: true });
  for (const item of items) {
    const key = canonicalQuestionKey(item);
    if (existingKeys.has(key)) {
      continue;
    }
    existingKeys.add(key);
    const filePath = path.join(outputDirectory, `${item.id}.json`);
    await writeFile(filePath, `${JSON.stringify(item, null, 2)}\n`, {
      encoding: "utf8",
      flag: "wx",
    });
    written.push(filePath);
  }
  return written;
}
