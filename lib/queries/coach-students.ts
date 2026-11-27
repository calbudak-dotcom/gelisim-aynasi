import { createSupabaseAdminClient, hasSupabaseAdminEnv } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ParentStudentLinkRow, ProfileRow } from "@/types/database";
import type {
  CoachManagedStudentItem,
  CoachStudentsPageData,
  CoachStudentsStats,
  LinkedParentInfo,
} from "@/types/coach-students";

async function loadAuthEmailMap(): Promise<Map<string, string>> {
  const emailMap = new Map<string, string>();
  if (!hasSupabaseAdminEnv()) {
    return emailMap;
  }

  try {
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });
    if (error || !data?.users) {
      return emailMap;
    }
    for (const user of data.users) {
      if (user.id && user.email) {
        emailMap.set(user.id, user.email);
      }
    }
  } catch {
    return emailMap;
  }

  return emailMap;
}

export async function getCoachStudentsPageData(
  coachProfile: ProfileRow
): Promise<CoachStudentsPageData> {
  const supabase = await createSupabaseServerClient();

  const [studentsRes, parentsRes, linksRes, emailMap] = await Promise.all([
    supabase
      .from("profiles")
      .select("*")
      .eq("role", "student")
      .order("full_name", { ascending: true }),
    supabase
      .from("profiles")
      .select("*")
      .eq("role", "parent")
      .order("full_name", { ascending: true }),
    supabase
      .from("parent_student_links")
      .select("*")
      .order("created_at", { ascending: true }),
    loadAuthEmailMap(),
  ]);

  const studentRows: ProfileRow[] = studentsRes.data ?? [];
  const parentRows: ProfileRow[] = parentsRes.data ?? [];
  const linkRows: ParentStudentLinkRow[] = linksRes.data ?? [];

  const parentById = new Map<string, ProfileRow>();
  for (const parent of parentRows) {
    parentById.set(parent.id, parent);
  }

  const parentsByStudentId = new Map<string, LinkedParentInfo[]>();
  const uniqueLinkedParentIds = new Set<string>();

  for (const link of linkRows) {
    const parentProfile = parentById.get(link.parent_id);
    if (!parentProfile) {
      continue;
    }
    uniqueLinkedParentIds.add(parentProfile.id);

    const list = parentsByStudentId.get(link.student_id) ?? [];
    list.push({
      linkId: link.id,
      parentId: parentProfile.id,
      fullName: parentProfile.full_name,
      email: emailMap.get(parentProfile.id) ?? null,
      isActive: parentProfile.is_active ?? true,
    });
    parentsByStudentId.set(link.student_id, list);
  }

  const students: CoachManagedStudentItem[] = studentRows
    .map((student) => ({
      id: student.id,
      fullName: student.full_name,
      email: emailMap.get(student.id) ?? null,
      examTrack: student.exam_track,
      gradeLevel: student.grade_level,
      isActive: student.is_active ?? true,
      createdAt: student.created_at,
      parents: parentsByStudentId.get(student.id) ?? [],
    }))
    .sort((a, b) => {
      if (a.isActive !== b.isActive) {
        return a.isActive ? -1 : 1;
      }
      return a.fullName.localeCompare(b.fullName, "tr-TR");
    });

  let activeCount = 0;
  let inactiveCount = 0;
  let yksActiveCount = 0;
  let lgsActiveCount = 0;

  for (const student of students) {
    if (student.isActive) {
      activeCount += 1;
      if (student.examTrack === "LGS") {
        lgsActiveCount += 1;
      } else if (student.examTrack?.startsWith("YKS")) {
        yksActiveCount += 1;
      }
    } else {
      inactiveCount += 1;
    }
  }

  const stats: CoachStudentsStats = {
    totalCount: students.length,
    activeCount,
    inactiveCount,
    yksActiveCount,
    lgsActiveCount,
    linkedParentCount: uniqueLinkedParentIds.size,
  };

  return {
    coachProfile,
    students,
    stats,
  };
}
