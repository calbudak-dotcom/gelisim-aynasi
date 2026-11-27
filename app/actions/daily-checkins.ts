"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isValidIsoDate } from "@/lib/date";
import {
  calculateDailyGoalScore,
  clampScore,
  DAILY_GOAL_SCORE_RULES,
} from "@/lib/scoring";
import type { DailyCheckinInsert, DailyCheckinRow, ProfileRow } from "@/types/database";
import type {
  ActionResult,
  CoachReviewInput,
  DailyPlanAndScreenTimeInput,
  EveningCompletionInput,
  MorningAttendanceInput,
} from "@/types/daily-checkin";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function requireAuthenticatedProfile(): Promise<
  { ok: true; profile: ProfileRow } | { ok: false; message: string }
> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false,
      message: "Oturumunuz bulunamadı. Lütfen tekrar giriş yapın.",
    };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError || !profile) {
    return {
      ok: false,
      message:
        "Kullanıcı profiliniz bulunamadı. Lütfen Cüneyt Hocam ile iletişime geçin.",
    };
  }

  return { ok: true, profile };
}

async function fetchExistingDailyCheckin(
  studentId: string,
  targetDate: string
): Promise<DailyCheckinRow | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("daily_checkins")
    .select("*")
    .eq("student_id", studentId)
    .eq("target_date", targetDate)
    .maybeSingle();

  return data ?? null;
}

function validateOptionalMinutes(
  value: number | null,
  fieldLabel: string
): string | null {
  if (value === null) {
    return null;
  }
  if (!Number.isFinite(value) || !Number.isInteger(value)) {
    return `${fieldLabel} tam sayı olmalıdır.`;
  }
  if (value < 0 || value > 1440) {
    return `${fieldLabel} 0 ile 1440 dakika arasında olmalıdır.`;
  }
  return null;
}

/**
 * 06:00 Her Sabah Motivasyon katılımını kaydeder ve günlük puanı günceller.
 */
export async function saveMorningAttendanceAction(
  input: MorningAttendanceInput
): Promise<ActionResult<DailyCheckinRow>> {
  if (!isValidIsoDate(input.targetDate)) {
    return { ok: false, message: "Geçersiz tarih biçimi seçildi." };
  }

  const auth = await requireAuthenticatedProfile();
  if (!auth.ok) {
    return { ok: false, message: auth.message };
  }
  if (auth.profile.role !== "student") {
    return {
      ok: false,
      message: "Sabah motivasyon katılımını yalnızca öğrenci hesapları işaretleyebilir.",
    };
  }

  const existing = await fetchExistingDailyCheckin(auth.profile.id, input.targetDate);
  const nowIso = new Date().toISOString();

  const nextAutoScore = calculateDailyGoalScore({
    morningMotivationAttended: input.attended,
    dailyGoalText: existing?.daily_goal_text ?? null,
    screenTimeMinutes: existing?.screen_time_minutes ?? null,
    completionPercent: existing?.completion_percent ?? null,
  });

  const payload: DailyCheckinInsert = {
    student_id: auth.profile.id,
    target_date: input.targetDate,
    morning_motivation_attended: input.attended,
    morning_checkin_at: input.attended ? nowIso : null,
    daily_goal_text: existing?.daily_goal_text ?? null,
    planned_study_minutes: existing?.planned_study_minutes ?? null,
    screen_time_minutes: existing?.screen_time_minutes ?? null,
    plan_submitted_at: existing?.plan_submitted_at ?? null,
    completion_percent: existing?.completion_percent ?? null,
    actual_study_minutes: existing?.actual_study_minutes ?? null,
    evening_reflection: existing?.evening_reflection ?? null,
    evening_submitted_at: existing?.evening_submitted_at ?? null,
    auto_daily_score: nextAutoScore,
  };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("daily_checkins")
    .upsert(payload, { onConflict: "student_id,target_date" })
    .select("*")
    .single();

  if (error || !data) {
    return {
      ok: false,
      message: "Sabah katılımı kaydedilirken bir hata oluştu. Lütfen tekrar deneyin.",
    };
  }

  revalidatePath("/ogrenci/gunluk-takip");
  revalidatePath("/koc/gunluk-takip");

  return {
    ok: true,
    message: input.attended
      ? "06:00 Her Sabah Motivasyon katılımınız kaydedildi (+25 puan)."
      : "Sabah motivasyon katılımı güncellendi.",
    data,
  };
}

/**
 * 06:30 Günlük çalışma hedefi ve telefon ekran süresi bildirimini kaydeder.
 */
