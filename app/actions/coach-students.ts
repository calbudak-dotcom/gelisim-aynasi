"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseAdminClient, hasSupabaseAdminEnv } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ProfileRow } from "@/types/database";
import type { ActionResult } from "@/types/daily-checkin";
import type {
  CreatedAccountCredentials,
  CreateStudentInput,
  LinkParentInput,
  ManagedExamTrack,
  ToggleStudentActiveInput,
  UnlinkParentInput,
} from "@/types/coach-students";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ALLOWED_EXAM_TRACKS: ReadonlySet<ManagedExamTrack> = new Set([
  "YKS_SAY",
  "YKS_EA",
  "YKS_SOZ",
  "LGS",
]);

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
      message: "Bu işlemi yalnızca Koç (Cüneyt Hocam) hesabı yapabilir.",
    };
  }

  return { ok: true, coach: profile };
}

function validatePassword(password: string): string | null {
  if (password.length < 8) {
    return "Başlangıç şifresi en az 8 karakter olmalıdır.";
  }
  if (password.length > 72) {
    return "Başlangıç şifresi en fazla 72 karakter olabilir.";
  }
  return null;
}

async function findAuthUserByEmail(
  email: string
): Promise<{ id: string; email: string } | null> {
  const admin = createSupabaseAdminClient();
  const target = email.toLowerCase();

  for (let page = 1; page <= 10; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({
      page,
      perPage: 200,
    });
    if (error || !data?.users) {
      return null;
    }

    const match = data.users.find(
      (u) => u.email?.trim().toLowerCase() === target
    );
    if (match && match.email) {
      return { id: match.id, email: match.email };
    }

    if (data.users.length < 200) {
      break;
    }
  }

  return null;
}

/**
 * Koç panelinden yeni öğrenci (Supabase Auth + public.profiles) oluşturur.
 */
export async function createStudentAccountAction(
  input: CreateStudentInput
): Promise<ActionResult<CreatedAccountCredentials>> {
  const authCheck = await requireAuthenticatedCoach();
  if (!authCheck.ok) {
    return { ok: false, message: authCheck.message };
  }

  if (!hasSupabaseAdminEnv()) {
    return {
      ok: false,
      message:
        "Sunucuda SUPABASE_SERVICE_ROLE_KEY tanımlı değil. Lütfen .env.local ayarını kontrol edin.",
    };
  }

  const cleanName = input.fullName.trim();
  if (cleanName.length < 2) {
    return { ok: false, message: "Öğrenci ad soyadı en az 2 karakter olmalıdır." };
  }
  if (cleanName.length > 100) {
    return { ok: false, message: "Öğrenci ad soyadı en fazla 100 karakter olabilir." };
  }

  const cleanEmail = input.email.trim().toLowerCase();
  if (!EMAIL_REGEX.test(cleanEmail)) {
    return { ok: false, message: "Lütfen geçerli bir e-posta adresi girin." };
  }

  const passwordError = validatePassword(input.password);
  if (passwordError) {
    return { ok: false, message: passwordError };
  }

  if (!ALLOWED_EXAM_TRACKS.has(input.examTrack)) {
    return { ok: false, message: "Lütfen geçerli bir sınav grubu seçin." };
  }

  const cleanGradeLevel = input.gradeLevel.trim();
  if (cleanGradeLevel.length > 40) {
    return { ok: false, message: "Sınıf / seviye bilgisi en fazla 40 karakter olabilir." };
  }

  const admin = createSupabaseAdminClient();

  const { data: createdAuth, error: createAuthError } =
    await admin.auth.admin.createUser({
      email: cleanEmail,
      password: input.password,
      email_confirm: true,
      user_metadata: {
        full_name: cleanName,
        role: "student",
      },
    });

  if (createAuthError || !createdAuth.user) {
    const rawMsg = createAuthError?.message.toLowerCase() ?? "";
    if (
      rawMsg.includes("already") ||
      rawMsg.includes("exists") ||
      rawMsg.includes("registered")
    ) {
      return {
        ok: false,
        message: "Bu e-posta adresiyle kayıtlı bir kullanıcı zaten mevcut.",
      };
    }
    return {
      ok: false,
      message: `Öğrenci hesabı oluşturulamadı: ${createAuthError?.message ?? "Bilinmeyen hata"}`,
    };
  }

  const newUserId = createdAuth.user.id;
  const profilePayload = {
    id: newUserId,
    full_name: cleanName,
    role: "student" as const,
    exam_track: input.examTrack,
    grade_level: cleanGradeLevel.length > 0 ? cleanGradeLevel : null,
  };

  let { error: profileError } = await admin
    .from("profiles")
    .upsert(profilePayload, { onConflict: "id" });

  // service_role tablo GRANT izni henüz tanımlanmamışsa doğrulanmış Koç oturumuyla yaz
  if (profileError?.code === "42501") {
    const coachSupabase = await createSupabaseServerClient();
    const fallbackResult = await coachSupabase
      .from("profiles")
      .upsert(profilePayload, { onConflict: "id" });
    profileError = fallbackResult.error;
  }

  if (profileError) {
    await admin.auth.admin.deleteUser(newUserId);
    return {
      ok: false,
      message: `Profil kaydı oluşturulamadı ve işlem geri alındı: ${profileError.message}`,
    };
  }

  revalidatePath("/koc/ogrenciler");
  revalidatePath("/koc/gunluk-takip");

  return {
    ok: true,
    message: `${cleanName} için öğrenci hesabı başarıyla oluşturuldu.`,
    data: {
      userId: newUserId,
      role: "student",
      fullName: cleanName,
      email: cleanEmail,
      password: input.password,
      examTrack: input.examTrack,
      alreadyExisted: false,
    },
  };
}

