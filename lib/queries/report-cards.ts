import {
  getIstanbulDateString,
  getWeekStartMonday,
  shiftWeekIsoDate,
} from "@/lib/date";
import {
  calculateDailyPillarWeeklyPoints,
  calculateMockExamPillarPoints,
  calculateParentPillarWeeklyPoints,
  clampCoachEvaluationScore,
  combineFourPillarReportCard,
} from "@/lib/report-card-scoring";
import { clampScore, getEffectiveDailyScore } from "@/lib/scoring";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  CoachReportCardsOverviewStats,
  CoachReportCardsPageData,
  StudentReportCardPageData,
  WeeklyReportCard,
  WeeklyReportHistoryPoint,
} from "@/lib/types/report-card";
import type {
  CoachWeeklyEvaluationRow,
  DailyCheckinRow,
  MockExamResultRow,
  ParentWeeklyObservationRow,
  ProfileRow,
} from "@/types/database";

function addDaysIso(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split("-");
  const dt = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

function getElapsedDayCountInWeek(
  weekStart: string,
  todayIso: string
): number {
  const weekEnd = addDaysIso(weekStart, 6);
  const effectiveEnd = todayIso < weekEnd ? todayIso : weekEnd;
  if (effectiveEnd < weekStart) {
    return 1;
  }
  const [sy, sm, sd] = weekStart.split("-");
  const [ey, em, ed] = effectiveEnd.split("-");
  const startMs = Date.UTC(Number(sy), Number(sm) - 1, Number(sd));
  const endMs = Date.UTC(Number(ey), Number(em) - 1, Number(ed));
  const diffDays = Math.floor((endMs - startMs) / 86_400_000) + 1;
  return Math.max(1, Math.min(7, diffDays));
}

function assembleWeeklyReportCard(params: {
  student: ProfileRow;
  weekStartDate: string;
  todayIso: string;
  dailyRows: DailyCheckinRow[];
  parentObsRows: ParentWeeklyObservationRow[];
  examRows: MockExamResultRow[];
  coachEvaluation: CoachWeeklyEvaluationRow | null;
}): WeeklyReportCard {
  const {
    student,
    weekStartDate,
    todayIso,
    dailyRows,
    parentObsRows,
    examRows,
    coachEvaluation,
  } = params;

  const weekEnd = addDaysIso(weekStartDate, 6);
  const fallbackExamWindowStart = addDaysIso(weekStartDate, -7);

  // 1) Sütun 1 — Öğrenci Günlük Hedefleri (0..40)
  const weekDailyRows = dailyRows.filter(
    (row) => row.target_date >= weekStartDate && row.target_date <= weekEnd
  );
  const denominatorDays = getElapsedDayCountInWeek(weekStartDate, todayIso);
  const effectiveByDate = new Map<string, number>();
  let morningAttendanceCount = 0;

  for (const row of weekDailyRows) {
    effectiveByDate.set(
      row.target_date,
      getEffectiveDailyScore(row.auto_daily_score, row.coach_adjusted_score)
    );
    if (row.morning_motivation_attended) {
      morningAttendanceCount += 1;
    }
  }

  const dailyScoresForAverage: number[] = [];
  for (let i = 0; i < denominatorDays; i += 1) {
    const dayIso = addDaysIso(weekStartDate, i);
    dailyScoresForAverage.push(effectiveByDate.get(dayIso) ?? 0);
  }

  const averageDailyScore =
    dailyScoresForAverage.length > 0
      ? clampScore(
          dailyScoresForAverage.reduce((acc, s) => acc + s, 0) /
            dailyScoresForAverage.length
        )
      : 0;

  const dailyPoints = calculateDailyPillarWeeklyPoints(dailyScoresForAverage);

  // 2) Sütun 2 — Veli Haftalık Gözlemleri (0..15)
  const weekParentRows = parentObsRows.filter(
    (row) => row.week_start_date === weekStartDate
  );
  const parentPoints = calculateParentPillarWeeklyPoints(
    weekParentRows.map((r) => Number(r.weighted_score))
  );
  const avgParentRaw =
    weekParentRows.length > 0
      ? Number(
          (
            weekParentRows.reduce((acc, r) => acc + r.raw_score, 0) /
            weekParentRows.length
          ).toFixed(1)
        )
      : null;
  const latestParentNote =
    weekParentRows.find((r) => Boolean(r.parent_note?.trim()))?.parent_note ??
    null;

  // 3) Sütun 3 — Deneme ve Sınav Sonuçları (0..25)
  const sortedExams = [...examRows].sort((a, b) => {
    if (a.exam_date !== b.exam_date) {
      return b.exam_date.localeCompare(a.exam_date);
    }
    return b.created_at.localeCompare(a.created_at);
  });

  const examsInWeek = sortedExams.filter(
    (e) => e.exam_date >= weekStartDate && e.exam_date <= weekEnd
  );
  let examPoints = 0;
  let usedFallbackRecentExam = false;
  let representativeExam: MockExamResultRow | null = null;

  if (examsInWeek.length > 0) {
    examPoints = calculateMockExamPillarPoints(
      examsInWeek.map((e) => Number(e.weighted_score))
    );
    representativeExam = examsInWeek[0] ?? null;
  } else {
    const recentFallbackExam =
      sortedExams.find(
        (e) =>
          e.exam_date >= fallbackExamWindowStart && e.exam_date <= weekEnd
      ) ?? null;
    if (recentFallbackExam) {
      examPoints = calculateMockExamPillarPoints([
        Number(recentFallbackExam.weighted_score),
      ]);
      representativeExam = recentFallbackExam;
      usedFallbackRecentExam = true;
    }
  }

  // 4) Sütun 4 — Koç Değerlendirmesi (0..20)
  const coachPoints = coachEvaluation
    ? clampCoachEvaluationScore(coachEvaluation.coach_score)
    : 0;

  // 0..100 Birleştirme
  const summary = combineFourPillarReportCard({
    dailyGoalsScore: dailyPoints,
    parentObservationScore: parentPoints,
    mockExamScore: examPoints,
    coachEvaluationScore: coachPoints,
  });

  return {
    studentId: student.id,
    studentName: student.full_name,
    examTrack: student.exam_track,
    gradeLevel: student.grade_level,
    weekStartDate,
    dailyGoals: {
      score: summary.dailyGoalsScore,
      maxScore: 40,
      averageDailyScore,
      loggedDaysCount: weekDailyRows.length,
      morningAttendanceCount,
    },
    parentObservation: {
      score: summary.parentObservationScore,
      maxScore: 15,
      rawScore: avgParentRaw,
      submissionCount: weekParentRows.length,
      hasSupportRequest: weekParentRows.some((r) => r.support_needed),
      latestParentNote,
    },
    mockExam: {
      score: summary.mockExamScore,
      maxScore: 25,
      examCountInWeek: examsInWeek.length,
      latestExamName: representativeExam?.exam_name ?? null,
      latestExamType: representativeExam?.exam_type ?? null,
      latestExamNet: representativeExam
        ? Number(representativeExam.total_net)
        : null,
      latestExamMaxQuestions: representativeExam?.max_questions ?? null,
      usedFallbackRecentExam,
    },
    coachEvaluation: {
      score: summary.coachEvaluationScore,
      maxScore: 20,
      evaluated: Boolean(coachEvaluation),
      qualitativeComment: coachEvaluation?.qualitative_comment ?? null,
      nextWeekFocus: coachEvaluation?.next_week_focus ?? null,
      updatedAt: coachEvaluation?.updated_at ?? null,
    },
    totalScore: summary.totalScore,
    gradeBand: summary.gradeBand,
  };
}

/**
 * Tek bir öğrenci ve seçili hafta için 4 sütunlu 100 puanlık karne nesnesi üretir.
 */
export async function getSingleStudentWeeklyReportCard(
  studentId: string,
  weekStartDate: string
): Promise<WeeklyReportCard | null> {
  const supabase = await createSupabaseServerClient();
  const normalizedWeekStart = getWeekStartMonday(weekStartDate);
  const weekEnd = addDaysIso(normalizedWeekStart, 6);
  const fallbackExamStart = addDaysIso(normalizedWeekStart, -7);
  const todayIso = getIstanbulDateString();

  const [studentRes, dailyRes, parentRes, examRes, coachEvalRes] =
    await Promise.all([
      supabase.from("profiles").select("*").eq("id", studentId).maybeSingle(),
      supabase
        .from("daily_checkins")
        .select("*")
        .eq("student_id", studentId)
        .gte("target_date", normalizedWeekStart)
        .lte("target_date", weekEnd),
      supabase
        .from("parent_weekly_observations")
        .select("*")
        .eq("student_id", studentId)
        .eq("week_start_date", normalizedWeekStart),
      supabase
        .from("mock_exam_results")
        .select("*")
        .eq("student_id", studentId)
        .gte("exam_date", fallbackExamStart)
        .lte("exam_date", weekEnd),
      supabase
        .from("coach_weekly_evaluations")
        .select("*")
        .eq("student_id", studentId)
        .eq("week_start_date", normalizedWeekStart)
        .maybeSingle(),
    ]);

  if (!studentRes.data) {
    return null;
  }

  return assembleWeeklyReportCard({
    student: studentRes.data,
    weekStartDate: normalizedWeekStart,
    todayIso,
    dailyRows: dailyRes.data ?? [],
    parentObsRows: parentRes.data ?? [],
    examRows: examRes.data ?? [],
    coachEvaluation: coachEvalRes.data ?? null,
  });
}

/**
 * Öğrenci /ogrenci/karne sayfası için seçili hafta karnesi ve son 6 hafta geçmişini döndürür.
 */
export async function getStudentReportCardPageData(
  profile: ProfileRow,
  requestedWeekStart?: string
): Promise<StudentReportCardPageData> {
  const supabase = await createSupabaseServerClient();
  const todayIso = getIstanbulDateString();
  const currentWeekStart = getWeekStartMonday(todayIso);
  const normalizedRequested = requestedWeekStart
    ? getWeekStartMonday(requestedWeekStart)
    : currentWeekStart;
  const selectedWeekStart =
    normalizedRequested > currentWeekStart
      ? currentWeekStart
      : normalizedRequested;

  // Son 6 hafta listesi (en eski -> en yeni)
  const historyWeeks: string[] = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    historyWeeks.push(shiftWeekIsoDate(selectedWeekStart, -offset));
  }

  const oldestWeekStart = historyWeeks[0] ?? selectedWeekStart;
  const newestWeekEnd = addDaysIso(selectedWeekStart, 6);
  const examFetchStart = addDaysIso(oldestWeekStart, -7);

  const [dailyRes, parentRes, examRes, coachEvalRes] = await Promise.all([
    supabase
      .from("daily_checkins")
      .select("*")
      .eq("student_id", profile.id)
      .gte("target_date", oldestWeekStart)
      .lte("target_date", newestWeekEnd),
    supabase
      .from("parent_weekly_observations")
      .select("*")
      .eq("student_id", profile.id)
      .gte("week_start_date", oldestWeekStart)
      .lte("week_start_date", selectedWeekStart),
    supabase
      .from("mock_exam_results")
      .select("*")
      .eq("student_id", profile.id)
      .gte("exam_date", examFetchStart)
      .lte("exam_date", newestWeekEnd),
    supabase
      .from("coach_weekly_evaluations")
      .select("*")
      .eq("student_id", profile.id)
      .gte("week_start_date", oldestWeekStart)
      .lte("week_start_date", selectedWeekStart),
  ]);

  const dailyRows = dailyRes.data ?? [];
  const parentRows = parentRes.data ?? [];
  const examRows = examRes.data ?? [];
  const coachEvalByWeek = new Map<string, CoachWeeklyEvaluationRow>();

  for (const row of coachEvalRes.data ?? []) {
    coachEvalByWeek.set(row.week_start_date, row);
  }

  const cardsByWeek = new Map<string, WeeklyReportCard>();
  const history: WeeklyReportHistoryPoint[] = historyWeeks.map((weekIso) => {
    const card = assembleWeeklyReportCard({
      student: profile,
      weekStartDate: weekIso,
      todayIso,
      dailyRows,
      parentObsRows: parentRows,
      examRows,
      coachEvaluation: coachEvalByWeek.get(weekIso) ?? null,
    });
    cardsByWeek.set(weekIso, card);

    return {
      weekStartDate: weekIso,
      dailyGoalsScore: card.dailyGoals.score,
      parentObservationScore: card.parentObservation.score,
      mockExamScore: card.mockExam.score,
      coachEvaluationScore: card.coachEvaluation.score,
      totalScore: card.totalScore,
      evaluatedByCoach: card.coachEvaluation.evaluated,
    };
  });

  const selectedCard =
    cardsByWeek.get(selectedWeekStart) ??
    assembleWeeklyReportCard({
      student: profile,
      weekStartDate: selectedWeekStart,
      todayIso,
      dailyRows,
      parentObsRows: parentRows,
      examRows,
      coachEvaluation: coachEvalByWeek.get(selectedWeekStart) ?? null,
    });

  return {
    profile,
    selectedWeekStart,
    currentWeekStart,
    reportCard: selectedCard,
    history,
  };
}

