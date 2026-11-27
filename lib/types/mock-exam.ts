import type {
  ExamTrack,
  MockExamResultRow,
  MockExamSubjectScore,
  MockExamTemplateKey,
  MockExamType,
  ProfileRow,
} from "@/types/database";

export interface MockExamSubjectDefinition {
  readonly key: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly maxQuestions: number;
}

export interface MockExamTemplateDefinition {
  readonly key: MockExamTemplateKey;
  readonly examType: MockExamType;
  readonly label: string;
  readonly shortLabel: string;
  readonly maxQuestions: number;
  readonly subjects: ReadonlyArray<MockExamSubjectDefinition>;
}

/**
 * LGS (90 soru), TYT (120 soru) ve AYT (80 soru) ders şablonları.
 */
export const MOCK_EXAM_TEMPLATES: Record<
  MockExamTemplateKey,
  MockExamTemplateDefinition
> = {
  LGS: {
    key: "LGS",
    examType: "LGS",
    label: "LGS Denemesi (90 Soru)",
    shortLabel: "LGS",
    maxQuestions: 90,
    subjects: [
      { key: "turkce", label: "Türkçe", shortLabel: "Türkçe", maxQuestions: 20 },
      {
        key: "inkilap",
        label: "İnkılap Tarihi ve Atatürkçülük",
        shortLabel: "İnkılap",
        maxQuestions: 10,
      },
      {
        key: "din",
        label: "Din Kültürü ve Ahlak Bilgisi",
        shortLabel: "Din K.",
        maxQuestions: 10,
      },
      {
        key: "ingilizce",
        label: "Yabancı Dil (İngilizce)",
        shortLabel: "İngilizce",
        maxQuestions: 10,
      },
      {
        key: "matematik",
        label: "Matematik",
        shortLabel: "Mat",
        maxQuestions: 20,
      },
      {
        key: "fen",
        label: "Fen Bilimleri",
        shortLabel: "Fen",
        maxQuestions: 20,
      },
    ],
  },
  TYT: {
    key: "TYT",
    examType: "TYT",
    label: "TYT Denemesi (120 Soru)",
    shortLabel: "TYT",
    maxQuestions: 120,
    subjects: [
      { key: "turkce", label: "Türkçe", shortLabel: "Türkçe", maxQuestions: 40 },
      {
        key: "sosyal",
        label: "Sosyal Bilimler",
        shortLabel: "Sosyal",
        maxQuestions: 20,
      },
      {
        key: "matematik",
        label: "Temel Matematik",
        shortLabel: "Mat",
        maxQuestions: 40,
      },
      {
        key: "fen",
        label: "Fen Bilimleri",
        shortLabel: "Fen",
        maxQuestions: 20,
      },
    ],
  },
  AYT_SAY: {
    key: "AYT_SAY",
    examType: "AYT",
    label: "AYT Sayısal (80 Soru)",
    shortLabel: "AYT SAY",
    maxQuestions: 80,
    subjects: [
      {
        key: "matematik",
        label: "AYT Matematik",
        shortLabel: "Mat",
        maxQuestions: 40,
      },
      { key: "fizik", label: "Fizik", shortLabel: "Fizik", maxQuestions: 14 },
      { key: "kimya", label: "Kimya", shortLabel: "Kimya", maxQuestions: 13 },
      {
        key: "biyoloji",
        label: "Biyoloji",
        shortLabel: "Biyo",
        maxQuestions: 13,
      },
    ],
  },
  AYT_EA: {
    key: "AYT_EA",
    examType: "AYT",
    label: "AYT Eşit Ağırlık (80 Soru)",
    shortLabel: "AYT EA",
    maxQuestions: 80,
    subjects: [
      {
        key: "matematik",
        label: "AYT Matematik",
        shortLabel: "Mat",
        maxQuestions: 40,
      },
      {
        key: "edebiyat",
        label: "Türk Dili ve Edebiyatı",
        shortLabel: "Edeb.",
        maxQuestions: 24,
      },
      {
        key: "tarih1",
        label: "Tarih-1",
        shortLabel: "Tar-1",
        maxQuestions: 10,
      },
      {
        key: "cografya1",
        label: "Coğrafya-1",
        shortLabel: "Coğ-1",
        maxQuestions: 6,
      },
    ],
  },
  AYT_SOZ: {
    key: "AYT_SOZ",
    examType: "AYT",
    label: "AYT Sözel (80 Soru)",
    shortLabel: "AYT SÖZ",
    maxQuestions: 80,
    subjects: [
      {
        key: "edebiyat",
        label: "Türk Dili ve Edebiyatı",
        shortLabel: "Edeb.",
        maxQuestions: 24,
      },
      {
        key: "tarih1",
        label: "Tarih-1",
        shortLabel: "Tar-1",
        maxQuestions: 10,
      },
      {
        key: "cografya1",
        label: "Coğrafya-1",
        shortLabel: "Coğ-1",
        maxQuestions: 6,
      },
      {
        key: "tarih2",
        label: "Tarih-2",
        shortLabel: "Tar-2",
        maxQuestions: 11,
      },
      {
        key: "cografya2",
        label: "Coğrafya-2",
        shortLabel: "Coğ-2",
        maxQuestions: 11,
      },
      {
        key: "felsefe",
        label: "Felsefe Grubu",
        shortLabel: "Fels.",
        maxQuestions: 12,
      },
      {
        key: "din",
        label: "Din Kültürü",
        shortLabel: "Din K.",
        maxQuestions: 6,
      },
    ],
  },
};

