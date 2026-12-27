# Habka Android and Windows preview

Use disposable projects. This branch is a prototype. No production release is attached to it.

## تشغيل التجربة

1. استخدم حساب ويندوز مختلفًا لكل مكتبة. فك ضغط نسخة ويندوز وشغّل Habka Preview.exe. تبدأ التجربة بمكتبة منفصلة عن النسخة المستقرة.
2. من المكتبة افتح الإعدادات ثم مزامنة الأجهزة. أدخل كود التفعيل الخاص بك مرة واحدة فقط. احفظ مفتاح الاسترداد في مدير كلمات المرور. من يملك المفتاح يستطيع الوصول إلى المكتبة وإدارة الأجهزة.
3. أنشئ مشروعًا تجريبيًا وفصلًا ثم ارجع إلى المكتبة واضغط «مزامنة الآن». اختر «ربط هاتف أندرويد».
4. افتح تطبيق أندرويد، وامسح الرمز خلال دقيقة. قد يحتاج ماسح Google إلى التنزيل عند أول استخدام. وافق من الكمبيوتر فقط إذا تطابق الرمزان.
5. عدّل الفصل على الهاتف ثم ارجع للمكتبة وانتظر تأكيد المزامنة. على الكمبيوتر اضغط «مزامنة الآن» أو فعّل المزامنة الدورية من الإعدادات. تتوقف المزامنة الدورية أثناء تحرير الفصل. اترك التطبيق مفتوحًا حتى يتأكد الحفظ.
6. للاسترداد استخدم مفتاح الاسترداد مكان كود التفعيل في نسخة فارغة. فصل هاتف يمنع الطلبات الجديدة ولا يمسح البيانات المحفوظة عليه. لا تشارك رمز الربط أو مفتاح الاسترداد.

## Preview scope

The desktop is the primary editor. Android edits existing pages and notes. Characters, relationships, portraits and embedded illustrations are supplied by the desktop. No concurrent live editing, canvas, PDF, trash, revision history or independent reference gallery synchronization. Avoid deleting projects during the preview. A missing desktop project stops exchange until restored. Encrypted snapshots have a 12,000,000 character payload limit. Keep independent backups.

Each phone holds a random bearer token and a shared vault key. The relay accepts a single pending request per 60-second invitation. Compare the fingerprint on both devices before approval. Device removal denies subsequent reads and writes. It does not rotate the vault key, remotely erase caches or protect against a compromised endpoint. The relay can see metadata and ciphertext sizes. The desktop SQLite library and its backups remain plaintext. Android uses a Keystore-wrapped local key. The APK is debug-signed and the Windows build is unsigned. There has been no independent security review.

## Development

Run npm ci. Use a dedicated Supabase project and apply sync/setup.sql once. A project admin provisions a random 32-byte base64 activation string per person and inserts only the lowercase SHA-256 hex digest of that UTF-8 string into habka_private.activations(digest). Keep activation strings out of Git. Set VITE_HABKA_URL and VITE_HABKA_KEY in .env.local to the HTTPS project origin and public publishable key. Never include privileged credentials. The Android app receives public connection settings through the QR code.

Run npm run preview:windows for the isolated Windows build. Run npm run android and then ./gradlew assembleDebug from android with JDK 21 and Android SDK 35. Run node --test tests/sync.test.cjs for a local PostgreSQL-compatible relay and SQLite recovery tests.
