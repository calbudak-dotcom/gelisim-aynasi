import Link from "next/link";
import { redirect } from "next/navigation";
import { AppHeader } from "@/components/layout/AppHeader";
import { SetupRequiredCard } from "@/components/layout/SetupRequiredCard";
import { CoachReportCardsClient } from "@/components/report-card/CoachReportCardsClient";
import { isValidIsoDate } from "@/lib/date";
import { getCurrentSessionProfile } from "@/lib/queries/daily-checkins";
import { getCoachReportCardsPageData } from "@/lib/queries/report-cards";
import { getSupabaseEnv } from "@/lib/supabase/env";

interface CoachEvaluationPageProps {
  searchParams: Promise<{ hafta?: string }>;
}

export default async function CoachWeeklyEvaluationPage({
  searchParams,
}: CoachEvaluationPageProps) {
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
              ? "/ogrenci/karne"
              : "/veli/gozlem-formu"
          }
        />
        <main className="mx-auto max-w-xl px-4 py-12">
          <section className="rounded-2xl border border-[#262E45] bg-[#121621] p-6">
            <h1 className="text-lg font-bold text-white">
              Bu Sayfaya Erişim Yetkiniz Bulunmuyor
            </h1>
            <p className="mt-2 text-sm text-slate-300">
              Koç değerlendirme ve sınıf karne tablosu yalnızca Cüneyt Hocam
              (koç) hesabına açıktır.
            </p>
            <Link
              href={
                profile.role === "student"
                  ? "/ogrenci/karne"
                  : "/veli/gozlem-formu"
              }
              className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-amber-400 px-5 text-sm font-bold text-slate-950"
            >
              {profile.role === "student"
                ? "Kendi 100 Puanlık Karneme Git"
                : "Veli Gözlem Formuna Git"}
            </Link>
          </section>
        </main>
      </div>
    );
  }

  const params = await searchParams;
  const requestedWeek =
    params.hafta && isValidIsoDate(params.hafta) ? params.hafta : undefined;

  const pageData = await getCoachReportCardsPageData(profile, requestedWeek);

  return (
    <div className="min-h-screen bg-[#090B10]">
      <AppHeader profile={profile} activePath="/koc/degerlendirme" />
      <CoachReportCardsClient
        key={pageData.selectedWeekStart}
        initialData={pageData}
      />
    </div>
  );
}
