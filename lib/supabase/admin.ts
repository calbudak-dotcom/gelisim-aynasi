import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/**
 * Yalnızca sunucu tarafında (Server Actions ve Server Component sorgularında)
 * kullanılabilen, RLS kısıtlarını aşan Supabase Admin istemcisi.
 *
 * GÜVENLİK: SUPABASE_SERVICE_ROLE_KEY asla NEXT_PUBLIC_ önekiyle veya
 * "use client" bileşenlerinde kullanılmamalıdır.
 */
export function createSupabaseAdminClient(): SupabaseClient<Database> {
  if (typeof window !== "undefined") {
    throw new Error(
      "createSupabaseAdminClient yalnızca sunucu ortamında çalıştırılabilir."
    );
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !serviceRoleKey) {
    throw new Error(
      "Sunucu tarafı Supabase Admin yapılandırması eksik. Lütfen .env.local dosyasında NEXT_PUBLIC_SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY değerlerini tanımlayın."
    );
  }

  return createClient<Database>(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export function hasSupabaseAdminEnv(): boolean {
  if (typeof window !== "undefined") {
    return false;
  }
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  );
}