/**
 * Yeni veli hesabı oluşturur (veya aynı e-postadaki mevcut veliyi bulur) ve
 * parent_student_links tablosu üzerinden seçilen öğrenciye bağlar.
 */
export async function createOrLinkParentAction(
  input: LinkParentInput
): Promise<ActionResult<CreatedAccountCredentials>> {
  const authCheck = await requireAuthenticatedCoach();
  if (!authCheck.ok) {
    return { ok: false, message: authCheck.message };
  }

  if (!hasSupabaseAdminEnv()) {
    return {
      ok: false,
      message:
        "Sunucuda SUPABASE_SERVICE_ROLE_KEY tanımlı değil. Lütfen .env.local ayarını kontrol edin.",
    };
  }

  if (!UUID_REGEX.test(input.studentId)) {
    return { ok: false, message: "Geçersiz öğrenci kimliği." };
  }

  const cleanName = input.fullName.trim();
  if (cleanName.length < 2) {
    return { ok: false, message: "Veli ad soyadı en az 2 karakter olmalıdır." };
  }
  if (cleanName.length > 100) {
    return { ok: false, message: "Veli ad soyadı en fazla 100 karakter olabilir." };
  }

  const cleanEmail = input.email.trim().toLowerCase();
  if (!EMAIL_REGEX.test(cleanEmail)) {
    return { ok: false, message: "Lütfen geçerli bir veli e-posta adresi girin." };
  }

  const admin = createSupabaseAdminClient();
  const coachSupabase = await createSupabaseServerClient();

  let { data: studentProfile, error: studentError } = await admin
    .from("profiles")
    .select("id, full_name, role")
    .eq("id", input.studentId)
    .maybeSingle();

  if (studentError?.code === "42501") {
    const fallbackStudent = await coachSupabase
      .from("profiles")
      .select("id, full_name, role")
      .eq("id", input.studentId)
      .maybeSingle();
    studentProfile = fallbackStudent.data;
    studentError = fallbackStudent.error;
  }

  if (studentError || !studentProfile || studentProfile.role !== "student") {
    return {
      ok: false,
      message: "Bağlanmak istenen öğrenci kaydı bulunamadı.",
    };
  }

  const existingAuthUser = await findAuthUserByEmail(cleanEmail);

  if (existingAuthUser) {
    let { data: existingProfile, error: existingProfileError } = await admin
      .from("profiles")
      .select("id, full_name, role")
      .eq("id", existingAuthUser.id)
      .maybeSingle();

    if (existingProfileError?.code === "42501") {
      const fallbackExisting = await coachSupabase
        .from("profiles")
        .select("id, full_name, role")
        .eq("id", existingAuthUser.id)
        .maybeSingle();
      existingProfile = fallbackExisting.data;
    }

    if (existingProfile && existingProfile.role !== "parent") {
      return {
        ok: false,
        message:
          "Bu e-posta adresi sistemde öğrenci veya koç hesabı olarak kayıtlı. Veli için farklı bir e-posta girin.",
      };
    }

    if (!existingProfile) {
      const parentInsertPayload = {
        id: existingAuthUser.id,
        full_name: cleanName,
        role: "parent" as const,
      };
      let { error: createExistingProfileErr } = await admin
        .from("profiles")
        .insert(parentInsertPayload);

      if (createExistingProfileErr?.code === "42501") {
        const fallbackInsert = await coachSupabase
          .from("profiles")
          .insert(parentInsertPayload);
        createExistingProfileErr = fallbackInsert.error;
      }

      if (createExistingProfileErr) {
        return {
          ok: false,
          message: `Veli profili oluşturulamadı: ${createExistingProfileErr.message}`,
        };
      }
    }

    const linkPayload = {
      parent_id: existingAuthUser.id,
      student_id: studentProfile.id,
    };
    let { error: linkError } = await admin
      .from("parent_student_links")
      .insert(linkPayload);

    if (linkError?.code === "42501") {
      const fallbackLink = await coachSupabase
        .from("parent_student_links")
        .insert(linkPayload);
      linkError = fallbackLink.error;
    }

    if (linkError) {
      if (linkError.code === "23505") {
        return {
          ok: false,
          message: "Bu veli seçilen öğrenciye zaten bağlı.",
        };
      }
      return {
        ok: false,
        message: `Veli bağlantısı oluşturulamadı: ${linkError.message}`,
      };
    }

    revalidatePath("/koc/ogrenciler");

    return {
      ok: true,
      message: `Mevcut veli hesabı (${existingProfile?.full_name ?? cleanName}) ${studentProfile.full_name} öğrencisine bağlandı.`,
      data: {
        userId: existingAuthUser.id,
        role: "parent",
        fullName: existingProfile?.full_name ?? cleanName,
        email: cleanEmail,
        password: null,
        linkedStudentName: studentProfile.full_name,
        alreadyExisted: true,
      },
    };
  }

  const passwordError = validatePassword(input.password);
  if (passwordError) {
    return { ok: false, message: passwordError };
  }

  const { data: createdAuth, error: createAuthError } =
    await admin.auth.admin.createUser({
      email: cleanEmail,
      password: input.password,
      email_confirm: true,
      user_metadata: {
        full_name: cleanName,
        role: "parent",
      },
    });

  if (createAuthError || !createdAuth.user) {
    return {
      ok: false,
      message: `Veli hesabı oluşturulamadı: ${createAuthError?.message ?? "Bilinmeyen hata"}`,
    };
  }

  const parentId = createdAuth.user.id;
  const newParentProfilePayload = {
    id: parentId,
    full_name: cleanName,
    role: "parent" as const,
  };

  let { error: parentProfileError } = await admin
    .from("profiles")
    .upsert(newParentProfilePayload, { onConflict: "id" });

  if (parentProfileError?.code === "42501") {
    const fallbackParentProfile = await coachSupabase
      .from("profiles")
      .upsert(newParentProfilePayload, { onConflict: "id" });
    parentProfileError = fallbackParentProfile.error;
  }

  if (parentProfileError) {
    await admin.auth.admin.deleteUser(parentId);
    return {
      ok: false,
      message: `Veli profili oluşturulamadı ve işlem geri alındı: ${parentProfileError.message}`,
    };
  }

  const newLinkPayload = {
    parent_id: parentId,
    student_id: studentProfile.id,
  };
  let { error: linkError } = await admin
    .from("parent_student_links")
    .insert(newLinkPayload);

  if (linkError?.code === "42501") {
    const fallbackNewLink = await coachSupabase
      .from("parent_student_links")
      .insert(newLinkPayload);
    linkError = fallbackNewLink.error;
  }

  if (linkError) {
    await admin.auth.admin.deleteUser(parentId);
    return {
      ok: false,
      message: `Veli-öğrenci bağlantısı kaydedilemedi ve işlem geri alındı: ${linkError.message}`,
    };
  }

  revalidatePath("/koc/ogrenciler");

  return {
    ok: true,
    message: `${cleanName} veli hesabı oluşturuldu ve ${studentProfile.full_name} öğrencisine bağlandı.`,
    data: {
      userId: parentId,
      role: "parent",
      fullName: cleanName,
      email: cleanEmail,
      password: input.password,
      linkedStudentName: studentProfile.full_name,
      alreadyExisted: false,
    },
  };
}

