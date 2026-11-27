import {
  MOCK_EXAM_TEMPLATES,
  type MockExamBreakdown,
  type MockExamSubjectInput,
} from "@/lib/types/mock-exam";
import type {
  ParentObservationCriteriaScores,
  ParentObservationScoreBreakdown,
} from "@/lib/types/parent-observation";
import type {
  MockExamSubjectScore,
  MockExamTemplateKey,
} from "@/types/database";

export interface PillarWeights {
  readonly dailyGoals: number;
  readonly parentObservation: number;
  readonly examResults: number;
  readonly coachEvaluation: number;
}

/**
 * Gelişim Aynası 100 puanlık değerlendirme modelinin 4 ana sütun ağırlıkları.
 * Ağırlıkların toplamı 1.0 (100 puan) olmalıdır.
 */
export const PILLAR_WEIGHTS: PillarWeights = {
  dailyGoals: 0.4,
  parentObservation: 0.15,
  examResults: 0.25,
  coachEvaluation: 0.2,
};

export const PARENT_OBSERVATION_SCORE_RULES = {
  criteriaCount: 4,
  minCriterionScore: 0,
  maxCriterionScore: 5,
  maxRawScore: 20,
  maxWeightedScore: 15,
} as const;

export const MOCK_EXAM_SCORE_RULES = {
  wrongPenaltyDivisor: 4,
  maxWeightedScore: 25,
} as const;

export const DAILY_GOAL_SCORE_RULES = {
  morningMotivationMax: 25,
  dailyPlanMax: 20,
  screenTimeMax: 20,
  eveningCompletionMax: 35,
  minGoalTextLength: 5,
  screenTimeThresholds: {
    excellentMaxMinutes: 120,
    goodMaxMinutes: 180,
    warningMaxMinutes: 240,
  },
} as const;

export interface DailyGoalScoreInput {
  morningMotivationAttended: boolean;
  dailyGoalText: string | null | undefined;
  screenTimeMinutes: number | null | undefined;
  completionPercent: number | null | undefined;
}

export interface DailyGoalScoreBreakdown {
  morningMotivationPoints: number;
  dailyPlanPoints: number;
  screenTimePoints: number;
  eveningCompletionPoints: number;
  totalScore: number;
  screenTimeLabel: "Mükemmel" | "Kontrollü" | "Dikkat" | "Yüksek" | "Girilmedi";
}

export interface FourPillarScoresInput {
  /** Öğrenci Günlük Hedefleri sütunu (0-100) */
  dailyGoalsScore: number;
  /** Veli Haftalık Gözlemleri sütunu (0-100) */
  parentObservationScore: number;
  /** Deneme ve Sınav Sonuçları sütunu (0-100) */
  examResultsScore: number;
  /** Koç Değerlendirmesi sütunu (0-100) */
  coachEvaluationScore: number;
}

export interface TotalMirrorScoreResult {
  dailyGoalsContribution: number;
  parentObservationContribution: number;
  examResultsContribution: number;
  coachEvaluationContribution: number;
  totalScore: number;
}

/**
 * Tüm puan çıktılarını 0 ile 100 arasında tam sayıya sınırlandırır.
 */
export function clampScore(score: number): number {
  if (!Number.isFinite(score)) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round(score)));
}

/**
 * Telefon ekran süresine (dakika) göre 0-20 arası disiplin puanı hesaplar.
 */
export function calculateScreenTimeScore(screenTimeMinutes: number | null | undefined): {
  points: number;
  label: DailyGoalScoreBreakdown["screenTimeLabel"];
} {
  if (
    screenTimeMinutes === null ||
    screenTimeMinutes === undefined ||
    !Number.isFinite(screenTimeMinutes) ||
    screenTimeMinutes < 0
  ) {
    return { points: 0, label: "Girilmedi" };
  }

  const minutes = Math.round(screenTimeMinutes);
  const { excellentMaxMinutes, goodMaxMinutes, warningMaxMinutes } =
    DAILY_GOAL_SCORE_RULES.screenTimeThresholds;

  if (minutes <= excellentMaxMinutes) {
    return { points: 20, label: "Mükemmel" };
  }
  if (minutes <= goodMaxMinutes) {
    return { points: 14, label: "Kontrollü" };
  }
  if (minutes <= warningMaxMinutes) {
    return { points: 8, label: "Dikkat" };
  }
  return { points: 0, label: "Yüksek" };
}

