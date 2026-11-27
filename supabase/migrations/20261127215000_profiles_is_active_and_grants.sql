-- ============================================================================
-- Gelişim Aynası — profiles.is_active Sütunu ve Kalıcı authenticated İzinleri
-- Tekrar çalıştırılabilir (idempotent) migration
-- ============================================================================

-- 1. Öğrenci / kullanıcı aktiflik durumu sütunu
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS idx_profiles_role_active
  ON public.profiles (role, is_active);

-- 2. RLS yardımcı fonksiyonları (SECURITY DEFINER ile sonsuz döngü önlenir)
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_role text;
BEGIN
  SELECT p.role
  INTO v_role
  FROM public.profiles p
  WHERE p.id = auth.uid()
  LIMIT 1;

  RETURN v_role;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_parent_of(target_student_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM public.parent_student_links psl
    WHERE psl.parent_id = auth.uid()
      AND psl.student_id = target_student_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.current_user_is_active()
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_is_active boolean;
BEGIN
  SELECT p.is_active
  INTO v_is_active
  FROM public.profiles p
  WHERE p.id = auth.uid()
  LIMIT 1;

  RETURN COALESCE(v_is_active, false);
END;
$$;

REVOKE ALL ON FUNCTION public.current_user_role() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_parent_of(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.current_user_is_active() FROM PUBLIC;

-- 3. Self-update RLS politikasında role ve is_active koruması
DROP POLICY IF EXISTS "profiles_update_self_name_only" ON public.profiles;
CREATE POLICY "profiles_update_self_name_only"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    AND role = public.current_user_role()
    AND is_active = public.current_user_is_active()
  );

-- Veli profil okuma politikası da döngüsüz yardımcı fonksiyonu kullanır
DROP POLICY IF EXISTS "profiles_select_parent_linked_students" ON public.profiles;
CREATE POLICY "profiles_select_parent_linked_students"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (public.is_parent_of(id));

-- 4. authenticated ve service_role rolleri için kalıcı şema, tablo ve fonksiyon izinleri
--    (authenticated için satır bazlı erişim kuralları RLS politikaları tarafından zorunlu kılınır)
GRANT USAGE ON SCHEMA public TO authenticated, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.parent_student_links TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.daily_checkins TO authenticated;

GRANT ALL PRIVILEGES ON TABLE public.profiles TO service_role;
GRANT ALL PRIVILEGES ON TABLE public.parent_student_links TO service_role;
GRANT ALL PRIVILEGES ON TABLE public.daily_checkins TO service_role;

GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_parent_of(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.current_user_is_active() TO authenticated, service_role;
