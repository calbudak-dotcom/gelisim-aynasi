-- ============================================================================
-- Gelişim Aynası — Çekirdek Profiller ve Veli-Öğrenci Bağlantı Tabloları
-- Tekrar çalıştırılabilir (idempotent) migration
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  role text NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'parent', 'coach')),
  exam_track text CHECK (exam_track IS NULL OR exam_track IN ('YKS_SAY', 'YKS_EA', 'YKS_SOZ', 'YKS_DIL', 'LGS')),
  grade_level text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.parent_student_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT parent_student_links_unique UNIQUE (parent_id, student_id),
  CONSTRAINT parent_student_links_distinct CHECK (parent_id <> student_id)
);

CREATE INDEX IF NOT EXISTS idx_profiles_role
  ON public.profiles (role);

CREATE INDEX IF NOT EXISTS idx_parent_student_links_parent
  ON public.parent_student_links (parent_id);

CREATE INDEX IF NOT EXISTS idx_parent_student_links_student
  ON public.parent_student_links (student_id);

-- RLS sonsuz döngüsünü önlemek için SECURITY DEFINER rol yardımcı fonksiyonu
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

REVOKE ALL ON FUNCTION public.current_user_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated;

-- Veli-öğrenci bağlantısını çapraz tablo RLS döngüsü olmadan kontrol eden yardımcı fonksiyon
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

REVOKE ALL ON FUNCTION public.is_parent_of(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_parent_of(uuid) TO authenticated;

-- Güncelleme zamanı tetikleyicisi
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_set_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_set_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Authenticated rolü için temel tablo izinleri (satır erişimi RLS ile sınırlıdır)
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.parent_student_links TO authenticated;

-- Zorunlu RLS aktivasyonu
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parent_student_links ENABLE ROW LEVEL SECURITY;

-- Profiles RLS politikaları
DROP POLICY IF EXISTS "profiles_select_self" ON public.profiles;
CREATE POLICY "profiles_select_self"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (id = auth.uid());

DROP POLICY IF EXISTS "profiles_select_coach_all" ON public.profiles;
CREATE POLICY "profiles_select_coach_all"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (public.current_user_role() = 'coach');

DROP POLICY IF EXISTS "profiles_select_parent_linked_students" ON public.profiles;
CREATE POLICY "profiles_select_parent_linked_students"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (public.is_parent_of(id));

DROP POLICY IF EXISTS "profiles_update_self_name_only" ON public.profiles;
CREATE POLICY "profiles_update_self_name_only"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    AND role = public.current_user_role()
  );

DROP POLICY IF EXISTS "profiles_manage_coach" ON public.profiles;
DROP POLICY IF EXISTS "profiles_insert_coach" ON public.profiles;
CREATE POLICY "profiles_insert_coach"
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (public.current_user_role() = 'coach');

DROP POLICY IF EXISTS "profiles_update_coach" ON public.profiles;
CREATE POLICY "profiles_update_coach"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (public.current_user_role() = 'coach')
  WITH CHECK (public.current_user_role() = 'coach');

DROP POLICY IF EXISTS "profiles_delete_coach" ON public.profiles;
CREATE POLICY "profiles_delete_coach"
  ON public.profiles
  FOR DELETE
  TO authenticated
  USING (public.current_user_role() = 'coach');

-- Parent-Student Links RLS politikaları
DROP POLICY IF EXISTS "parent_links_select_related" ON public.parent_student_links;
CREATE POLICY "parent_links_select_related"
  ON public.parent_student_links
  FOR SELECT
  TO authenticated
  USING (
    parent_id = auth.uid()
    OR student_id = auth.uid()
    OR public.current_user_role() = 'coach'
  );

DROP POLICY IF EXISTS "parent_links_manage_coach" ON public.parent_student_links;
CREATE POLICY "parent_links_manage_coach"
  ON public.parent_student_links
  FOR ALL
  TO authenticated
  USING (public.current_user_role() = 'coach')
  WITH CHECK (public.current_user_role() = 'coach');
