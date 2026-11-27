import type { DailyCheckinRow, ExamTrack, ProfileRow } from "@/types/database";

export interface ActionResult<T = undefined> {
  ok: boolean;
  message: string;
  data?: T;
}

export interface MorningAttendanceInput {
  targetDate: string;
  attended: boolean;
}

export interface DailyPlanAndScreenTimeInput {
  targetDate: string;
  dailyGoalText: string;
  plannedStudyMinutes: number | null;
  screenTimeMinutes: number;
}

export interface EveningCompletionInput {
  targetDate: string;
  completionPercent: number;
  actualStudyMinutes: number | null;
  eveningReflection: string;
}

export interface CoachReviewInput {
  studentId: string;
  targetDate: string;
  mode: "approve_auto" | "custom_score";
  coachAdjustedScore: number | null;
  coachNote: string;
}

export interface StudentCheckinHistoryPoint {
  targetDate: string;
  effectiveScore: number;
  morningAttended: boolean;
  hasPlan: boolean;
  hasEveningReport: boolean;
  screenTimeMinutes: number | null;
}

export interface StudentDailyDashboardData {
  profile: ProfileRow;
  targetDate: string;
  todayCheckin: DailyCheckinRow | null;
  recentHistory: StudentCheckinHistoryPoint[];
  weeklyDailyPillarAverage: number;
  weeklyMirrorContribution: number;
}

export interface CoachStudentDailyItem {
  studentId: string;
  fullName: string;
  examTrack: ExamTrack | null;
  gradeLevel: string | null;
  checkin: DailyCheckinRow | null;
  effectiveScore: number;
  weeklyAverageScore: number;
  status: "completed" | "partial" | "missing";
}

export interface CoachDailyOverviewStats {
  totalStudents: number;
  morningAttendedCount: number;
  planSubmittedCount: number;
  eveningSubmittedCount: number;
  reviewedCount: number;
  highScreenTimeCount: number;
  averageEffectiveScore: number;
  averageScreenTimeMinutes: number | null;
}

export interface CoachDailyDashboardData {
  coachProfile: ProfileRow;
  targetDate: string;
  students: CoachStudentDailyItem[];
  stats: CoachDailyOverviewStats;
}
