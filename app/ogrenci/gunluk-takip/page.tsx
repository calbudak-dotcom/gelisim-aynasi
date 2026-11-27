import Link from "next/link";
import { redirect } from "next/navigation";
import { AppHeader } from "@/components/layout/AppHeader";
import { SetupRequiredCard } from "@/components/layout/SetupRequiredCard";
import { StudentDailyCheckinClient } from "@/components/daily-checkin/StudentDailyCheckinClient";
import { getIstanbulDateString, isValidIsoDate } from "@/lib/date";
import {
  getCurrentSessionProfile,
  getStudentDailyDashboardData,
} from "@/lib/queries/daily-checkins";
import { getSupabaseEnv } from "@/lib/supabase/env";

interface StudentDailyPageProps {
  searchParams: Promise<{ tarih?: string }>;
}

export default async function StudentDailyTrackingPage({
  searchParams,
}: StudentDailyPageProps) {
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
        title="Profil Kaydınız Henüz Oluşturulmamış"
        description="Supabase auth hesabınız aktif ancak public.profiles tablosunda profil kaydınız bulunamadı. Lütfen Cüneyt Hocam ile iletişime geçin."
      />
    );
  }

  if (profile.role !== "student") {
    return (
      <div className="min-h-screen bg-[#090B10]">
        <AppHeader profile={profile} activePath="/ogrenci/gunluk-takip" />
        <main className="mx-auto max-w-xl px-4 py-12">
          <section className="rounded-2xl border border-[#262E45] bg-[#121621] p-6">
            <h1 className="text-lg font-bold text-white">
              Bu Ekran Yalnızca Öğrenci Hesapları İçindir
            </h1>
            <p className="mt-2 text-sm text-slate-300">
              Koç hesabıyla giriş yaptınız. Tüm öğrencilerin günlük takibini koç
              panelinden yönetebilirsiniz.
            </p>
            {profile.role === "coach" && (
              <Link
                href="/koc/gunluk-takip"
                className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-amber-400 px-5 text-sm font-bold text-slate-950"
              >
                Koç Günlük Takip Paneline Git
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

  const dashboardData = await getStudentDailyDashboardData(profile, targetDate);

  return (
    <div className="min-h-screen bg-[#090B10]">
      <AppHeader profile={profile} activePath="/ogrenci/gunluk-takip" />
      <StudentDailyCheckinClient
        key={targetDate}
        initialData={dashboardData}
      />
    </div>
  );
}
