/**
 * Landing page content (OD-21).
 *
 * Everything marked `sample: true` is placeholder marketing content: fictional names, generated
 * logos, illustrative numbers. Rules:
 *   - no real people, organizations or logos;
 *   - replace with real, verifiable content before launch;
 *   - scripts/release-gate.ps1 fails while any `sample: true` remains in this file.
 *
 * Voice: Saudi dialect (white Saudi / Najdi-leaning), friendly and direct, no invented claims.
 */

export interface Sampled {
  sample?: true;
}

export const HERO = {
  eyebrow: 'منصتك التعليمية على السحابة — للمراكز والأكاديميات',
  title: 'أكاديميتك كلها',
  titleAccent: 'في مكان واحد',
  description:
    'دروس مسجّلة وحصص مباشرة، حضور بالكود، اختبارات واشتراكات — كل شي في منصة عربية وحدة تجمع الطالب والمعلم والإدارة وولي الأمر. خلاص، لا عاد تلف بين عشر أدوات.',
  primaryCta: { label: 'سجّل أكاديميتك الحين', href: '/register-school' },
  secondaryCta: { label: 'تسجيل الدخول', href: '/login' },
};

export const STATS: ({ value: string; label: string } & Sampled)[] = [
  { value: '+١٢٠', label: 'مركز وأكاديمية معنا', sample: true },
  { value: '+٣٨ ألف', label: 'طالب يتعلّم كل يوم', sample: true },
  { value: '٩٨٪', label: 'من الحضور يتسجّل رقمي', sample: true },
  { value: '٤٫٨ / ٥', label: 'رضا المعلمين عن المنصة', sample: true },
];

/** Generated wordmarks for fictional academies (rendered as geometric marks + name). */
export const LOGOS: ({ name: string; shape: 'cloud' | 'star' | 'dome' | 'wave' | 'tower' } & Sampled)[] = [
  { name: 'أكاديمية الواحة', shape: 'cloud', sample: true },
  { name: 'مركز النخبة', shape: 'star', sample: true },
  { name: 'معهد الأفق', shape: 'dome', sample: true },
  { name: 'مدارس الرمال', shape: 'wave', sample: true },
  { name: 'أكاديمية المنارة', shape: 'tower', sample: true },
];

export type RoleKey = 'student' | 'teacher' | 'admin' | 'parent';

