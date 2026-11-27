import Link from "next/link";
import {
  Award,
  BarChart3,
  ClipboardCheck,
  Eye,
  LogOut,
  Sparkles,
  Users,
} from "lucide-react";
import { signOutAction } from "@/app/actions/auth";
import type { ProfileRow, UserRole } from "@/types/database";

const ROLE_LABELS: Record<UserRole, string> = {
  student: "Öğrenci",
  parent: "Veli",
  coach: "Koç • Cüneyt Hocam",
};

export type AppActivePath =
  | "/ogrenci/gunluk-takip"
  | "/ogrenci/denemeler"
  | "/ogrenci/karne"
  | "/veli/gozlem-formu"
  | "/koc/gunluk-takip"
  | "/koc/denemeler"
  | "/koc/veli-gozlemleri"
  | "/koc/degerlendirme"
  | "/koc/ogrenciler";

interface AppHeaderProps {
  profile: ProfileRow;
  activePath: AppActivePath;
}

type NavIconKey = "daily" | "exams" | "observations" | "report" | "students";

interface HeaderNavItem {
  href: AppActivePath;
  label: string;
  mobileLabel: string;
  icon: NavIconKey;
}

const COACH_NAV_ITEMS: ReadonlyArray<HeaderNavItem> = [
  {
    href: "/koc/gunluk-takip",
    label: "Günlük Takip",
    mobileLabel: "Günlük Takip",
    icon: "daily",
  },
  {
    href: "/koc/denemeler",
    label: "Denemeler",
    mobileLabel: "Denemeler",
    icon: "exams",
  },
  {
    href: "/koc/veli-gozlemleri",
    label: "Veli Gözlemleri",
    mobileLabel: "Veli Gözlemleri",
    icon: "observations",
  },
  {
    href: "/koc/ogrenciler",
    label: "Öğrencilerim",
    mobileLabel: "Öğrencilerim",
    icon: "students",
  },
  {
    href: "/koc/degerlendirme",
    label: "Karne & Koç",
    mobileLabel: "100 Puanlık Karne & Koç",
    icon: "report",
  },
];

const STUDENT_NAV_ITEMS: ReadonlyArray<HeaderNavItem> = [
  {
    href: "/ogrenci/gunluk-takip",
    label: "Günlük Takip",
    mobileLabel: "Günlük",
    icon: "daily",
  },
  {
    href: "/ogrenci/denemeler",
    label: "Denemelerim",
    mobileLabel: "Denemeler",
    icon: "exams",
  },
  {
    href: "/ogrenci/karne",
    label: "Karnem",
    mobileLabel: "Karnem",
    icon: "report",
  },
];

function renderNavIcon(icon: NavIconKey) {
  switch (icon) {
    case "daily":
      return <ClipboardCheck className="h-4 w-4 shrink-0" />;
    case "exams":
      return <BarChart3 className="h-4 w-4 shrink-0" />;
    case "observations":
      return <Eye className="h-4 w-4 shrink-0" />;
    case "report":
      return <Award className="h-4 w-4 shrink-0" />;
    case "students":
      return <Users className="h-4 w-4 shrink-0" />;
  }
}

export function AppHeader({ profile, activePath }: AppHeaderProps) {
  const navItems: ReadonlyArray<HeaderNavItem> =
    profile.role === "coach"
      ? COACH_NAV_ITEMS
      : profile.role === "student"
        ? STUDENT_NAV_ITEMS
        : [];

  return (
    <header className="sticky top-0 z-30 border-b border-[#262E45] bg-[#090B10]/95 backdrop-blur">
      <div className="mx-auto max-w-6xl px-4 py-3 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href={activePath}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-400/10 text-amber-400"
              aria-label="Gelişim Aynası Ana Ekran"
            >
              <Sparkles className="h-5 w-5" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate text-base font-bold tracking-tight text-white">
                  Gelişim Aynası
                </span>
                <span className="hidden rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 text-xs font-semibold text-amber-300 sm:inline-flex">
                  {ROLE_LABELS[profile.role]}
                </span>
              </div>
              <p className="truncate text-xs text-slate-400">{profile.full_name}</p>
            </div>
          </div>

          {navItems.length > 0 && (
            <nav
              aria-label="Ana Panel Gezinme"
              className="hidden items-center gap-1 rounded-xl border border-[#262E45] bg-[#121621] p-1 lg:flex"
            >
              {navItems.map((item) => {
                const active = activePath === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition xl:px-3 xl:text-sm ${
                      active
                        ? "bg-amber-400 text-slate-950 shadow-sm"
                        : "text-slate-300 hover:bg-[#1B2133] hover:text-white"
                    }`}
                  >
                    {renderNavIcon(item.icon)}
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          )}

          <form action={signOutAction}>
            <button
              type="submit"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#262E45] bg-[#121621] px-3.5 text-sm font-medium text-slate-200 transition hover:border-amber-400/50 hover:text-amber-300"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Çıkış Yap</span>
            </button>
          </form>
        </div>

        {navItems.length > 0 && (
          <nav
            aria-label="Mobil Panel Gezinme"
            className={`mt-3 grid gap-2 lg:hidden ${
              navItems.length === 3 ? "grid-cols-3" : "grid-cols-2"
            }`}
          >
            {navItems.map((item, idx) => {
              const active = activePath === item.href;
              const spanFullOnMobile =
                navItems.length === 5 && idx === navItems.length - 1;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition ${
                    spanFullOnMobile ? "col-span-2" : ""
                  } ${
                    active
                      ? "border-amber-400 bg-amber-400 text-slate-950"
                      : "border-[#262E45] bg-[#121621] text-slate-200 hover:border-amber-400/50"
                  }`}
                >
                  {renderNavIcon(item.icon)}
                  <span className="truncate">{item.mobileLabel}</span>
                </Link>
              );
            })}
          </nav>
        )}
      </div>
    </header>
  );
}