/**
 * 06:00 motivasyon, 06:30 hedef & ekran süresi ve 22:30 tamamlanma verisinden
 * "Öğrenci Günlük Hedefleri" sütunu için 0-100 arası ayrıntılı günlük puan üretir.
 */
export function calculateDailyGoalBreakdown(
  input: DailyGoalScoreInput
): DailyGoalScoreBreakdown {
  const morningMotivationPoints = input.morningMotivationAttended
    ? DAILY_GOAL_SCORE_RULES.morningMotivationMax
    : 0;

  const trimmedGoal = input.dailyGoalText?.trim() ?? "";
  const dailyPlanPoints =
    trimmedGoal.length >= DAILY_GOAL_SCORE_RULES.minGoalTextLength
      ? DAILY_GOAL_SCORE_RULES.dailyPlanMax
      : 0;

  const screenTimeResult = calculateScreenTimeScore(input.screenTimeMinutes);

  const validCompletion =
    input.completionPercent !== null &&
    input.completionPercent !== undefined &&
    Number.isFinite(input.completionPercent)
      ? Math.max(0, Math.min(100, input.completionPercent))
      : 0;

  const eveningCompletionPoints = Math.round(
    (validCompletion / 100) * DAILY_GOAL_SCORE_RULES.eveningCompletionMax
  );

  const rawTotal =
    morningMotivationPoints +
    dailyPlanPoints +
    screenTimeResult.points +
    eveningCompletionPoints;

  return {
    morningMotivationPoints,
    dailyPlanPoints,
    screenTimePoints: screenTimeResult.points,
    eveningCompletionPoints,
    totalScore: clampScore(rawTotal),
    screenTimeLabel: screenTimeResult.label,
  };
}

/**
 * Tek satırda 0-100 arası otomatik günlük hedef puanı döndürür.
 */
export function calculateDailyGoalScore(input: DailyGoalScoreInput): number {
  return calculateDailyGoalBreakdown(input).totalScore;
}

/**
 * Koç düzeltme puanı girilmişse onu, girilmemişse otomatik günlük puanı etkin puan olarak döndürür.
 */
export function getEffectiveDailyScore(
  autoDailyScore: number,
  coachAdjustedScore: number | null | undefined
): number {
  if (
    coachAdjustedScore !== null &&
    coachAdjustedScore !== undefined &&
    Number.isFinite(coachAdjustedScore)
  ) {
    return clampScore(coachAdjustedScore);
  }
  return clampScore(autoDailyScore);
}

/**
 * Haftalık günlük takip puanlarının ortalamasını (0-100) hesaplar.
 */
export function calculateWeeklyDailyPillarAverage(dailyScores: readonly number[]): number {
  if (dailyScores.length === 0) {
    return 0;
  }
  const sum = dailyScores.reduce((acc, score) => acc + clampScore(score), 0);
  return clampScore(sum / dailyScores.length);
}

/**
 * Günlük hedefler sütun puanının (0-100) 100 puanlık genel modele ağırlıklı katkısını (0-40) döndürür.
 */
export function calculateDailyPillarMirrorContribution(dailyPillarScore: number): number {
  const clamped = clampScore(dailyPillarScore);
  return Number((clamped * PILLAR_WEIGHTS.dailyGoals).toFixed(1));
}

/**
 * 4 ana sütunun 0-100 puanlarını birleştirerek toplam 0-100 Gelişim Aynası puanını hesaplar.
 */
export function calculateTotalMirrorScore(
  input: FourPillarScoresInput
): TotalMirrorScoreResult {
  const dailyGoalsContribution =
    clampScore(input.dailyGoalsScore) * PILLAR_WEIGHTS.dailyGoals;
  const parentObservationContribution =
    clampScore(input.parentObservationScore) * PILLAR_WEIGHTS.parentObservation;
  const examResultsContribution =
    clampScore(input.examResultsScore) * PILLAR_WEIGHTS.examResults;
  const coachEvaluationContribution =
    clampScore(input.coachEvaluationScore) * PILLAR_WEIGHTS.coachEvaluation;

  const totalScore = clampScore(
    dailyGoalsContribution +
      parentObservationContribution +
      examResultsContribution +
      coachEvaluationContribution
  );

  return {
    dailyGoalsContribution: Number(dailyGoalsContribution.toFixed(1)),
    parentObservationContribution: Number(parentObservationContribution.toFixed(1)),
    examResultsContribution: Number(examResultsContribution.toFixed(1)),
    coachEvaluationContribution: Number(coachEvaluationContribution.toFixed(1)),
    totalScore,
  };
}