export async function saveDailyPlanAndScreenTimeAction(
  input: DailyPlanAndScreenTimeInput
): Promise<ActionResult<DailyCheckinRow>> {
  if (!isValidIsoDate(input.targetDate)) {
    return { ok: false, message: "Geçersiz tarih biçimi seçildi." };
  }

  const trimmedGoal = input.dailyGoalText.trim();
  if (trimmedGoal.length < DAILY_GOAL_SCORE_RULES.minGoalTextLength) {
    return {
      ok: false,
      message: `Günlük hedef en az ${DAILY_GOAL_SCORE_RULES.minGoalTextLength} karakter olmalıdır.`,
    };
  }
  if (trimmedGoal.length > 1000) {
    return {
      ok: false,
      message: "Günlük hedef metni en fazla 1000 karakter olabilir.",
    };
  }

  if (
    !Number.isFinite(input.screenTimeMinutes) ||
    !Number.isInteger(input.screenTimeMinutes) ||
    input.screenTimeMinutes < 0 ||
    input.screenTimeMinutes > 1440
  ) {
    return {
      ok: false,
      message: "Telefon ekran süresi 0 ile 1440 dakika arasında tam sayı olmalıdır.",
    };
  }

  const plannedMinutesError = validateOptionalMinutes(
    input.plannedStudyMinutes,
    "Planlanan çalışma süresi"
  );
  if (plannedMinutesError) {
    return { ok: false, message: plannedMinutesError };
  }

  const auth = await requireAuthenticatedProfile();
  if (!auth.ok) {
    return { ok: false, message: auth.message };
  }
  if (auth.profile.role !== "student") {
    return {
      ok: false,
      message: "Günlük hedef ve ekran süresini yalnızca öğrenci hesapları girebilir.",
    };
  }

  const existing = await fetchExistingDailyCheckin(auth.profile.id, input.targetDate);
  const nowIso = new Date().toISOString();

  const nextAutoScore = calculateDailyGoalScore({
    morningMotivationAttended: existing?.morning_motivation_attended ?? false,
    dailyGoalText: trimmedGoal,
    screenTimeMinutes: input.screenTimeMinutes,
    completionPercent: existing?.completion_percent ?? null,
  });

  const payload: DailyCheckinInsert = {
    student_id: auth.profile.id,
    target_date: input.targetDate,
    morning_motivation_attended: existing?.morning_motivation_attended ?? false,
    morning_checkin_at: existing?.morning_checkin_at ?? null,
    daily_goal_text: trimmedGoal,
    planned_study_minutes: input.plannedStudyMinutes,
    screen_time_minutes: input.screenTimeMinutes,
    plan_submitted_at: nowIso,
    completion_percent: existing?.completion_percent ?? null,
    actual_study_minutes: existing?.actual_study_minutes ?? null,
    evening_reflection: existing?.evening_reflection ?? null,
    evening_submitted_at: existing?.evening_submitted_at ?? null,
    auto_daily_score: nextAutoScore,
  };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("daily_checkins")
    .upsert(payload, { onConflict: "student_id,target_date" })
    .select("*")
    .single();

  if (error || !data) {
    return {
      ok: false,
      message: "Günlük hedef kaydedilirken bir hata oluştu. Lütfen tekrar deneyin.",
    };
  }

  revalidatePath("/ogrenci/gunluk-takip");
  revalidatePath("/koc/gunluk-takip");

  return {
    ok: true,
    message: "06:30 günlük hedef ve ekran süresi bildiriminiz kaydedildi.",
    data,
  };
}

/**
 * 22:30 Akşam tamamlanma yüzdesi ve fiili çalışma süresi raporunu kaydeder.
 */
export async function saveEveningCompletionAction(
  input: EveningCompletionInput
): Promise<ActionResult<DailyCheckinRow>> {
  if (!isValidIsoDate(input.targetDate)) {
    return { ok: false, message: "Geçersiz tarih biçimi seçildi." };
  }

  if (
    !Number.isFinite(input.completionPercent) ||
    !Number.isInteger(input.completionPercent) ||
    input.completionPercent < 0 ||
    input.completionPercent > 100
  ) {
    return {
      ok: false,
      message: "Tamamlanma yüzdesi 0 ile 100 arasında tam sayı olmalıdır.",
    };
  }

  const actualMinutesError = validateOptionalMinutes(
    input.actualStudyMinutes,
    "Fiili çalışma süresi"
  );
  if (actualMinutesError) {
    return { ok: false, message: actualMinutesError };
  }

  const trimmedReflection = input.eveningReflection.trim();
  if (trimmedReflection.length > 1000) {
    return {
      ok: false,
      message: "Akşam değerlendirme notu en fazla 1000 karakter olabilir.",
    };
  }

  const auth = await requireAuthenticatedProfile();
  if (!auth.ok) {
    return { ok: false, message: auth.message };
  }
  if (auth.profile.role !== "student") {
    return {
      ok: false,
      message: "Akşam raporunu yalnızca öğrenci hesapları kaydedebilir.",
    };
  }

  const existing = await fetchExistingDailyCheckin(auth.profile.id, input.targetDate);
  const nowIso = new Date().toISOString();

  const nextAutoScore = calculateDailyGoalScore({
    morningMotivationAttended: existing?.morning_motivation_attended ?? false,
    dailyGoalText: existing?.daily_goal_text ?? null,
    screenTimeMinutes: existing?.screen_time_minutes ?? null,
    completionPercent: input.completionPercent,
  });

  const payload: DailyCheckinInsert = {
    student_id: auth.profile.id,
    target_date: input.targetDate,
    morning_motivation_attended: existing?.morning_motivation_attended ?? false,
    morning_checkin_at: existing?.morning_checkin_at ?? null,
    daily_goal_text: existing?.daily_goal_text ?? null,
    planned_study_minutes: existing?.planned_study_minutes ?? null,
    screen_time_minutes: existing?.screen_time_minutes ?? null,
    plan_submitted_at: existing?.plan_submitted_at ?? null,
    completion_percent: input.completionPercent,
    actual_study_minutes: input.actualStudyMinutes,
    evening_reflection: trimmedReflection.length > 0 ? trimmedReflection : null,
    evening_submitted_at: nowIso,
    auto_daily_score: nextAutoScore,
  };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("daily_checkins")
    .upsert(payload, { onConflict: "student_id,target_date" })
    .select("*")
    .single();

  if (error || !data) {
    return {
      ok: false,
      message: "Akşam raporu kaydedilirken bir hata oluştu. Lütfen tekrar deneyin.",
    };
  }

  revalidatePath("/ogrenci/gunluk-takip");
  revalidatePath("/koc/gunluk-takip");

  return {
    ok: true,
    message: `22:30 akşam raporunuz (%${input.completionPercent}) kaydedildi.`,
    data,
  };
}

