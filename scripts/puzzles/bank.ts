import type { Difficulty, PuzzleGroup } from "../../lib/game/schemas";

export interface BankGroupEntry extends PuzzleGroup {
  /** Broad semantic domain used to prevent overlapping categories within a single puzzle. */
  readonly domain: string;
}

/**
 * Curated Modern Standard Arabic (MSA) group bank for Word Connections.
 * Organized into four difficulty tiers across distinct semantic domains so
 * offline generation can assemble unique, unambiguous puzzles with zero AI calls.
 */
export const WORD_CONNECTIONS_GROUP_BANK: readonly BankGroupEntry[] = [
  // =========================================================================
  // Difficulty 1 (30 groups) — direct, clear categories
  // =========================================================================
  {
    domain: "seasons_weather",
    difficulty: 1,
    label: "أوقات اليوم",
    words: ["ضحى", "عصر", "مغرب", "سحر"],
  },
  {
    domain: "garments_textiles",
    difficulty: 1,
    label: "أقمشة طبيعية",
    words: ["حرير", "قطن", "كتان", "صوف"],
  },
  {
    domain: "kitchen_food",
    difficulty: 1,
    label: "أصناف الألبان",
    words: ["زبدة", "قشطة", "رائب", "مخيض"],
  },
  {
    domain: "nature_plants",
    difficulty: 1,
    label: "أجزاء الشجرة",
    words: ["ساق", "لحاء", "برعم", "غصن"],
  },
  {
    domain: "geography_earth",
    difficulty: 1,
    label: "مسطحات مائية",
    words: ["بحيرة", "خليج", "مضيق", "جدول"],
  },
  {
    domain: "home_furniture",
    difficulty: 1,
    label: "مرافق المنزل",
    words: ["مطبخ", "شرفة", "قبو", "رواق"],
  },
  {
    domain: "animals_fauna",
    difficulty: 1,
    label: "طيور جارحة",
    words: ["نسر", "باز", "عقاب", "شاهين"],
  },
  {
    domain: "colors_visual",
    difficulty: 1,
    label: "تدرجات الأزرق",
    words: ["سماوي", "كحلي", "نيلي", "فيروزي"],
  },
  {
    domain: "gems_minerals",
    difficulty: 1,
    label: "أحجار كريمة",
    words: ["مرجان", "عقيق", "زبرجد", "جمشت"],
  },
  {
    domain: "transport_travel",
    difficulty: 1,
    label: "مركبات بحرية",
    words: ["قارب", "يخت", "زورق", "غواصة"],
  },
  {
    domain: "spices_aroma",
    difficulty: 1,
    label: "بهارات وتوابل",
    words: ["هيل", "زعفران", "كركم", "يانسون"],
  },
  {
    domain: "stationery_desk",
    difficulty: 1,
    label: "أدوات مكتبية",
    words: ["ممحاة", "دباسة", "مبراة", "حافظة"],
  },
  {
    domain: "body_anatomy",
    difficulty: 1,
    label: "ملامح الوجه",
    words: ["جبين", "حاجب", "وجنة", "ذقن"],
  },
  {
    domain: "crafts_tools",
    difficulty: 1,
    label: "أدوات النجارة",
    words: ["منشار", "مفك", "كماشة", "مثقاب"],
  },
  {
    domain: "fruits_orchard",
    difficulty: 1,
    label: "ثمار حمضية",
    words: ["ليمون", "يوسفي", "جريب فروت", "نارنج"],
  },
  {
    domain: "marine_life",
    difficulty: 1,
    label: "كائنات بحرية",
    words: ["أخطبوط", "سلطعون", "محار", "سردين"],
  },
  {
    domain: "insects_nature",
    difficulty: 1,
    label: "حشرات طائرة",
    words: ["نحلة", "فراشة", "يعسوب", "جرادة"],
  },
  {
    domain: "music_sound",
    difficulty: 1,
    label: "آلات نفخية",
    words: ["ناي", "مزمار", "بوق", "كلارينيت"],
  },
  {
    domain: "sports_games",
    difficulty: 1,
    label: "رياضات مائية",
    words: ["تجديف", "غطس", "إبحار", "تزلج مائي"],
  },
  {
    domain: "family_kinship",
    difficulty: 1,
    label: "أقارب من جهة الأب",
    words: ["عم", "عمة", "جد", "ابن عم"],
  },
  {
    domain: "time_calendar",
    difficulty: 1,
    label: "وحدات زمنية طويلة",
    words: ["حقبة", "ألفية", "موسم", "برهة"],
  },
  {
    domain: "buildings_civic",
    difficulty: 1,
    label: "مرافق تعليمية",
    words: ["روضة", "أكاديمية", "معهد بحثي", "مختبر"],
  },
  {
    domain: "astronomy_space",
    difficulty: 1,
    label: "كواكب المجموعة الشمسية",
    words: ["عطارد", "الزهرة", "المريخ", "زحل"],
  },
  {
    domain: "writing_books",
    difficulty: 1,
    label: "أجزاء الكتاب",
    words: ["غلاف", "فهرس", "حاشية", "مقدمة"],
  },
  {
    domain: "drinks_beverages",
    difficulty: 1,
    label: "مشروبات عشبية ساخنة",
    words: ["بابونج", "نعناع", "زنجبيل", "كركديه"],
  },
  {
    domain: "shapes_geometry",
    difficulty: 1,
    label: "مجسمات هندسية",
    words: ["مكعب", "هرم", "أسطوانة", "مخروط"],
  },
  {
    domain: "dessert_sweets",
    difficulty: 1,
    label: "حلويات عربية تقليدية",
    words: ["كنافة", "بقلاوة", "قطايف", "بسبوسة"],
  },
  {
    domain: "desert_terrain",
    difficulty: 1,
    label: "معالم صحراوية",
    words: ["كثيب", "واحة", "سبخة", "سراب"],
  },
  {
    domain: "clothing_accessories",
    difficulty: 1,
    label: "مكملات اللبس",
    words: ["حزام", "قبعة", "قفاز", "ربطة عنق"],
  },
  {
    domain: "professions_trades",
    difficulty: 1,
    label: "حرف تقليدية",
    words: ["خزاف", "حداد", "صائغ", "حائك"],
  },

  // =========================================================================
  // Difficulty 2 (30 groups) — specific sub-types or functional groupings
  // =========================================================================
  {
    domain: "arabic_grammar",
    difficulty: 2,
    label: "أخوات كان",
    words: ["أصبح", "أمسى", "ظل", "بات"],
  },
  {
    domain: "arabic_morphology",
    difficulty: 2,
    label: "ضمائر الغائب",
    words: ["هو", "هي", "هما", "هن"],
  },
  {
    domain: "optics_physics",
    difficulty: 2,
    label: "ظواهر ضوئية",
    words: ["انكسار", "انعكاس", "تشتت", "حيود"],
  },
  {
    domain: "chemistry_matter",
    difficulty: 2,
    label: "حالات المادة وتغيراتها",
    words: ["تكثف", "تجمد", "تصلب", "موائع"],
  },
  {
    domain: "finance_banking",
    difficulty: 2,
    label: "مصطلحات مصرفية",
    words: ["حوالة", "إيداع", "سحب", "كشف حساب"],
  },
  {
    domain: "law_contracts",
    difficulty: 2,
    label: "أطراف المعاملة التعاقدية",
    words: ["مؤجر", "مستأجر", "كفيل", "موكل"],
  },
  {
    domain: "medicine_organs",
    difficulty: 2,
    label: "أعضاء الجهاز الهضمي",
    words: ["مريء", "معدة", "بنكرياس", "قولون"],
  },
  {
    domain: "aviation_travel",
    difficulty: 2,
    label: "مرافق المطار",
    words: ["مدرج", "برج مراقبة", "حزام أمتعة", "ساحة وقوف"],
  },
  {
    domain: "printing_publishing",
    difficulty: 2,
    label: "عمليات النشر والتحرير",
    words: ["تنضيد", "مراجعة لغوية", "إخراج فني", "تجليد"],
  },
  {
    domain: "maritime_navigation",
    difficulty: 2,
    label: "عناصر السفينة الشراعية",
    words: ["صاري", "دفة", "مرساة", "شراع"],
  },
  {
    domain: "theater_cinema",
    difficulty: 2,
    label: "عناصر العمل المسرحي",
    words: ["خشبة", "ستار", "إضاءة", "حوار"],
  },
  {
    domain: "agriculture_irrigation",
    difficulty: 2,
    label: "أساليب الري الزراعي",
    words: ["تنقيط", "رش", "غمر", "أفلاج"],
  },
  {
    domain: "architecture_islamic",
    difficulty: 2,
    label: "عناصر العمارة العربية",
    words: ["مشربية", "مئذنة", "صحن الدار", "إيوان"],
  },
  {
    domain: "calligraphy_scripts",
    difficulty: 2,
    label: "أنواع الخط العربي",
    words: ["نسخ", "رقعة", "ثلث", "كوفي"],
  },
  {
    domain: "computing_hardware",
    difficulty: 2,
    label: "منافذ ووحدات حاسوبية",
    words: ["معالج رسومي", "ذاكرة عشوائية", "مزود طاقة", "مشتت حراري"],
  },
  {
    domain: "photography_camera",
    difficulty: 2,
    label: "أوضاع وإعدادات التصوير",
    words: ["غالق", "فتحة عدسة", "تعريض ضوئي", "حساسية"],
  },
  {
    domain: "sports_athletics",
    difficulty: 2,
    label: "منافسات ألعاب القوى",
    words: ["رمي الرمح", "الوثب الطويل", "دفع الجلة", "القفز بالزانة"],
  },
  {
    domain: "cartography_maps",
    difficulty: 2,
    label: "عناصر الخريطة الجغرافية",
    words: ["مفتاح الخريطة", "مقياس رسم", "إحداثيات", "خطوط كنتور"],
  },
  {
    domain: "cooking_methods",
    difficulty: 2,
    label: "طرق الطهي",
    words: ["شواء", "سلق", "تبخير", "تحمير"],
  },
  {
    domain: "botany_trees",
    difficulty: 2,
    label: "أشجار معمرة",
    words: ["سنديان", "سدر", "أرز لبنان", "عرعر"],
  },
  {
    domain: "poetry_rhyme",
    difficulty: 2,
    label: "عناصر القصيدة العمودية",
    words: ["مطلع", "شطر", "قافية", "روي"],
  },
  {
    domain: "geology_rocks",
    difficulty: 2,
    label: "معادن صناعية",
    words: ["تيتانيوم", "ألومنيوم", "قصدير", "نيكل"],
  },
  {
    domain: "sound_acoustics",
    difficulty: 2,
    label: "أصوات الطبيعة",
    words: ["هديل", "زقزقة", "صرير", "وشوشة"],
  },
  {
    domain: "weather_storms",
    difficulty: 2,
    label: "أنواع الرياح",
    words: ["نسيم", "صبا", "سموم", "إعصار"],
  },
  {
    domain: "chess_board",
    difficulty: 2,
    label: "قطع الشطرنج",
    words: ["وزير", "رخ", "فيل الشطرنج", "بيدق"],
  },
  {
    domain: "jewelry_crafts",
    difficulty: 2,
    label: "حلي ومصوغات",
    words: ["خاتم", "سوار", "قلادة", "قرط"],
  },
  {
    domain: "horsemanship_desert",
    difficulty: 2,
    label: "مستلزمات الفروسية",
    words: ["سرج", "لجام", "ركاب", "مهمار"],
  },
  {
    domain: "measurements_units",
    difficulty: 2,
    label: "مقاييس قديمة للوزن والحجم",
    words: ["صاع", "مد", "رطل", "قنطار"],
  },
  {
    domain: "water_sources",
    difficulty: 2,
    label: "مصادر المياه العذبة",
    words: ["نبع", "بئر", "غدير", "ينبوع"],
  },
  {
    domain: "timepieces_clocks",
    difficulty: 2,
    label: "وسائل قياس الزمن قديما",
    words: ["مزولة", "ساعة رملية", "ساعة مائية", "إسطرلاب"],
  },

  // =========================================================================
  // Difficulty 3 (30 groups) — nuanced, conceptual, or disciplinary links
  // =========================================================================
  {
    domain: "arabic_rhetoric",
    difficulty: 3,
    label: "محسنات بديعية لفظية",
    words: ["جناس", "سجع", "تورية", "طباق"],
  },
  {
    domain: "logic_reasoning",
    difficulty: 3,
    label: "أركان القياس المنطقي",
    words: ["مقدمة كبرى", "مقدمة صغرى", "حد أوسط", "نتيجة منطقية"],
  },
  {
    domain: "economics_trade",
    difficulty: 3,
    label: "مؤشرات الاقتصاد الكلي",
    words: ["تضخم", "نمو اقتصادي", "ركود", "ميزان تجاري"],
  },
  {
    domain: "arabic_linguistics",
    difficulty: 3,
    label: "علامات الترقيم العربية",
    words: ["فاصلة", "نقطتان", "شرطة", "علامة تعجب"],
  },
  {
    domain: "earth_layers",
    difficulty: 3,
    label: "طبقات باطن الأرض",
    words: ["قشرة أرضية", "وشاح", "لب خارجي", "لب داخلي"],
  },
  {
    domain: "astronomy_phenomena",
    difficulty: 3,
    label: "أطوار القمر ومنازله",
    words: ["هلال", "تربيع أول", "بدر", "محاق"],
  },
  {
    domain: "journalism_media",
    difficulty: 3,
    label: "أقسام الصحيفة",
    words: ["افتتاحية", "تحقيق صحفي", "عمود رأي", "كاريكاتير"],
  },
  {
    domain: "classical_music_arabic",
    difficulty: 3,
    label: "مقامات موسيقية شرقية",
    words: ["راست", "حجاز", "بياتي", "نهاوند"],
  },
  {
    domain: "psychology_cognition",
    difficulty: 3,
    label: "عمليات معرفية عليا",
    words: ["انتباه", "استنباط", "استدلال", "ترميز"],
  },
  {
    domain: "biology_genetics",
    difficulty: 3,
    label: "تراكيب داخل الخلية النباتية",
    words: ["بلاستيدة", "جدار خلوي", "فجوة عصارية", "غلاف نووي"],
  },
  {
    domain: "cardiology_medicine",
    difficulty: 3,
    label: "أجزاء القلب والأوعية",
    words: ["أذين", "بطين", "شريان", "وريد"],
  },
  {
    domain: "oceanography_sea",
    difficulty: 3,
    label: "ظواهر وحركات بحرية",
    words: ["دوامة", "زبد", "تيار بحري", "تسونامي"],
  },
  {
    domain: "engineering_mechanics",
    difficulty: 3,
    label: "آلات بسيطة في الميكانيكا",
    words: ["رافعة", "بكرة", "مستوى مائل", "وتد"],
  },
  {
    domain: "visual_arts_painting",
    difficulty: 3,
    label: "خامات الرسم والتلوين",
    words: ["ألوان مائية", "ألوان زيتية", "فحم رسم", "باستيل"],
  },
  {
    domain: "civil_law",
    difficulty: 3,
    label: "درجات التقاضي",
    words: ["محكمة ابتدائية", "محكمة استئناف", "محكمة عليا", "نيابة عامة"],
  },
  {
    domain: "urban_planning",
    difficulty: 3,
    label: "عناصر الطريق الحضري",
    words: ["رصيف", "دوار", "تقاطع", "معبر مشاة"],
  },
  {
    domain: "navigation_stars",
    difficulty: 3,
    label: "أبراج فلكية معروفة",
    words: ["الحمل", "الأسد", "الميزان", "الجدي"],
  },
  {
    domain: "historiography_archive",
    difficulty: 3,
    label: "مصادر البحث التاريخي",
    words: ["مخطوطة", "نقش أثري", "مسكوكة", "وثيقة رسمية"],
  },
  {
    domain: "culinary_grains",
    difficulty: 3,
    label: "بقوليات غذائية",
    words: ["عدس", "حمص", "فول", "لوبيا"],
  },
  {
    domain: "textile_weaving",
    difficulty: 3,
    label: "مصطلحات الحياكة والنسيج",
    words: ["نول", "سداة", "لحمة", "مكوك"],
  },
  {
    domain: "software_architecture",
    difficulty: 3,
    label: "مفاهيم هياكل البيانات",
    words: ["مكدس", "طابور", "شجرة ثنائية", "قائمة متصلة"],
  },
  {
    domain: "meteorology_clouds",
    difficulty: 3,
    label: "عناصر الرصد الجوي",
    words: ["ضغط جوي", "رطوبة نسبية", "نقطة ندى", "مدى رؤية"],
  },
  {
    domain: "arabic_dictionaries",
    difficulty: 3,
    label: "معاجم عربية تراثية",
    words: ["لسان العرب", "القاموس المحيط", "تاج العروس", "مقاييس اللغة"],
  },
  {
    domain: "mathematics_geometry",
    difficulty: 3,
    label: "خصائص المثلث وعناصره",
    words: ["وتر", "قائم", "منصف زاوية", "متوسط"],
  },
  {
    domain: "botany_pollination",
    difficulty: 3,
    label: "أجزاء الزهرة ومكوناتها",
    words: ["رحيق", "تويج", "سداة الزهرة", "متاع"],
  },
  {
    domain: "archaeology_sites",
    difficulty: 3,
    label: "أنواع العمارة الدفاعية القديمة",
    words: ["قلعة", "حصن", "سور مدينة", "خندق"],
  },
  {
    domain: "optics_eye",
    difficulty: 3,
    label: "أجزاء العين",
    words: ["قرنية", "قزحية", "بؤبؤ", "عصب بصري"],
  },
  {
    domain: "music_notation",
    difficulty: 3,
    label: "علامات السلم الموسيقي",
    words: ["دو", "ري", "مي", "صول"],
  },
  {
    domain: "sports_football",
    difficulty: 3,
    label: "مراكز اللعب في كرة القدم",
    words: ["حارس مرمى", "ظهير", "جناح أيسر", "مهاجم صريح"],
  },
  {
    domain: "typography_books",
    difficulty: 3,
    label: "أدوات الخطاط التقليدي",
    words: ["قلم قصب", "محبرة", "ليقة", "مقط"],
  },

  // =========================================================================
  // Difficulty 4 (30 groups) — lateral, wordplay, shared suffix/prefix/pattern, or subtle link
  // =========================================================================
  {
    domain: "wordplay_prefix_ab",
    difficulty: 4,
    label: "أسماء تبدأ بلفظ «أبو» في التراث والطبيعة",
    words: ["أبو الهول", "أبو قردان", "أبو منجل", "أبو بريص"],
  },
  {
    domain: "wordplay_colors_idioms",
    difficulty: 4,
    label: "كلمات تسبقها «بحر» أو ترتبط بالبحار المسماة بالألوان",
    words: ["الأحمر", "الأبيض", "الأسود", "الأصفر"],
  },
  {
    domain: "homographs_arabic",
    difficulty: 4,
    label: "كلمات تدل على أكثر من معنى (مشترك لفظي)",
    words: ["عين", "خال", "حجة", "فرع"],
  },
  {
    domain: "patterns_mafool",
    difficulty: 4,
    label: "كلمات على وزن «مِفعَال» تدل على آلات",
    words: ["منظار", "مجداف", "منفاخ", "معيار"],
  },
  {
    domain: "arabic_proverbs_animals",
    difficulty: 4,
    label: "حيوانات ضُربت بها الأمثال العربية الشهيرة",
    words: ["عصفور", "غراب", "نملة", "ذئب"],
  },
  {
    domain: "compound_ibn",
    difficulty: 4,
    label: "أعلام عربية تبدأ بـ«ابن»",
    words: ["ابن سينا", "ابن رشد", "ابن بطوطة", "ابن الهيثم"],
  },
  {
    domain: "dual_opposites",
    difficulty: 4,
    label: "أزواج متضادة في المعنى",
    words: ["زيادة", "نقصان", "إقدام", "إحجام"],
  },
  {
    domain: "palindromes_arabic",
    difficulty: 4,
    label: "كلمات عربية تُقرأ طردًا وعكسًا",
    words: ["توت", "خوخ", "سلس", "رادار"],
  },
  {
    domain: "things_with_keys",
    difficulty: 4,
    label: "أشياء لها «مفاتيح»",
    words: ["بيانو", "شفرة", "قفل", "لوحة مفاتيح"],
  },
  {
    domain: "things_with_necks",
    difficulty: 4,
    label: "أشياء لها «عنق»",
    words: ["بجعة", "زجاجة", "رحم", "عود"],
  },
  {
    domain: "things_with_teeth",
    difficulty: 4,
    label: "أشياء لها «أسنان»",
    words: ["مشط", "منشار آلي", "ترس", "سحاب ملابس"],
  },
  {
    domain: "things_with_hands_arms",
    difficulty: 4,
    label: "أشياء لها «عقارب» أو «أذرع»",
    words: ["ساعة يد", "بوصلة", "رافعة برجية", "روبوت صناعي"],
  },
  {
    domain: "seven_wonders_ancient",
    difficulty: 4,
    label: "عجائب الدنيا القديمة",
    words: ["الهرم الأكبر", "حدائق بابل", "منارة الإسكندرية", "هيكل أرتميس"],
  },
  {
    domain: "inventions_arab_muslim",
    difficulty: 4,
    label: "أدوات علمية طورها علماء الحضارة الإسلامية",
    words: ["القمرة المظلمة", "النافتة", "ذات الحلق", "البوصلة البحرية"],
  },
  {
    domain: "arabic_months_hijri",
    difficulty: 4,
    label: "الأشهر الحرم",
    words: ["ذو القعدة", "ذو الحجة", "المحرم", "رجب الفرد"],
  },
  {
    domain: "grammar_five_nouns",
    difficulty: 4,
    label: "الأسماء الخمسة (عدا واحد مستبدل)",
    words: ["أبوك", "أخوك", "حموك", "فوك"],
  },
  {
    domain: "things_measured_in_carats",
    difficulty: 4,
    label: "أشياء يُستخدم معها «القيراط» أو «الدرجة»",
    words: ["ذهب خالص", "زاوية حادة", "عدسة نظارة", "حرارة الجو"],
  },
  {
    domain: "silk_road_cities",
    difficulty: 4,
    label: "مدن تاريخية على طريق الحرير",
    words: ["سمرقند", "بخارى", "تورفان", "أنطاكية"],
  },
  {
    domain: "elements_named_places",
    difficulty: 4,
    label: "عناصر كيميائية سميت باسم قارات أو بلدان",
    words: ["جرمانيوم", "بولونيوم", "أمريسيوم", "فرنسيوم"],
  },
  {
    domain: "arabic_root_ktb",
    difficulty: 4,
    label: "مشتقات الجذر اللغوي «ك ت ب»",
    words: ["مكتوب", "كتيبة", "مكاتبة", "استكتاب"],
  },
  {
    domain: "arabic_root_jm3",
    difficulty: 4,
    label: "مشتقات الجذر اللغوي «ج م ع»",
    words: ["مجمع", "إجماع", "تجمع", "جمعية"],
  },
  {
    domain: "things_that_fold",
    difficulty: 4,
    label: "أشياء تُطوى ولا تُثنى دائمًا",
    words: ["مظلة مطر", "أوريغامي", "خيمة سفر", "ستارة قماش"],
  },
  {
    domain: "silent_letters_or_sun",
    difficulty: 4,
    label: "كلمات تبدأ بحروف شمسية بعد «ال»",
    words: ["الشمس", "الدار", "الزيت", "السمك"],
  },
  {
    domain: "moon_letters_words",
    difficulty: 4,
    label: "كلمات تبدأ بحروف قمرية بعد «ال»",
    words: ["القمر", "الباب", "الجمل", "العلم"],
  },
  {
    domain: "noble_gases",
    difficulty: 4,
    label: "غازات نبيلة في الجدول الدوري",
    words: ["هيليوم", "نيون", "أرجون", "زينون"],
  },
  {
    domain: "cardinal_directions_winds",
    difficulty: 4,
    label: "تسميات عربية قديمة للجهات أو المهاب",
    words: ["دبور", "قبول", "جنوب شرقي", "شمال غربي"],
  },
  {
    domain: "chess_openings_terms",
    difficulty: 4,
    label: "حالات خاصة في لعبة الشطرنج",
    words: ["تبييت", "كش ملك", "ترقية", "أخذ بالتجاوز"],
  },
  {
    domain: "things_with_roots",
    difficulty: 4,
    label: "مفاهيم لها «جذر»",
    words: ["نبتة", "كلمة ثلاثية", "معادلة تربيعية", "سن ضرس"],
  },
  {
    domain: "things_with_waves",
    difficulty: 4,
    label: "ظواهر توصف بـ«موجة»",
    words: ["راديو", "زلزال", "حر صيفي", "تسوق موسمي"],
  },
  {
    domain: "currency_historic_arab",
    difficulty: 4,
    label: "وحدات نقدية تراثية",
    words: ["مثقال", "درهم فضي", "حبة", "دانق"],
  },
];

export function getBankGroupsByDifficulty(
  difficulty: Difficulty,
): readonly BankGroupEntry[] {
  return WORD_CONNECTIONS_GROUP_BANK.filter((entry) => entry.difficulty === difficulty);
}
