/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  THE ONE FILE TO EDIT.  الملف الوحيد الذي تحتاج إلى تعديله.
 *
 *  Everything personal on the site and in both CV PDFs comes from here.
 *  Every text has an English (en) and an Arabic (ar) version.
 *  After editing run:  npm run update
 *  It rebuilds the CVs, the sharing images and the site.
 * ─────────────────────────────────────────────────────────────────────────────
 */

export type Lang = 'en' | 'ar';
export type Text = Record<Lang, string>;
export type TextList = Record<Lang, string[]>;

/* ── Profile ─────────────────────────────────────────────────────────────── */

export const profile = {
  name: { en: 'Aref Hasan', ar: 'عارف حسن' } satisfies Text,
  title: {
    en: 'Informatics Engineering Student & Software Developer',
    ar: 'طالب هندسة معلوماتية ومطور برمجيات',
  } satisfies Text,
  tagline: {
    en: 'Building intelligent systems and immersive digital experiences.',
    ar: 'أبني أنظمة ذكية وتجارب رقمية غامرة.',
  } satisfies Text,
  about: {
    en: [
      "I'm Aref Hasan, an Informatics Engineering student and software developer with a strong interest in building intelligent systems, interactive applications, and immersive 3D environments.",
      'My work spans software engineering, artificial intelligence, computer networks, digital image processing, and game development.',
      'I enjoy turning complex technical concepts into practical applications, exploring emerging technologies, and solving real-world problems through software.',
    ],
    ar: [
      'أنا عارف حسن، طالب هندسة معلوماتية ومطور برمجيات، مهتم ببناء الأنظمة الذكية والتطبيقات التفاعلية والبيئات ثلاثية الأبعاد.',
      'تشمل اهتماماتي هندسة البرمجيات والذكاء الاصطناعي والشبكات الحاسوبية ومعالجة الصور الرقمية وتطوير الألعاب.',
      'أسعى إلى تحويل المفاهيم التقنية المعقدة إلى تطبيقات عملية، واستكشاف التقنيات الحديثة، وتطوير حلول برمجية لمشكلات واقعية.',
    ],
  } satisfies TextList,
  interests: [
    { en: 'Software Engineering', ar: 'هندسة البرمجيات' },
    { en: 'Artificial Intelligence', ar: 'الذكاء الاصطناعي' },
    { en: 'Cybersecurity', ar: 'الأمن السيبراني' },
    { en: 'Game Development', ar: 'تطوير الألعاب' },
    { en: 'Computer Networks', ar: 'الشبكات الحاسوبية' },
    { en: 'Computer Vision', ar: 'الرؤية الحاسوبية' },
    { en: 'Modeling and Simulation', ar: 'النمذجة والمحاكاة' },
    { en: 'Interactive 3D Environments', ar: 'البيئات ثلاثية الأبعاد التفاعلية' },
  ] satisfies Text[],
};

/* ── Contact ─────────────────────────────────────────────────────────────────
   Leave a value as '' to hide it everywhere (site and CVs). */

export const contact = {
  email: '',
  github: 'https://github.com/arefhasan123123-lang',
  linkedin: '',
};

/* ── Education ───────────────────────────────────────────────────────────── */

export const education = {
  field: { en: 'Informatics Engineering', ar: 'الهندسة المعلوماتية' } satisfies Text,
  status: { en: 'Current student', ar: 'طالب حالياً' } satisfies Text,
  /** Fill these in to show them, e.g. { en: 'University name', ar: 'اسم الجامعة' } */
  university: { en: '', ar: '' } satisfies Text,
  /** Subjects behind the academic projects. `project` is a slug from the list below. */
  subjects: [
    { name: { en: 'Software Engineering', ar: 'هندسة البرمجيات' }, project: 'smart-parking-escape' },
    { name: { en: 'Wireless Networks', ar: 'الشبكات اللاسلكية' }, project: 'mimo-ber-simulation' },
    { name: { en: 'Digital Image Processing', ar: 'معالجة الصور الرقمية' }, project: 'depth-parallax' },
    { name: { en: 'Modeling and Simulation', ar: 'النمذجة والمحاكاة' }, project: 'virus-propagation' },
  ] satisfies { name: Text; project: string }[],
};