/**
 * Koç (Cüneyt Hocam) öğrencinin günlük kaydını onaylar veya özel koç puanı + not kaydeder.
 */
export async function reviewStudentDailyCheckinAction(
  input: CoachReviewInput
): Promise<ActionResult<DailyCheckinRow>> {
  if (!UUID_REGEX.test(input.studentId)) {
    return { ok: false, message: "Geçersiz öğrenci kimliği." };
  }
  if (!isValidIsoDate(input.targetDate)) {
    return { ok: false, message: "Geçersiz tarih biçimi." };
  }

  const trimmedNote = input.coachNote.trim();
  if (trimmedNote.length > 600) {
    return {
      ok: false,
      message: "Koç notu en fazla 600 karakter olabilir.",
    };
  }

  let validatedAdjustedScore: number | null = null;
  if (input.mode === "custom_score") {
    if (
      input.coachAdjustedScore === null ||
      !Number.isFinite(input.coachAdjustedScore) ||
      !Number.isInteger(input.coachAdjustedScore) ||
      input.coachAdjustedScore < 0 ||
      input.coachAdjustedScore > 100
    ) {
      return {
        ok: false,
        message: "Koç puanı 0 ile 100 arasında tam sayı olmalıdır.",
      };
    }
    validatedAdjustedScore = clampScore(input.coachAdjustedScore);
  }

  const auth = await requireAuthenticatedProfile();
  if (!auth.ok) {
    return { ok: false, message: auth.message };
  }
  if (auth.profile.role !== "coach") {
    return {
      ok: false,
      message: "Öğrenci günlük puanlamasını yalnızca Koç (Cüneyt Hocam) hesabı yapabilir.",
    };
  }

  const existing = await fetchExistingDailyCheckin(input.studentId, input.targetDate);
  const nowIso = new Date().toISOString();

  const recomputedAutoScore = existing
    ? calculateDailyGoalScore({
        morningMotivationAttended: existing.morning_motivation_attended,
        dailyGoalText: existing.daily_goal_text,
        screenTimeMinutes: existing.screen_time_minutes,
        completionPercent: existing.completion_percent,
      })
    : 0;

  const payload: DailyCheckinInsert = {
    student_id: input.studentId,
    target_date: input.targetDate,
    morning_motivation_attended: existing?.morning_motivation_attended ?? false,
    morning_checkin_at: existing?.morning_checkin_at ?? null,
    daily_goal_text: existing?.daily_goal_text ?? null,
    planned_study_minutes: existing?.planned_study_minutes ?? null,
    screen_time_minutes: existing?.screen_time_minutes ?? null,
    plan_submitted_at: existing?.plan_submitted_at ?? null,
    completion_percent: existing?.completion_percent ?? null,
    actual_study_minutes: existing?.actual_study_minutes ?? null,
    evening_reflection: existing?.evening_reflection ?? null,
    evening_submitted_at: existing?.evening_submitted_at ?? null,
    auto_daily_score: recomputedAutoScore,
    coach_adjusted_score:
      input.mode === "approve_auto" ? null : validatedAdjustedScore,
    coach_note: trimmedNote.length > 0 ? trimmedNote : null,
    coach_reviewed_by: auth.profile.id,
    coach_reviewed_at: nowIso,
  };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("daily_checkins")
    .upsert(payload, { onConflict: "student_id,target_date" })
    .select("*")
    .single();

  if (error || !data) {
    return {
      ok: false,
      message: "Koç değerlendirmesi kaydedilemedi. Lütfen tekrar deneyin.",
    };
  }

  revalidatePath("/koc/gunluk-takip");
  revalidatePath("/ogrenci/gunluk-takip");

  return {
    ok: true,
    message:
      input.mode === "approve_auto"
        ? "Otomatik günlük puan onaylandı."
        : `Koç puanı (${validatedAdjustedScore}/100) kaydedildi.`,
    data,
  };
}
