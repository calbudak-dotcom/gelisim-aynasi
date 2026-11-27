import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getLastNDaysDates } from "@/lib/date";
import {
  calculateDailyPillarMirrorContribution,
  calculateWeeklyDailyPillarAverage,
  clampScore,
  DAILY_GOAL_SCORE_RULES,
  getEffectiveDailyScore,
} from "@/lib/scoring";
import type { DailyCheckinRow, ProfileRow } from "@/types/database";
import type {
  CoachDailyDashboardData,
  CoachDailyOverviewStats,
  CoachStudentDailyItem,
  StudentCheckinHistoryPoint,
  StudentDailyDashboardData,
} from "@/types/daily-checkin";

export interface CurrentSessionResult {
  userId: string | null;
  profile: ProfileRow | null;
}

export async function getCurrentSessionProfile(): Promise<CurrentSessionResult> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { userId: null, profile: null };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  return {
    userId: user.id,
    profile: profile ?? null,
  };
}

function resolveStudentDayStatus(
  checkin: DailyCheckinRow | null
): CoachStudentDailyItem["status"] {
  if (!checkin) {
    return "missing";
  }
  const hasGoal =
    (checkin.daily_goal_text?.trim().length ?? 0) >=
    DAILY_GOAL_SCORE_RULES.minGoalTextLength;
  const hasEvening = checkin.completion_percent !== null;
  const hasAny =
    checkin.morning_motivation_attended ||
    hasGoal ||
    checkin.screen_time_minutes !== null ||
    hasEvening;

  if (!hasAny) {
    return "missing";
  }
  if (hasGoal && hasEvening) {
    return "completed";
  }
  return "partial";
}

export async function getStudentDailyDashboardData(
  profile: ProfileRow,
  targetDate: string
): Promise<StudentDailyDashboardData> {
  const supabase = await createSupabaseServerClient();
  const last7Dates = getLastNDaysDates(targetDate, 7);
  const startDate = last7Dates[0] ?? targetDate;

  const { data: rows } = await supabase
    .from("daily_checkins")
    .select("*")
    .eq("student_id", profile.id)
    .gte("target_date", startDate)
    .lte("target_date", targetDate)
    .order("target_date", { ascending: true });

  const byDate = new Map<string, DailyCheckinRow>();
  for (const row of rows ?? []) {
    byDate.set(row.target_date, row);
  }

  const todayCheckin = byDate.get(targetDate) ?? null;

  const recentHistory: StudentCheckinHistoryPoint[] = last7Dates.map((dateStr) => {
    const row = byDate.get(dateStr) ?? null;
    const effectiveScore = row
      ? getEffectiveDailyScore(row.auto_daily_score, row.coach_adjusted_score)
      : 0;

    return {
      targetDate: dateStr,
      effectiveScore,
      morningAttended: row?.morning_motivation_attended ?? false,
      hasPlan:
        (row?.daily_goal_text?.trim().length ?? 0) >=
        DAILY_GOAL_SCORE_RULES.minGoalTextLength,
      hasEveningReport: row?.completion_percent !== null && row !== null,
      screenTimeMinutes: row?.screen_time_minutes ?? null,
    };
  });

  const weeklyDailyPillarAverage = calculateWeeklyDailyPillarAverage(
    recentHistory.map((item) => item.effectiveScore)
  );
  const weeklyMirrorContribution = calculateDailyPillarMirrorContribution(
    weeklyDailyPillarAverage
  );

  return {
    profile,
    targetDate,
    todayCheckin,
    recentHistory,
    weeklyDailyPillarAverage,
    weeklyMirrorContribution,
  };
}

