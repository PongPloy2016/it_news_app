-- ==============================================================================
-- TechThaiNews / IT News App - Supabase Migration Script
-- ควบคุมการเปิด/ปิด หน้าปรับแต่งหน้าแรก (Home Customizer Modal) และวิดเจ็ตหน้าแรกผ่าน Remote Config
--
-- วิธีใช้งาน:
-- 1. ไปที่ Supabase Dashboard -> https://supabase.com/dashboard/project/zpigezwdsjelwvdpyahb/sql/new
-- 2. คัดลอกคำสั่งที่ต้องการด้านล่างนี้ไปวาง แล้วกดปุ่ม "Run"
-- ==============================================================================

-- ขั้นตอนที่ 1: เพิ่มคอลัมน์ควบคุมในตาราง app_settings (รันครั้งแรกเพียงครั้งเดียว)
ALTER TABLE public.app_settings
ADD COLUMN IF NOT EXISTS home_customizer_enabled BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS home_ticker_enabled BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS home_hero_enabled BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS home_quick_nav_enabled BOOLEAN DEFAULT true;


-- ==============================================================================
-- ตัวเลือกที่ A: "ปิดการใช้งาน" หน้าปรับแต่งหน้าแรก (ซ่อนปุ่มและหน้าต่างปรับแต่งทั้งหมด)
-- ==============================================================================
UPDATE public.app_settings
SET
  home_customizer_enabled = false,
  updated_at = timezone('utc'::text, now())
WHERE id = 'default';


-- ==============================================================================
-- ตัวเลือกที่ B: "เปิดการใช้งาน" หน้าปรับแต่งหน้าแรกตามปกติ (Default)
-- (ปลดคอมเมนต์คำสั่งด้านล่างเมื่อต้องการเปิดกลับมาใช้งาน)
-- ==============================================================================
-- UPDATE public.app_settings
-- SET
--   home_customizer_enabled = true,
--   home_ticker_enabled = true,
--   home_hero_enabled = true,
--   home_quick_nav_enabled = true,
--   updated_at = timezone('utc'::text, now())
-- WHERE id = 'default';


-- ==============================================================================
-- ตรวจสอบสถานะการตั้งค่าปัจจุบัน
-- ==============================================================================
SELECT
  id,
  home_customizer_enabled,
  home_ticker_enabled,
  home_hero_enabled,
  home_quick_nav_enabled,
  updated_at
FROM public.app_settings
WHERE id = 'default';

