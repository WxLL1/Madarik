export type RootsDifficulty = 1 | 2 | 3;

export interface RootDerivative {
  readonly word: string;
  readonly pattern: string;
  readonly gloss: string;
}

export interface RootDistractor {
  readonly word: string;
  readonly actualRoot: string;
}

export interface RootPuzzleEntry {
  readonly id: number;
  readonly difficulty: RootsDifficulty;
  readonly root: readonly [string, string, string];
  readonly meaning: string;
  readonly derivatives: readonly [
    RootDerivative,
    RootDerivative,
    RootDerivative,
    RootDerivative,
    RootDerivative,
  ];
  readonly distractors: readonly [
    RootDistractor,
    RootDistractor,
    RootDistractor,
    RootDistractor,
  ];
}

/**
 * Curated, human-reviewed Modern Standard Arabic trilateral root & derivation
 * bank (24 roots: 8 simple triliteral, 8 derived morphological patterns,
 * 8 weak/geminate/assimilated roots). Zero runtime AI calls.
 */
export const ROOTS_BANK: readonly RootPuzzleEntry[] = [
  // =========================================================================
  // Difficulty 1: Clear triliteral roots (السالم واضح الحروف)
  // =========================================================================
  {
    id: 1,
    difficulty: 1,
    root: ["ك", "ت", "ب"],
    meaning: "يدلّ على الجمع والتدوين والخطّ بالقلم.",
    derivatives: [
      { word: "كتاب", pattern: "فِعال", gloss: "مؤلَّف مجموع من صحائف" },
      { word: "مكتبة", pattern: "مَفْعَلة", gloss: "موضع حفظ الكتب" },
      { word: "كاتب", pattern: "فاعِل", gloss: "من يخطّ أو يؤلّف" },
      { word: "مكتوب", pattern: "مَفْعُول", gloss: "ما تمّ تدوينه" },
      { word: "استكتب", pattern: "اسْتَفْعَل", gloss: "طلب أن يُكتَب له" },
    ],
    distractors: [
      { word: "موكب", actualRoot: "و - ك - ب" },
      { word: "توبة", actualRoot: "ت - و - ب" },
      { word: "تكبير", actualRoot: "ك - ب - ر" },
      { word: "كبت", actualRoot: "ك - ب - ت" },
    ],
  },
  {
    id: 2,
    difficulty: 1,
    root: ["ع", "ل", "م"],
    meaning: "يدلّ على المعرفة والإدراك والتمييز.",
    derivatives: [
      { word: "عالم", pattern: "فاعِل", gloss: "واسع المعرفة" },
      { word: "معلوم", pattern: "مَفْعُول", gloss: "ظاهر ومُدرَك" },
      { word: "معلّم", pattern: "مُفَعِّل", gloss: "من يبذل المعرفة" },
      { word: "استعلام", pattern: "اسْتِفْعال", gloss: "طلب المعرفة عن أمر" },
      { word: "تعليم", pattern: "تَفْعِيل", gloss: "نقل المعرفة وترسيخها" },
    ],
    distractors: [
      { word: "معمل", actualRoot: "ع - م - ل" },
      { word: "ملعب", actualRoot: "ل - ع - ب" },
      { word: "سلام", actualRoot: "س - ل - م" },
      { word: "مظلمة", actualRoot: "ظ - ل - م" },
    ],
  },
  {
    id: 3,
    difficulty: 1,
    root: ["د", "ر", "س"],
    meaning: "يدلّ على القراءة والتكرار والتعلّم.",
    derivatives: [
      { word: "مدرسة", pattern: "مَفْعَلة", gloss: "دار التعلّم والتربية" },
      { word: "دروس", pattern: "فُعُول", gloss: "جمع درس" },
      { word: "مدرّس", pattern: "مُفَعِّل", gloss: "القائم بشرح الدرس" },
      { word: "تدارس", pattern: "تَفاعُل", gloss: "مراجعة العلم جماعةً" },
      { word: "دارس", pattern: "فاعِل", gloss: "طالب المعرفة" },
    ],
    distractors: [
      { word: "سرداب", actualRoot: "س - ر - د - ب" },
      { word: "مسرد", actualRoot: "س - ر - د" },
      { word: "سديم", actualRoot: "س - د - م" },
      { word: "رسوم", actualRoot: "ر - س - م" },
    ],
  },
  {
    id: 4,
    difficulty: 1,
    root: ["ف", "ت", "ح"],
    meaning: "يدلّ على إزالة الإغلاق والبدء والتيسير.",
    derivatives: [
      { word: "مفتاح", pattern: "مِفْعال", gloss: "آلة الفتح" },
      { word: "فاتحة", pattern: "فاعِلة", gloss: "مستهلّ الشيء وبدايته" },
      { word: "مفتوح", pattern: "مَفْعُول", gloss: "غير مُغلق" },
      { word: "افتتاح", pattern: "افْتِعال", gloss: "بداية العمل أو الحفل" },
      { word: "انفتاح", pattern: "انْفِعال", gloss: "اتّساع الأفق والإقبال" },
    ],
    distractors: [
      { word: "متحف", actualRoot: "ت - ح - ف" },
      { word: "تحفة", actualRoot: "ت - ح - ف" },
      { word: "تفاح", actualRoot: "ت - ف - ح" },
      { word: "نحت", actualRoot: "ن - ح - ت" },
    ],
  },
  {
    id: 5,
    difficulty: 1,
    root: ["ج", "م", "ع"],
    meaning: "يدلّ على الضمّ والتأليف والاجتماع.",
    derivatives: [
      { word: "جامعة", pattern: "فاعِلة", gloss: "مؤسّسة تضمّ العلوم" },
      { word: "مجتمع", pattern: "مُفْتَعَل", gloss: "أفراد يعيشون معًا" },
      { word: "مجموع", pattern: "مَفْعُول", gloss: "حاصل الجمع والضمّ" },
      { word: "اجتماع", pattern: "افْتِعال", gloss: "لقاء منظّم بين أفراد" },
      { word: "إجماع", pattern: "إفْعال", gloss: "اتّفاق الكلّ على رأي" },
    ],
    distractors: [
      { word: "مجعّد", actualRoot: "ج - ع - د" },
      { word: "منجم", actualRoot: "ن - ج - م" },
      { word: "معجم", actualRoot: "ع - ج - م" },
      { word: "جناح", actualRoot: "ج - ن - ح" },
    ],
  },
  {
    id: 6,
    difficulty: 1,
    root: ["ص", "ن", "ع"],
    meaning: "يدلّ على الإتقان والعمل والحِرفة.",
    derivatives: [
      { word: "صناعة", pattern: "فِعالة", gloss: "حِرفة تحويل المواد" },
      { word: "مصنع", pattern: "مَفْعَل", gloss: "مكان الإنتاج" },
      { word: "صانع", pattern: "فاعِل", gloss: "من يزاول الصنعة" },
      { word: "مصنوع", pattern: "مَفْعُول", gloss: "ما أُنتِج بعمل متقن" },
      { word: "تصنيع", pattern: "تَفْعِيل", gloss: "تشكيل الشيء وإعداده" },
    ],
    distractors: [
      { word: "نصف", actualRoot: "ن - ص - ف" },
      { word: "منصة", actualRoot: "ن - ص - ص" },
      { word: "نعناع", actualRoot: "ن - ع - ن - ع" },
      { word: "نصيحة", actualRoot: "ن - ص - ح" },
    ],
  },
  {
    id: 7,
    difficulty: 1,
    root: ["ح", "ف", "ظ"],
    meaning: "يدلّ على الصون والرعاية والاستظهار.",
    derivatives: [
      { word: "محفظة", pattern: "مَفْعَلة", gloss: "وعاء لصون الأغراض" },
      { word: "حافظ", pattern: "فاعِل", gloss: "صائن الشيء أو مستظهره" },
      { word: "محفوظ", pattern: "مَفْعُول", gloss: "مُصان من الضياع" },
      { word: "احتفاظ", pattern: "افْتِعال", gloss: "إبقاء الشيء في حيّز الصون" },
      { word: "تحفيظ", pattern: "تَفْعِيل", gloss: "ترسيخ النصوص في الذاكرة" },
    ],
    distractors: [
      { word: "لاحظ", actualRoot: "ل - ح - ظ" },
      { word: "لحظة", actualRoot: "ل - ح - ظ" },
      { word: "محظور", actualRoot: "ح - ظ - ر" },
      { word: "لفظ", actualRoot: "ل - ف - ظ" },
    ],
  },
  {
    id: 8,
    difficulty: 1,
    root: ["ن", "ظ", "ر"],
    meaning: "يدلّ على التأمّل والإبصار والمقابلة.",
    derivatives: [
      { word: "منظور", pattern: "مَفْعُول", gloss: "زاوية الرؤية والاعتبار" },
      { word: "منظار", pattern: "مِفْعال", gloss: "أداة تقريب البعيد" },
      { word: "انتظار", pattern: "افْتِعال", gloss: "الترقّب والصبر" },
      { word: "مناظرة", pattern: "مُفاعَلة", gloss: "محاورة لتبيين الحجّة" },
      { word: "نظير", pattern: "فَعِيل", gloss: "المثيل المقابل" },
    ],
    distractors: [
      { word: "ظفر", actualRoot: "ظ - ف - ر" },
      { word: "منظم", actualRoot: "ن - ظ - م" },
      { word: "نظام", actualRoot: "ن - ظ - م" },
      { word: "نظيف", actualRoot: "ن - ظ - ف" },
    ],
  },

  // =========================================================================
  // Difficulty 2: Richer morphological weights & infix traps
  // =========================================================================
  {
    id: 9,
    difficulty: 2,
    root: ["ش", "ر", "ك"],
    meaning: "يدلّ على المقارنة والمقاسمة والاجتماع.",
    derivatives: [
      { word: "شراكة", pattern: "فَعالة", gloss: "تعاون وتقاسم في العمل" },
      { word: "مشترك", pattern: "مُفْتَعَل", gloss: "ما يجتمع فيه طرفان فأكثر" },
      { word: "شريك", pattern: "فَعِيل", gloss: "المساهم مع غيره" },
      { word: "اشتراك", pattern: "افْتِعال", gloss: "انضمام في خدمة أو عمل" },
      { word: "مشاركة", pattern: "مُفاعَلة", gloss: "مساهمة فعّالة" },
    ],
    distractors: [
      { word: "مشرق", actualRoot: "ش - ر - ق" },
      { word: "شكران", actualRoot: "ش - ك - ر" },
      { word: "تشكر", actualRoot: "ش - ك - ر" },
      { word: "كشرة", actualRoot: "ك - ش - ر" },
    ],
  },
  {
    id: 10,
    difficulty: 2,
    root: ["ع", "ر", "ف"],
    meaning: "يدلّ على تتابع الإدراك والتمييز والفضل.",
    derivatives: [
      { word: "معرفة", pattern: "مَفْعِلة", gloss: "إدراك الحقائق والخبرة" },
      { word: "تعارف", pattern: "تَفاعُل", gloss: "تبيّن الناس بعضهم بعضًا" },
      { word: "اعتراف", pattern: "افْتِعال", gloss: "إقرار بحقّ أو حقيقة" },
      { word: "عريف", pattern: "فَعِيل", gloss: "مسؤول عن فئة أو جماعة" },
      { word: "معروف", pattern: "مَفْعُول", gloss: "مألوف أو فعل خير" },
    ],
    distractors: [
      { word: "مرفق", actualRoot: "ر - ف - ق" },
      { word: "رفيق", actualRoot: "ر - ف - ق" },
      { word: "رفعة", actualRoot: "ر - ف - ع" },
      { word: "غرفة", actualRoot: "غ - ر - ف" },
    ],
  },
  {
    id: 11,
    difficulty: 2,
    root: ["ط", "ل", "ب"],
    meaning: "يدلّ على السعي والمحاولة والابتغاء.",
    derivatives: [
      { word: "طالب", pattern: "فاعِل", gloss: "الساعي في تحصيل العلم" },
      { word: "مطلوب", pattern: "مَفْعُول", gloss: "المقصود والمراد" },
      { word: "مطالبة", pattern: "مُفاعَلة", gloss: "السؤال عن حقّ" },
      { word: "تطلّب", pattern: "تَفَعُّل", gloss: "احتياج إلى جهد أو شرط" },
      { word: "مطلب", pattern: "مَفْعَل", gloss: "غاية يسعى إليها المرء" },
    ],
    distractors: [
      { word: "طبل", actualRoot: "ط - ب - ل" },
      { word: "بطل", actualRoot: "ب - ط - ل" },
      { word: "مطبعة", actualRoot: "ط - ب - ع" },
      { word: "بطولة", actualRoot: "ب - ط - ل" },
    ],
  },
  {
    id: 12,
    difficulty: 2,
    root: ["ك", "ر", "م"],
    meaning: "يدلّ على الشرف والسخاء والرفعة.",
    derivatives: [
      { word: "كرامة", pattern: "فَعالة", gloss: "عزّة النفس والقدر" },
      { word: "مكرمة", pattern: "مَفْعَلة", gloss: "فعل شريف سخيّ" },
      { word: "إكرام", pattern: "إفْعال", gloss: "بذل الاحترام والضيافة" },
      { word: "مكرّم", pattern: "مُفَعَّل", gloss: "معزّز القدر" },
      { word: "كريم", pattern: "فَعِيل", gloss: "جواد سخيّ" },
    ],
    distractors: [
      { word: "ركام", actualRoot: "ر - ك - م" },
      { word: "مكر", actualRoot: "م - ك - ر" },
      { word: "كمين", actualRoot: "ك - م - ن" },
      { word: "مركب", actualRoot: "ر - ك - ب" },
    ],
  },
  {
    id: 13,
    difficulty: 2,
    root: ["ن", "ق", "ل"],
    meaning: "يدلّ على التحويل والحمل من موضع إلى آخر.",
    derivatives: [
      { word: "منقول", pattern: "مَفْعُول", gloss: "مرويّ أو محمول عن مصدر" },
      { word: "انتقال", pattern: "افْتِعال", gloss: "التحوّل من حال أو مكان" },
      { word: "تنقّل", pattern: "تَفَعُّل", gloss: "كثرة السير بين الجهات" },
      { word: "ناقل", pattern: "فاعِل", gloss: "وسيلة أو حامل للشيء" },
      { word: "منقلة", pattern: "مَفْعَلة", gloss: "أداة قياس الزوايا" },
    ],
    distractors: [
      { word: "قلم", actualRoot: "ق - ل - م" },
      { word: "مقلاة", actualRoot: "ق - ل - ي" },
      { word: "لقمة", actualRoot: "ل - ق - م" },
      { word: "انقلاب", actualRoot: "ق - ل - ب" },
    ],
  },
  {
    id: 14,
    difficulty: 2,
    root: ["ح", "س", "ب"],
    meaning: "يدلّ على العدّ والتقدير والكفاية.",
    derivatives: [
      { word: "حساب", pattern: "فِعال", gloss: "إحصاء الأعداد وتدقيقها" },
      { word: "محاسبة", pattern: "مُفاعَلة", gloss: "مراجعة القيود والأعمال" },
      { word: "حاسوب", pattern: "فاعُول", gloss: "جهاز معالجة البيانات" },
      { word: "محسوب", pattern: "مَفْعُول", gloss: "مقدَّر بدقّة" },
      { word: "احتساب", pattern: "افْتِعال", gloss: "اعتماد أو تقدير الأجر" },
    ],
    distractors: [
      { word: "سحابة", actualRoot: "س - ح - ب" },
      { word: "مسحوب", actualRoot: "س - ح - ب" },
      { word: "حبس", actualRoot: "ح - ب - س" },
      { word: "سباحة", actualRoot: "س - ب - ح" },
    ],
  },
  {
    id: 15,
    difficulty: 2,
    root: ["س", "ب", "ق"],
    meaning: "يدلّ على التقدّم والمبادرة والتنافس.",
    derivatives: [
      { word: "سباق", pattern: "فِعال", gloss: "منافسة في السرعة" },
      { word: "مسابقة", pattern: "مُفاعَلة", gloss: "مباراة لإظهار البراعة" },
      { word: "سابق", pattern: "فاعِل", gloss: "المتقدّم زمنًا أو موضعًا" },
      { word: "مسبوق", pattern: "مَفْعُول", gloss: "ما جرى مثله من قبل" },
      { word: "استباق", pattern: "اسْتِفْعال", gloss: "المبادرة قبل أوانها" },
    ],
    distractors: [
      { word: "مقبس", actualRoot: "ق - ب - س" },
      { word: "باسق", actualRoot: "ب - س - ق" },
      { word: "ساقية", actualRoot: "س - ق - ي" },
      { word: "قسط", actualRoot: "ق - س - ط" },
    ],
  },
  {
    id: 16,
    difficulty: 2,
    root: ["و", "ز", "ن"],
    meaning: "يدلّ على التعديل والتقدير والمعادلة.",
    derivatives: [
      { word: "ميزان", pattern: "مِفْعال", gloss: "آلة قياس الثقل والعدل" },
      { word: "موزون", pattern: "مَفْعُول", gloss: "مضبوط المقدار" },
      { word: "توازن", pattern: "تَفاعُل", gloss: "تعادل القوى واستقرارها" },
      { word: "اتّزان", pattern: "افْتِعال", gloss: "رزانة وثبات" },
      { word: "موازنة", pattern: "مُفاعَلة", gloss: "مقابلة الدخل والمصروف" },
    ],
    distractors: [
      { word: "زمن", actualRoot: "ز - م - ن" },
      { word: "مزنة", actualRoot: "م - ز - ن" },
      { word: "نزهة", actualRoot: "ن - ز - هـ" },
      { word: "زينة", actualRoot: "ز - ي - ن" },
    ],
  },

  // =========================================================================
  // Difficulty 3: Hollow, defective, assimilated & hamzated roots (إعلال وإبدال)
  // =========================================================================
  {
    id: 17,
    difficulty: 3,
    root: ["ق", "و", "ل"],
    meaning: "يدلّ على النطق والحديث والرأي المعبَّر عنه.",
    derivatives: [
      { word: "مقال", pattern: "مَفْعَل", gloss: "نصّ فكري أو صحفيّ" },
      { word: "قائل", pattern: "فاعِل", gloss: "المتحدّث بالكلام" },
      { word: "مقولة", pattern: "مَفْعَلة", gloss: "عبارة مأثورة موجزة" },
      { word: "أقوال", pattern: "أفْعال", gloss: "جمع قول" },
      { word: "استقالة", pattern: "اسْتِفْعال", gloss: "طلب الإعفاء من المنصب" },
    ],
    distractors: [
      { word: "ثقيل", actualRoot: "ث - ق - ل" },
      { word: "قلب", actualRoot: "ق - ل - ب" },
      { word: "مقلاة", actualRoot: "ق - ل - ي" },
      { word: "قليل", actualRoot: "ق - ل - ل" },
    ],
  },
  {
    id: 18,
    difficulty: 3,
    root: ["و", "ع", "د"],
    meaning: "يدلّ على العهد والتحديد والالتزام بوقت أو أمر.",
    derivatives: [
      { word: "موعد", pattern: "مَفْعِل", gloss: "زمان اللقاء المتّفق عليه" },
      { word: "ميعاد", pattern: "مِفْعال", gloss: "أجل محدّد للوفاء" },
      { word: "وعود", pattern: "فُعُول", gloss: "جمع وعد" },
      { word: "واعد", pattern: "فاعِل", gloss: "مُبشّر بنجاح مقبل" },
      { word: "مواعيد", pattern: "مَفاعِيل", gloss: "جمع ميعاد" },
    ],
    distractors: [
      { word: "عودة", actualRoot: "ع - و - د" },
      { word: "سعادة", actualRoot: "س - ع - د" },
      { word: "أعداد", actualRoot: "ع - د - د" },
      { word: "بعيد", actualRoot: "ب - ع - د" },
    ],
  },
  {
    id: 19,
    difficulty: 3,
    root: ["د", "ع", "و"],
    meaning: "يدلّ على النداء والإمالة والطلب.",
    derivatives: [
      { word: "دعاء", pattern: "فُعال", gloss: "نداء وابتهال" },
      { word: "دعوة", pattern: "فَعْلة", gloss: "إشعار بالحضور أو التبليغ" },
      { word: "مدعوّ", pattern: "مَفْعُول", gloss: "من وجّهت إليه الدعوة" },
      { word: "داعية", pattern: "فاعِلة", gloss: "مبادر إلى فكرة أو نهج" },
      { word: "استدعاء", pattern: "اسْتِفْعال", gloss: "طلب حضور رسميّ" },
    ],
    distractors: [
      { word: "وداع", actualRoot: "و - د - ع" },
      { word: "عداوة", actualRoot: "ع - د - و" },
      { word: "وادي", actualRoot: "و - د - ي" },
      { word: "مداعبة", actualRoot: "د - ع - ب" },
    ],
  },
  {
    id: 20,
    difficulty: 3,
    root: ["ب", "ن", "ي"],
    meaning: "يدلّ على التشييد والضمّ والتكوين.",
    derivatives: [
      { word: "بناء", pattern: "فِعال", gloss: "تشييد العمران أو الفكر" },
      { word: "مبنى", pattern: "مَفْعَل", gloss: "منشأة قائمة" },
      { word: "بانٍ", pattern: "فاعِل", gloss: "مشيد البنيان" },
      { word: "بنيان", pattern: "فُعْلان", gloss: "هيكل متماسك الأركان" },
      { word: "ابتناء", pattern: "افْتِعال", gloss: "إقامة وتأسيس" },
    ],
    distractors: [
      { word: "نبات", actualRoot: "ن - ب - ت" },
      { word: "أنباء", actualRoot: "ن - ب - أ" },
      { word: "بيان", actualRoot: "ب - ي - ن" },
      { word: "لبن", actualRoot: "ل - ب - ن" },
    ],
  },
  {
    id: 21,
    difficulty: 3,
    root: ["ق", "ض", "ي"],
    meaning: "يدلّ على الإحكام والفصل والإتمام.",
    derivatives: [
      { word: "قضاء", pattern: "فَعال", gloss: "الحكم والفصل بين الخصوم" },
      { word: "قاضٍ", pattern: "فاعِل", gloss: "من يتولّى الفصل بالعدل" },
      { word: "مقضيّ", pattern: "مَفْعُول", gloss: "مفروغ منه ومحسوم" },
      { word: "اقتضاء", pattern: "افْتِعال", gloss: "استلزام الأمر واقتضابه" },
      { word: "تقاضٍ", pattern: "تَفاعُل", gloss: "الاحتكام أو استيفاء الحقّ" },
    ],
    distractors: [
      { word: "فضاء", actualRoot: "ف - ض - و" },
      { word: "قبضة", actualRoot: "ق - ب - ض" },
      { word: "مقاصة", actualRoot: "ق - ص - ص" },
      { word: "مضيّ", actualRoot: "م - ض - ي" },
    ],
  },
  {
    id: 22,
    difficulty: 3,
    root: ["م", "د", "د"],
    meaning: "يدلّ على البسط والطول والزيادة المتّصلة.",
    derivatives: [
      { word: "مداد", pattern: "فِعال", gloss: "حبر الكتابة" },
      { word: "ممدود", pattern: "مَفْعُول", gloss: "مبسوط غير مقصور" },
      { word: "امتداد", pattern: "افْتِعال", gloss: "تواصل في المساحة أو الزمن" },
      { word: "إمداد", pattern: "إفْعال", gloss: "تزويد ودعم مستمرّ" },
      { word: "مديد", pattern: "فَعِيل", gloss: "طويل ممتدّ" },
    ],
    distractors: [
      { word: "ميدان", actualRoot: "م - ي - د" },
      { word: "دمية", actualRoot: "د - م - ي" },
      { word: "ندم", actualRoot: "ن - د - م" },
      { word: "صمد", actualRoot: "ص - م - د" },
    ],
  },
  {
    id: 23,
    difficulty: 3,
    root: ["و", "ص", "ل"],
    meaning: "يدلّ على الضمّ والبلوغ والاتّصال.",
    derivatives: [
      { word: "وصول", pattern: "فُعُول", gloss: "بلوغ الغاية والمكان" },
      { word: "موصل", pattern: "مَفْعِل", gloss: "موضع التقاء وربط" },
      { word: "تواصل", pattern: "تَفاعُل", gloss: "تبادل الحديث والصلة" },
      { word: "اتّصال", pattern: "افْتِعال", gloss: "ترابط مباشر بين طرفين" },
      { word: "مواصلات", pattern: "مُفاعَلات", gloss: "وسائل النقل والربط" },
    ],
    distractors: [
      { word: "فصل", actualRoot: "ف - ص - ل" },
      { word: "صفوة", actualRoot: "ص - ف - و" },
      { word: "صلاة", actualRoot: "ص - ل - و" },
      { word: "أصيل", actualRoot: "أ - ص - ل" },
    ],
  },
  {
    id: 24,
    difficulty: 3,
    root: ["س", "أ", "ل"],
    meaning: "يدلّ على الاستفهام والطلب والتحقّق.",
    derivatives: [
      { word: "سؤال", pattern: "فُعال", gloss: "استفهام لطلب الجواب" },
      { word: "مسألة", pattern: "مَفْعَلة", gloss: "قضية تُبحث وتُناقش" },
      { word: "سائل", pattern: "فاعِل", gloss: "طارح السؤال أو الطالب" },
      { word: "مسؤول", pattern: "مَفْعُول", gloss: "مؤتمن على مهمّة" },
      { word: "تساؤل", pattern: "تَفاعُل", gloss: "تفكير بصيغة الاستفهام" },
    ],
    distractors: [
      { word: "سيلان", actualRoot: "س - ي - ل" },
      { word: "مسيل", actualRoot: "س - ي - ل" },
      { word: "سلّة", actualRoot: "س - ل - ل" },
      { word: "رسالة", actualRoot: "ر - س - ل" },
    ],
  },
];