/**
 * Veli ile öğrenci arasındaki bağlantıyı kaldırır.
 */
export async function unlinkParentFromStudentAction(
  input: UnlinkParentInput
): Promise<ActionResult> {
  const authCheck = await requireAuthenticatedCoach();
  if (!authCheck.ok) {
    return { ok: false, message: authCheck.message };
  }

  if (!UUID_REGEX.test(input.linkId)) {
    return { ok: false, message: "Geçersiz bağlantı kimliği." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("parent_student_links")
    .delete()
    .eq("id", input.linkId);

  if (error) {
    return {
      ok: false,
      message: `Veli bağlantısı kaldırılamadı: ${error.message}`,
    };
  }

  revalidatePath("/koc/ogrenciler");
  return {
    ok: true,
    message: "Veli bağlantısı kaldırıldı.",
  };
}

/**
 * Öğrenciyi pasife alır (is_active = false) veya tekrar aktifleştirir (is_active = true).
 */
export async function toggleStudentActiveAction(
  input: ToggleStudentActiveInput
): Promise<ActionResult<{ studentId: string; isActive: boolean }>> {
  const authCheck = await requireAuthenticatedCoach();
  if (!authCheck.ok) {
    return { ok: false, message: authCheck.message };
  }

  if (!UUID_REGEX.test(input.studentId)) {
    return { ok: false, message: "Geçersiz öğrenci kimliği." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("profiles")
    .update({ is_active: input.isActive })
    .eq("id", input.studentId)
    .eq("role", "student");

  if (error) {
    if (error.code === "42703") {
      return {
        ok: false,
        message:
          "profiles.is_active sütunu veritabanında henüz yok. Lütfen 20261127215000_profiles_is_active_and_grants.sql dosyasını Supabase SQL Editor'da çalıştırın.",
      };
    }
    return {
      ok: false,
      message: `Öğrenci durumu güncellenemedi: ${error.message}`,
    };
  }

  revalidatePath("/koc/ogrenciler");
  revalidatePath("/koc/gunluk-takip");

  return {
    ok: true,
    message: input.isActive
      ? "Öğrenci tekrar aktif duruma alındı ve günlük takip listesinde görünecek."
      : "Öğrenci pasife alındı ve günlük takip listesinden gizlendi.",
    data: {
      studentId: input.studentId,
      isActive: input.isActive,
    },
  };
}
