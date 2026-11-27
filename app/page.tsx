import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Sparkles, Sun, Target, Users } from "lucide-react";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { getCurrentSessionProfile } from "@/lib/queries/daily-checkins";

export default async function HomePage() {
  const env = getSupabaseEnv();

  if (env) {
    const { profile } = await getCurrentSessionProfile();
    if (profile?.role === "coach") {
      redirect("/koc/gunluk-takip");
    }
    if (profile?.role === "parent") {
      redirect("/veli/gozlem-formu");
    }
    if (profile?.role === "student") {
      redirect("/ogrenci/gunluk-takip");
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col justify-center px-4 py-12 sm:px-6">
      <div className="inline-flex w-fit items-center gap-2 rounded-full border border-amber-400/30 bg-amber-400/10 px-3.5 py-1.5 text-xs font-semibold text-amber-300">
        <Sparkles className="h-3.5 w-3.5" />
        <span>Cüneyt Hocam Online Öğrenci Koçluğu</span>
      </div>

      <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
        Gelişim Aynası
      </h1>
      <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-300">
        YKS ve LGS öğrencilerinin 06:00 sabah motivasyon katılımı, 06:30 günlük hedef ve
        ekran süresi disiplini ile 22:30 akşam tamamlanma raporlarını 100 puanlık
        değerlendirme modelinde takip eden koçluk platformu.
      </p>

      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#262E45] bg-[#121621] p-5">
          <Sun className="h-5 w-5 text-amber-400" />
          <h2 className="mt-3 text-base font-bold text-white">06:00 Motivasyon</h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">
            Her Sabah Motivasyon katılımı ile güne disiplinli başlangıç (+25 puan).
          </p>
        </div>

        <div className="rounded-2xl border border-[#262E45] bg-[#121621] p-5">
          <Target className="h-5 w-5 text-amber-400" />
          <h2 className="mt-3 text-base font-bold text-white">Hedef ve Ekran Süresi</h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">
            06:30 planı, telefon ekran süresi bildirimi ve 22:30 tamamlanma yüzdesi.
          </p>
        </div>

        <div className="rounded-2xl border border-[#262E45] bg-[#121621] p-5">
          <Users className="h-5 w-5 text-amber-400" />
          <h2 className="mt-3 text-base font-bold text-white">30 Öğrenci Tek Panel</h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">
            Cüneyt Hocam için filtreleme, hızlı puan onayı ve koç notu takibi.
          </p>
        </div>
      </div>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Link
          href="/giris"
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 text-sm font-bold text-slate-950 transition hover:bg-amber-300"
        >
          <span>Oturum Aç ve Devam Et</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
        <Link
          href="/ogrenci/gunluk-takip"
          className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-[#262E45] bg-[#121621] px-5 text-sm font-semibold text-slate-200 transition hover:border-amber-400/50"
        >
          Öğrenci Günlük Takip
        </Link>
        <Link
          href="/koc/gunluk-takip"
          className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-[#262E45] bg-[#121621] px-5 text-sm font-semibold text-slate-200 transition hover:border-amber-400/50"
        >
          Koç Kontrol Paneli
        </Link>
      </div>
    </main>
  );
}
