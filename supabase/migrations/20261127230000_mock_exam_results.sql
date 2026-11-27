-- ============================================================================
-- Gelişim Aynası — Deneme ve Sınav Sonuçları (TYT / AYT / LGS) Tablosu
-- 100 Puanlık Model / Sütun 3: Deneme ve Sınav Sonuçları (0..25 ağırlıklı puan)
-- Tekrar çalıştırılabilir (idempotent) migration
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.mock_exam_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  entered_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,

  exam_type text NOT NULL
    CHECK (exam_type IN ('LGS', 'TYT', 'AYT')),
  exam_template text NOT NULL
    CHECK (exam_template IN ('LGS', 'TYT', 'AYT_SAY', 'AYT_EA', 'AYT_SOZ')),
  exam_name text NOT NULL
    CHECK (char_length(trim(exam_name)) >= 2),
  exam_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Europe/Istanbul')::date,

  max_questions integer NOT NULL
    CHECK (max_questions IN (80, 90, 120)),
  total_correct integer NOT NULL
    CHECK (total_correct >= 0 AND total_correct <= max_questions),
  total_wrong integer NOT NULL
    CHECK (total_wrong >= 0 AND total_wrong <= max_questions),
  total_blank integer NOT NULL
    CHECK (total_blank >= 0 AND total_blank <= max_questions),
  total_net numeric(5,2) NOT NULL
    CHECK (total_net >= -30 AND total_net <= 120),

  normalized_score integer NOT NULL
    CHECK (normalized_score BETWEEN 0 AND 100),
  weighted_score numeric(4,2) NOT NULL
    CHECK (weighted_score >= 0 AND weighted_score <= 25),

  subject_scores jsonb NOT NULL DEFAULT '[]'::jsonb,
  notes text,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT mock_exam_results_counts_valid
    CHECK (total_correct + total_wrong + total_blank = max_questions),
  CONSTRAINT mock_exam_results_student_exam_unique
    UNIQUE (student_id, exam_type, exam_date, exam_name)
);

-- Performans indeksleri
CREATE INDEX IF NOT EXISTS idx_mock_exam_results_student_date
  ON public.mock_exam_results (student_id, exam_date DESC);

CREATE INDEX IF NOT EXISTS idx_mock_exam_results_type_date
  ON public.mock_exam_results (exam_type, exam_date DESC);

CREATE INDEX IF NOT EXISTS idx_mock_exam_results_date
  ON public.mock_exam_results (exam_date DESC);

-- Güncelleme zamanı tetikleyicisi
DROP TRIGGER IF EXISTS trg_mock_exam_results_set_updated_at
  ON public.mock_exam_results;
CREATE TRIGGER trg_mock_exam_results_set_updated_at
  BEFORE UPDATE ON public.mock_exam_results
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- authenticated ve service_role rolleri için kalıcı şema ve tablo izinleri
-- (authenticated için satır bazlı erişim kuralları RLS politikaları tarafından zorunlu kılınır)
GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.mock_exam_results TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.mock_exam_results TO service_role;

-- Zorunlu RLS aktivasyonu
ALTER TABLE public.mock_exam_results ENABLE ROW LEVEL SECURITY;

-- 1) Öğrenci: kendi tüm deneme sonuçlarını okur; kendi girdiği kayıtları ekler, günceller ve siler
DROP POLICY IF EXISTS "mock_exams_student_select_own" ON public.mock_exam_results;
CREATE POLICY "mock_exams_student_select_own"
  ON public.mock_exam_results
  FOR SELECT
  TO authenticated
  USING (student_id = auth.uid());

DROP POLICY IF EXISTS "mock_exams_student_insert_own" ON public.mock_exam_results;
CREATE POLICY "mock_exams_student_insert_own"
  ON public.mock_exam_results
  FOR INSERT
  TO authenticated
  WITH CHECK (
    student_id = auth.uid()
    AND entered_by = auth.uid()
    AND public.current_user_role() = 'student'
  );

DROP POLICY IF EXISTS "mock_exams_student_update_own" ON public.mock_exam_results;
CREATE POLICY "mock_exams_student_update_own"
  ON public.mock_exam_results
  FOR UPDATE
  TO authenticated
  USING (
    student_id = auth.uid()
    AND entered_by = auth.uid()
    AND public.current_user_role() = 'student'
  )
  WITH CHECK (
    student_id = auth.uid()
    AND entered_by = auth.uid()
    AND public.current_user_role() = 'student'
  );

DROP POLICY IF EXISTS "mock_exams_student_delete_own" ON public.mock_exam_results;
CREATE POLICY "mock_exams_student_delete_own"
  ON public.mock_exam_results
  FOR DELETE
  TO authenticated
  USING (
    student_id = auth.uid()
    AND entered_by = auth.uid()
    AND public.current_user_role() = 'student'
  );

-- 2) Veli: yalnızca bağlı olduğu öğrencilerin deneme sonuçlarını salt-okunur okur
DROP POLICY IF EXISTS "mock_exams_parent_select_linked" ON public.mock_exam_results;
CREATE POLICY "mock_exams_parent_select_linked"
  ON public.mock_exam_results
  FOR SELECT
  TO authenticated
  USING (
    public.current_user_role() = 'parent'
    AND public.is_parent_of(student_id)
  );

-- 3) Koç (Cüneyt Hocam): tüm öğrencilerin deneme sonuçlarını okur, ekler, günceller ve yönetir
DROP POLICY IF EXISTS "mock_exams_coach_all" ON public.mock_exam_results;
CREATE POLICY "mock_exams_coach_all"
  ON public.mock_exam_results
  FOR ALL
  TO authenticated
  USING (public.current_user_role() = 'coach')
  WITH CHECK (public.current_user_role() = 'coach');
