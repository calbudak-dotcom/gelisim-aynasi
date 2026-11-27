-- ============================================================================
-- Gelişim Aynası — Veli Haftalık Gözlem Formu Tablosu
-- 100 Puanlık Model / Sütun 2: Veli Haftalık Gözlemleri (0..20 ham -> 0..15 ağırlıklı)
-- Tekrar çalıştırılabilir (idempotent) migration
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.parent_weekly_observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  parent_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  week_start_date date NOT NULL,

  -- 4 Gözlem Kriteri (her biri 0..5 tam sayı)
  study_routine_score integer NOT NULL
    CHECK (study_routine_score BETWEEN 0 AND 5),
  focus_attention_score integer NOT NULL
    CHECK (focus_attention_score BETWEEN 0 AND 5),
  screen_sleep_discipline_score integer NOT NULL
    CHECK (screen_sleep_discipline_score BETWEEN 0 AND 5),
  motivation_mood_score integer NOT NULL
    CHECK (motivation_mood_score BETWEEN 0 AND 5),

  -- Hesaplanan Puanlar (0..20 ham, 100 puanlık modelde 0..15 ağırlıklı)
  raw_score integer NOT NULL
    CHECK (raw_score BETWEEN 0 AND 20),
  weighted_score numeric(4,2) NOT NULL
    CHECK (weighted_score >= 0 AND weighted_score <= 15),

  -- Nitel Veli Gözlemi ve Koç Destek Talebi
  parent_note text,
  support_needed boolean NOT NULL DEFAULT false,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT parent_weekly_observations_unique
    UNIQUE (student_id, week_start_date, parent_id)
);

-- Performans indeksleri
CREATE INDEX IF NOT EXISTS idx_parent_weekly_obs_student_week
  ON public.parent_weekly_observations (student_id, week_start_date DESC);

CREATE INDEX IF NOT EXISTS idx_parent_weekly_obs_parent_week
  ON public.parent_weekly_observations (parent_id, week_start_date DESC);

CREATE INDEX IF NOT EXISTS idx_parent_weekly_obs_week_start
  ON public.parent_weekly_observations (week_start_date DESC);

-- Güncelleme zamanı tetikleyicisi
DROP TRIGGER IF EXISTS trg_parent_weekly_observations_set_updated_at
  ON public.parent_weekly_observations;
CREATE TRIGGER trg_parent_weekly_observations_set_updated_at
  BEFORE UPDATE ON public.parent_weekly_observations
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- authenticated ve service_role rolleri için kalıcı şema ve tablo izinleri
-- (authenticated için satır bazlı erişim kuralları RLS politikaları tarafından zorunlu kılınır)
GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.parent_weekly_observations TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.parent_weekly_observations TO service_role;

-- Zorunlu RLS aktivasyonu
ALTER TABLE public.parent_weekly_observations ENABLE ROW LEVEL SECURITY;

-- 1) Öğrenci: yalnızca kendisi hakkında girilen haftalık veli gözlemlerini salt-okunur okur
DROP POLICY IF EXISTS "parent_obs_student_select_own" ON public.parent_weekly_observations;
CREATE POLICY "parent_obs_student_select_own"
  ON public.parent_weekly_observations
  FOR SELECT
  TO authenticated
  USING (student_id = auth.uid());

-- 2) Veli: yalnızca kendisine bağlı öğrenciler için kendi kayıtlarını okur, ekler ve günceller
DROP POLICY IF EXISTS "parent_obs_parent_select_own" ON public.parent_weekly_observations;
CREATE POLICY "parent_obs_parent_select_own"
  ON public.parent_weekly_observations
  FOR SELECT
  TO authenticated
  USING (
    parent_id = auth.uid()
    AND public.is_parent_of(student_id)
  );

DROP POLICY IF EXISTS "parent_obs_parent_insert_own" ON public.parent_weekly_observations;
CREATE POLICY "parent_obs_parent_insert_own"
  ON public.parent_weekly_observations
  FOR INSERT
  TO authenticated
  WITH CHECK (
    parent_id = auth.uid()
    AND public.current_user_role() = 'parent'
    AND public.is_parent_of(student_id)
  );

DROP POLICY IF EXISTS "parent_obs_parent_update_own" ON public.parent_weekly_observations;
CREATE POLICY "parent_obs_parent_update_own"
  ON public.parent_weekly_observations
  FOR UPDATE
  TO authenticated
  USING (
    parent_id = auth.uid()
    AND public.current_user_role() = 'parent'
    AND public.is_parent_of(student_id)
  )
  WITH CHECK (
    parent_id = auth.uid()
    AND public.current_user_role() = 'parent'
    AND public.is_parent_of(student_id)
  );

-- 3) Koç (Cüneyt Hocam): tüm öğrencilerin veli gözlemlerini okur ve yönetir
DROP POLICY IF EXISTS "parent_obs_coach_all" ON public.parent_weekly_observations;
CREATE POLICY "parent_obs_coach_all"
  ON public.parent_weekly_observations
  FOR ALL
  TO authenticated
  USING (public.current_user_role() = 'coach')
  WITH CHECK (public.current_user_role() = 'coach');
