import { getWeekStartMonday } from "@/lib/date";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  CoachParentObservationEntry,
  CoachParentObservationsData,
  CoachParentObservationsStats,
  CoachStudentWeeklyObservationItem,
  ParentLinkedStudentSummary,
  ParentObservationHistoryItem,
  ParentObservationPageData,
} from "@/lib/types/parent-observation";
import type {
  ParentStudentLinkRow,
  ParentWeeklyObservationRow,
  ProfileRow,
} from "@/types/database";

function normalizeObservationRow(
  row: ParentWeeklyObservationRow
): ParentWeeklyObservationRow {
  return {
    ...row,
    weighted_score: Number(row.weighted_score),
  };
}

export async function getParentObservationPageData(
  parentProfile: ProfileRow,
  requestedWeekStart?: string
): Promise<ParentObservationPageData> {
  const supabase = await createSupabaseServerClient();
  const currentWeekStart = getWeekStartMonday();
  const normalizedRequested = requestedWeekStart
    ? getWeekStartMonday(requestedWeekStart)
    : currentWeekStart;
  const selectedWeekStart =
    normalizedRequested > currentWeekStart
      ? currentWeekStart
      : normalizedRequested;

  const { data: links } = await supabase
    .from("parent_student_links")
    .select("student_id")
    .eq("parent_id", parentProfile.id);

  const studentIds = (links ?? []).map((item) => item.student_id);

  if (studentIds.length === 0) {
    return {
      parentProfile,
      selectedWeekStart,
      currentWeekStart,
      linkedStudents: [],
      currentWeekObservationsByStudent: {},
      historyByStudent: {},
    };
  }

  const [{ data: studentProfiles }, { data: observations }] = await Promise.all([
    supabase
      .from("profiles")
      .select("*")
      .in("id", studentIds)
      .eq("role", "student")
      .order("full_name", { ascending: true }),
    supabase
      .from("parent_weekly_observations")
      .select("*")
      .eq("parent_id", parentProfile.id)
      .in("student_id", studentIds)
      .order("week_start_date", { ascending: false })
      .limit(studentIds.length * 8),
  ]);

  const linkedStudents: ParentLinkedStudentSummary[] = (
    studentProfiles ?? []
  ).map((student) => ({
    id: student.id,
    fullName: student.full_name,
    examTrack: student.exam_track,
    gradeLevel: student.grade_level,
    isActive: student.is_active ?? true,
  }));

  const currentWeekObservationsByStudent: Record<
    string,
    ParentWeeklyObservationRow | null
  > = {};
  const historyByStudent: Record<string, ParentObservationHistoryItem[]> = {};

  for (const student of linkedStudents) {
    currentWeekObservationsByStudent[student.id] = null;
    historyByStudent[student.id] = [];
  }

  for (const rawObs of observations ?? []) {
    const obs = normalizeObservationRow(rawObs);
    if (obs.week_start_date === selectedWeekStart) {
      currentWeekObservationsByStudent[obs.student_id] = obs;
    }

    const list = historyByStudent[obs.student_id];
    if (list && list.length < 6) {
      list.push({
        id: obs.id,
        weekStartDate: obs.week_start_date,
        rawScore: obs.raw_score,
        weightedScore: obs.weighted_score,
        supportNeeded: obs.support_needed,
        parentNote: obs.parent_note,
        updatedAt: obs.updated_at,
      });
    }
  }

  return {
    parentProfile,
    selectedWeekStart,
    currentWeekStart,
    linkedStudents,
    currentWeekObservationsByStudent,
    historyByStudent,
  };
}