/**
 * Koç /koc/degerlendirme sayfası için tüm aktif öğrencilerin 100 puanlık karnelerini döndürür.
 */
export async function getCoachReportCardsPageData(
  coachProfile: ProfileRow,
  requestedWeekStart?: string
): Promise<CoachReportCardsPageData> {
  const supabase = await createSupabaseServerClient();
  const todayIso = getIstanbulDateString();
  const currentWeekStart = getWeekStartMonday(todayIso);
  const normalizedRequested = requestedWeekStart
    ? getWeekStartMonday(requestedWeekStart)
    : currentWeekStart;
  const selectedWeekStart =
    normalizedRequested > currentWeekStart
      ? currentWeekStart
      : normalizedRequested;

  const weekEnd = addDaysIso(selectedWeekStart, 6);
  const fallbackExamStart = addDaysIso(selectedWeekStart, -7);

  const [studentsRes, dailyRes, parentRes, examRes, coachEvalRes] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("*")
        .eq("role", "student")
        .eq("is_active", true)
        .order("full_name", { ascending: true }),
      supabase
        .from("daily_checkins")
        .select("*")
        .gte("target_date", selectedWeekStart)
        .lte("target_date", weekEnd),
      supabase
        .from("parent_weekly_observations")
        .select("*")
        .eq("week_start_date", selectedWeekStart),
      supabase
        .from("mock_exam_results")
        .select("*")
        .gte("exam_date", fallbackExamStart)
        .lte("exam_date", weekEnd),
      supabase
        .from("coach_weekly_evaluations")
        .select("*")
        .eq("week_start_date", selectedWeekStart),
    ]);

  let studentProfiles: ProfileRow[] = studentsRes.data ?? [];
  if (studentsRes.error?.code === "42703") {
    const fallback = await supabase
      .from("profiles")
      .select("*")
      .eq("role", "student")
      .order("full_name", { ascending: true });
    studentProfiles = fallback.data ?? [];
  }

  const dailyByStudent = new Map<string, DailyCheckinRow[]>();
  for (const row of dailyRes.data ?? []) {
    const list = dailyByStudent.get(row.student_id) ?? [];
    list.push(row);
    dailyByStudent.set(row.student_id, list);
  }

  const parentByStudent = new Map<string, ParentWeeklyObservationRow[]>();
  for (const row of parentRes.data ?? []) {
    const list = parentByStudent.get(row.student_id) ?? [];
    list.push(row);
    parentByStudent.set(row.student_id, list);
  }

  const examsByStudent = new Map<string, MockExamResultRow[]>();
  for (const row of examRes.data ?? []) {
    const list = examsByStudent.get(row.student_id) ?? [];
    list.push(row);
    examsByStudent.set(row.student_id, list);
  }

  const coachEvalByStudent = new Map<string, CoachWeeklyEvaluationRow>();
  for (const row of coachEvalRes.data ?? []) {
    coachEvalByStudent.set(row.student_id, row);
  }

  const reportCards: WeeklyReportCard[] = studentProfiles.map((student) =>
    assembleWeeklyReportCard({
      student,
      weekStartDate: selectedWeekStart,
      todayIso,
      dailyRows: dailyByStudent.get(student.id) ?? [],
      parentObsRows: parentByStudent.get(student.id) ?? [],
      examRows: examsByStudent.get(student.id) ?? [],
      coachEvaluation: coachEvalByStudent.get(student.id) ?? null,
    })
  );

  let evaluatedCount = 0;
  let totalScoreSum = 0;
  let highAchieverCount = 0;
  let needsCloseFollowUpCount = 0;

  for (const card of reportCards) {
    totalScoreSum += card.totalScore;
    if (card.coachEvaluation.evaluated) {
      evaluatedCount += 1;
    }
    if (card.totalScore >= 85) {
      highAchieverCount += 1;
    }
    if (card.totalScore < 50) {
      needsCloseFollowUpCount += 1;
    }
  }

  const stats: CoachReportCardsOverviewStats = {
    totalActiveStudents: reportCards.length,
    evaluatedCount,
    pendingEvaluationCount: Math.max(0, reportCards.length - evaluatedCount),
    averageTotalScore:
      reportCards.length > 0
        ? Number((totalScoreSum / reportCards.length).toFixed(1))
        : 0,
    highAchieverCount,
    needsCloseFollowUpCount,
  };

  return {
    coachProfile,
    selectedWeekStart,
    currentWeekStart,
    reportCards,
    stats,
  };
}
