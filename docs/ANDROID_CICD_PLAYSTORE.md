# คู่มือตั้งค่า Android CI/CD อัปโหลดขึ้น Google Play Store อัตโนมัติ

โปรเจกต์นี้ตั้งค่า GitHub Actions ไว้ที่ `.github/workflows/android-playstore.yml` ร่วมกับ Expo Config Plugin (`plugins/withAndroidNativeExtras.js`) เพื่อให้ CI สร้างโฟลเดอร์ `android/` พร้อมโค้ด Native ทั้งหมด (`LocalNotificationModule`, `InAppUpdateModule`, Notification Channel `news_alerts`, Release Signing) แล้ว build `.aab` อัปโหลดขึ้น Google Play Console ได้อัตโนมัติ

---

## ขั้นตอนที่ 1: สร้าง Google Play Service Account JSON (ทำครั้งเดียว)

1. เข้า **Google Cloud Console** (โปรเจกต์ที่ผูกกับ Play Console) -> **APIs & Services** -> **Library**
   - ค้นหาและกด Enable **Google Play Android Developer API**
2. ไปที่ **IAM & Admin** -> **Service Accounts** -> **Create Service Account**
   - ตั้งชื่อ เช่น `github-playstore-deployer`
   - กดเข้าไปที่ Service Account -> แท็บ **Keys** -> **Add Key** -> **Create new key** -> เลือก **JSON** (จะได้ไฟล์ `.json` ดาวน์โหลดลงเครื่อง)
   - คัดลอกอีเมลของ Service Account (เช่น `github-playstore-deployer@xxx.iam.gserviceaccount.com`)
3. เข้า **Google Play Console** -> **Users and permissions** -> **Invite new users**
   - วางอีเมลของ Service Account
   - แท็บ **App permissions**: เลือกแอป **Thailand News - ข่าวไทย** (`com.pongploydev.technewsth.app`)
   - เปิดสิทธิ์ภายใต้ **Releases**:
     - `Release to testing tracks`
     - `Release to production, exclude devices, and use Play App Signing`
     - `Manage testing tracks and edit tester lists`
   - กด **Invite user** -> **Send invite**

---

## ขั้นตอนที่ 2: เพิ่ม GitHub Repository Secrets

เข้าไปที่ GitHub Repo -> **Settings** -> **Secrets and variables** -> **Actions** -> **New repository secret** แล้วเพิ่มค่าต่อไปนี้:

| Secret Name | ค่าที่ต้องใส่ |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | ค่า Base64 ของไฟล์ `android/app/upload.keystore` (ดูคำสั่งด้านล่าง) |
| `ANDROID_KEY_ALIAS` | Alias ของ Keystore (ดูจาก `MYAPP_UPLOAD_KEY_ALIAS` ใน `android/gradle.properties`) |
| `ANDROID_STORE_PASSWORD` | รหัสผ่าน Store (ดูจาก `MYAPP_UPLOAD_STORE_PASSWORD`) |
| `ANDROID_KEY_PASSWORD` | รหัสผ่าน Key (ดูจาก `MYAPP_UPLOAD_KEY_PASSWORD`) |
| `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` | เนื้อหา JSON ทั้งไฟล์จากขั้นตอนที่ 1 |
| `EXPO_PUBLIC_SUPABASE_URL` | URL ของ Supabase จากไฟล์ `.env` |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Anon Key ของ Supabase จากไฟล์ `.env` |
| `EXPO_PUBLIC_RSS_FEED_URL` | *(ไม่บังคับ)* ค่าดีฟอลต์คือ `https://www.blognone.com/atom.xml` |
| `EXPO_PUBLIC_RSS_PROXY_URL` | *(ไม่บังคับ)* Proxy URL ถ้าใช้งาน |

### คำสั่งแปลง `upload.keystore` เป็น Base64 บน Mac
```bash
base64 -i android/app/upload.keystore | tr -d '\n' | pbcopy
```
*(คำสั่งนี้จะคัดลอกค่า Base64 ลงคลิปบอร์ดให้ทันที สามารถวางใน `ANDROID_KEYSTORE_BASE64` ได้เลย)*

---

## ขั้นตอนที่ 3: วิธีสั่ง Build & อัปโหลดขึ้น Play Store

> **สำคัญ:** ทุกครั้งที่จะอัปโหลดเวอร์ชันใหม่ขึ้น Play Store ต้องให้ค่า `expo.android.versionCode` ใน `app.json` **มากกว่าเวอร์ชันล่าสุดบน Play Console เสมอ** (หรือใส่ค่าใหม่ในช่อง `version_code_override` ตอนกดรันมือ)

### วิธีที่ 1: กดรันเองบน GitHub (แนะนำ — เลือก Track ได้)
1. ไปที่แท็บ **Actions** บน GitHub -> เลือก **Android Build & Play Store Release**
2. กด **Run workflow**
3. เลือก Branch ที่ต้องการ (เช่น `main` หรือ branch ปัจจุบัน)
4. เลือก:
   - `track`: `internal` (แนะนำเทสต์ก่อน) / `alpha` / `beta` / `production`
   - `release_status`: `completed` (ปล่อยเข้า track ทันที) หรือ `draft` (อัปขึ้นเป็นฉบับร่างไว้กดปล่อยเองใน Play Console)
   - `version_code_override`: เว้นว่างเพื่อใช้ค่าจาก `app.json` หรือพิมพ์เลขใหม่ (เช่น `17`)
   - `skip_play_upload`: ติ๊ก `true` หากต้องการทดสอบ build แล้วโหลดไฟล์ `.aab` จาก GitHub Artifacts อย่างเดียวโดยยังไม่ส่งขึ้น Play Store

### วิธีที่ 2: สั่งอัตโนมัติด้วยการ Push Tag
1. อัปเดต `version` และ `android.versionCode` ใน `app.json` แล้ว commit
2. สร้างและ push tag ที่ขึ้นต้นด้วย `v`:
   ```bash
   git tag v1.0.10
   git push origin v1.0.10
   ```
3. GitHub Actions จะ build `.aab` และอัปโหลดขึ้น Track **`internal`** ให้อัตโนมัติ (สามารถ Promote จาก Internal -> Production ใน Play Console ได้เลย)