export const ROLE_FEATURES: Record<RoleKey, { label: string; title: string; screensTitle: string; screens: string[]; items: { icon: string; title: string; text: string }[] }> = {
  student: {
    label: 'الطالب',
    title: 'تعلّم بدون لخبطة، من أول درس لآخر اختبار',
    screensTitle: 'وش يشوف الطالب',
    screens: ['الرئيسية', 'موادي', 'واجباتي', 'اختباراتي', 'الحصص المباشرة', 'حضوري', 'درجاتي وشهاداتي', 'بطاقتي الرقمية'],
    items: [
      { icon: 'PlayCircle', title: 'كمّل من حيث وقفت', text: 'آخر درس فتحته ينتظرك بضغطة وحدة، وتقدّمك محفوظ.' },
      { icon: 'CalendarClock', title: 'مواعيدك قدام عينك', text: 'الحصص والواجبات والاختبارات الجاية مع عدّ تنازلي، ما يفوتك شي.' },
      { icon: 'QrCode', title: 'بطاقتك في جوالك', text: 'كود حضور آمن يتجدد بسرعة، يمسحه المعلم وأنت داخل.' },
      { icon: 'Award', title: 'درجاتك أول بأول', text: 'نتايجك وملاحظات معلمينك كلها في مكان واحد وواضحة.' },
    ],
  },
  teacher: {
    label: 'المعلّم',
    title: 'خلّ وقتك للتدريس، والباقي علينا',
    screensTitle: 'وش يشوف المعلّم',
    screens: ['يومي', 'المقررات والدروس', 'طلابي', 'الحضور والمسح', 'التصحيح', 'الحصص المباشرة', 'مكتبة الملفات', 'التقارير'],
    items: [
      { icon: 'BookOpen', title: 'رتّب مقرراتك بسهولة', text: 'فيديوهات وملفات وملاحظات، كلها مرتبة على منهج واضح.' },
      { icon: 'ScanLine', title: 'التحضير بمسحة جوال', text: 'امسح بطاقات الطلاب من جوالك وخلّصت في دقايق.' },
      { icon: 'ClipboardCheck', title: 'اختبارات وتصحيح مرتب', text: 'سوّ اختبارك بنفسك، وقائمة التصحيح مرتبة حسب الأهم.' },
      { icon: 'Video', title: 'حصصك المباشرة', text: 'جدول حصصك وروابطها، وتعرف مين حضر ومين غاب.' },
    ],
  },
  admin: {
    label: 'الإدارة',
    title: 'أكاديميتك تمشي على خط واضح',
    screensTitle: 'وش تشوف الإدارة',
    screens: ['لوحة المؤسسة', 'المستخدمين والأدوار', 'الفروع والقاعات', 'الشُّعب والحصص', 'الباقات والأسعار', 'مراجعة المدفوعات', 'سجل التدقيق', 'إعدادات المؤسسة'],
    items: [
      { icon: 'Users', title: 'كل واحد وصلاحيته', text: 'صلاحيات دقيقة لكل دور، وكل حركة متسجّلة في سجل التدقيق.' },
      { icon: 'ReceiptText', title: 'اشتراكات ومدفوعات بدون صداع', text: 'باقات وأسعار ومراجعة تحويلات بخطوات واضحة.' },
      { icon: 'Building2', title: 'فروعك وقاعاتك', text: 'الفروع والشُّعب والقاعات كلها تديرها من لوحة وحدة.' },
      { icon: 'ChartColumn', title: 'الأرقام لحظة بلحظة', text: 'الحضور والإيرادات وتقدّم الطلاب قدامك على طول.' },
    ],
  },
  parent: {
    label: 'ولي الأمر',
    title: 'طمّن قلبك على عيالك كل يوم',
    screensTitle: 'وش يشوف ولي الأمر',
    screens: ['متابعة العيال', 'ملف كل واحد', 'الحضور والغياب', 'الدرجات', 'التقارير', 'التنبيهات'],
    items: [
      { icon: 'HeartHandshake', title: 'كل عيالك في شاشة', text: 'بطاقة لكل واحد: حضوره وآخر درجاته وتنبيهاته.' },
      { icon: 'Bell', title: 'تدري أول بأول', text: 'غاب ولا تأخر في التسليم؟ يوصلك الخبر في وقته.' },
      { icon: 'FileText', title: 'تقارير جاهزة للطباعة', text: 'ملف أكاديمي كامل تطبعه أو ترسله لمن تبي.' },
      { icon: 'Wallet', title: 'المدفوعات واضحة', text: 'كل الاشتراكات والمدفوعات وحالتها قدامك.' },
    ],
  },
};

export const STEPS = [
  { title: 'سجّل أكاديميتك', text: 'سوّ مساحة مؤسستك وحدد الفروع والخدمات اللي تحتاجها.' },
  { title: 'ضيف معلمينك وطلابك', text: 'ارفع الطلاب من ملف واحد، وأرسل لهم أكواد الدخول بأمان.' },
  { title: 'وابدأ التدريس', text: 'انشر دروسك، جدول حصصك، وتابع الحضور والنتايج.' },
];

export const TESTIMONIALS: ({ quote: string; name: string; role: string } & Sampled)[] = [
  {
    quote: 'كنا ضايعين بين جداول وملفات، الحين كل شي في منصة وحدة، والتحضير صار ياخذ دقيقتين بدل ربع ساعة.',
    name: 'أ. نورة الحربي',
    role: 'مديرة أكاديمية الواحة',
    sample: true,
  },
  {
    quote: 'أكثر شي عجبني إن الواجهة عربية وواضحة؛ الطلاب يلقون اللي يبونه بدون ما يسألون.',
    name: 'أ. خالد العتيبي',
    role: 'معلم رياضيات — مركز النخبة',
    sample: true,
  },
  {
    quote: 'أتابع حضور ولدي ودرجاته من جوالي، والتنبيهات توصلني في وقتها. مرتاح مره.',
    name: 'م. فهد القحطاني',
    role: 'ولي أمر',
    sample: true,
  },
];

