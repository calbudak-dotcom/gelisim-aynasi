import type { ExamTrack, MockExamType, ProfileRow } from "@/types/database";

export type ReportCardGradeBand =
  | "Üstün Başarı"
  | "Güçlü İlerleme"
  | "Gelişime Açık"
  | "Yakın Takip Gerekli";

export interface ReportCardPillarScoresInput {
  /** Sütun 1: Öğrenci Günlük Hedefleri (0..40) */
  dailyGoalsScore: number;
  /** Sütun 2: Veli Haftalık Gözlemleri (0..15) */
  parentObservationScore: number;
  /** Sütun 3: Deneme ve Sınav Sonuçları (0..25) */
  mockExamScore: number;
  /** Sütun 4: Koç Değerlendirmesi (0..20) */
  coachEvaluationScore: number;
}

export interface ReportCardScoreSummary {
  dailyGoalsScore: number;
  parentObservationScore: number;
  mockExamScore: number;
  coachEvaluationScore: number;
  /** 4 sütunun 0..100 arasında sınırlandırılmış toplamı */
  totalScore: number;
  gradeBand: ReportCardGradeBand;
}

export interface DailyGoalsPillarDetail {
  score: number;
  maxScore: 40;
  averageDailyScore: number;
  loggedDaysCount: number;
  morningAttendanceCount: number;
}

export interface ParentObservationPillarDetail {
  score: number;
  maxScore: 15;
  rawScore: number | null;
  submissionCount: number;
  hasSupportRequest: boolean;
  latestParentNote: string | null;
}

export interface MockExamPillarDetail {
  score: number;
  maxScore: 25;
  examCountInWeek: number;
  latestExamName: string | null;
  latestExamType: MockExamType | null;
  latestExamNet: number | null;
  latestExamMaxQuestions: number | null;
  usedFallbackRecentExam: boolean;
}

export interface CoachEvaluationPillarDetail {
  score: number;
  maxScore: 20;
  evaluated: boolean;
  qualitativeComment: string | null;
  nextWeekFocus: string | null;
  updatedAt: string | null;
}

export interface WeeklyReportCard {
  studentId: string;
  studentName: string;
  examTrack: ExamTrack | null;
  gradeLevel: string | null;
  weekStartDate: string;
  dailyGoals: DailyGoalsPillarDetail;
  parentObservation: ParentObservationPillarDetail;
  mockExam: MockExamPillarDetail;
  coachEvaluation: CoachEvaluationPillarDetail;
  totalScore: number;
  gradeBand: ReportCardGradeBand;
}

export interface SaveCoachEvaluationInput {
  studentId: string;
  weekStartDate: string;
  coachScore: number;
  qualitativeComment: string;
  nextWeekFocus: string;
}

export interface WeeklyReportHistoryPoint {
  weekStartDate: string;
  dailyGoalsScore: number;
  parentObservationScore: number;
  mockExamScore: number;
  coachEvaluationScore: number;
  totalScore: number;
  evaluatedByCoach: boolean;
}

export interface StudentReportCardPageData {
  profile: ProfileRow;
  selectedWeekStart: string;
  currentWeekStart: string;
  reportCard: WeeklyReportCard;
  history: WeeklyReportHistoryPoint[];
}

export interface CoachReportCardsOverviewStats {
  totalActiveStudents: number;
  evaluatedCount: number;
  pendingEvaluationCount: number;
  averageTotalScore: number;
  highAchieverCount: number;
  needsCloseFollowUpCount: number;
}

export interface CoachReportCardsPageData {
  coachProfile: ProfileRow;
  selectedWeekStart: string;
  currentWeekStart: string;
  reportCards: WeeklyReportCard[];
  stats: CoachReportCardsOverviewStats;
}
