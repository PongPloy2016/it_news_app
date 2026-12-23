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

> **จัดการ `versionCode` อัตโนมัติ:** Workflow จะคำนวณ `versionCode = max(app.json, 18 + github.run_number)` ให้อัตโนมัติทุกรอบ เพื่อไม่ให้ซ้ำกับเวอร์ชันเดิมบน Play Console (หรือใส่เลขเองในช่อง `version_code_override` ตอนกดรันมือได้)

### วิธีที่ 1: อัตโนมัติเมื่อ Push / Merge เข้า `main` (แนะนำ)
- ทุกครั้งที่มีการ `push` หรือ Merge PR เข้า branch **`main`** (ที่มีการแก้ไขโค้ดแอป ไม่นับแก้เฉพาะ `docs/`, `README.md`, `scripts/`, `supabase/`)
- GitHub Actions จะทำงานอัตโนมัติ: `typecheck` -> `expo prebuild` -> `bundleRelease` -> อัปโหลด `.aab` ขึ้น **`production`** ทันที

### วิธีที่ 2: กดรันเองบน GitHub (เลือก Track ได้)
1. ไปที่แท็บ **Actions** บน GitHub -> เลือก **Android Build & Play Store Release**
2. กด **Run workflow**
3. เลือก Branch ที่ต้องการ (เช่น `main`) และเลือก:
   - `track`: `production` (ค่าเริ่มต้น) / `internal` / `alpha` / `beta`
   - `release_status`: `completed` หรือ `draft`
   - `version_code_override`: เว้นว่างเพื่อใช้ค่าอัตโนมัติ หรือพิมพ์เลขที่ต้องการเอง
   - `skip_play_upload`: ติ๊ก `true` หากต้องการทดสอบ build แล้วโหลดไฟล์ `.aab` จาก GitHub Artifacts อย่างเดียวโดยยังไม่ส่งขึ้น Play Store

### วิธีที่ 3: สั่งด้วยการสร้าง GitHub Release
เมื่อกด **Publish release** บนหน้า GitHub Releases Workflow จะทำงานและอัปโหลดขึ้น Track **`production`** ให้อัตโนมัติเช่นกันครับ
