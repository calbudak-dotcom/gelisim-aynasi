import Link from "next/link";
import { redirect } from "next/navigation";
import { AppHeader } from "@/components/layout/AppHeader";
import { SetupRequiredCard } from "@/components/layout/SetupRequiredCard";
import { CoachDailyMonitorClient } from "@/components/daily-checkin/CoachDailyMonitorClient";
import { getIstanbulDateString, isValidIsoDate } from "@/lib/date";
import {
  getCoachDailyDashboardData,
  getCurrentSessionProfile,
} from "@/lib/queries/daily-checkins";
import { getSupabaseEnv } from "@/lib/supabase/env";

interface CoachDailyPageProps {
  searchParams: Promise<{ tarih?: string }>;
}

export default async function CoachDailyTrackingPage({
  searchParams,
}: CoachDailyPageProps) {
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
        <AppHeader profile={profile} activePath="/koc/gunluk-takip" />
        <main className="mx-auto max-w-xl px-4 py-12">
          <section className="rounded-2xl border border-[#262E45] bg-[#121621] p-6">
            <h1 className="text-lg font-bold text-white">
              Bu Sayfaya Erişim Yetkiniz Bulunmuyor
            </h1>
            <p className="mt-2 text-sm text-slate-300">
              Koç günlük kontrol ekranı yalnızca Cüneyt Hocam (koç) hesabına açıktır.
            </p>
            {profile.role === "student" && (
              <Link
                href="/ogrenci/gunluk-takip"
                className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-amber-400 px-5 text-sm font-bold text-slate-950"
              >
                Öğrenci Günlük Takip Ekranına Dön
              </Link>
            )}
          </section>
        </main>
      </div>
    );
  }

  const params = await searchParams;
  const requestedDate = params.tarih ?? "";
  const targetDate = isValidIsoDate(requestedDate)
    ? requestedDate
    : getIstanbulDateString();

  const dashboardData = await getCoachDailyDashboardData(profile, targetDate);

  return (
    <div className="min-h-screen bg-[#090B10]">
      <AppHeader profile={profile} activePath="/koc/gunluk-takip" />
      <CoachDailyMonitorClient key={targetDate} initialData={dashboardData} />
    </div>
  );
}
