export type UserRole = "student" | "parent" | "coach";

export type ExamTrack = "YKS_SAY" | "YKS_EA" | "YKS_SOZ" | "YKS_DIL" | "LGS";

export type ProfileRow = {
  id: string;
  full_name: string;
  role: UserRole;
  exam_track: ExamTrack | null;
  grade_level: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type ProfileInsert = {
  id: string;
  full_name: string;
  role?: UserRole;
  exam_track?: ExamTrack | null;
  grade_level?: string | null;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
};

export type ProfileUpdate = {
  full_name?: string;
  role?: UserRole;
  exam_track?: ExamTrack | null;
  grade_level?: string | null;
  is_active?: boolean;
  updated_at?: string;
};

export type ParentStudentLinkRow = {
  id: string;
  parent_id: string;
  student_id: string;
  created_at: string;
};

export type ParentStudentLinkInsert = {
  id?: string;
  parent_id: string;
  student_id: string;
  created_at?: string;
};

export type ParentStudentLinkUpdate = {
  parent_id?: string;
  student_id?: string;
};

export type DailyCheckinRow = {
  id: string;
  student_id: string;
  target_date: string;
  morning_motivation_attended: boolean;
  morning_checkin_at: string | null;
  daily_goal_text: string | null;
  planned_study_minutes: number | null;
  screen_time_minutes: number | null;
  plan_submitted_at: string | null;
  completion_percent: number | null;
  actual_study_minutes: number | null;
  evening_reflection: string | null;
  evening_submitted_at: string | null;
  auto_daily_score: number;
  coach_adjusted_score: number | null;
  coach_note: string | null;
  coach_reviewed_by: string | null;
  coach_reviewed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type DailyCheckinInsert = {
  id?: string;
  student_id: string;
  target_date: string;
  morning_motivation_attended?: boolean;
  morning_checkin_at?: string | null;
  daily_goal_text?: string | null;
  planned_study_minutes?: number | null;
  screen_time_minutes?: number | null;
  plan_submitted_at?: string | null;
  completion_percent?: number | null;
  actual_study_minutes?: number | null;
  evening_reflection?: string | null;
  evening_submitted_at?: string | null;
  auto_daily_score?: number;
  coach_adjusted_score?: number | null;
  coach_note?: string | null;
  coach_reviewed_by?: string | null;
  coach_reviewed_at?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type DailyCheckinUpdate = {
  morning_motivation_attended?: boolean;
  morning_checkin_at?: string | null;
  daily_goal_text?: string | null;
  planned_study_minutes?: number | null;
  screen_time_minutes?: number | null;
  plan_submitted_at?: string | null;
  completion_percent?: number | null;
  actual_study_minutes?: number | null;
  evening_reflection?: string | null;
  evening_submitted_at?: string | null;
  auto_daily_score?: number;
  coach_adjusted_score?: number | null;
  coach_note?: string | null;
  coach_reviewed_by?: string | null;
  coach_reviewed_at?: string | null;
  updated_at?: string;
};

export type ParentWeeklyObservationRow = {
  id: string;
  student_id: string;
  parent_id: string;
  week_start_date: string;
  study_routine_score: number;
  focus_attention_score: number;
  screen_sleep_discipline_score: number;
  motivation_mood_score: number;
  raw_score: number;
  weighted_score: number;
  parent_note: string | null;
  support_needed: boolean;
  created_at: string;
  updated_at: string;
};

export type ParentWeeklyObservationInsert = {
  id?: string;
  student_id: string;
  parent_id: string;
  week_start_date: string;
  study_routine_score: number;
  focus_attention_score: number;
  screen_sleep_discipline_score: number;
  motivation_mood_score: number;
  raw_score: number;
  weighted_score: number;
  parent_note?: string | null;
  support_needed?: boolean;
  created_at?: string;
  updated_at?: string;
};

export type ParentWeeklyObservationUpdate = {
  study_routine_score?: number;
  focus_attention_score?: number;
  screen_sleep_discipline_score?: number;
  motivation_mood_score?: number;
  raw_score?: number;
  weighted_score?: number;
  parent_note?: string | null;
  support_needed?: boolean;
  updated_at?: string;
};

export type MockExamType = "LGS" | "TYT" | "AYT";

export type MockExamTemplateKey =
  | "LGS"
  | "TYT"
  | "AYT_SAY"
  | "AYT_EA"
  | "AYT_SOZ";

export type MockExamSubjectScore = {
  key: string;
  label: string;
  maxQuestions: number;
  correct: number;
  wrong: number;
  blank: number;
  net: number;
};

export type MockExamResultRow = {
  id: string;
  student_id: string;
  entered_by: string;
  exam_type: MockExamType;
  exam_template: MockExamTemplateKey;
  exam_name: string;
  exam_date: string;
  max_questions: number;
  total_correct: number;
  total_wrong: number;
  total_blank: number;
  total_net: number;
  normalized_score: number;
  weighted_score: number;
  subject_scores: MockExamSubjectScore[];
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type MockExamResultInsert = {
  id?: string;
  student_id: string;
  entered_by: string;
  exam_type: MockExamType;
  exam_template: MockExamTemplateKey;
  exam_name: string;
  exam_date: string;
  max_questions: number;
  total_correct: number;
  total_wrong: number;
  total_blank: number;
  total_net: number;
  normalized_score: number;
  weighted_score: number;
  subject_scores: MockExamSubjectScore[];
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type MockExamResultUpdate = {
  exam_type?: MockExamType;
  exam_template?: MockExamTemplateKey;
  exam_name?: string;
  exam_date?: string;
  max_questions?: number;
  total_correct?: number;
  total_wrong?: number;
  total_blank?: number;
  total_net?: number;
  normalized_score?: number;
  weighted_score?: number;
  subject_scores?: MockExamSubjectScore[];
  notes?: string | null;
  updated_at?: string;
};

export type CoachWeeklyEvaluationRow = {
  id: string;
  student_id: string;
  coach_id: string;
  week_start_date: string;
  coach_score: number;
  qualitative_comment: string;
  next_week_focus: string | null;
  created_at: string;
  updated_at: string;
};

export type CoachWeeklyEvaluationInsert = {
  id?: string;
  student_id: string;
  coach_id: string;
  week_start_date: string;
  coach_score: number;
  qualitative_comment: string;
  next_week_focus?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type CoachWeeklyEvaluationUpdate = {
  coach_score?: number;
  qualitative_comment?: string;
  next_week_focus?: string | null;
  updated_at?: string;
};

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: ProfileInsert;
        Update: ProfileUpdate;
        Relationships: [];
      };
      parent_student_links: {
        Row: ParentStudentLinkRow;
        Insert: ParentStudentLinkInsert;
        Update: ParentStudentLinkUpdate;
        Relationships: [
          {
            foreignKeyName: "parent_student_links_parent_id_fkey";
            columns: ["parent_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "parent_student_links_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          }
        ];
      };
      daily_checkins: {
        Row: DailyCheckinRow;
        Insert: DailyCheckinInsert;
        Update: DailyCheckinUpdate;
        Relationships: [
          {
            foreignKeyName: "daily_checkins_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "daily_checkins_coach_reviewed_by_fkey";
            columns: ["coach_reviewed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          }
        ];
      };
      parent_weekly_observations: {
        Row: ParentWeeklyObservationRow;
        Insert: ParentWeeklyObservationInsert;
        Update: ParentWeeklyObservationUpdate;
        Relationships: [
          {
            foreignKeyName: "parent_weekly_observations_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "parent_weekly_observations_parent_id_fkey";
            columns: ["parent_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          }
        ];
      };
      mock_exam_results: {
        Row: MockExamResultRow;
        Insert: MockExamResultInsert;
        Update: MockExamResultUpdate;
        Relationships: [
          {
            foreignKeyName: "mock_exam_results_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "mock_exam_results_entered_by_fkey";
            columns: ["entered_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          }
        ];
      };
      coach_weekly_evaluations: {
        Row: CoachWeeklyEvaluationRow;
        Insert: CoachWeeklyEvaluationInsert;
        Update: CoachWeeklyEvaluationUpdate;
        Relationships: [
          {
            foreignKeyName: "coach_weekly_evaluations_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "coach_weekly_evaluations_coach_id_fkey";
            columns: ["coach_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          }
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      current_user_role: {
        Args: Record<string, never>;
        Returns: string | null;
      };
      is_parent_of: {
        Args: { target_student_id: string };
        Returns: boolean;
      };
      current_user_is_active: {
        Args: Record<string, never>;
        Returns: boolean;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