export const FAQ = [
  { q: 'بيانات أكاديميتي معزولة عن غيرها؟', a: 'أكيد. كل مؤسسة لها قاعدة بيانات مستقلة، والصلاحيات تنفحص من الخادم مع كل طلب.' },
  { q: 'مين يدفع للمنصة؟', a: 'الأكاديمية أو المدرس المستقل يشتري سعة مقاعد. الطالب ما يدفع للمنصة ولا ريال، وباقات أكاديميتك تبقى لك زي ما هي.' },
  { q: 'وش يعني «الطالب = كود»؟', a: 'كل طالب له كود دخول واحد مربوط بجهاز واحد. عدد الأكواد المفعّلة هو السعة اللي تشتريها الأكاديمية، ويغطي الأونلاين والحضوري مع بعض.' },
  { q: 'فيه حصص مباشرة؟', a: 'إيه، تقدر تجدول الحصص المباشرة وتربطها وتتابع حضورها من نفس المنصة.' },
  { q: 'كيف الطلاب يسجّلون حضورهم؟', a: 'الطالب يطلّع كود QR من بطاقته الرقمية (يتجدد بسرعة)، والمعلم أو المساعد يمسحه من جواله.' },
  { q: 'أقدر أستخدم الحضوري بس؟', a: 'إيه أكيد. تختار الأونلاين أو الحضوري أو الثنين، والشاشات تطلع حسب اختيارك.' },
  { q: 'كيف أكاديميتي تطلع في دليل المنصة؟', a: 'الظهور بكيفك: إدارة المنصة تفعّله إذا طلبته، وتقدر توقفه أي وقت. وصفحة أكاديميتك تشتغل بالرابط في الحالتين.' },
  { q: 'أقدر أجرّب قبل ما أشترك؟', a: 'سجّل أكاديميتك وابدأ، وفريقنا معك في الإعداد الأول خطوة بخطوة.' },
];

/** The story the landing tells: what an academy juggles today, and what replaces it. */
export const PROBLEM = {
  eyebrow: 'خلّنا نكون صريحين',
  title: 'أكاديمية وحدة، وعشر أدوات ما تكلّم بعض',
  description: 'كشوف حضور ورق، وجداول هنا وهناك، وقروبات للتذكير، وملفات للدرجات، وإيصالات تحويل صور في الجوال. كل معلومة في مكان، ومحد شايف الصورة كاملة.',
  pains: [
    { icon: 'ClipboardList', text: 'التحضير في كشوف ورق وبعدين يتفرّغ يدوي' },
    { icon: 'Table', text: 'جدول للدرجات وجدول ثاني للواجبات' },
    { icon: 'MessagesSquare', text: 'تذكير أولياء الأمور في القروبات' },
    { icon: 'ImageIcon', text: 'إيصالات السداد صور ضايعة في الجوال' },
    { icon: 'FolderOpen', text: 'ملفات الطلاب موزّعة على كذا جهاز' },
  ],
};

export const SOLUTION = {
  title: 'ومع سحابة؟ كله في مكان واحد',
  points: [
    'الحضور بمسحة، ويطلع على طول في تقرير الطالب وولي أمره',
    'الدروس والواجبات والاختبارات والدرجات في مسار واحد',
    'الاشتراكات والمدفوعات مع سجل مراجعة واضح',
    'لوحة وحدة تشوف فيها الإدارة كل شي بصلاحيات دقيقة',
  ],
};

/** OD-31: a tenant takes the online service, the offline one, or both. */
export const SERVICES = [
  {
    key: 'online',
    icon: 'MonitorPlay',
    title: 'تعليم أونلاين',
    description: 'مقررات مسجّلة وحصص مباشرة واختبارات آمنة، وتعرف تقدّم كل طالب بالأرقام مو بالتخمين.',
    items: [
      { icon: 'PlayCircle', title: 'مشغّل يحفظ وين وقفت', text: 'الطالب يكمّل من حيث وقف، والتقدّم محفوظ على الخادم مو في المتصفح.' },
      { icon: 'Video', title: 'حصص مباشرة بمواعيدها', text: 'رابط الحصة ما يطلع إلا للي يحق له يدخل، وحضوره يتسجّل.' },
      { icon: 'ShieldCheck', title: 'اختبارات بتركيز كامل', text: 'الوقت من الخادم، وشاشة اختبار مستقلة، وكل محاولة خروج متسجّلة.' },
      { icon: 'FileCheck2', title: 'واجبات وتسليم وتصحيح', text: 'تسليم نص أو ملف، وتصحيح مرتب حسب الأهم، وأنت تقرر متى تنشر.' },
    ],
  },
  {
    key: 'offline',
    icon: 'Building2',
    title: 'تعليم حضوري',
    description: 'فروع وقاعات وشُعب وجداول حصص، والحضور بالكود من جوال المعلم أو المساعد.',
    items: [
      { icon: 'QrCode', title: 'الحضور في ثواني', text: 'كود الطالب يتجدد بسرعة، والمسح من الجوال، وما ينحسب مرتين في نفس الحصة.' },
      { icon: 'Building2', title: 'فروع وقاعات وسعات', text: 'رتّب فروعك وقاعاتك وشُعبك، واربط كل حصة بقاعتها.' },
      { icon: 'CalendarClock', title: 'جدول حصص واضح', text: 'حصص اليوم قدام المعلم والمساعد، مع حالة كل حصة.' },
      { icon: 'BellRing', title: 'ولي الأمر يدري على طول', text: 'غياب أو تأخير؟ التنبيه يوصل في وقته، مو مكالمة آخر الشهر.' },
    ],
  },
];

