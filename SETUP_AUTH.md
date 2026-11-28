# 🔐 دليل إعداد وتفعيل تسجيل الدخول الحقيقي (OAuth2) لموقع «نُور القرآن»

هذا الدليل يشرح لك بالتفصيل والخطوات العملية كيفية الحصول على مفاتيح الربط الرسمية لـ **Google** و **Discord** و **Facebook** ووضعها في ملف `.env` لتفعيل تسجيل الدخول الحقيقي بالحسابات الفعلية للمستخدمين.

---

## 📌 روابط إعادة التوجيه المعتمدة (Redirect URIs) الخاصة بموقعك

عند إنشاء أي تطبيق في المنصات الثلاث، سيطلب منك إدخال **Redirect URI** أو **Callback URL**. استخدم الروابط التالية بدقة:

| المزود | رابط إعادة التوجيه الرسمي (Redirect URI) |
| :--- | :--- |
| **Google** | `http://localhost:8089/api/auth/google/callback` |
| **Discord** | `http://localhost:8089/api/auth/discord/callback` |
| **Facebook** | `http://localhost:8089/api/auth/facebook/callback` |

> 💡 **ملاحظة للإنتاج (Production):** عند رفع موقعك على نطاقك الخاص (مثلاً: `https://noor-quran.com`)، فقط استبدل `http://localhost:8089` بنطاقك المباشر في المنصات وفي ملف `.env`.

---

## 1️⃣ تفعيل تسجيل الدخول عبر Google (Google Cloud Console)

1. ادخل إلى **[Google Cloud Console](https://console.cloud.google.com/)**.
2. أنشئ مشروعاً جديداً باسم **Noor Al-Quran** أو اختر مشروعك الحالي.
3. من القائمة الجانبية، اذهب إلى: **APIs & Services** ثم **OAuth consent screen**.
   - اختر نوع المستخدم: **External** (خارجي).
   - اكتب اسم التطبيق: `نور القرآن` وبريدك الإلكتروني.
   - في شاشة الـ Scopes، أضف: `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile`.
4. اذهب إلى: **APIs & Services** ثم **Credentials**.
   - اضغط على **+ CREATE CREDENTIALS** واختر **OAuth client ID**.
   - نوع التطبيق (Application type): اختر **Web application**.
   - الاسم: `Noor Al-Quran Web`.
   - في قسم **Authorized JavaScript origins** أضف:
     `http://localhost:8089`
   - في قسم **Authorized redirect URIs** أضف الرابط بدقة:
     `http://localhost:8089/api/auth/google/callback`
   - اضغط **CREATE**.
5. ستظهر لك نافذة تحتوي على **Client ID** و **Client Secret**.
6. انسخهما وضعهما في ملف `.env` كالتالي:
   ```env
   GOOGLE_CLIENT_ID=xxxxxxxxxxxx-xxxxxxxxxxxxxxxx.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=GOCSPX-xxxxxxxxxxxxxxxxxxxxxxxx
   ```

---

## 2️⃣ تفعيل تسجيل الدخول عبر Discord (Discord Developer Portal)

1. ادخل إلى **[Discord Developer Portal](https://discord.com/developers/applications)** وسجل دخولك بحساب Discord.
2. اضغط على زر **New Application** في الأعلى واكتب الاسم: `Noor Al-Quran`.
3. من القائمة الجانبية، اضغط على **OAuth2**:
   - في قسم **Redirects**، اضغط على **Add Redirect**.
   - الصق الرابط التالي بدقة:
     `http://localhost:8089/api/auth/discord/callback`
   - اضغط **Save Changes** بالأسفل.
4. في نفس الصفحة (OAuth2 General):
   - انسخ **Client ID**.
   - اضغط على **Reset Secret** لإنشاء ونسخ **Client Secret**.
5. ضعهما في ملف `.env` كالتالي:
   ```env
   DISCORD_CLIENT_ID=130812345678901234
   DISCORD_CLIENT_SECRET=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
   ```

---

## 3️⃣ تفعيل تسجيل الدخول عبر Facebook (Meta for Developers)

1. ادخل إلى **[Meta for Developers](https://developers.facebook.com/apps/)** وسجل دخولك بحساب Facebook.
2. اضغط على **Create App** (إنشاء تطبيق).
3. اختر نوع الاستخدام: **Consumer** أو **Authenticate and request data from users with Facebook Login**.
4. اكتب اسم التطبيق: `نور القرآن` وأكمل الإنشاء.
5. من لوحة التحكم، أضف منتج **Facebook Login** بالضغط على **Set Up**.
6. اذهب إلى **Facebook Login** من القائمة الجانبية -> **Settings**:
   - في حقل **Valid OAuth Redirect URIs** أضف:
     `http://localhost:8089/api/auth/facebook/callback`
   - اضغط **Save Changes**.
7. اذهب إلى **App settings** -> **Basic** من القائمة الجانبية:
   - ستجد **App ID** (معرف التطبيق).
   - ستجد **App Secret** (مفتاح التطبيق السري) - اضغط Show لإظهاره.
8. ضعهما في ملف `.env` كالتالي:
   ```env
   FACEBOOK_APP_ID=849201948201948
   FACEBOOK_APP_SECRET=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
   ```

---

## 🛡️ معايير الأمان المطبقة في النظام
- **لا توجد أي أسرار (Secrets) في واجهة العميل (Frontend)**: جميع طلبات تبادل الرموز تتم بالكامل داخل خادم Node.js.
- **حماية كاملة ضد هجمات CSRF**: يتم توليد رمز State فريد ومشفر لكل طلب تسجيل دخول ويتم التحقق منه قبل استلام بيانات الحساب.
- **جلسات مشفرة وآمنة**: يتم تخزين رمز الجلسة في ملف تعريف ارتباط **HttpOnly** و **SameSite=Lax** غير قابل للوصول عبر سكربتات XSS الخبيثة.
- **مزامنة سحابية تلقائية**: بمجرد تسجيل الدخول، تتم مزامنة المفضلة وآخر موضع قراءة والسبحة والإعدادات تلقائياً مع حساب المستخدم.
