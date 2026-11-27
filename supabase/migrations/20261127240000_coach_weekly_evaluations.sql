-- ============================================================================
-- Gelişim Aynası — Koç Haftalık Değerlendirmesi (4. Sütun: 0..20 Puan)
-- 100 Puanlık Model = Günlük (40) + Veli (15) + Deneme (25) + Koç (20)
-- Tekrar çalıştırılabilir (idempotent) migration
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.coach_weekly_evaluations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  coach_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  week_start_date date NOT NULL,

  -- Cüneyt Hocam'ın 0..20 arası nicel koçluk puanı
  coach_score integer NOT NULL
    CHECK (coach_score BETWEEN 0 AND 20),

  -- Cüneyt Hocam'ın haftalık nitel değerlendirme yorumu ve gelecek hafta odak hedefi
  qualitative_comment text NOT NULL
    CHECK (char_length(trim(qualitative_comment)) >= 5),
  next_week_focus text,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT coach_weekly_evaluations_student_week_unique
    UNIQUE (student_id, week_start_date)
);

-- Performans indeksleri
CREATE INDEX IF NOT EXISTS idx_coach_weekly_eval_student_week
  ON public.coach_weekly_evaluations (student_id, week_start_date DESC);

CREATE INDEX IF NOT EXISTS idx_coach_weekly_eval_week_start
  ON public.coach_weekly_evaluations (week_start_date DESC);

-- Güncelleme zamanı tetikleyicisi
DROP TRIGGER IF EXISTS trg_coach_weekly_evaluations_set_updated_at
  ON public.coach_weekly_evaluations;
CREATE TRIGGER trg_coach_weekly_evaluations_set_updated_at
  BEFORE UPDATE ON public.coach_weekly_evaluations
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- authenticated ve service_role rolleri için kalıcı şema ve tablo izinleri
-- (authenticated için satır bazlı erişim kuralları RLS politikaları tarafından zorunlu kılınır)
GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.coach_weekly_evaluations TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.coach_weekly_evaluations TO service_role;

-- Zorunlu RLS aktivasyonu
ALTER TABLE public.coach_weekly_evaluations ENABLE ROW LEVEL SECURITY;

-- 1) Öğrenci: yalnızca kendi haftalık koç değerlendirmelerini salt-okunur okur
DROP POLICY IF EXISTS "coach_eval_student_select_own" ON public.coach_weekly_evaluations;
CREATE POLICY "coach_eval_student_select_own"
  ON public.coach_weekly_evaluations
  FOR SELECT
  TO authenticated
  USING (student_id = auth.uid());

-- 2) Veli: yalnızca bağlı olduğu öğrencilerin haftalık koç değerlendirmelerini salt-okunur okur
DROP POLICY IF EXISTS "coach_eval_parent_select_linked" ON public.coach_weekly_evaluations;
CREATE POLICY "coach_eval_parent_select_linked"
  ON public.coach_weekly_evaluations
  FOR SELECT
  TO authenticated
  USING (
    public.current_user_role() = 'parent'
    AND public.is_parent_of(student_id)
  );

-- 3) Koç (Cüneyt Hocam): tüm öğrencilerin haftalık değerlendirmelerini okur, ekler, günceller ve yönetir
DROP POLICY IF EXISTS "coach_eval_coach_all" ON public.coach_weekly_evaluations;
CREATE POLICY "coach_eval_coach_all"
  ON public.coach_weekly_evaluations
  FOR ALL
  TO authenticated
  USING (public.current_user_role() = 'coach')
  WITH CHECK (public.current_user_role() = 'coach');
