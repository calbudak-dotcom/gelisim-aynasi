import type {
  ReportCardGradeBand,
  ReportCardPillarScoresInput,
  ReportCardScoreSummary,
} from "@/lib/types/report-card";

/**
 * Gelişim Aynası 100 Puanlık Karne Sütun Tavanları.
 * 40 + 15 + 25 + 20 = 100
 */
export const REPORT_CARD_MAX_SCORES = {
  dailyGoals: 40,
  parentObservation: 15,
  mockExam: 25,
  coachEvaluation: 20,
  total: 100,
} as const;

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.max(min, Math.min(max, value));
}

function roundTwo(value: number): number {
  return Number(value.toFixed(2));
}

/**
 * Tek bir sütunun katkısını 0..maxScore aralığında 2 ondalık basamağa sınırlandırır.
 */
export function clampPillarContribution(
  value: number,
  maxScore: number
): number {
  return roundTwo(clampNumber(value, 0, maxScore));
}

/**
 * Sütun 1: Haftalık günlük hedef etkin puanlarından (0..100 listesi)
 * 0..40 arası karne katkısı üretir.
 * Haftada en az 1 kayıt yoksa 0 döner; kayıtlı günlerin ortalaması yerine
 * haftanın 7 günü üzerinden ortalama almak için 7 elemanlı dizi verilebilir
 * veya ortalama 0..100 değeri doğrudan dönüştürülebilir.
 */
export function calculateDailyPillarWeeklyPoints(
  dailyEffectiveScores: readonly number[]
): number {
  if (dailyEffectiveScores.length === 0) {
    return 0;
  }
  const sum = dailyEffectiveScores.reduce(
    (acc, score) => acc + clampNumber(score, 0, 100),
    0
  );
  const avgDaily = sum / dailyEffectiveScores.length;
  return clampPillarContribution(
    (avgDaily / 100) * REPORT_CARD_MAX_SCORES.dailyGoals,
    REPORT_CARD_MAX_SCORES.dailyGoals
  );
}

/**
 * Sütun 2: Seçili haftadaki veli gözlem ağırlıklı puanlarından (0..15)
 * 0..15 arası karne katkısı üretir.
 */
export function calculateParentPillarWeeklyPoints(
  weightedScores: readonly number[]
): number {
  if (weightedScores.length === 0) {
    return 0;
  }
  const sum = weightedScores.reduce(
    (acc, score) =>
      acc + clampNumber(score, 0, REPORT_CARD_MAX_SCORES.parentObservation),
    0
  );
  return clampPillarContribution(
    sum / weightedScores.length,
    REPORT_CARD_MAX_SCORES.parentObservation
  );
}

/**
 * Sütun 3: Deneme ağırlıklı puanlarından (0..25) 0..25 arası karne katkısı üretir.
 */
export function calculateMockExamPillarPoints(
  weightedScores: readonly number[]
): number {
  if (weightedScores.length === 0) {
    return 0;
  }
  const sum = weightedScores.reduce(
    (acc, score) =>
      acc + clampNumber(score, 0, REPORT_CARD_MAX_SCORES.mockExam),
    0
  );
  return clampPillarContribution(
    sum / weightedScores.length,
    REPORT_CARD_MAX_SCORES.mockExam
  );
}

/**
 * Sütun 4: Koç değerlendirme puanını 0..20 arası tam sayıya sınırlandırır.
 */
export function clampCoachEvaluationScore(score: number): number {
  if (!Number.isFinite(score)) {
    return 0;
  }
  return Math.max(
    0,
    Math.min(REPORT_CARD_MAX_SCORES.coachEvaluation, Math.round(score))
  );
}

/**
 * Toplam karne puanı (0..100) için Türkçe değerlendirme bandını döndürür.
 */
export function resolveReportCardGradeBand(
  totalScore: number
): ReportCardGradeBand {
  const safe = clampNumber(totalScore, 0, REPORT_CARD_MAX_SCORES.total);
  if (safe >= 85) {
    return "Üstün Başarı";
  }
  if (safe >= 70) {
    return "Güçlü İlerleme";
  }
  if (safe >= 50) {
    return "Gelişime Açık";
  }
  return "Yakın Takip Gerekli";
}

/**
 * 4 ana sütunu (Günlük 0..40 + Veli 0..15 + Deneme 0..25 + Koç 0..20)
 * 0..100 arası toplam Gelişim Aynası karne puanında birleştirir.
 */
export function combineFourPillarReportCard(
  input: ReportCardPillarScoresInput
): ReportCardScoreSummary {
  const dailyGoalsScore = clampPillarContribution(
    input.dailyGoalsScore,
    REPORT_CARD_MAX_SCORES.dailyGoals
  );
  const parentObservationScore = clampPillarContribution(
    input.parentObservationScore,
    REPORT_CARD_MAX_SCORES.parentObservation
  );
  const mockExamScore = clampPillarContribution(
    input.mockExamScore,
    REPORT_CARD_MAX_SCORES.mockExam
  );
  const coachEvaluationScore = clampCoachEvaluationScore(
    input.coachEvaluationScore
  );

  const rawTotal =
    dailyGoalsScore +
    parentObservationScore +
    mockExamScore +
    coachEvaluationScore;

  const totalScore = Math.max(
    0,
    Math.min(REPORT_CARD_MAX_SCORES.total, roundTwo(rawTotal))
  );

  return {
    dailyGoalsScore,
    parentObservationScore,
    mockExamScore,
    coachEvaluationScore,
    totalScore,
    gradeBand: resolveReportCardGradeBand(totalScore),
  };
}
