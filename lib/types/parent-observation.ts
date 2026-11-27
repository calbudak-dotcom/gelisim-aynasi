import type {
  ExamTrack,
  ParentWeeklyObservationRow,
  ProfileRow,
} from "@/types/database";

export type ParentObservationCriterionKey =
  | "studyRoutineScore"
  | "focusAttentionScore"
  | "screenSleepDisciplineScore"
  | "motivationMoodScore";

export interface ParentObservationCriterionMeta {
  readonly key: ParentObservationCriterionKey;
  readonly label: string;
  readonly description: string;
  readonly lowHint: string;
  readonly highHint: string;
}

export const PARENT_OBSERVATION_CRITERIA: ReadonlyArray<ParentObservationCriterionMeta> =
  [
    {
      key: "studyRoutineScore",
      label: "Evde Çalışma Düzeni ve Disiplini",
      description:
        "Günlük çalışma saatlerine uyma, masa başında düzenli ve planlı ilerleme durumu.",
      lowHint: "0 • Hiç düzen yok",
      highHint: "5 • Çok disiplinli",
    },
    {
      key: "focusAttentionScore",
      label: "Ders Odaklanması ve Dikkat",
      description:
        "Çalışma sırasında dikkat dağınıklığı yaşamadan dersi sürdürebilme becerisi.",
      lowHint: "0 • Çok dağınık",
      highHint: "5 • Tam odaklanma",
    },
    {
      key: "screenSleepDisciplineScore",
      label: "Telefon / Ekran ve Uyku Disiplini",
      description:
        "Telefon kullanımını sınırlama, gece geç saatlere kalmadan düzenli uyuma alışkanlığı.",
      lowHint: "0 • Kontrolsüz",
      highHint: "5 • Çok kontrollü",
    },
    {
      key: "motivationMoodScore",
      label: "Genel Motivasyon ve Moral Durumu",
      description:
        "Hafta boyunca sınava yönelik istek, özgüven ve ev içi iletişim/moral dengesi.",
      lowHint: "0 • Çok düşük",
      highHint: "5 • Çok yüksek",
    },
  ];

export interface ParentObservationCriteriaScores {
  studyRoutineScore: number;
  focusAttentionScore: number;
  screenSleepDisciplineScore: number;
  motivationMoodScore: number;
}

export interface ParentObservationScoreBreakdown
  extends ParentObservationCriteriaScores {
  /** 4 kriterin toplamı (0..20) */
  rawScore: number;
  /** 100 puanlık Gelişim Aynası modeline ağırlıklı katkı (0..15) */
  weightedScore: number;
  /** 0..100 ölçeğine normalize edilmiş sütun yüzdesi */
  normalizedScore: number;
  levelLabel: "Çok Güçlü" | "İyi" | "Geliştirilmeli" | "Destek Gerekli";
}

export interface SaveParentObservationInput
  extends ParentObservationCriteriaScores {
  studentId: string;
  weekStartDate: string;
  parentNote: string;
  supportNeeded: boolean;
}

export interface ParentLinkedStudentSummary {
  id: string;
  fullName: string;
  examTrack: ExamTrack | null;
  gradeLevel: string | null;
  isActive: boolean;
}

export interface ParentObservationHistoryItem {
  id: string;
  weekStartDate: string;
  rawScore: number;
  weightedScore: number;
  supportNeeded: boolean;
  parentNote: string | null;
  updatedAt: string;
}

export interface ParentObservationPageData {
  parentProfile: ProfileRow;
  selectedWeekStart: string;
  currentWeekStart: string;
  linkedStudents: ParentLinkedStudentSummary[];
  /** studentId -> seçili haftanın mevcut gözlem kaydı */
  currentWeekObservationsByStudent: Record<
    string,
    ParentWeeklyObservationRow | null
  >;
  /** studentId -> son haftaların gözlem geçmişi */
  historyByStudent: Record<string, ParentObservationHistoryItem[]>;
}

export interface CoachParentObservationEntry {
  observationId: string;
  parentId: string;
  parentName: string;
  studyRoutineScore: number;
  focusAttentionScore: number;
  screenSleepDisciplineScore: number;
  motivationMoodScore: number;
  rawScore: number;
  weightedScore: number;
  parentNote: string | null;
  supportNeeded: boolean;
  updatedAt: string;
}

export interface CoachStudentWeeklyObservationItem {
  studentId: string;
  studentName: string;
  examTrack: ExamTrack | null;
  gradeLevel: string | null;
  linkedParentNames: string[];
  observations: CoachParentObservationEntry[];
  /** Birden fazla veli girişi varsa ortalama, tek girişte o değer */
  averageRawScore: number | null;
  averageWeightedScore: number | null;
  hasSupportRequest: boolean;
  status: "submitted" | "pending";
}

export interface CoachParentObservationsStats {
  totalActiveStudents: number;
  submittedStudentCount: number;
  pendingStudentCount: number;
  supportRequestCount: number;
  averageRawScore: number | null;
  averageWeightedScore: number | null;
}

export interface CoachParentObservationsData {
  coachProfile: ProfileRow;
  selectedWeekStart: string;
  currentWeekStart: string;
  items: CoachStudentWeeklyObservationItem[];
  stats: CoachParentObservationsStats;
}
