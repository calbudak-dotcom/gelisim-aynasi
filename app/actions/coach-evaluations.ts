"use server";

import { revalidatePath } from "next/cache";
import { getWeekStartMonday, isValidIsoDate } from "@/lib/date";
import { getSingleStudentWeeklyReportCard } from "@/lib/queries/report-cards";
import {
  clampCoachEvaluationScore,
  REPORT_CARD_MAX_SCORES,
} from "@/lib/report-card-scoring";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  SaveCoachEvaluationInput,
  WeeklyReportCard,
} from "@/lib/types/report-card";
import type { ActionResult } from "@/types/daily-checkin";
import type { CoachWeeklyEvaluationInsert, ProfileRow } from "@/types/database";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function requireAuthenticatedCoach(): Promise<
  { ok: true; coach: ProfileRow } | { ok: false; message: string }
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
      message: "Koç profiliniz doğrulanamadı. Lütfen oturumu yenileyin.",
    };
  }

  if (profile.role !== "coach") {
    return {
      ok: false,
      message:
        "Haftalık koç değerlendirmesini yalnızca Koç (Cüneyt Hocam) hesabı kaydedebilir.",
    };
  }

  return { ok: true, coach: profile };
}

/**
 * Cüneyt Hocam'ın haftalık değerlendirmesini (0..20 puan + nitel yorum + gelecek hafta odağı)
 * kaydeder ve 4 sütunun birleştirildiği güncel 100 puanlık karne nesnesini döndürür.
 */
export async function saveCoachWeeklyEvaluationAction(
  input: SaveCoachEvaluationInput
): Promise<ActionResult<WeeklyReportCard>> {
  const auth = await requireAuthenticatedCoach();
  if (!auth.ok) {
    return { ok: false, message: auth.message };
  }

  if (!UUID_REGEX.test(input.studentId)) {
    return { ok: false, message: "Geçersiz öğrenci kimliği." };
  }

  if (!isValidIsoDate(input.weekStartDate)) {
    return { ok: false, message: "Geçersiz hafta başlangıç tarihi." };
  }

  const normalizedWeekStart = getWeekStartMonday(input.weekStartDate);
  const currentWeekStart = getWeekStartMonday();
  if (normalizedWeekStart > currentWeekStart) {
    return {
      ok: false,
      message: "Gelecek haftalar için şimdiden değerlendirme girilemez.",
    };
  }

  if (
    !Number.isFinite(input.coachScore) ||
    !Number.isInteger(input.coachScore) ||
    input.coachScore < 0 ||
    input.coachScore > REPORT_CARD_MAX_SCORES.coachEvaluation
  ) {
    return {
      ok: false,
      message: `Koç puanı 0 ile ${REPORT_CARD_MAX_SCORES.coachEvaluation} arasında tam sayı olmalıdır.`,
    };
  }

  const cleanComment = input.qualitativeComment.trim();
  if (cleanComment.length < 5) {
    return {
      ok: false,
      message: "Haftalık değerlendirme yorumu en az 5 karakter olmalıdır.",
    };
  }
  if (cleanComment.length > 1500) {
    return {
      ok: false,
      message: "Haftalık değerlendirme yorumu en fazla 1500 karakter olabilir.",
    };
  }

  const cleanFocus = input.nextWeekFocus.trim();
  if (cleanFocus.length > 500) {
    return {
      ok: false,
      message: "Gelecek hafta odak hedefi en fazla 500 karakter olabilir.",
    };
  }

  const supabase = await createSupabaseServerClient();

  const { data: targetStudent, error: targetStudentError } = await supabase
    .from("profiles")
    .select("id, full_name, role")
    .eq("id", input.studentId)
    .maybeSingle();

  if (
    targetStudentError ||
    !targetStudent ||
    targetStudent.role !== "student"
  ) {
    return { ok: false, message: "Seçilen öğrenci kaydı bulunamadı." };
  }

  const safeCoachScore = clampCoachEvaluationScore(input.coachScore);

  const payload: CoachWeeklyEvaluationInsert = {
    student_id: input.studentId,
    coach_id: auth.coach.id,
    week_start_date: normalizedWeekStart,
    coach_score: safeCoachScore,
    qualitative_comment: cleanComment,
    next_week_focus: cleanFocus.length > 0 ? cleanFocus : null,
  };

  const { error } = await supabase
    .from("coach_weekly_evaluations")
    .upsert(payload, { onConflict: "student_id,week_start_date" })
    .select("id")
    .single();

  if (error) {
    if (error.code === "42P01") {
      return {
        ok: false,
        message:
          "coach_weekly_evaluations tablosu henüz oluşturulmamış. Lütfen 20261127240000_coach_weekly_evaluations.sql dosyasını Supabase SQL Editor'da çalıştırın.",
      };
    }
    return {
      ok: false,
      message: `Koç değerlendirmesi kaydedilemedi: ${error.message}`,
    };
  }

  const updatedReportCard = await getSingleStudentWeeklyReportCard(
    input.studentId,
    normalizedWeekStart
  );

  revalidatePath("/koc/degerlendirme");
  revalidatePath("/ogrenci/karne");

  if (!updatedReportCard) {
    return {
      ok: true,
      message: `${targetStudent.full_name} için koç değerlendirmesi (${safeCoachScore}/20) kaydedildi.`,
    };
  }

  return {
    ok: true,
    message: `${targetStudent.full_name} değerlendirmesi kaydedildi (Toplam Karne: ${updatedReportCard.totalScore}/100).`,
    data: updatedReportCard,
  };
}
