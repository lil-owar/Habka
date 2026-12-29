// Patch notes shown in Settings → What's new, newest first.
// Every release needs an entry: add changes to the top entry while its version
// is null, then give it the version number when publishing. A test fails if the
// version in package.json has no entry here.
export const CHANGELOG = [
  {
    version: null,
    date: null,
    en: [
      'Choose a folder when creating a project. Add pages from inside a project.',
      'Save a new project with a name, optional book type and multiple genres. Edit details from the project menu and filter your library by both fields.',
      'Home shows your five most recently opened projects and pinned books. Organize the full library into folders with cover previews and switch between covers and a list.',
      'Right-click selected text to move it to Draft. Insert saved passages from the bottom of the sidebar.',
      'Use the back and forward arrows or Alt+Left and Alt+Right to revisit pages, characters and canvases in this project.',
      'The general settings now contain all page appearance controls. The duplicate Aa menu was removed.',
    ],
    ar: [
      'اختر مجلدًا عند إنشاء المشروع، وأضف الصفحات من داخل المشروع.',
      'سمّ مشروعك واختر نوع العمل والجنرات قبل الحفظ. يمكنك تعديل البيانات من قائمة المشروع وتصفية المكتبة حسب النوع والجنرة معًا.',
      'تعرض الرئيسية آخر خمسة مشاريع فتحتها والمشاريع المثبّتة. من «كل المشاريع» يمكنك تنظيم الكتب في مجلدات تعرض أغلفتها والتبديل بين الأغلفة والقائمة.',
      'حدّد نصًا واضغط بزر الفأرة الأيمن لنقله إلى المسودة. أعد إدراج المقاطع من «مسودة» أسفل الشريط الجانبي.',
      'تنقّل بين الصفحات والشخصيات ولوحات الأفكار داخل المشروع بالسهمين أو باختصاري Alt+← وAlt+→.',
      'خيارات مظهر الصفحة موجودة في الإعدادات العامة، وأُزيلت قائمة Aa المكررة.',
    ],
  },
  {
    version: '0.4.2',
    date: '2026-12-28',
    en: [
      'The formatting toolbar floats at the bottom of the page again. The editor scrolls to keep the cursor above it.',
    ],
    ar: [
      'عاد شريط التنسيق ليطفو أسفل صفحة الكتابة، وعند التمرير يظل مؤشر الكتابة فوقه.',
    ],
  },
  {
    version: '0.4.1',
    date: '2026-12-28',
    en: [
      'The current page stays open if saving fails. Backups are checked for missing attachments.',
      'The formatting toolbar has its own space below the text, and chapter details adapt to a narrow sidebar.',
      'Character pictures fit their frames in profiles and lists. The map uses circular portraits.',
      'Chapters come before Characters. The add menus stay visible in a narrow sidebar.',
      'Page type and status appear in the sidebar. Details shows chapter progress and links to pages of the same type or status.',
    ],
    ar: [
      'تبقى الصفحة مفتوحة إذا تعذّر الحفظ، ويتحقق التطبيق من وجود المرفقات قبل استعادة النسخة الاحتياطية.',
      'خُصصت مساحة لشريط التنسيق أسفل النص، وتتوزع بيانات الفصول حسب عرض الشريط الجانبي.',
      'تظهر صور الشخصيات كاملة في الملفات والقوائم، وداخل دوائر في خريطة العلاقات.',
      'تسبق الفصول قسم الشخصيات، وتظهر قوائم الإضافة حتى عند تضييق الشريط الجانبي.',
      'يظهر نوع الصفحة وحالتها تحت عنوانها. تتيح لك لوحة التفاصيل متابعة تقدّم الفصول وفتح الصفحات التي تشترك في النوع أو الحالة.',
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
      'أصبح اسم نبراس «حبكة». مكتبتك في مكانها المعتاد.',
      'مكتبة أهدأ وأنظف بقائمة جانبية، وترحيب بالتاريخ.',
      'انقر بزر الفأرة الأيمن على الكتاب لعرض خياراته. أضفنا أربعة ألوان للأغلفة.',
      'يظهر شريط التنسيق أسفل الصفحة. اضغط على ⋯ لعرض بقية الأدوات.',
      'قائمة جانبية أكثر تنظيمًا، تنزلق عند الإخفاء والإظهار.',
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
      'مكتبة محسّنة: أغلفة قماشية بلون لكل مشروع، مع ترتيب وبحث.',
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
