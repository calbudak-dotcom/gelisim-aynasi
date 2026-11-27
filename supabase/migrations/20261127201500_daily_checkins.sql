-- ============================================================================
-- Gelişim Aynası — Günlük Hedef, Sabah Katılımı ve Ekran Süresi Takip Tablosu
-- 100 Puanlık Model / Sütun 1: Öğrenci Günlük Hedefleri
-- Tekrar çalıştırılabilir (idempotent) migration
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.daily_checkins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Europe/Istanbul')::date,

  -- 1. 06:00 Her Sabah Motivasyon Katılımı
  morning_motivation_attended boolean NOT NULL DEFAULT false,
  morning_checkin_at timestamptz,

  -- 2. 06:30 Günlük Çalışma Planı ve Telefon Ekran Süresi Bildirimi
  daily_goal_text text,
  planned_study_minutes integer
    CHECK (planned_study_minutes IS NULL OR (planned_study_minutes >= 0 AND planned_study_minutes <= 1440)),
  screen_time_minutes integer
    CHECK (screen_time_minutes IS NULL OR (screen_time_minutes >= 0 AND screen_time_minutes <= 1440)),
  plan_submitted_at timestamptz,

  -- 3. 22:30 Akşam Tamamlanma Yüzdesi ve Çalışma Raporu
  completion_percent integer
    CHECK (completion_percent IS NULL OR (completion_percent BETWEEN 0 AND 100)),
  actual_study_minutes integer
    CHECK (actual_study_minutes IS NULL OR (actual_study_minutes >= 0 AND actual_study_minutes <= 1440)),
  evening_reflection text,
  evening_submitted_at timestamptz,

  -- 4. 100 Puanlık Sütun Puanı ve Koç (Cüneyt Hocam) İncelemesi
  auto_daily_score integer NOT NULL DEFAULT 0
    CHECK (auto_daily_score BETWEEN 0 AND 100),
  coach_adjusted_score integer
    CHECK (coach_adjusted_score IS NULL OR (coach_adjusted_score BETWEEN 0 AND 100)),
  coach_note text,
  coach_reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  coach_reviewed_at timestamptz,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT daily_checkins_student_date_unique UNIQUE (student_id, target_date)
);

-- Tarih ve öğrenci bazlı performans indeksleri
CREATE INDEX IF NOT EXISTS idx_daily_checkins_student_date
  ON public.daily_checkins (student_id, target_date DESC);

CREATE INDEX IF NOT EXISTS idx_daily_checkins_student_created
  ON public.daily_checkins (student_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_daily_checkins_target_date
  ON public.daily_checkins (target_date DESC);

-- Güncelleme zamanı tetikleyicisi
DROP TRIGGER IF EXISTS trg_daily_checkins_set_updated_at ON public.daily_checkins;
CREATE TRIGGER trg_daily_checkins_set_updated_at
  BEFORE UPDATE ON public.daily_checkins
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Öğrencinin koç değerlendirme alanlarını kendi kendine değiştirmesini önleyen koruma
CREATE OR REPLACE FUNCTION public.guard_daily_checkins_coach_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_role text;
BEGIN
  actor_role := public.current_user_role();

  IF actor_role IS DISTINCT FROM 'coach' THEN
    IF TG_OP = 'INSERT' THEN
      NEW.coach_adjusted_score := NULL;
      NEW.coach_note := NULL;
      NEW.coach_reviewed_by := NULL;
      NEW.coach_reviewed_at := NULL;
    ELSIF TG_OP = 'UPDATE' THEN
      NEW.coach_adjusted_score := OLD.coach_adjusted_score;
      NEW.coach_note := OLD.coach_note;
      NEW.coach_reviewed_by := OLD.coach_reviewed_by;
      NEW.coach_reviewed_at := OLD.coach_reviewed_at;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_daily_checkins_guard_coach_fields ON public.daily_checkins;
CREATE TRIGGER trg_daily_checkins_guard_coach_fields
  BEFORE INSERT OR UPDATE ON public.daily_checkins
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_daily_checkins_coach_fields();

-- Authenticated rolü için temel tablo izinleri (satır erişimi RLS ile sınırlıdır)
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.daily_checkins TO authenticated;

-- Zorunlu RLS aktivasyonu
ALTER TABLE public.daily_checkins ENABLE ROW LEVEL SECURITY;

-- 1) Öğrenci: yalnızca kendi kayıtlarını okur, ekler ve günceller
DROP POLICY IF EXISTS "daily_checkins_student_select_own" ON public.daily_checkins;
CREATE POLICY "daily_checkins_student_select_own"
  ON public.daily_checkins
  FOR SELECT
  TO authenticated
  USING (student_id = auth.uid());

DROP POLICY IF EXISTS "daily_checkins_student_insert_own" ON public.daily_checkins;
CREATE POLICY "daily_checkins_student_insert_own"
  ON public.daily_checkins
  FOR INSERT
  TO authenticated
  WITH CHECK (
    student_id = auth.uid()
    AND public.current_user_role() = 'student'
  );

DROP POLICY IF EXISTS "daily_checkins_student_update_own" ON public.daily_checkins;
CREATE POLICY "daily_checkins_student_update_own"
  ON public.daily_checkins
  FOR UPDATE
  TO authenticated
  USING (
    student_id = auth.uid()
    AND public.current_user_role() = 'student'
  )
  WITH CHECK (
    student_id = auth.uid()
    AND public.current_user_role() = 'student'
  );

-- 2) Veli: yalnızca velisi olduğu öğrencinin günlük kayıtlarını salt-okunur görüntüler
DROP POLICY IF EXISTS "daily_checkins_parent_select_linked" ON public.daily_checkins;
CREATE POLICY "daily_checkins_parent_select_linked"
  ON public.daily_checkins
  FOR SELECT
  TO authenticated
  USING (
    public.current_user_role() = 'parent'
    AND EXISTS (
      SELECT 1
      FROM public.parent_student_links psl
      WHERE psl.parent_id = auth.uid()
        AND psl.student_id = public.daily_checkins.student_id
    )
  );

-- 3) Koç (Cüneyt Hocam): tüm öğrencilerin günlük kayıtlarını okur, ekler, günceller ve yönetir
DROP POLICY IF EXISTS "daily_checkins_coach_all" ON public.daily_checkins;
CREATE POLICY "daily_checkins_coach_all"
  ON public.daily_checkins
  FOR ALL
  TO authenticated
  USING (public.current_user_role() = 'coach')
  WITH CHECK (public.current_user_role() = 'coach');
