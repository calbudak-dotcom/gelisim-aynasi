import Link from "next/link";
import { redirect } from "next/navigation";
import { ParentWeeklyObservationClient } from "@/components/ParentWeeklyObservationClient";
import { AppHeader } from "@/components/layout/AppHeader";
import { SetupRequiredCard } from "@/components/layout/SetupRequiredCard";
import { isValidIsoDate } from "@/lib/date";
import { getCurrentSessionProfile } from "@/lib/queries/daily-checkins";
import { getParentObservationPageData } from "@/lib/queries/parent-observations";
import { getSupabaseEnv } from "@/lib/supabase/env";

interface ParentObservationPageProps {
  searchParams: Promise<{ hafta?: string }>;
}

export default async function ParentWeeklyObservationPage({
  searchParams,
}: ParentObservationPageProps) {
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
        title="Veli Profiliniz Henüz Oluşturulmamış"
        description="Supabase hesabınız aktif ancak public.profiles tablosunda veli profiliniz bulunamadı. Lütfen Cüneyt Hocam ile iletişime geçin."
      />
    );
  }

  if (profile.role !== "parent") {
    return (
      <div className="min-h-screen bg-[#090B10]">
        <AppHeader
          profile={profile}
          activePath={
            profile.role === "coach"
              ? "/koc/veli-gozlemleri"
              : "/ogrenci/gunluk-takip"
          }
        />
        <main className="mx-auto max-w-xl px-4 py-12">
          <section className="rounded-2xl border border-[#262E45] bg-[#121621] p-6">
            <h1 className="text-lg font-bold text-white">
              Bu Ekran Yalnızca Veli Hesapları İçindir
            </h1>
            <p className="mt-2 text-sm text-slate-300">
              {profile.role === "coach"
                ? "Koç hesabıyla giriş yaptınız. Tüm velilerin gönderdiği gözlemleri Veli Gözlemleri panelinden inceleyebilirsiniz."
                : "Öğrenci hesabıyla giriş yaptınız. Günlük takip ekranınızdan devam edebilirsiniz."}
            </p>
            <Link
              href={
                profile.role === "coach"
                  ? "/koc/veli-gozlemleri"
                  : "/ogrenci/gunluk-takip"
              }
              className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-amber-400 px-5 text-sm font-bold text-slate-950"
            >
              {profile.role === "coach"
                ? "Koç Veli Gözlemleri Paneline Git"
                : "Öğrenci Günlük Takip Ekranına Git"}
            </Link>
          </section>
        </main>
      </div>
    );
  }

  const params = await searchParams;
  const requestedWeek =
    params.hafta && isValidIsoDate(params.hafta) ? params.hafta : undefined;

  const pageData = await getParentObservationPageData(profile, requestedWeek);

  return (
    <div className="min-h-screen bg-[#090B10]">
      <AppHeader profile={profile} activePath="/veli/gozlem-formu" />
      <ParentWeeklyObservationClient
        key={pageData.selectedWeekStart}
        initialData={pageData}
      />
    </div>
  );
}
