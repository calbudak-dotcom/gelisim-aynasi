"use server";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/types/daily-checkin";

export async function signInWithPasswordAction(
  email: string,
  password: string
): Promise<ActionResult<{ redirectTo: string }>> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes("@")) {
    return { ok: false, message: "Lütfen geçerli bir e-posta adresi girin." };
  }
  if (password.length < 6) {
    return { ok: false, message: "Şifre en az 6 karakter olmalıdır." };
  }

  const supabase = await createSupabaseServerClient();
  const { data: authData, error: signInError } =
    await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });

  if (signInError || !authData.user) {
    return {
      ok: false,
      message: "E-posta veya şifre hatalı. Lütfen bilgilerinizi kontrol edin.",
    };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", authData.user.id)
    .maybeSingle();

  let redirectTo = "/ogrenci/gunluk-takip";
  if (profile?.role === "coach") {
    redirectTo = "/koc/gunluk-takip";
  } else if (profile?.role === "parent") {
    redirectTo = "/veli/gozlem-formu";
  }

  return {
    ok: true,
    message: "Giriş başarılı, panele yönlendiriliyorsunuz.",
    data: { redirectTo },
  };
}

export async function signOutAction(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/giris");
}
