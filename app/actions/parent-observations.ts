"use server";

import { revalidatePath } from "next/cache";
import { getWeekStartMonday, isValidIsoDate } from "@/lib/date";
import {
  calculateParentObservationBreakdown,
  PARENT_OBSERVATION_SCORE_RULES,
} from "@/lib/scoring";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { SaveParentObservationInput } from "@/lib/types/parent-observation";
import type { ActionResult } from "@/types/daily-checkin";
import type {
  ParentWeeklyObservationInsert,
  ParentWeeklyObservationRow,
  ProfileRow,
} from "@/types/database";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function requireAuthenticatedParent(): Promise<
  { ok: true; parent: ProfileRow } | { ok: false; message: string }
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
        "Veli profiliniz bulunamadı. Lütfen Cüneyt Hocam ile iletişime geçin.",
    };
  }

  if (profile.role !== "parent") {
    return {
      ok: false,
      message: "Haftalık veli gözlem formunu yalnızca veli hesapları doldurabilir.",
    };
  }

  return { ok: true, parent: profile };
}

function validateCriterion(value: number, label: string): string | null {
  if (
    !Number.isFinite(value) ||
    !Number.isInteger(value) ||
    value < PARENT_OBSERVATION_SCORE_RULES.minCriterionScore ||
    value > PARENT_OBSERVATION_SCORE_RULES.maxCriterionScore
  ) {
    return `${label} puanı 0 ile 5 arasında tam sayı olmalıdır.`;
  }
  return null;
}

/**
 * Veli haftalık gözlem formunu doğrular, parent_student_links sahipliğini kontrol eder,
 * 0..20 ham ve 0..15 ağırlıklı puanları hesaplayarak upsert eder.
 */
export async function saveParentWeeklyObservationAction(
  input: SaveParentObservationInput
): Promise<ActionResult<ParentWeeklyObservationRow>> {
  if (!UUID_REGEX.test(input.studentId)) {
    return { ok: false, message: "Geçersiz öğrenci seçimi." };
  }

  if (!isValidIsoDate(input.weekStartDate)) {
    return { ok: false, message: "Geçersiz hafta başlangıç tarihi seçildi." };
  }

  const normalizedWeekStart = getWeekStartMonday(input.weekStartDate);
  const currentWeekStart = getWeekStartMonday();
  if (normalizedWeekStart > currentWeekStart) {
    return {
      ok: false,
      message: "Gelecek haftalar için şimdiden gözlem girişi yapılamaz.",
    };
  }

  const criterionChecks: ReadonlyArray<[number, string]> = [
    [input.studyRoutineScore, "Evde çalışma düzeni"],
    [input.focusAttentionScore, "Ders odaklanması"],
    [input.screenSleepDisciplineScore, "Telefon ve uyku disiplini"],
    [input.motivationMoodScore, "Genel motivasyon"],
  ];

  for (const [scoreValue, label] of criterionChecks) {
    const errorMsg = validateCriterion(scoreValue, label);
    if (errorMsg) {
      return { ok: false, message: errorMsg };
    }
  }

  const trimmedNote = input.parentNote.trim();
  if (trimmedNote.length > 1000) {
    return {
      ok: false,
      message: "Haftalık gözlem notu en fazla 1000 karakter olabilir.",
    };
  }

  const auth = await requireAuthenticatedParent();
  if (!auth.ok) {
    return { ok: false, message: auth.message };
  }

  const supabase = await createSupabaseServerClient();

  // Sahiplik doğrulaması: veli yalnızca parent_student_links ile bağlı öğrencisi için kayıt girebilir
  const { data: ownershipLink, error: linkError } = await supabase
    .from("parent_student_links")
    .select("id")
    .eq("parent_id", auth.parent.id)
    .eq("student_id", input.studentId)
    .maybeSingle();

  if (linkError || !ownershipLink) {
    return {
      ok: false,
      message:
        "Bu öğrenci hesabınızla eşleştirilmemiş. Yalnızca velisi olduğunuz öğrenci için gözlem girebilirsiniz.",
    };
  }

  const breakdown = calculateParentObservationBreakdown({
    studyRoutineScore: input.studyRoutineScore,
    focusAttentionScore: input.focusAttentionScore,
    screenSleepDisciplineScore: input.screenSleepDisciplineScore,
    motivationMoodScore: input.motivationMoodScore,
  });

  const payload: ParentWeeklyObservationInsert = {
    student_id: input.studentId,
    parent_id: auth.parent.id,
    week_start_date: normalizedWeekStart,
    study_routine_score: breakdown.studyRoutineScore,
    focus_attention_score: breakdown.focusAttentionScore,
    screen_sleep_discipline_score: breakdown.screenSleepDisciplineScore,
    motivation_mood_score: breakdown.motivationMoodScore,
    raw_score: breakdown.rawScore,
    weighted_score: breakdown.weightedScore,
    parent_note: trimmedNote.length > 0 ? trimmedNote : null,
    support_needed: Boolean(input.supportNeeded),
  };

  const { data, error } = await supabase
    .from("parent_weekly_observations")
    .upsert(payload, { onConflict: "student_id,week_start_date,parent_id" })
    .select("*")
    .single();

  if (error || !data) {
    if (error?.code === "42P01") {
      return {
        ok: false,
        message:
          "parent_weekly_observations tablosu henüz oluşturulmamış. Lütfen migration SQL dosyasını Supabase SQL Editor'da çalıştırın.",
      };
    }
    return {
      ok: false,
      message: `Haftalık gözlem kaydedilemedi: ${error?.message ?? "Lütfen tekrar deneyin."}`,
    };
  }

  revalidatePath("/veli/gozlem-formu");
  revalidatePath("/koc/veli-gozlemleri");

  return {
    ok: true,
    message: `Haftalık gözlem kaydedildi (Ham: ${breakdown.rawScore}/20 • Model katkısı: ${breakdown.weightedScore}/15).`,
    data: {
      ...data,
      weighted_score: Number(data.weighted_score),
    },
  };
}