export const SECURITY = {
  eyebrow: 'الأمان والعزل',
  title: 'بيانات كل أكاديمية في قاعدتها هي، مو في جدول مشترك',
  description: 'العزل عندنا مو مجرد إعداد في الواجهة — كل مؤسسة لها قاعدة بيانات مستقلة، والصلاحية تنفحص في الخادم مع كل طلب.',
  points: [
    { icon: 'Database', title: 'قاعدة بيانات لكل مؤسسة', text: 'ولا استعلام يطلع برا حدود مؤسستك، ولا ناخذ معرّف المؤسسة من المتصفح.' },
    { icon: 'KeyRound', title: 'كود واحد لجهاز واحد', text: 'كود الطالب مربوط بجهازه، وتغييره يبي سبب ويتسجّل.' },
    { icon: 'ScrollText', title: 'كل حركة حساسة متسجّلة', text: 'مين غيّر وش ومتى: الاعتمادات المالية والصلاحيات وجلسات الدعم.' },
    { icon: 'UserCog', title: 'كل واحد يشوف حدّه', text: 'المعلم يشوف طلابه، والمساعد شُعبه، وولي الأمر عياله وبس.' },
  ],
};

export const ANALYTICS = {
  eyebrow: 'المتابعة والتقارير',
  title: 'أرقام تعرف من وين جات',
  description: 'كل مؤشر محسوب من بيانات حقيقية: الحضور من سجل الحضور، والإنجاز من التسليمات، والمعدل من الدرجات المنشورة. وإذا ما فيه بيانات نقولها لك بصراحة بدل ما نحط صفر.',
  metrics: [
    { label: 'نسبة الحضور', value: 92, hint: 'من سجل حضور الحصص' },
    { label: 'إنجاز الواجبات', value: 78, hint: 'من التسليمات اللي جات في وقتها' },
    { label: 'متوسط الاختبارات', value: 85, hint: 'من الدرجات المنشورة' },
  ],
  features: [
    { icon: 'ChartColumn', title: 'لوحة لكل دور', text: 'الطالب يشوف تقدّمه، والمعلم فصله، والإدارة المؤسسة كاملة.' },
    { icon: 'FileText', title: 'تقارير جاهزة للطباعة', text: 'اطلب تقرير الطالب أو الشُّعبة، يتجهّز في الخلفية وتنزّله.' },
    { icon: 'TriangleAlert', title: 'تنبيه بدري للطالب المتعثر', text: 'قائمة باللي يحتاجون متابعة قبل لا يتأخرون كثير.' },
  ],
};

/** True while any placeholder content remains (used to label sections in development). */
export const HAS_SAMPLE_CONTENT = [...STATS, ...LOGOS, ...TESTIMONIALS].some((i) => i.sample);

/** What the academy pays for (OD-39). Live details come from GET /public/pricing. */
export const PRICING_POINTS = [
  { icon: 'UserCheck', title: 'الطالب ما يدفع للمنصة', text: 'رسوم المنصة على الأكاديمية مو على الطالب. وباقات أكاديميتك تبقى لك كاملة.' },
  { icon: 'Ticket', title: 'السعة = عدد الأكواد المفعّلة', text: 'كل طالب له كود واحد مربوط بجهاز واحد، ويغطي الأونلاين والحضوري مع بعض.' },
  { icon: 'ArrowUpRight', title: 'زوّد سعتك وقت ما تبي', text: 'اطلب سعة زيادة وارفق إثبات التحويل، وتنعتمد بعد المراجعة.' },
];
