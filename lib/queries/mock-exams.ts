import { getIstanbulDateString } from "@/lib/date";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  CoachMockExamsPageData,
  CoachMockExamsStats,
  CoachStudentOption,
  MockExamListItem,
  StudentMockExamsPageData,
  StudentMockExamsStats,
} from "@/lib/types/mock-exam";
import type {
  MockExamResultRow,
  MockExamSubjectScore,
  MockExamType,
  ProfileRow,
} from "@/types/database";

function parseSubjectScores(raw: unknown): MockExamSubjectScore[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const result: MockExamSubjectScore[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const obj = item as Record<string, unknown>;
    if (typeof obj.key !== "string" || typeof obj.label !== "string") {
      continue;
    }
    result.push({
      key: obj.key,
      label: obj.label,
      maxQuestions: Number(obj.maxQuestions) || 0,
      correct: Number(obj.correct) || 0,
      wrong: Number(obj.wrong) || 0,
      blank: Number(obj.blank) || 0,
      net: Number(obj.net) || 0,
    });
  }
  return result;
}

function buildExamListWithDeltas(
  rows: MockExamResultRow[],
  profileById: Map<string, ProfileRow>
): MockExamListItem[] {
  // Önce kronolojik (eskiden yeniye) sıralayarak aynı (student_id, exam_type) için net farkı hesapla
  const ascending = [...rows].sort((a, b) => {
    if (a.exam_date !== b.exam_date) {
      return a.exam_date.localeCompare(b.exam_date);
    }
    return a.created_at.localeCompare(b.created_at);
  });

  const lastNetByStudentAndType = new Map<string, number>();
  const deltaById = new Map<string, number | null>();

  for (const row of ascending) {
    const netValue = Number(row.total_net);
    const groupKey = `${row.student_id}:${row.exam_type}`;
    const prevNet = lastNetByStudentAndType.get(groupKey);
    deltaById.set(
      row.id,
      prevNet !== undefined ? Number((netValue - prevNet).toFixed(2)) : null
    );
    lastNetByStudentAndType.set(groupKey, netValue);
  }

  // Arayüzde yeniden eskiye sıralı göster
  const descending = [...rows].sort((a, b) => {
    if (a.exam_date !== b.exam_date) {
      return b.exam_date.localeCompare(a.exam_date);
    }
    return b.created_at.localeCompare(a.created_at);
  });

  return descending.map((row) => {
    const student = profileById.get(row.student_id);
    const enteredByProfile = profileById.get(row.entered_by);
    const enteredByRole: MockExamListItem["enteredByRole"] =
      enteredByProfile?.role === "coach"
        ? "coach"
        : enteredByProfile?.role === "student" || row.entered_by === row.student_id
          ? "student"
          : "other";

    return {
      id: row.id,
      studentId: row.student_id,
      studentName: student?.full_name ?? "Öğrenci",
      studentExamTrack: student?.exam_track ?? null,
      studentGradeLevel: student?.grade_level ?? null,
      enteredBy: row.entered_by,
      enteredByRole,
      examType: row.exam_type,
      examTemplate: row.exam_template,
      examName: row.exam_name,
      examDate: row.exam_date,
      maxQuestions: row.max_questions,
      totalCorrect: row.total_correct,
      totalWrong: row.total_wrong,
      totalBlank: row.total_blank,
      totalNet: Number(row.total_net),
      normalizedScore: row.normalized_score,
      weightedScore: Number(row.weighted_score),
      subjectScores: parseSubjectScores(row.subject_scores),
      notes: row.notes,
      netDelta: deltaById.get(row.id) ?? null,
      updatedAt: row.updated_at,
    };
  });
}

export async function getStudentMockExamsPageData(
  profile: ProfileRow
): Promise<StudentMockExamsPageData> {
  const supabase = await createSupabaseServerClient();
  const todayIsoDate = getIstanbulDateString();

  const { data: rows } = await supabase
    .from("mock_exam_results")
    .select("*")
    .eq("student_id", profile.id)
    .order("exam_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(100);

  const profileById = new Map<string, ProfileRow>([[profile.id, profile]]);
  const exams = buildExamListWithDeltas(rows ?? [], profileById);

  const bestNetByType: Partial<Record<MockExamType, number>> = {};
  let weightedSum = 0;

  for (const exam of exams) {
    weightedSum += exam.weightedScore;
    const prevBest = bestNetByType[exam.examType];
    if (prevBest === undefined || exam.totalNet > prevBest) {
      bestNetByType[exam.examType] = exam.totalNet;
    }
  }

  const latestExam = exams[0] ?? null;

  const stats: StudentMockExamsStats = {
    totalExams: exams.length,
    latestNet: latestExam ? latestExam.totalNet : null,
    latestWeightedScore: latestExam ? latestExam.weightedScore : null,
    averageWeightedScore:
      exams.length > 0 ? Number((weightedSum / exams.length).toFixed(2)) : null,
    bestNetByType,
  };

  return {
    profile,
    todayIsoDate,
    exams,
    stats,
  };
}

export async function getCoachMockExamsPageData(
  coachProfile: ProfileRow
): Promise<CoachMockExamsPageData> {
  const supabase = await createSupabaseServerClient();
  const todayIsoDate = getIstanbulDateString();

  const [studentsRes, examsRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("*")
      .eq("role", "student")
      .eq("is_active", true)
      .order("full_name", { ascending: true }),
    supabase
      .from("mock_exam_results")
      .select("*")
      .order("exam_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(300),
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

  const profileById = new Map<string, ProfileRow>([
    [coachProfile.id, coachProfile],
  ]);
  for (const student of studentProfiles) {
    profileById.set(student.id, student);
  }

  const activeStudentIds = new Set(studentProfiles.map((s) => s.id));
  const rawRows = (examsRes.data ?? []).filter((row) =>
    activeStudentIds.has(row.student_id)
  );

  const exams = buildExamListWithDeltas(rawRows, profileById);

  const students: CoachStudentOption[] = studentProfiles.map((student) => ({
    id: student.id,
    fullName: student.full_name,
    examTrack: student.exam_track,
    gradeLevel: student.grade_level,
  }));

  const uniqueStudentsWithExams = new Set<string>();
  let weightedSum = 0;
  let tytCount = 0;
  let aytCount = 0;
  let lgsCount = 0;

  for (const exam of exams) {
    uniqueStudentsWithExams.add(exam.studentId);
    weightedSum += exam.weightedScore;
    if (exam.examType === "TYT") {
      tytCount += 1;
    } else if (exam.examType === "AYT") {
      aytCount += 1;
    } else if (exam.examType === "LGS") {
      lgsCount += 1;
    }
  }

  const stats: CoachMockExamsStats = {
    totalExams: exams.length,
    activeStudentCount: students.length,
    studentsWithExamsCount: uniqueStudentsWithExams.size,
    averageWeightedScore:
      exams.length > 0 ? Number((weightedSum / exams.length).toFixed(2)) : null,
    tytCount,
    aytCount,
    lgsCount,
  };

  return {
    coachProfile,
    todayIsoDate,
    students,
    exams,
    stats,
  };
}