/**
 * Tek bir veli gözlem kriterini 0 ile 5 arasında tam sayıya sınırlandırır.
 */
export function clampParentCriterionScore(value: number): number {
  if (!Number.isFinite(value)) {
    return PARENT_OBSERVATION_SCORE_RULES.minCriterionScore;
  }
  return Math.max(
    PARENT_OBSERVATION_SCORE_RULES.minCriterionScore,
    Math.min(PARENT_OBSERVATION_SCORE_RULES.maxCriterionScore, Math.round(value))
  );
}

/**
 * 4 adet 0..5 veli gözlem kriterinden 0..20 arası ham puan üretir.
 */
export function calculateParentObservationRawScore(
  scores: ParentObservationCriteriaScores
): number {
  const total =
    clampParentCriterionScore(scores.studyRoutineScore) +
    clampParentCriterionScore(scores.focusAttentionScore) +
    clampParentCriterionScore(scores.screenSleepDisciplineScore) +
    clampParentCriterionScore(scores.motivationMoodScore);

  return Math.max(
    0,
    Math.min(PARENT_OBSERVATION_SCORE_RULES.maxRawScore, Math.round(total))
  );
}

/**
 * 0..20 arası ham veli gözlem puanından 100 puanlık Gelişim Aynası modeline
 * 0..15 arası ağırlıklı puan katkısı üretir.
 */
export function calculateParentObservationWeightedScore(rawScore: number): number {
  if (!Number.isFinite(rawScore)) {
    return 0;
  }
  const safeRaw = Math.max(
    0,
    Math.min(PARENT_OBSERVATION_SCORE_RULES.maxRawScore, rawScore)
  );
  const weighted =
    (safeRaw / PARENT_OBSERVATION_SCORE_RULES.maxRawScore) *
    PARENT_OBSERVATION_SCORE_RULES.maxWeightedScore;

  return Math.max(
    0,
    Math.min(
      PARENT_OBSERVATION_SCORE_RULES.maxWeightedScore,
      Number(weighted.toFixed(2))
    )
  );
}

/**
 * 0..20 arası ham veli gözlem puanını 0..100 sütun ölçeğine normalize eder.
 */
export function calculateParentObservationNormalizedScore(
  rawScore: number
): number {
  if (!Number.isFinite(rawScore)) {
    return 0;
  }
  const safeRaw = Math.max(
    0,
    Math.min(PARENT_OBSERVATION_SCORE_RULES.maxRawScore, rawScore)
  );
  return clampScore(
    (safeRaw / PARENT_OBSERVATION_SCORE_RULES.maxRawScore) * 100
  );
}

/**
 * Veli haftalık gözlem kriterlerinin ayrıntılı 0..20 ham, 0..15 ağırlıklı ve
 * 0..100 normalize dökümünü üretir.
 */
export function calculateParentObservationBreakdown(
  scores: ParentObservationCriteriaScores
): ParentObservationScoreBreakdown {
  const studyRoutineScore = clampParentCriterionScore(scores.studyRoutineScore);
  const focusAttentionScore = clampParentCriterionScore(
    scores.focusAttentionScore
  );
  const screenSleepDisciplineScore = clampParentCriterionScore(
    scores.screenSleepDisciplineScore
  );
  const motivationMoodScore = clampParentCriterionScore(
    scores.motivationMoodScore
  );

  const rawScore = calculateParentObservationRawScore({
    studyRoutineScore,
    focusAttentionScore,
    screenSleepDisciplineScore,
    motivationMoodScore,
  });
  const weightedScore = calculateParentObservationWeightedScore(rawScore);
  const normalizedScore = calculateParentObservationNormalizedScore(rawScore);

  let levelLabel: ParentObservationScoreBreakdown["levelLabel"] = "Destek Gerekli";
  if (rawScore >= 17) {
    levelLabel = "Çok Güçlü";
  } else if (rawScore >= 13) {
    levelLabel = "İyi";
  } else if (rawScore >= 9) {
    levelLabel = "Geliştirilmeli";
  }

  return {
    studyRoutineScore,
    focusAttentionScore,
    screenSleepDisciplineScore,
    motivationMoodScore,
    rawScore,
    weightedScore,
    normalizedScore,
    levelLabel,
  };
}

/**
 * 4 yanlış = 1 doğru kuralıyla tek dersin netini (2 ondalık basamak) hesaplar.
 */
