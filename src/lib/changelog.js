// Patch notes shown in Settings → What's new, newest first.
// Every release needs an entry: add changes to the top entry while its version
// is null, then give it the version number when publishing. A test fails if the
// version in package.json has no entry here.
export const CHANGELOG = [
  {
    version: null,
    date: null,
    en: [
      'Character pictures fit their frames without cropping.',
      'Chapters come before Characters. The add menus stay visible in a narrow sidebar.',
      'Page type and status appear in the sidebar. Details shows chapter progress and links to pages of the same type or status.',
    ],
    ar: [
      'صور الشخصيات بتظهر كاملة في الملف والقائمة وخريطة العلاقات.',
      'الفصول بقت قبل الشخصيات، وقوائم الإضافة بتظهر حتى مع تضييق الشريط الجانبي.',
      'نوع الصفحة وحالتها بيظهروا تحت عنوانها. من التفاصيل تقدر تتابع تقدّم الفصول وتفتح صفحات من نفس النوع أو الحالة.',
    ],
  },
  {
    version: '0.4.0',
    date: '2026-12-27',
    en: [
      'Nibras is now Habka. Your library stays in its original folder.',
      'A calmer, cleaner library with a side list, and a greeting with the date.',
      'Right-click a book for its options, and four more cover colours.',
      'The formatting bar now floats at the foot of the page, with the rest behind ⋯.',
      'A tidier writing sidebar that slides in and out.',
      'Characters: profiles, a relationship map you can drag, and an optional list beside the page.',
      'Each project chooses its sections with the + button; removing one moves what is in it to the Trash.',
      'Search results are grouped by chapters, characters, notes and research.',
    ],
    ar: [
      'نبراس بقى حبكة. مكتبتك في مكانها المعتاد.',
      'مكتبة أهدأ وأنظف بقائمة جانبية، وترحيب بالتاريخ.',
      'كليك يمين على الكتاب يفتح خياراته، وأربعة ألوان أغلفة جديدة.',
      'بار التنسيق بقى عائماً أسفل الصفحة، وباقي الأدوات خلف ⋯.',
      'قائمة كتابة جانبية أرتب، تنزلق عند الإخفاء والإظهار.',
      'قسم الشخصيات: ملف لكل شخصية، وخريطة علاقات تتحرك بالسحب، وقائمة اختيارية بجانب الصفحة.',
      'كل مشروع يختار أقسامه من زر +، وإزالة قسم تنقل محتواه إلى المحذوفات.',
      'نتائج البحث مقسّمة: فصول وشخصيات وملاحظات ومصادر.',
    ],
  },
  {
    version: '0.3.0',
    date: '2026-12-26',
    en: [
      'Arabic interface with a right-to-left layout.',
      'Settings are split into sections, with a list of every update.',
      'A better library: cloth-bound covers with a colour for each project, sorting and filtering.',
      'Find and replace inside a page.',
      'Import Word (.docx) files.',
      'PDF files and web links on the canvas.',
      'Search the canvas and save it as a picture.',
    ],
    ar: [
      'واجهة عربية كاملة من اليمين إلى اليسار.',
      'الإعدادات مقسّمة إلى أقسام، ومعها سجل بكل التحديثات.',
      'مكتبة أحسن: أغلفة قماشية بلون لكل مشروع، مع ترتيب وبحث.',
      'البحث والاستبدال داخل الصفحة.',
      'استيراد ملفات Word (.docx).',
      'ملفات PDF وروابط الويب على اللوحة.',
      'البحث في اللوحة وحفظها كصورة.',
    ],
  },
  {
    version: '0.2.1',
    date: '2026-12-26',
    en: [
      'A small card by the Settings button says when there is an update, and what is in it.',
      'Updates download only when you choose Download, and show their progress.',
      'The installer shows its progress while updating.',
      'The version line moved from the bottom of the library to Settings.',
      'A slightly smaller app.',
    ],
    ar: [
      'بطاقة صغيرة بجوار زر الإعدادات تخبرك بوجود تحديث وما فيه.',
      'التحديث لا يُنزَّل إلا حين تختار «تنزيل»، ويظهر تقدّمه.',
      'برنامج التثبيت يعرض تقدّمه أثناء التحديث.',
      'رقم الإصدار انتقل من أسفل المكتبة إلى الإعدادات.',
      'حجم البرنامج أصغر قليلاً.',
    ],
  },
  {
    version: '0.2.0',
    date: '2026-12-26',
    en: [
      'A Settings screen.',
      'Full backup and restore, including pictures, with automatic daily or weekly backups.',
      'Earlier versions of a page can be previewed and restored.',
      'Trash: delete permanently, empty it, or remove old items automatically.',
      'The code behind the app is split into smaller parts.',
    ],
    ar: [
      'شاشة للإعدادات.',
      'نسخ احتياطي كامل واستعادته مع الصور، ونسخ تلقائي يومي أو أسبوعي.',
      'معاينة النسخ السابقة من الصفحة واستعادتها.',
      'المحذوفات: حذف نهائي، وإفراغها، أو إزالة القديم تلقائياً.',
      'تقسيم الكود الداخلي إلى أجزاء أصغر.',
    ],
  },
  {
    version: '0.1.0',
    date: '2026-12-25',
    en: [
      'The first release: projects, chapters and sections, with automatic saving.',
      'Footnotes, margin notes, highlighting, references and a canvas.',
      'Search across all projects.',
      'Export to PDF, Word and HTML, with light and dark themes.',
    ],
    ar: [
      'أول إصدار: مشاريع وفصول وأقسام، مع حفظ تلقائي.',
      'حواشٍ وملاحظات على النص وتظليل ومراجع ولوحة.',
      'بحث في كل المشاريع.',
      'تصدير إلى PDF وWord وHTML، مع مظهر فاتح وداكن.',
    ],
  },
]
