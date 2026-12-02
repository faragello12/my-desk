# Mohamed Workdesk على Vercel

لوحة الشغل العربية بالوضع الداكن، مع صفحة دخول بكلمة مرور واحدة. حسابات العملاء والمشروعات والمهام والحملات والقوالب محفوظة في قاعدة بيانات واحدة. كل جهاز يقرأ البيانات عند فتح اللوحة أو تحديث الصفحة.

## النشر

1. فك ضغط المشروع. ارفعه إلى مستودع GitHub خاص، بحيث يظهر `vercel.json` و`package.json` في جذر المستودع، ثم اعمل Import للمستودع من Vercel. استخدم Framework Preset = Other لو طلب منك تختار.
2. من [Upstash Console](https://console.upstash.com/) اعمل Redis database خاصة بالمشروع. انسخ REST URL وREST Token بصلاحية كتابة من تبويب REST API.
3. في صفحة إعداد مشروع Vercel، أضف المتغيرات دي تحت Environment Variables لبيئة Production.

| المتغير | القيمة |
| --- | --- |
| `WORKDESK_PASSWORD` | باسوورد قوي وفريد تختاره للدخول، 12 حرف على الأقل |
| `WORKDESK_SESSION_SECRET` | مفتاح عشوائي مستقل، 32 حرف على الأقل. ولّده بالأمر تحت الجدول |
| `UPSTASH_REDIS_REST_URL` | عنوان HTTPS لقاعدة Redis |
| `UPSTASH_REDIS_REST_TOKEN` | التوكن اللي بيسمح بالقراءة والكتابة |

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

4. اضغط **Deploy**. لو أضفت المتغيرات بعد أول نشر، اعمل **Redeploy** عشان النسخة الجديدة تستخدمها. افتح رابط Production اللي Vercel هيطلّعه من الموبايل والكمبيوتر واستخدم نفس الباسوورد.
5. عشان تتأكد إن المزامنة شغالة، أضف مهمة من جهاز وافتح اللوحة أو حدّثها من الجهاز التاني. صفحة الدخول بتظهر في نافذة خاصة قبل إدخال الباسوورد.

القيم السرية مكانها إعدادات Vercel. الملف `.env.example` فيه أسماء المتغيرات. بيانات التجربة ممكن تمسحها من أسفل لوحة التحكم. استخدم قاعدة منفصلة لو هتشغّل بيئة Preview جنب Production.

مراجع [إعدادات مشروع Vercel](https://vercel.com/docs/project-configuration/vercel-json) و[متغيرات Vercel](https://vercel.com/docs/environment-variables) و[Upstash REST API](https://upstash.com/docs/redis/features/restapi).

## نقل بيانات نسخة HTML القديمة

لو دخلت بيانات في الملف القديم، انقلها قبل أول تعديل على الموقع الجديد.

1. افتح ملف HTML القديم في نفس المتصفح ومن نفس مكانه المعتاد. افتح Console من DevTools وشغّل الكود ده لتنزيل نسخة JSON من بياناتك.

```js
const backup = localStorage.getItem("mohamed-workdesk.workspace.v1");
if (!backup) throw new Error("لا توجد بيانات محفوظة في هذه النسخة.");
const url = URL.createObjectURL(new Blob([backup], { type: "application/json" }));
const link = document.createElement("a");
link.href = url;
link.download = "Workdesk-backup.json";
link.click();
setTimeout(() => URL.revokeObjectURL(url), 1000);
```

2. سجّل الدخول للموقع الجديد. في أسفل لوحة التحكم اضغط **استيراد بيانات النسخة القديمة** واختار ملف `Workdesk-backup.json`. الاستيراد متاح قبل أول حفظ في مساحة العمل الجديدة.
