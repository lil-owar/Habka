# حبكة على ويندوز وأندرويد

هذه نسخة تجريبية منفصلة عن إصدار ويندوز المستقر. احتفظ بنسخة احتياطية مستقلة قبل التجربة.

## الانتقال من التجربة الأولى

1. ارجع إلى المكتبة في تطبيق الهاتف القديم وزامنها. على الكمبيوتر اضغط «مزامنة الآن» وتأكد أن آخر تعديلاتك موجودة. احفظ مفتاح الاسترداد في مكان آمن.
2. أغلق نسخة ويندوز القديمة وفك ضغط النسخة الجديدة في مجلد مستقل. شغّل Habka Preview.exe من حساب ويندوز نفسه. إذا كانت المكتبة مرتبطة بالفعل، لا تحتاج إلى تفعيل آخر.
3. لكل مستخدم جديد نسخة خاصة تضم ملف Habka.invite بجوار البرنامج. افتح الإعدادات من المكتبة ثم «مزامنة الأجهزة» واضغط «تفعيل المزامنة». لا تنشر الملف أو الأرشيف الخاص. الدعوة صالحة لمكتبة واحدة فقط. استخدم حساب ويندوز منفصلًا لكل شخص.
4. على أندرويد يتثبّت التطبيق الجديد بجوار القديم لأن مفتاح التوقيع مختلف. تستطيع الكتابة محليًا من البداية. لربط الجهاز، اضغط «ربط هاتف أندرويد» على الكمبيوتر، ثم امسح الرمز من الهاتف وطابق الرمز الظاهر على الجهازين قبل الموافقة. لا تحذف القديم قبل التأكد من انتقال كتاباتك.
5. ارجع لمكتبة الهاتف لرفع التغييرات، ثم زامن الكمبيوتر يدويًا أو فعّل المزامنة الدورية أثناء عرض المكتبة. بعد تأكيد الكمبيوتر، زامن الهاتف لتحديث حالة الاستلام. عند انقطاع الاتصال تبقى التعديلات على الهاتف. العمل في الخلفية أثناء إغلاق التطبيق غير متاح.
6. لفتح مكتبة على كمبيوتر جديد اختر استرداد مكتبة سابقة من ملف مستخدم فارغ وأدخل مفتاح الاسترداد. فصل هاتف يمنع طلباته التالية ولا يمحو النسخ المحلية.

## Scope

The phone supports projects, sections, rich text, chapters, notes, research, inline images, profiles, portraits, links, map positions and plain-text Word export. Canvas boards, PDFs, trash, independent references, revision history and user preferences are not synced. Desktop and Android editing is asynchronous. Use the matching Windows build to process mobile changes. The old Windows client does not understand the new queue. Missing projects can block synchronization until restored. Keep independent backups. The relay accepts up to 12,000,000 characters per encrypted snapshot, including pending changes.

The desktop holds an owner token. A paired phone receives an independent device token and shared encryption key. Revocation does not rotate the shared key. The server sees metadata and payload sizes. The Windows SQLite library is not encrypted. Android wraps the local data key with Android Keystore. This prototype has not received independent security review.

## Build

Run npm ci. Supply VITE_HABKA_URL and VITE_HABKA_KEY locally for the desktop. Apply sync/setup.sql once in a dedicated Supabase project. Store only the lowercase SHA-256 hex digest of each single-use 32-byte base64 invitation string in habka_private.activations. Provide the original invitation privately with its intended desktop build. Never commit it.

Run npm run preview:windows for Windows. Run npm run android and then ./gradlew assembleRelease from android with JDK 21 and Android SDK 35. Sign the unsigned APK locally with the same private key for subsequent updates. Android gets the public configuration during QR pairing. Run node --test tests/mobile.test.cjs tests/sync.test.cjs for offline round trips, recovery, access and conflict tests.