export async function getCoachParentObservationsData(
  coachProfile: ProfileRow,
  requestedWeekStart?: string
): Promise<CoachParentObservationsData> {
  const supabase = await createSupabaseServerClient();
  const currentWeekStart = getWeekStartMonday();
  const normalizedRequested = requestedWeekStart
    ? getWeekStartMonday(requestedWeekStart)
    : currentWeekStart;
  const selectedWeekStart =
    normalizedRequested > currentWeekStart
      ? currentWeekStart
      : normalizedRequested;

  const [studentsRes, parentsRes, linksRes, observationsRes] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("*")
        .eq("role", "student")
        .eq("is_active", true)
        .order("full_name", { ascending: true }),
      supabase.from("profiles").select("*").eq("role", "parent"),
      supabase.from("parent_student_links").select("*"),
      supabase
        .from("parent_weekly_observations")
        .select("*")
        .eq("week_start_date", selectedWeekStart)
        .order("updated_at", { ascending: false }),
    ]);

  let studentProfiles: ProfileRow[] = studentsRes.data ?? [];
  if (studentsRes.error?.code === "42703") {
    const fallbackRes = await supabase
      .from("profiles")
      .select("*")
      .eq("role", "student")
      .order("full_name", { ascending: true });
    studentProfiles = fallbackRes.data ?? [];
  }

  const parentProfiles: ProfileRow[] = parentsRes.data ?? [];
  const links: ParentStudentLinkRow[] = linksRes.data ?? [];
  const weekObservations: ParentWeeklyObservationRow[] = (
    observationsRes.data ?? []
  ).map(normalizeObservationRow);

  const parentNameById = new Map<string, string>();
  for (const parent of parentProfiles) {
    parentNameById.set(parent.id, parent.full_name);
  }

  const linkedParentNamesByStudent = new Map<string, string[]>();
  for (const link of links) {
    const parentName = parentNameById.get(link.parent_id);
    if (!parentName) {
      continue;
    }
    const list = linkedParentNamesByStudent.get(link.student_id) ?? [];
    list.push(parentName);
    linkedParentNamesByStudent.set(link.student_id, list);
  }

  const observationsByStudent = new Map<
    string,
    CoachParentObservationEntry[]
  >();
  for (const obs of weekObservations) {
    const list = observationsByStudent.get(obs.student_id) ?? [];
    list.push({
      observationId: obs.id,
      parentId: obs.parent_id,
      parentName: parentNameById.get(obs.parent_id) ?? "Kayıtlı Veli",
      studyRoutineScore: obs.study_routine_score,
      focusAttentionScore: obs.focus_attention_score,
      screenSleepDisciplineScore: obs.screen_sleep_discipline_score,
      motivationMoodScore: obs.motivation_mood_score,
      rawScore: obs.raw_score,
      weightedScore: obs.weighted_score,
      parentNote: obs.parent_note,
      supportNeeded: obs.support_needed,
      updatedAt: obs.updated_at,
    });
    observationsByStudent.set(obs.student_id, list);
  }

  const items: CoachStudentWeeklyObservationItem[] = studentProfiles.map(
    (student) => {
      const studentObs = observationsByStudent.get(student.id) ?? [];
      const hasObs = studentObs.length > 0;

      const avgRaw = hasObs
        ? Number(
            (
              studentObs.reduce((sum, o) => sum + o.rawScore, 0) /
              studentObs.length
            ).toFixed(1)
          )
        : null;

      const avgWeighted = hasObs
        ? Number(
            (
              studentObs.reduce((sum, o) => sum + o.weightedScore, 0) /
              studentObs.length
            ).toFixed(2)
          )
        : null;

      return {
        studentId: student.id,
        studentName: student.full_name,
        examTrack: student.exam_track,
        gradeLevel: student.grade_level,
        linkedParentNames: linkedParentNamesByStudent.get(student.id) ?? [],
        observations: studentObs,
        averageRawScore: avgRaw,
        averageWeightedScore: avgWeighted,
        hasSupportRequest: studentObs.some((o) => o.supportNeeded),
        status: hasObs ? "submitted" : "pending",
      };
    }
  );

  let submittedStudentCount = 0;
  let supportRequestCount = 0;
  let rawSum = 0;
  let weightedSum = 0;

  for (const item of items) {
    if (item.status === "submitted" && item.averageRawScore !== null && item.averageWeightedScore !== null) {
      submittedStudentCount += 1;
      rawSum += item.averageRawScore;
      weightedSum += item.averageWeightedScore;
    }
    if (item.hasSupportRequest) {
      supportRequestCount += 1;
    }
  }

  const stats: CoachParentObservationsStats = {
    totalActiveStudents: items.length,
    submittedStudentCount,
    pendingStudentCount: Math.max(0, items.length - submittedStudentCount),
    supportRequestCount,
    averageRawScore:
      submittedStudentCount > 0
        ? Number((rawSum / submittedStudentCount).toFixed(1))
        : null,
    averageWeightedScore:
      submittedStudentCount > 0
        ? Number((weightedSum / submittedStudentCount).toFixed(2))
        : null,
  };

  return {
    coachProfile,
    selectedWeekStart,
    currentWeekStart,
    items,
    stats,
  };
}
