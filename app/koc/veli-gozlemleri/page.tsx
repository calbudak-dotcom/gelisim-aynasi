import Link from "next/link";
import { redirect } from "next/navigation";
import { CoachParentObservationsClient } from "@/components/coach/CoachParentObservationsClient";
import { AppHeader } from "@/components/layout/AppHeader";
import { SetupRequiredCard } from "@/components/layout/SetupRequiredCard";
import { isValidIsoDate } from "@/lib/date";
import { getCurrentSessionProfile } from "@/lib/queries/daily-checkins";
import { getCoachParentObservationsData } from "@/lib/queries/parent-observations";
import { getSupabaseEnv } from "@/lib/supabase/env";

interface CoachParentObservationsPageProps {
  searchParams: Promise<{ hafta?: string }>;
}

export default async function CoachParentObservationsPage({
  searchParams,
}: CoachParentObservationsPageProps) {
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
            profile.role === "parent"
              ? "/veli/gozlem-formu"
              : "/ogrenci/gunluk-takip"
          }
        />
        <main className="mx-auto max-w-xl px-4 py-12">
          <section className="rounded-2xl border border-[#262E45] bg-[#121621] p-6">
            <h1 className="text-lg font-bold text-white">
              Bu Sayfaya Erişim Yetkiniz Bulunmuyor
            </h1>
            <p className="mt-2 text-sm text-slate-300">
              Veli gözlemleri özet ekranı yalnızca Koç (Cüneyt Hocam) hesabına
              açıktır.
            </p>
            <Link
              href={
                profile.role === "parent"
                  ? "/veli/gozlem-formu"
                  : "/ogrenci/gunluk-takip"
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

  const params = await searchParams;
  const requestedWeek =
    params.hafta && isValidIsoDate(params.hafta) ? params.hafta : undefined;

  const dashboardData = await getCoachParentObservationsData(
    profile,
    requestedWeek
  );

  return (
    <div className="min-h-screen bg-[#090B10]">
      <AppHeader profile={profile} activePath="/koc/veli-gozlemleri" />
      <CoachParentObservationsClient
        key={dashboardData.selectedWeekStart}
        initialData={dashboardData}
      />
    </div>
  );
}
