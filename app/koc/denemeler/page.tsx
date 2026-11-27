import Link from "next/link";
import { redirect } from "next/navigation";
import { AppHeader } from "@/components/layout/AppHeader";
import { SetupRequiredCard } from "@/components/layout/SetupRequiredCard";
import { CoachMockExamsClient } from "@/components/mock-exams/CoachMockExamsClient";
import { getCurrentSessionProfile } from "@/lib/queries/daily-checkins";
import { getCoachMockExamsPageData } from "@/lib/queries/mock-exams";
import { getSupabaseEnv } from "@/lib/supabase/env";

export default async function CoachMockExamsPage() {
  if (!getSupabaseEnv()) {
    return <SetupRequiredCard />;
  }

  const { userId, profile } = await getCurrentSessionProfile();
  if (!userId) {
    redirect("/giris");
  }

  if (!profile) {
    return (
      <SetupRequiredCard
        title="Koç Profili Bulunamadı"
        description="public.profiles tablosunda rolü 'coach' olan profil kaydınızı ekledikten sonra bu panel açılacaktır."
      />
    );
  }

  if (profile.role !== "coach") {
    return (
      <div className="min-h-screen bg-[#090B10]">
        <AppHeader
          profile={profile}
          activePath={
            profile.role === "student"
              ? "/ogrenci/denemeler"
              : "/veli/gozlem-formu"
          }
        />
        <main className="mx-auto max-w-xl px-4 py-12">
          <section className="rounded-2xl border border-[#262E45] bg-[#121621] p-6">
            <h1 className="text-lg font-bold text-white">
              Bu Sayfaya Erişim Yetkiniz Bulunmuyor
            </h1>
            <p className="mt-2 text-sm text-slate-300">
              Koç deneme yönetim ekranı yalnızca Cüneyt Hocam (koç) hesabına
              açıktır.
            </p>
            <Link
              href={
                profile.role === "student"
                  ? "/ogrenci/denemeler"
                  : "/veli/gozlem-formu"
              }
              className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-amber-400 px-5 text-sm font-bold text-slate-950"
            >
              Kendi Panelime Dön
            </Link>
          </section>
        </main>
      </div>
    );
  }

  const pageData = await getCoachMockExamsPageData(profile);

  return (
    <div className="min-h-screen bg-[#090B10]">
      <AppHeader profile={profile} activePath="/koc/denemeler" />
      <CoachMockExamsClient initialData={pageData} />
    </div>
  );
}
