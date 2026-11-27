import type { ExamTrack, ProfileRow, UserRole } from "@/types/database";

export type ManagedExamTrack = Extract<
  ExamTrack,
  "YKS_SAY" | "YKS_EA" | "YKS_SOZ" | "LGS"
>;

export interface CreateStudentInput {
  fullName: string;
  email: string;
  password: string;
  examTrack: ManagedExamTrack;
  gradeLevel: string;
}

export interface LinkParentInput {
  studentId: string;
  fullName: string;
  email: string;
  password: string;
}

export interface UnlinkParentInput {
  linkId: string;
}

export interface ToggleStudentActiveInput {
  studentId: string;
  isActive: boolean;
}

export interface CreatedAccountCredentials {
  userId: string;
  role: Extract<UserRole, "student" | "parent">;
  fullName: string;
  email: string;
  password: string | null;
  examTrack?: ExamTrack | null;
  linkedStudentName?: string;
  alreadyExisted: boolean;
}

export interface LinkedParentInfo {
  linkId: string;
  parentId: string;
  fullName: string;
  email: string | null;
  isActive: boolean;
}

export interface CoachManagedStudentItem {
  id: string;
  fullName: string;
  email: string | null;
  examTrack: ExamTrack | null;
  gradeLevel: string | null;
  isActive: boolean;
  createdAt: string;
  parents: LinkedParentInfo[];
}

export interface CoachStudentsStats {
  totalCount: number;
  activeCount: number;
  inactiveCount: number;
  yksActiveCount: number;
  lgsActiveCount: number;
  linkedParentCount: number;
}

export interface CoachStudentsPageData {
  coachProfile: ProfileRow;
  students: CoachManagedStudentItem[];
  stats: CoachStudentsStats;
}
