import { Sparkles } from "lucide-react";
import { LoginFormClient } from "@/components/auth/LoginFormClient";
import { SetupRequiredCard } from "@/components/layout/SetupRequiredCard";
import { getSupabaseEnv } from "@/lib/supabase/env";

export default function LoginPage() {
  if (!getSupabaseEnv()) {
    return <SetupRequiredCard />;
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center px-4 py-10">
      <section className="w-full rounded-2xl border border-[#262E45] bg-[#121621] p-6 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-400/10 text-amber-400">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">Gelişim Aynası</h1>
            <p className="text-xs text-slate-400">
              Öğrenci, Veli ve Koç Giriş Ekranı
            </p>
          </div>
        </div>

        <LoginFormClient />
      </section>
    </main>
  );
}