/* ── Projects ────────────────────────────────────────────────────────────── */

export type Status = 'development' | 'completed' | 'academic';

export interface Project {
  slug: string;
  /** Always shown left-to-right, in English, in both languages. */
  name: string;
  status: Status;
  category: Text;
  /** Who did the work. Keeps shared projects honestly credited. */
  credit: Text;
  /** One sentence for lists and search results. */
  summary: Text;
  overview: Text;
  problem: Text;
  solution: Text;
  features: TextList;
  tech: string[];
  /** Base name of the illustration in public/img, and what it shows. */
  image: string;
  imageAlt: Text;
  /** Real screenshots: { src: '/img/shots/x.webp', alt: { en, ar }, width, height } */
  gallery?: { src: string; alt: Text; width: number; height: number }[];
  /** Leave empty when there is none. The site never shows an empty link. */
  repo?: string;
  demo?: string;
}

/** The order here is the order (and numbering) on the site. The first one is featured. */
export const projects: Project[] = [
  {
    slug: 'campusworld',
    name: 'CampusWorld',
    status: 'development',
    category: { en: 'Game Development / Multiplayer', ar: 'تطوير ألعاب / متعدد اللاعبين' },
    credit: { en: 'Project in progress', ar: 'مشروع قيد العمل' },
    summary: {
      en: 'A 3D virtual campus where students explore, meet and talk to whoever is standing near them.',
      ar: 'حرم جامعي افتراضي ثلاثي الأبعاد يستكشفه الطلاب ويلتقون فيه ويتحدثون مع من يقف بالقرب منهم.',
    },
    overview: {
      en: 'CampusWorld is a 3D virtual university environment. Students can walk around the campus, run into each other and communicate online in the same shared space.',
      ar: 'CampusWorld بيئة جامعية افتراضية ثلاثية الأبعاد، تتيح للطلاب استكشاف الحرم الجامعي والتفاعل والتواصل مع بعضهم عبر الإنترنت ضمن المساحة نفسها.',
    },
    problem: {
      en: 'Voice calls and chat groups connect people, but they lose the sense of place: who is nearby, who just walked in, which conversation you are part of.',
      ar: 'المكالمات ومجموعات الدردشة تصل الناس ببعضهم، لكنها تُفقدهم الإحساس بالمكان: من القريب منك، ومن دخل للتو، وأي حديث أنت جزء منه.',
    },
    solution: {
      en: 'Build the campus as a multiplayer world in Unreal Engine 5, and tie voice to distance. You hear the people close to you, and they fade as you walk away.',
      ar: 'بناء الحرم الجامعي كعالم متعدد اللاعبين باستخدام Unreal Engine 5 وربط الصوت بالمسافة، فتسمع القريبين منك ويخفت صوتهم كلما ابتعدت.',
    },
    features: {
      en: [
        'Interactive 3D campus environment',
        'Real-time multiplayer connectivity',
        'Proximity voice chat',
        'Online connection testing',
        'Architectural visualization',
        'Interactive exploration',
      ],
      ar: [
        'بيئة جامعية تفاعلية ثلاثية الأبعاد',
        'اتصال متعدد اللاعبين في الزمن الحقيقي',
        'محادثة صوتية حسب القرب',
        'اختبار الاتصال عبر الإنترنت',
        'إظهار معماري للحرم',
        'استكشاف تفاعلي',
      ],
    },
    tech: ['Unreal Engine 5', 'Git', 'Git LFS', 'UDP Networking', 'Playit.gg'],
    image: 'campus',
    imageAlt: {
      en: 'Illustration: a night-time model of a campus. A glowing blue dot stands in the plaza with rings around it that show how far a voice carries.',
      ar: 'رسم توضيحي: مجسم ليلي لحرم جامعي تتوسط ساحته نقطة زرقاء مضيئة تحيط بها حلقات تبيّن المدى الذي يصل إليه الصوت.',
    },
  },
  {
    slug: 'smart-parking-escape',
    name: 'Smart Parking Escape',
    status: 'completed',
    category: { en: 'Software Engineering', ar: 'هندسة البرمجيات' },
    credit: { en: 'Academic project', ar: 'مشروع أكاديمي' },
    summary: {
      en: 'Finds which cars are blocking yours in, and the order to move them so you can drive out.',
      ar: 'يحدد السيارات التي تحاصر سيارتك وترتيب تحريكها كي تتمكن من الخروج.',
    },
    overview: {
      en: 'A desktop application that analyses cars trapped inside a parking lot. Choose a car, and it identifies the ones in the way and works out the sequence of moves that frees it.',
      ar: 'نظام برمجي يحلل السيارات المحاصرة داخل مواقف السيارات. اختر سيارة، فيحدد السيارات التي تعيقها ويرتب خطوات تحريكها لتسهيل خروجها.',
    },
    problem: {
      en: 'When cars park one behind another, the ones at the back cannot leave until others move. Doing that by trial and error wastes time and space.',
      ar: 'عندما تصطف السيارات خلف بعضها لا تستطيع السيارات الخلفية الخروج قبل تحريك غيرها، والتجربة العشوائية تهدر الوقت والمساحة.',
    },
    solution: {
      en: 'Each car carries its own state (free, blocked or exited), and the plan is rehearsed step by step on a cloned copy of the lot. The real one changes only after the preview is accepted.',
      ar: 'لكل سيارة حالتها الخاصة (حرة أو محاصرة أو خارجة)، وتُجرَّب الخطة خطوة بخطوة على نسخة من الموقف، ولا يتغير الموقف الفعلي إلا بعد اعتماد المعاينة.',
    },
    features: {
      en: [
        'Blocking vehicle detection',
        'Movement sequence analysis',
        'Interactive graphical interface',
        'Object-oriented architecture',
        'State design pattern',
        'Prototype design pattern',
        'Unit testing',
      ],
      ar: [
        'اكتشاف السيارات المعيقة',
        'تحليل ترتيب الحركات',
        'واجهة رسومية تفاعلية',
        'بنية كائنية التوجه',
        'نمط التصميم State',
        'نمط التصميم Prototype',
        'اختبارات الوحدة',
      ],
    },
    tech: ['Python', 'CustomTkinter', 'OOP', 'Design Patterns'],
    image: 'parking',
    imageAlt: {
      en: 'Illustration: nine cars in three lanes. The blue car at the back is blocked by two others, and blue lines show the bays they move to.',
      ar: 'رسم توضيحي: تسع سيارات في ثلاثة مسارات، السيارة الزرقاء في الخلف محاصرة بسيارتين، وخطوط زرقاء تبيّن المواقف التي تنتقلان إليها.',
    },
  },
  {
    slug: 'mimo-ber-simulation',
    name: 'MIMO & BER Simulation',
    status: 'completed',
    category: { en: 'Wireless Communications', ar: 'الاتصالات اللاسلكية' },
    credit: { en: 'Academic team project, three students', ar: 'مشروع أكاديمي جماعي لثلاثة طلاب' },
    summary: {
      en: 'Shows what extra antennas and smarter detectors do to the error rate of a wireless link.',
      ar: 'يوضح أثر زيادة الهوائيات وتحسين الكواشف في معدل الخطأ للوصلة اللاسلكية.',
    },
    overview: {
      en: 'An interactive simulation platform for studying the performance of wireless systems and comparing transmission and detection techniques side by side.',
      ar: 'منصة محاكاة تفاعلية لدراسة أداء أنظمة الاتصالات اللاسلكية ومقارنة تقنيات الإرسال والاستقبال جنباً إلى جنب.',
    },
    problem: {
      en: 'Signals reflect, fade and pick up noise on the way. More antennas can raise speed or reliability, but the trade-off is hard to see from equations alone.',
      ar: 'تنعكس الإشارات وتتلاشى وتلتقط الضوضاء في طريقها. قد ترفع زيادة الهوائيات السرعة أو الموثوقية، لكن المعادلات وحدها لا تُظهر هذه المفاضلة بوضوح.',
    },
    solution: {
      en: 'Send random bits through thousands of simulated fading channels, recover them with each detector, then count the errors and plot them against signal-to-noise ratio.',
      ar: 'إرسال بتات عشوائية عبر آلاف القنوات المتلاشية المحاكاة، واستعادتها بكل كاشف، ثم عدّ الأخطاء ورسمها مقابل نسبة الإشارة إلى الضوضاء.',
    },
    features: {
      en: [
        'SISO and MIMO simulation',
        '2×2 and 4×4 MIMO',
        'BPSK modulation',
        'Rayleigh fading',
        'AWGN',
        'ZF, MMSE and ML detection',
        'Beamforming',
        'Spatial diversity',
        'Channel capacity',
        'Monte Carlo simulation',
        'Interactive data visualization',
      ],
      ar: [
        'محاكاة أنظمة SISO وMIMO',
        'أنظمة MIMO بتكوين 2×2 و4×4',
        'تعديل BPSK',
        'تلاشي رايلي',
        'ضوضاء AWGN',
        'كواشف ZF وMMSE وML',
        'توجيه الحزمة Beamforming',
        'التنوع المكاني',
        'سعة القناة',
        'محاكاة مونت كارلو',
        'عرض تفاعلي للبيانات',
      ],
    },
    tech: ['Python', 'NumPy', 'Matplotlib', 'Tkinter'],
    image: 'mimo',
    imageAlt: {
      en: 'Illustration: four transmit antennas linked to four receive antennas by sixteen curved paths, one of them blue.',
      ar: 'رسم توضيحي: أربعة هوائيات إرسال متصلة بأربعة هوائيات استقبال عبر ستة عشر مساراً منحنياً أحدها أزرق.',
    },
  },
  {
    slug: 'depth-parallax',
    name: '3D Depth & Parallax',
    status: 'completed',
    category: { en: 'Digital Image Processing', ar: 'معالجة الصور الرقمية' },
    credit: { en: 'Academic team project, two students', ar: 'مشروع أكاديمي جماعي لطالبين' },
    summary: {
      en: 'Turns one flat picture and its depth map into a scene you can look around in.',
      ar: 'يحوّل صورة مسطحة واحدة مع خريطة عمقها إلى مشهد يمكنك النظر حوله.',
    },
    overview: {
      en: 'A digital image processing project that turns a two-dimensional picture into an interactive scene with a sense of three-dimensional depth.',
      ar: 'مشروع لمعالجة الصور الرقمية يحوّل صورة ثنائية الأبعاد إلى مشهد تفاعلي ذي تأثير عمق ثلاثي الأبعاد.',
    },
    problem: {
      en: 'A photograph stores colour but not distance. Move the viewpoint even slightly and the picture has no idea what should slide, stay or be revealed.',
      ar: 'تحفظ الصورة الألوان لا المسافات. وعند تحريك زاوية النظر قليلاً لا تعرف الصورة ما الذي يجب أن ينزاح أو يثبت أو ينكشف.',
    },
    solution: {
      en: 'Pair the picture with a depth map, clean the map with filtering, rebuild the scene as geometry, then move a virtual camera around it. The result can be exported as an OBJ model.',
      ar: 'ربط الصورة بخريطة عمق وتنقية الخريطة بالمرشحات، ثم إعادة بناء المشهد هندسياً وتحريك كاميرا افتراضية حوله، مع إمكانية تصدير النتيجة نموذجاً بصيغة OBJ.',
    },
    features: {
      en: [
        'Depth map processing',
        'Gaussian filtering',
        'Image segmentation',
        'Interactive camera movement',
        '3D parallax effect',
        'OBJ export',
      ],
      ar: [
        'معالجة خرائط العمق',
        'الترشيح الغاوسي',
        'تجزئة الصورة',
        'حركة كاميرا تفاعلية',
        'تأثير البارالاكس ثلاثي الأبعاد',
        'تصدير بصيغة OBJ',
      ],
    },
    tech: ['MATLAB', 'Digital Image Processing'],
    image: 'depth',
    imageAlt: {
      en: 'Illustration: a mountain landscape separated into six framed layers standing one behind another, with a blue moon between the last two.',
      ar: 'رسم توضيحي: منظر جبلي مفصول إلى ست طبقات مؤطرة متتالية، وبين آخر طبقتين قمر أزرق.',
    },
  },
  {
    slug: 'virus-propagation',
    name: 'Virus Propagation Simulation',
    status: 'academic',
    category: { en: 'Modeling and Simulation', ar: 'النمذجة والمحاكاة' },
    credit: { en: 'Academic team project, two students', ar: 'مشروع أكاديمي جماعي لطالبين' },
    summary: {
      en: 'Models how a computer virus spreads through a network, and what protection changes.',
      ar: 'ينمذج انتشار فيروس حاسوبي عبر شبكة، وما الذي تغيّره آليات الحماية.',
    },
    overview: {
      en: 'An academic project that models the spread of a computer virus between connected machines and analyses the outcome of the simulation.',
      ar: 'مشروع أكاديمي لنمذجة انتشار فيروس حاسوبي بين أجهزة متصلة ودراسة نتائج المحاكاة وتحليلها.',
    },
    problem: {
      en: 'One infected machine can reach its neighbours in seconds. Comparing defences on a real network is neither safe nor repeatable.',
      ar: 'يستطيع جهاز مصاب واحد الوصول إلى جيرانه خلال ثوانٍ، ومقارنة وسائل الدفاع على شبكة حقيقية ليست آمنة ولا قابلة للتكرار.',
    },
    solution: {
      en: 'Simulate the network step by step with probabilities for infection, detection and repair, then run every strategy on the same random numbers so the comparison is fair.',
      ar: 'محاكاة الشبكة خطوة بخطوة باحتمالات للإصابة والاكتشاف والإصلاح، ثم تشغيل كل استراتيجية على الأعداد العشوائية نفسها كي تكون المقارنة عادلة.',
    },
    features: {
      en: [
        'Step-by-step spread through a ring network',
        'Protection, isolation and recovery',
        'Comparison of four strategies',
        'Monte Carlo repetition',
      ],
      ar: [
        'انتشار خطوة بخطوة عبر شبكة حلقية',
        'الحماية والعزل والتعافي',
        'مقارنة أربع استراتيجيات',
        'تكرار التجارب بطريقة مونت كارلو',
      ],
    },
    tech: ['MATLAB', 'Monte Carlo Simulation'],
    image: 'virus',
    imageAlt: {
      en: 'Illustration: fourteen computers linked in a ring. One screen glows blue and the light is travelling to its neighbours.',
      ar: 'رسم توضيحي: أربعة عشر حاسوباً مرتبطة في حلقة، شاشة أحدها تتوهج بالأزرق والضوء ينتقل إلى جيرانه.',
    },
  },
];