export function calculateSubjectNet(correct: number, wrong: number): number {
  const safeCorrect = Number.isFinite(correct) ? Math.max(0, Math.round(correct)) : 0;
  const safeWrong = Number.isFinite(wrong) ? Math.max(0, Math.round(wrong)) : 0;
  const net = safeCorrect - safeWrong / MOCK_EXAM_SCORE_RULES.wrongPenaltyDivisor;
  return Number(net.toFixed(2));
}

/**
 * Toplam net ve toplam soru sayısından 0..100 arası normalize başarı puanı üretir.
 */
export function calculateMockExamNormalizedScore(
  totalNet: number,
  maxQuestions: number
): number {
  if (!Number.isFinite(totalNet) || !Number.isFinite(maxQuestions) || maxQuestions <= 0) {
    return 0;
  }
  const nonNegativeNet = Math.max(0, totalNet);
  return clampScore((nonNegativeNet / maxQuestions) * 100);
}

/**
 * Toplam net ve toplam soru sayısından 100 puanlık Gelişim Aynası modelinde
 * 0..25 arası ağırlıklı deneme puanı üretir.
 */
export function calculateMockExamWeightedScore(
  totalNet: number,
  maxQuestions: number
): number {
  if (!Number.isFinite(totalNet) || !Number.isFinite(maxQuestions) || maxQuestions <= 0) {
    return 0;
  }
  const nonNegativeNet = Math.max(0, Math.min(maxQuestions, totalNet));
  const weighted =
    (nonNegativeNet / maxQuestions) * MOCK_EXAM_SCORE_RULES.maxWeightedScore;

  return Math.max(
    0,
    Math.min(MOCK_EXAM_SCORE_RULES.maxWeightedScore, Number(weighted.toFixed(2)))
  );
}

/**
 * LGS (90), TYT (120) veya AYT (80) ders şablonuna göre tüm ders netlerini,
 * toplam neti ve 0..25 ağırlıklı Gelişim Aynası puanını saf olarak hesaplar.
 */
export function calculateMockExamBreakdown(
  examTemplate: MockExamTemplateKey,
  subjectInputs: ReadonlyArray<MockExamSubjectInput>
): MockExamBreakdown {
  const template = MOCK_EXAM_TEMPLATES[examTemplate];
  const inputByKey = new Map<string, MockExamSubjectInput>();

  for (const item of subjectInputs) {
    inputByKey.set(item.key, item);
  }

  let totalCorrect = 0;
  let totalWrong = 0;
  let totalBlank = 0;
  let rawNetSum = 0;

  const subjects: MockExamSubjectScore[] = template.subjects.map((def) => {
    const raw = inputByKey.get(def.key);
    const clampedCorrect = raw && Number.isFinite(raw.correct)
      ? Math.max(0, Math.min(def.maxQuestions, Math.round(raw.correct)))
      : 0;
    const remaining = Math.max(0, def.maxQuestions - clampedCorrect);
    const clampedWrong = raw && Number.isFinite(raw.wrong)
      ? Math.max(0, Math.min(remaining, Math.round(raw.wrong)))
      : 0;
    const blank = Math.max(0, def.maxQuestions - clampedCorrect - clampedWrong);
    const net = calculateSubjectNet(clampedCorrect, clampedWrong);

    totalCorrect += clampedCorrect;
    totalWrong += clampedWrong;
    totalBlank += blank;
    rawNetSum += net;

    return {
      key: def.key,
      label: def.label,
      maxQuestions: def.maxQuestions,
      correct: clampedCorrect,
      wrong: clampedWrong,
      blank,
      net,
    };
  });

  const totalNet = Number(rawNetSum.toFixed(2));
  const normalizedScore = calculateMockExamNormalizedScore(
    totalNet,
    template.maxQuestions
  );
  const weightedScore = calculateMockExamWeightedScore(
    totalNet,
    template.maxQuestions
  );

  return {
    examType: template.examType,
    examTemplate: template.key,
    maxQuestions: template.maxQuestions,
    subjects,
    totalCorrect,
    totalWrong,
    totalBlank,
    totalNet,
    normalizedScore,
    weightedScore,
  };
}

export {
  REPORT_CARD_MAX_SCORES,
  clampPillarContribution,
  calculateDailyPillarWeeklyPoints,
  calculateParentPillarWeeklyPoints,
  calculateMockExamPillarPoints,
  clampCoachEvaluationScore,
  resolveReportCardGradeBand,
  combineFourPillarReportCard,
} from "@/lib/report-card-scoring";