export const MOCK_EXAM_TEMPLATE_LIST: ReadonlyArray<MockExamTemplateDefinition> =
  [
    MOCK_EXAM_TEMPLATES.TYT,
    MOCK_EXAM_TEMPLATES.AYT_SAY,
    MOCK_EXAM_TEMPLATES.AYT_EA,
    MOCK_EXAM_TEMPLATES.AYT_SOZ,
    MOCK_EXAM_TEMPLATES.LGS,
  ];

export function getDefaultTemplateForExamTrack(
  examTrack: ExamTrack | null | undefined
): MockExamTemplateKey {
  if (examTrack === "LGS") {
    return "LGS";
  }
  return "TYT";
}

export function getRecommendedTemplatesForExamTrack(
  examTrack: ExamTrack | null | undefined
): MockExamTemplateKey[] {
  switch (examTrack) {
    case "LGS":
      return ["LGS"];
    case "YKS_SAY":
      return ["TYT", "AYT_SAY"];
    case "YKS_EA":
      return ["TYT", "AYT_EA"];
    case "YKS_SOZ":
      return ["TYT", "AYT_SOZ"];
    case "YKS_DIL":
      return ["TYT", "AYT_EA", "AYT_SOZ"];
    default:
      return ["TYT", "AYT_SAY", "AYT_EA", "AYT_SOZ", "LGS"];
  }
}

export interface MockExamSubjectInput {
  key: string;
  correct: number;
  wrong: number;
}

export interface MockExamBreakdown {
  examType: MockExamType;
  examTemplate: MockExamTemplateKey;
  maxQuestions: number;
  subjects: MockExamSubjectScore[];
  totalCorrect: number;
  totalWrong: number;
  totalBlank: number;
  totalNet: number;
  /** 0..100 ölçeğinde başarı yüzdesi */
  normalizedScore: number;
  /** 100 puanlık Gelişim Aynası modelinde 0..25 ağırlıklı puan */
  weightedScore: number;
}

export interface SaveMockExamInput {
  id?: string;
  studentId: string;
  examTemplate: MockExamTemplateKey;
  examName: string;
  examDate: string;
  subjects: MockExamSubjectInput[];
  notes: string;
}

export interface DeleteMockExamInput {
  examId: string;
}

export interface MockExamListItem {
  id: string;
  studentId: string;
  studentName: string;
  studentExamTrack: ExamTrack | null;
  studentGradeLevel: string | null;
  enteredBy: string;
  enteredByRole: "student" | "coach" | "other";
  examType: MockExamType;
  examTemplate: MockExamTemplateKey;
  examName: string;
  examDate: string;
  maxQuestions: number;
  totalCorrect: number;
  totalWrong: number;
  totalBlank: number;
  totalNet: number;
  normalizedScore: number;
  weightedScore: number;
  subjectScores: MockExamSubjectScore[];
  notes: string | null;
  /** Aynı öğrencinin bir önceki aynı tür denemesine göre net farkı */
  netDelta: number | null;
  updatedAt: string;
}

export interface StudentMockExamsStats {
  totalExams: number;
  latestNet: number | null;
  latestWeightedScore: number | null;
  averageWeightedScore: number | null;
  bestNetByType: Partial<Record<MockExamType, number>>;
}

export interface StudentMockExamsPageData {
  profile: ProfileRow;
  todayIsoDate: string;
  exams: MockExamListItem[];
  stats: StudentMockExamsStats;
}

export interface CoachStudentOption {
  id: string;
  fullName: string;
  examTrack: ExamTrack | null;
  gradeLevel: string | null;
}

export interface CoachMockExamsStats {
  totalExams: number;
  activeStudentCount: number;
  studentsWithExamsCount: number;
  averageWeightedScore: number | null;
  tytCount: number;
  aytCount: number;
  lgsCount: number;
}

export interface CoachMockExamsPageData {
  coachProfile: ProfileRow;
  todayIsoDate: string;
  students: CoachStudentOption[];
  exams: MockExamListItem[];
  stats: CoachMockExamsStats;
}

export type NormalizedMockExamRow = MockExamResultRow;
