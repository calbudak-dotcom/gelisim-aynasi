"use server";

import { revalidatePath } from "next/cache";
import { getIstanbulDateString, isValidIsoDate } from "@/lib/date";
import { calculateMockExamBreakdown } from "@/lib/scoring";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  MOCK_EXAM_TEMPLATES,
  type DeleteMockExamInput,
  type SaveMockExamInput,
} from "@/lib/types/mock-exam";
import type { ActionResult } from "@/types/daily-checkin";
import type {
  MockExamResultInsert,
  MockExamResultRow,
  MockExamTemplateKey,
  ProfileRow,
} from "@/types/database";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const VALID_TEMPLATES: ReadonlySet<MockExamTemplateKey> = new Set([
  "LGS",
  "TYT",
  "AYT_SAY",
  "AYT_EA",
  "AYT_SOZ",
]);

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

/**
 * Deneme sınavı sonucunu (LGS 90 / TYT 120 / AYT 80) doğrular, 4 yanlış = 1 doğru kuralıyla
 * ders bazlı net ve 0..25 ağırlıklı puanı hesaplayarak upsert eder.
 */
export async function saveMockExamResultAction(
  input: SaveMockExamInput
): Promise<ActionResult<MockExamResultRow>> {
  const auth = await requireAuthenticatedProfile();
  if (!auth.ok) {
    return { ok: false, message: auth.message };
  }

  const actor = auth.profile;
  if (actor.role === "parent") {
    return {
      ok: false,
      message: "Veli hesapları deneme sonucu giremez; sonuçları yalnızca görüntüleyebilir.",
    };
  }

  if (!UUID_REGEX.test(input.studentId)) {
    return { ok: false, message: "Lütfen geçerli bir öğrenci seçin." };
  }

  // Rol / sahiplik doğrulaması
  if (actor.role === "student" && input.studentId !== actor.id) {
    return {
      ok: false,
      message: "Yalnızca kendi adınıza deneme sonucu kaydedebilirsiniz.",
    };
  }

  if (input.id && !UUID_REGEX.test(input.id)) {
    return { ok: false, message: "Geçersiz deneme kayıt kimliği." };
  }

  if (!VALID_TEMPLATES.has(input.examTemplate)) {
    return { ok: false, message: "Geçersiz sınav şablonu seçildi." };
  }

  const cleanExamName = input.examName.trim();
  if (cleanExamName.length < 2) {
    return {
      ok: false,
      message: "Deneme adı en az 2 karakter olmalıdır (ör. Özdebir TYT-3).",
    };
  }
  if (cleanExamName.length > 120) {
    return {
      ok: false,
      message: "Deneme adı en fazla 120 karakter olabilir.",
    };
  }

  if (!isValidIsoDate(input.examDate)) {
    return { ok: false, message: "Geçersiz deneme tarihi seçildi." };
  }

  const todayIso = getIstanbulDateString();
  if (input.examDate > todayIso) {
    return {
      ok: false,
      message: "Gelecek bir tarih için deneme sonucu girilemez.",
    };
  }

  const trimmedNotes = input.notes.trim();
  if (trimmedNotes.length > 1000) {
    return {
      ok: false,
      message: "Deneme notu en fazla 1000 karakter olabilir.",
    };
  }

  const template = MOCK_EXAM_TEMPLATES[input.examTemplate];
  const inputByKey = new Map<string, { correct: number; wrong: number }>();

  for (const subj of input.subjects) {
    if (
      !Number.isFinite(subj.correct) ||
      !Number.isInteger(subj.correct) ||
      !Number.isFinite(subj.wrong) ||
      !Number.isInteger(subj.wrong) ||
      subj.correct < 0 ||
      subj.wrong < 0
    ) {
      return {
        ok: false,
        message: "Doğru ve yanlış sayıları 0 veya daha büyük tam sayı olmalıdır.",
      };
    }
    inputByKey.set(subj.key, { correct: subj.correct, wrong: subj.wrong });
  }

  for (const def of template.subjects) {
    const entry = inputByKey.get(def.key) ?? { correct: 0, wrong: 0 };
    if (entry.correct + entry.wrong > def.maxQuestions) {
      return {
        ok: false,
        message: `${def.label} dersinde doğru + yanlış toplamı ${def.maxQuestions} soruyu aşamaz.`,
      };
    }
  }

  const supabase = await createSupabaseServerClient();

  if (actor.role === "coach") {
    const { data: targetStudent, error: targetStudentErr } = await supabase
      .from("profiles")
      .select("id, role")
      .eq("id", input.studentId)
      .maybeSingle();

    if (targetStudentErr || !targetStudent || targetStudent.role !== "student") {
      return {
        ok: false,
        message: "Seçilen öğrenci profili bulunamadı.",
      };
    }
  }

  const breakdown = calculateMockExamBreakdown(
    input.examTemplate,
    input.subjects
  );

  const payload: MockExamResultInsert = {
    student_id: input.studentId,
    entered_by: actor.id,
    exam_type: breakdown.examType,
    exam_template: breakdown.examTemplate,
    exam_name: cleanExamName,
    exam_date: input.examDate,
    max_questions: breakdown.maxQuestions,
    total_correct: breakdown.totalCorrect,
    total_wrong: breakdown.totalWrong,
    total_blank: breakdown.totalBlank,
    total_net: breakdown.totalNet,
    normalized_score: breakdown.normalizedScore,
    weighted_score: breakdown.weightedScore,
    subject_scores: breakdown.subjects,
    notes: trimmedNotes.length > 0 ? trimmedNotes : null,
  };

  let savedRow: MockExamResultRow | null = null;
  let dbError: { code?: string; message: string } | null = null;

  if (input.id) {
    const { data, error } = await supabase
      .from("mock_exam_results")
      .update({
        exam_type: payload.exam_type,
        exam_template: payload.exam_template,
        exam_name: payload.exam_name,
        exam_date: payload.exam_date,
        max_questions: payload.max_questions,
        total_correct: payload.total_correct,
        total_wrong: payload.total_wrong,
        total_blank: payload.total_blank,
        total_net: payload.total_net,
        normalized_score: payload.normalized_score,
        weighted_score: payload.weighted_score,
        subject_scores: payload.subject_scores,
        notes: payload.notes,
      })
      .eq("id", input.id)
      .eq("student_id", input.studentId)
      .select("*")
      .single();

    savedRow = data ?? null;
    dbError = error;
  } else {
    const { data, error } = await supabase
      .from("mock_exam_results")
      .upsert(payload, {
        onConflict: "student_id,exam_type,exam_date,exam_name",
      })
      .select("*")
      .single();

    savedRow = data ?? null;
    dbError = error;
  }

  if (dbError || !savedRow) {
    if (dbError?.code === "42P01") {
      return {
        ok: false,
        message:
          "mock_exam_results tablosu henüz oluşturulmamış. Lütfen 20261127230000_mock_exam_results.sql dosyasını Supabase SQL Editor'da çalıştırın.",
      };
    }
    if (dbError?.code === "23505") {
      return {
        ok: false,
        message:
          "Bu tarih ve isimle aynı sınav türünde zaten bir kayıt bulunuyor.",
      };
    }
    return {
      ok: false,
      message: `Deneme sonucu kaydedilemedi: ${dbError?.message ?? "Lütfen tekrar deneyin."}`,
    };
  }

  revalidatePath("/ogrenci/denemeler");
  revalidatePath("/koc/denemeler");

  return {
    ok: true,
    message: `${cleanExamName} kaydedildi (${breakdown.totalNet} net • Model katkısı: ${breakdown.weightedScore}/25).`,
    data: {
      ...savedRow,
      total_net: Number(savedRow.total_net),
      weighted_score: Number(savedRow.weighted_score),
    },
  };
}

/**
 * Deneme kaydını siler (Koç tüm kayıtları, öğrenci yalnızca kendi girdiği kayıtları silebilir).
 */
export async function deleteMockExamResultAction(
  input: DeleteMockExamInput
): Promise<ActionResult> {
  const auth = await requireAuthenticatedProfile();
  if (!auth.ok) {
    return { ok: false, message: auth.message };
  }

  if (auth.profile.role === "parent") {
    return {
      ok: false,
      message: "Veli hesapları deneme kaydı silemez.",
    };
  }

  if (!UUID_REGEX.test(input.examId)) {
    return { ok: false, message: "Geçersiz deneme kimliği." };
  }

  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("mock_exam_results")
    .delete()
    .eq("id", input.examId);

  if (auth.profile.role === "student") {
    query = query
      .eq("student_id", auth.profile.id)
      .eq("entered_by", auth.profile.id);
  }

  const { error } = await query;

  if (error) {
    return {
      ok: false,
      message: `Deneme kaydı silinemedi: ${error.message}`,
    };
  }

  revalidatePath("/ogrenci/denemeler");
  revalidatePath("/koc/denemeler");

  return {
    ok: true,
    message: "Deneme kaydı silindi.",
  };
}