/* ── Skills ──────────────────────────────────────────────────────────────────
   level: 'practice'  used in practice (projects, tools)
          'concept'   studied as an academic concept
          'learning'  still learning  (the site shows this level once you add one)
   in:    slugs of the projects where it was used */

export type Level = 'practice' | 'concept' | 'learning';
export interface Skill {
  name: string;
  /** Only for names that are not product or technology names. */
  ar?: string;
  level: Level;
  in?: string[];
}

export const skills: { group: Text; items: Skill[] }[] = [
  {
    group: { en: 'Programming & Development', ar: 'البرمجة والتطوير' },
    items: [
      { name: 'Python', level: 'practice', in: ['smart-parking-escape', 'mimo-ber-simulation'] },
      { name: 'MATLAB', level: 'practice', in: ['depth-parallax', 'virus-propagation'] },
      { name: 'Object-Oriented Programming', ar: 'البرمجة كائنية التوجه', level: 'practice', in: ['smart-parking-escape'] },
      { name: 'Design Patterns', ar: 'أنماط التصميم', level: 'practice', in: ['smart-parking-escape'] },
      { name: 'GUI Development', ar: 'تطوير الواجهات الرسومية', level: 'practice', in: ['smart-parking-escape', 'mimo-ber-simulation'] },
      { name: 'Tkinter', level: 'practice', in: ['mimo-ber-simulation'] },
      { name: 'CustomTkinter', level: 'practice', in: ['smart-parking-escape'] },
    ],
  },
  {
    group: { en: 'Game Development & 3D', ar: 'تطوير الألعاب والبيئات ثلاثية الأبعاد' },
    items: [
      { name: 'Unreal Engine 5', level: 'practice', in: ['campusworld'] },
      { name: 'Multiplayer Networking', ar: 'شبكات اللعب المتعدد', level: 'practice', in: ['campusworld'] },
      { name: 'Proximity Voice Communication', ar: 'التواصل الصوتي حسب القرب', level: 'practice', in: ['campusworld'] },
      { name: 'Interactive 3D Environments', ar: 'البيئات ثلاثية الأبعاد التفاعلية', level: 'practice', in: ['campusworld'] },
      { name: 'Blender Integration', ar: 'التكامل مع Blender', level: 'practice' },
    ],
  },
  {
    group: { en: 'Artificial Intelligence', ar: 'الذكاء الاصطناعي' },
    items: [
      { name: 'Expert Systems', ar: 'النظم الخبيرة', level: 'concept' },
      { name: 'Fuzzy Logic', ar: 'المنطق الضبابي', level: 'concept' },
      { name: 'Forward & Backward Chaining', ar: 'الاستدلال الأمامي والخلفي', level: 'concept' },
      { name: 'Certainty Factors', ar: 'معاملات الثقة', level: 'concept' },
      { name: 'Dempster-Shafer Theory', ar: 'نظرية Dempster-Shafer', level: 'concept' },
      { name: 'Word Embeddings', ar: 'تضمين الكلمات', level: 'concept' },
    ],
  },
  {
    group: { en: 'Networking & Simulation', ar: 'الشبكات والمحاكاة' },
    items: [
      { name: 'MIMO Systems', ar: 'أنظمة MIMO', level: 'practice', in: ['mimo-ber-simulation'] },
      { name: 'BER Simulation', ar: 'محاكاة BER', level: 'practice', in: ['mimo-ber-simulation'] },
      { name: 'Monte Carlo Simulation', ar: 'محاكاة مونت كارلو', level: 'practice', in: ['mimo-ber-simulation', 'virus-propagation'] },
      { name: 'Cisco Packet Tracer', level: 'practice' },
      { name: 'MATLAB Simulink', level: 'practice' },
      { name: 'Computer Networks', ar: 'الشبكات الحاسوبية', level: 'concept' },
      { name: 'Wireless Communications', ar: 'الاتصالات اللاسلكية', level: 'concept' },
    ],
  },
  {
    group: { en: 'Image Processing', ar: 'معالجة الصور' },
    items: [
      { name: 'Digital Image Processing', ar: 'معالجة الصور الرقمية', level: 'practice', in: ['depth-parallax'] },
      { name: 'Depth Maps', ar: 'خرائط العمق', level: 'practice', in: ['depth-parallax'] },
      { name: 'Image Segmentation', ar: 'تجزئة الصور', level: 'practice', in: ['depth-parallax'] },
      { name: '3D Parallax', ar: 'البارالاكس ثلاثي الأبعاد', level: 'practice', in: ['depth-parallax'] },
      { name: 'Image Filtering', ar: 'ترشيح الصور', level: 'practice', in: ['depth-parallax'] },
    ],
  },
  {
    group: { en: 'Tools & Technologies', ar: 'الأدوات والتقنيات' },
    items: [
      { name: 'Git', level: 'practice', in: ['campusworld'] },
      { name: 'GitHub', level: 'practice' },
      { name: 'Git LFS', level: 'practice', in: ['campusworld'] },
      { name: 'VS Code', level: 'practice' },
      { name: 'NumPy', level: 'practice', in: ['mimo-ber-simulation'] },
      { name: 'Matplotlib', level: 'practice', in: ['mimo-ber-simulation'] },
      { name: 'Codex', level: 'practice' },
      { name: 'Claude Code', level: 'practice' },
    ],
  },
];

/* ── Site ────────────────────────────────────────────────────────────────── */

export const site = {
  /** Public address without a trailing slash. Used for SEO, sharing and the CVs. */
  url: 'https://aref-hasan.vercel.app',
  /** Set to true once the site can be opened at that address. The CVs show it from then on. */
  online: false,
  /** PDF paths, produced by `npm run cv`. */
  cv: { en: '/cv/Aref-Hasan-CV.pdf', ar: '/cv/Aref-Hasan-CV-Arabic.pdf' } satisfies Text,
};

export const projectNumber = (slug: string) =>
  String(projects.findIndex((p) => p.slug === slug) + 1).padStart(2, '0');
