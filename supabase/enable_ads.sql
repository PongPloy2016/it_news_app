-- ==============================================================================
-- TechThaiNews / IT News App - Supabase Migration Script
-- เปิดใช้งานระบบโฆษณา AdMob และอัปเดตรหัส Ad Unit ID ให้ถูกต้องตรงกับ AdMob Console
--
-- วิธีใช้งาน:
-- 1. ไปที่ Supabase Dashboard -> https://supabase.com/dashboard/project/zpigezwdsjelwvdpyahb/sql/new
-- 2. คัดลอกคำสั่งด้านล่างนี้ไปวาง แล้วกดปุ่ม "Run"
-- ==============================================================================

UPDATE public.app_settings
SET
  ads_enabled = true,
  banner_ads_enabled = true,
  interstitial_ads_enabled = true,
  interstitial_interval_clicks = 4,
  interstitial_min_delay_sec = 60,
  admob_banner_id_android = 'ca-app-pub-4252101594093237/5342640132',
  admob_interstitial_id_android = 'ca-app-pub-4252101594093237/7473979454',
  updated_at = timezone('utc'::text, now())
WHERE id = 'default';

-- ตรวจสอบผลลัพธ์
SELECT
  id,
  ads_enabled,
  banner_ads_enabled,
  interstitial_ads_enabled,
  admob_banner_id_android,
  admob_interstitial_id_android,
  updated_at
FROM public.app_settings
WHERE id = 'default';

