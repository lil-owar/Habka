# حبكة مع تسجيل Google الاختياري

الكتابة والحفظ المحلي متاحان بدون حساب على ويندوز وأندرويد. من المكتبة افتح الإعدادات واختر تسجيل الدخول باستخدام Google على الجهازين بنفس الحساب. تسجيل الخروج يوقف المزامنة ويحتفظ بالنسخة المحلية. يلزم استخدام نفس الحساب لهذه المكتبة عند العودة.

## إعداد المشروع مرة واحدة

1. افتح [Google Cloud](https://console.cloud.google.com/auth/clients) وحدد مشروع حبكة. فعّل [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com). اختر اسم التطبيق وبريد الدعم. في وضع الاختبار أضف عناوين حسابات التجربة في Audience.
2. أضف نطاقات openid وemail وprofile وhttps://www.googleapis.com/auth/drive.appdata إلى Data Access. يستخدم حبكة مساحة بيانات التطبيق فقط لحفظ مفتاح المكتبة. حذف بيانات التطبيق من Drive قد يمنع استعادة مكتبتك على جهاز آخر.
3. أنشئ OAuth Client من نوع Web application وأضف هذا الرابط ضمن Authorized redirect URIs لمشروع التجربة.

       https://ogceenzcunvsusgycila.supabase.co/auth/v1/callback

4. في [Supabase Google provider](https://supabase.com/dashboard/project/ogceenzcunvsusgycila/auth/providers) أدخل Client ID وClient Secret مباشرة وفعّل Google. لا تحفظ السر في ملفات التطبيق أو المستودع أو المحادثة.
5. في [Redirect URLs](https://supabase.com/dashboard/project/ogceenzcunvsusgycila/auth/url-configuration) أضف الرابطين التاليين كما هما.

       http://127.0.0.1:43829/auth/callback
       app.habka.writer://auth/callback

6. جرّب بمشروع صغير على الكمبيوتر ثم سجل الدخول من أندرويد. ارجع إلى شاشة المكتبة على الهاتف لرفع التعديلات ثم زامن الكمبيوتر. أثناء عرض المكتبة المفتوحة يتم الفحص مرة كل دقيقة. لا توجد مزامنة عند إغلاق التطبيق.

## الانتقال من النسخة السابقة

زامن النسخة القديمة على الكمبيوتر أولًا واحتفظ بنسخة احتياطية. لا تستخدم إصدارين لتعديل نفس المكتبة في الوقت نفسه. شغّل النسخة الجديدة على نفس حساب ويندوز ثم سجّل الدخول لنشر المكتبة المحلية على مساحة الحساب الجديدة. استخدم نفس Google على الهاتف. بيانات الربط القديم تظل منفصلة ولا تتحول تلقائيًا إلى حساب.

## حدود التجربة

٦٠ مليون بايت لكل حساب بعد التشفير وتشمل الصور المضمّنة وصور الشخصيات والصفحات والعلاقات والتغييرات غير المؤكدة. لا تشمل المزامنة لوحات التخطيط أو PDF أو سلة المحذوفات أو تاريخ النسخ أو الإعدادات. لا تستخدمها كنسخة احتياطية وحيدة. يتولى جهاز ويندوز الأساسي اعتماد تعديلات الهاتف، والتعديل المتزامن المباشر غير متاح.

## Build

Use npm ci, then npm run preview:windows or npm run android and ./gradlew assembleRelease from android. Use JDK 21 and Android SDK 35. Sign the APK privately using the same key for subsequent updates. Supply the public VITE_HABKA_URL and VITE_HABKA_KEY in .env.local or CI. Apply sync/google.sql once for a new Supabase project. Never embed Google client secrets. Run node --test tests/*.test.cjs on Linux.