export async function getCoachDailyDashboardData(
  coachProfile: ProfileRow,
  targetDate: string
): Promise<CoachDailyDashboardData> {
  const supabase = await createSupabaseServerClient();
  const last7Dates = getLastNDaysDates(targetDate, 7);
  const startDate = last7Dates[0] ?? targetDate;

  const [activeStudentsResult, { data: recentCheckins }] = await Promise.all([
    supabase
      .from("profiles")
      .select("*")
      .eq("role", "student")
      .eq("is_active", true)
      .order("full_name", { ascending: true }),
    supabase
      .from("daily_checkins")
      .select("*")
      .gte("target_date", startDate)
      .lte("target_date", targetDate),
  ]);

  let studentProfiles = activeStudentsResult.data;
  if (activeStudentsResult.error?.code === "42703") {
    const fallbackResult = await supabase
      .from("profiles")
      .select("*")
      .eq("role", "student")
      .order("full_name", { ascending: true });
    studentProfiles = fallbackResult.data;
  }

  const checkinsByStudent = new Map<string, Map<string, DailyCheckinRow>>();
  for (const row of recentCheckins ?? []) {
    let studentMap = checkinsByStudent.get(row.student_id);
    if (!studentMap) {
      studentMap = new Map<string, DailyCheckinRow>();
      checkinsByStudent.set(row.student_id, studentMap);
    }
    studentMap.set(row.target_date, row);
  }

  const students: CoachStudentDailyItem[] = (studentProfiles ?? []).map((student) => {
    const studentMap = checkinsByStudent.get(student.id);
    const todayRow = studentMap?.get(targetDate) ?? null;

    const effectiveScore = todayRow
      ? getEffectiveDailyScore(todayRow.auto_daily_score, todayRow.coach_adjusted_score)
      : 0;

    const weekScores = last7Dates.map((d) => {
      const r = studentMap?.get(d);
      return r ? getEffectiveDailyScore(r.auto_daily_score, r.coach_adjusted_score) : 0;
    });

    return {
      studentId: student.id,
      fullName: student.full_name,
      examTrack: student.exam_track,
      gradeLevel: student.grade_level,
      checkin: todayRow,
      effectiveScore,
      weeklyAverageScore: calculateWeeklyDailyPillarAverage(weekScores),
      status: resolveStudentDayStatus(todayRow),
    };
  });

  const totalStudents = students.length;
  let morningAttendedCount = 0;
  let planSubmittedCount = 0;
  let eveningSubmittedCount = 0;
  let reviewedCount = 0;
  let highScreenTimeCount = 0;
  let totalScoreSum = 0;
  let screenTimeSum = 0;
  let screenTimeEntries = 0;

  for (const item of students) {
    totalScoreSum += item.effectiveScore;
    const row = item.checkin;
    if (!row) {
      continue;
    }
    if (row.morning_motivation_attended) {
      morningAttendedCount += 1;
    }
    if (
      (row.daily_goal_text?.trim().length ?? 0) >=
      DAILY_GOAL_SCORE_RULES.minGoalTextLength
    ) {
      planSubmittedCount += 1;
    }
    if (row.completion_percent !== null) {
      eveningSubmittedCount += 1;
    }
    if (row.coach_reviewed_at !== null) {
      reviewedCount += 1;
    }
    if (row.screen_time_minutes !== null) {
      screenTimeSum += row.screen_time_minutes;
      screenTimeEntries += 1;
      if (
        row.screen_time_minutes >
        DAILY_GOAL_SCORE_RULES.screenTimeThresholds.goodMaxMinutes
      ) {
        highScreenTimeCount += 1;
      }
    }
  }

  const stats: CoachDailyOverviewStats = {
    totalStudents,
    morningAttendedCount,
    planSubmittedCount,
    eveningSubmittedCount,
    reviewedCount,
    highScreenTimeCount,
    averageEffectiveScore:
      totalStudents > 0 ? clampScore(totalScoreSum / totalStudents) : 0,
    averageScreenTimeMinutes:
      screenTimeEntries > 0 ? Math.round(screenTimeSum / screenTimeEntries) : null,
  };

  return {
    coachProfile,
    targetDate,
    students,
    stats,
  };
}
