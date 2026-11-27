"use client";

import { useMemo, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  MessageSquareText,
  Moon,
  Smartphone,
  Sun,
  Target,
} from "lucide-react";
import {
  saveDailyPlanAndScreenTimeAction,
  saveEveningCompletionAction,
  saveMorningAttendanceAction,
} from "@/app/actions/daily-checkins";
import {
  formatDurationMinutes,
  formatTurkishLongDate,
  formatTurkishShortDay,
  formatTurkishTime,
} from "@/lib/date";
import {
  calculateDailyGoalBreakdown,
  calculateDailyPillarMirrorContribution,
  getEffectiveDailyScore,
  PILLAR_WEIGHTS,
} from "@/lib/scoring";
import type { DailyCheckinRow } from "@/types/database";
import type { StudentDailyDashboardData } from "@/types/daily-checkin";

interface StudentDailyCheckinClientProps {
  initialData: StudentDailyDashboardData;
}

interface FeedbackBanner {
  type: "success" | "error";
  text: string;
}

const QUICK_COMPLETION_STEPS = [25, 50, 75, 100] as const;

export function StudentDailyCheckinClient({
  initialData,
}: StudentDailyCheckinClientProps) {
  const router = useRouter();
  const [checkin, setCheckin] = useState<DailyCheckinRow | null>(
    initialData.todayCheckin
  );

  // 06:30 Plan & Ekran süresi form durumu
  const [dailyGoalText, setDailyGoalText] = useState<string>(
    initialData.todayCheckin?.daily_goal_text ?? ""
  );
  const [plannedHoursText, setPlannedHoursText] = useState<string>(() => {
    const mins = initialData.todayCheckin?.planned_study_minutes;
    return mins !== null && mins !== undefined ? String(Math.floor(mins / 60)) : "";
  });
  const [plannedMinutesText, setPlannedMinutesText] = useState<string>(() => {
    const mins = initialData.todayCheckin?.planned_study_minutes;
    return mins !== null && mins !== undefined ? String(mins % 60) : "";
  });
  const [screenHoursText, setScreenHoursText] = useState<string>(() => {
    const mins = initialData.todayCheckin?.screen_time_minutes;
    return mins !== null && mins !== undefined ? String(Math.floor(mins / 60)) : "2";
  });
  const [screenMinutesText, setScreenMinutesText] = useState<string>(() => {
    const mins = initialData.todayCheckin?.screen_time_minutes;
    return mins !== null && mins !== undefined ? String(mins % 60) : "0";
  });

  // 22:30 Akşam raporu form durumu
  const [completionPercent, setCompletionPercent] = useState<number>(
    initialData.todayCheckin?.completion_percent ?? 0
  );
  const [actualHoursText, setActualHoursText] = useState<string>(() => {
    const mins = initialData.todayCheckin?.actual_study_minutes;
    return mins !== null && mins !== undefined ? String(Math.floor(mins / 60)) : "";
  });
  const [actualMinutesText, setActualMinutesText] = useState<string>(() => {
    const mins = initialData.todayCheckin?.actual_study_minutes;
    return mins !== null && mins !== undefined ? String(mins % 60) : "";
  });
  const [eveningReflection, setEveningReflection] = useState<string>(
    initialData.todayCheckin?.evening_reflection ?? ""
  );

  const [feedback, setFeedback] = useState<FeedbackBanner | null>(null);
  const [isMorningPending, startMorningTransition] = useTransition();
  const [isPlanPending, startPlanTransition] = useTransition();
  const [isEveningPending, startEveningTransition] = useTransition();

  const screenTotalMinutes = useMemo(() => {
    const hours = Math.max(0, Number.parseInt(screenHoursText || "0", 10) || 0);
    const minutes = Math.max(0, Number.parseInt(screenMinutesText || "0", 10) || 0);
    return Math.min(1440, hours * 60 + minutes);
  }, [screenHoursText, screenMinutesText]);

  const savedBreakdown = useMemo(
    () =>
      calculateDailyGoalBreakdown({
        morningMotivationAttended: checkin?.morning_motivation_attended ?? false,
        dailyGoalText: checkin?.daily_goal_text ?? null,
        screenTimeMinutes: checkin?.screen_time_minutes ?? null,
        completionPercent: checkin?.completion_percent ?? null,
      }),
    [checkin]
  );

  const effectiveDailyScore = getEffectiveDailyScore(
    savedBreakdown.totalScore,
    checkin?.coach_adjusted_score ?? null
  );
  const dailyContribution = calculateDailyPillarMirrorContribution(effectiveDailyScore);
  const maxDailyContribution = Math.round(PILLAR_WEIGHTS.dailyGoals * 100);

  function parseOptionalDuration(hoursStr: string, minutesStr: string): number | null {
    const trimmedH = hoursStr.trim();
    const trimmedM = minutesStr.trim();
    if (!trimmedH && !trimmedM) {
      return null;
    }
    const h = Math.max(0, Number.parseInt(trimmedH || "0", 10) || 0);
    const m = Math.max(0, Number.parseInt(trimmedM || "0", 10) || 0);
    return Math.min(1440, h * 60 + m);
  }

  function handleDateChange(nextDate: string) {
    if (!nextDate) {
      return;
    }
    router.push(`/ogrenci/gunluk-takip?tarih=${nextDate}`);
  }

  function handleToggleMorning() {
    setFeedback(null);
    const nextAttended = !(checkin?.morning_motivation_attended ?? false);

    startMorningTransition(async () => {
      const result = await saveMorningAttendanceAction({
        targetDate: initialData.targetDate,
        attended: nextAttended,
      });

      if (!result.ok || !result.data) {
        setFeedback({ type: "error", text: result.message });
        return;
      }

      setCheckin(result.data);
      setFeedback({ type: "success", text: result.message });
      router.refresh();
    });
  }

  function handleSavePlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);

    const plannedStudyMinutes = parseOptionalDuration(
      plannedHoursText,
      plannedMinutesText
    );

    startPlanTransition(async () => {
      const result = await saveDailyPlanAndScreenTimeAction({
        targetDate: initialData.targetDate,
        dailyGoalText,
        plannedStudyMinutes,
        screenTimeMinutes: screenTotalMinutes,
      });

      if (!result.ok || !result.data) {
        setFeedback({ type: "error", text: result.message });
        return;
      }

      setCheckin(result.data);
      setFeedback({ type: "success", text: result.message });
      router.refresh();
    });
  }

  function handleSaveEvening(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);

    const actualStudyMinutes = parseOptionalDuration(
      actualHoursText,
      actualMinutesText
    );

    startEveningTransition(async () => {
      const result = await saveEveningCompletionAction({
        targetDate: initialData.targetDate,
        completionPercent,
        actualStudyMinutes,
        eveningReflection,
      });

      if (!result.ok || !result.data) {
        setFeedback({ type: "error", text: result.message });
        return;
      }

      setCheckin(result.data);
      setFeedback({ type: "success", text: result.message });
      router.refresh();
    });
  }

  const morningTimeLabel = formatTurkishTime(checkin?.morning_checkin_at ?? null);
  const planTimeLabel = formatTurkishTime(checkin?.plan_submitted_at ?? null);
  const eveningTimeLabel = formatTurkishTime(checkin?.evening_submitted_at ?? null);

  return (
    <main className="mx-auto max-w-3xl space-y-5 px-4 pb-16 pt-5 sm:px-6">
      {/* Üst Tarih ve Özet Başlığı */}
      <section className="rounded-2xl border border-[#262E45] bg-[#121621] p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
              Günlük Hedef ve Rutin Takibi
            </p>
            <h1 className="mt-1 text-xl font-bold text-white">
              {formatTurkishLongDate(initialData.targetDate)}
            </h1>
          </div>

          <label className="flex min-h-[44px] items-center gap-2 rounded-xl border border-[#262E45] bg-[#090B10] px-3 text-sm text-slate-200">
            <Calendar className="h-4 w-4 text-amber-400" />
            <span className="sr-only">Tarih Seç</span>
            <input
              type="date"
              value={initialData.targetDate}
              onChange={(e) => handleDateChange(e.target.value)}
              className="bg-transparent text-sm font-medium text-white outline-none"
            />
          </label>
        </div>

        {/* 100 Puanlık Sütun Özeti */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-3.5">
            <p className="text-xs font-medium text-amber-200">Bugünkü Sütun Puanı</p>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="text-3xl font-extrabold text-amber-400">
                {effectiveDailyScore}
              </span>
              <span className="text-xs text-amber-200/80">/ 100</span>
            </div>
            {checkin?.coach_adjusted_score !== null &&
            checkin?.coach_adjusted_score !== undefined ? (
              <p className="mt-1 text-[11px] text-amber-200">
                Koç puanı uygulandı (Otomatik: {savedBreakdown.totalScore})
              </p>
            ) : (
              <p className="mt-1 text-[11px] text-amber-200/80">
                100 puanlık aynaya: +{dailyContribution} / {maxDailyContribution}
              </p>
            )}
          </div>

          <div className="rounded-xl border border-[#262E45] bg-[#171C2B] p-3.5">
            <p className="text-xs font-medium text-slate-400">7 Günlük Ortalama</p>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="text-3xl font-bold text-white">
                {initialData.weeklyDailyPillarAverage}
              </span>
              <span className="text-xs text-slate-400">/ 100</span>
            </div>
            <p className="mt-1 text-[11px] text-emerald-300">
              Haftalık katkı: +{initialData.weeklyMirrorContribution} puan
            </p>
          </div>

          <div className="col-span-2 rounded-xl border border-[#262E45] bg-[#171C2B] p-3.5 sm:col-span-1">
            <p className="text-xs font-medium text-slate-400">Puan Kırılımı</p>
            <ul className="mt-1.5 space-y-1 text-xs text-slate-200">
              <li className="flex justify-between">
                <span>06:00 Motivasyon</span>
                <span className="font-semibold text-amber-300">
                  {savedBreakdown.morningMotivationPoints}/25
                </span>
              </li>
              <li className="flex justify-between">
                <span>06:30 Hedef Planı</span>
                <span className="font-semibold text-amber-300">
                  {savedBreakdown.dailyPlanPoints}/20
                </span>
              </li>
              <li className="flex justify-between">
                <span>Ekran Süresi</span>
                <span className="font-semibold text-amber-300">
                  {savedBreakdown.screenTimePoints}/20
                </span>
              </li>
              <li className="flex justify-between">
                <span>22:30 Tamamlanma</span>
                <span className="font-semibold text-amber-300">
                  {savedBreakdown.eveningCompletionPoints}/35
                </span>
              </li>
            </ul>
          </div>
        </div>

        {/* Koç İnceleme ve Notu */}
        {checkin?.coach_reviewed_at && (
          <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
              <Award className="h-4 w-4" />
              <span>Cüneyt Hocam Tarafından Değerlendirildi</span>
            </div>
            {checkin.coach_note && (
              <p className="mt-1.5 flex items-start gap-2 text-sm text-slate-100">
                <MessageSquareText className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                <span>{checkin.coach_note}</span>
              </p>
            )}
          </div>
        )}
      </section>

      {/* İşlem Geri Bildirim Bandı */}
      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === "success"
              ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
              : "border-rose-500/40 bg-rose-500/15 text-rose-200"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* BÖLÜM 1: 06:00 Her Sabah Motivasyon Katılımı */}
      <section className="rounded-2xl border border-[#262E45] bg-[#121621] p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-400">
              <Sun className="h-5 w-5" />
            </div>
            <div>
              <span className="text-xs font-semibold text-amber-400">
                06:00 • +25 Puan
              </span>
              <h2 className="text-base font-bold text-white">
                Her Sabah Motivasyon Katılımı
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Sabah canlı motivasyon buluşmasına katıldığını tek dokunuşla onayla.
              </p>
            </div>
          </div>

          {checkin?.morning_motivation_attended && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Katıldı{morningTimeLabel ? ` (${morningTimeLabel})` : ""}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleToggleMorning}
          disabled={isMorningPending}
          className={`mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition disabled:opacity-60 ${
            checkin?.morning_motivation_attended
              ? "border border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/20"
              : "bg-amber-400 text-slate-950 hover:bg-amber-300"
          }`}
        >
          <CheckCircle2 className="h-5 w-5" />
          <span>
            {isMorningPending
              ? "Katılım Kaydediliyor..."
              : checkin?.morning_motivation_attended
                ? "Sabah Katılımı Onaylandı (Geri Almak İçin Dokun)"
                : "Sabah Motivasyona Katıldım"}
          </span>
        </button>
      </section>

      {/* BÖLÜM 2: 06:30 Günlük Hedef ve Telefon Ekran Süresi */}
      <section className="rounded-2xl border border-[#262E45] bg-[#121621] p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-400">
              <Target className="h-5 w-5" />
            </div>
            <div>
              <span className="text-xs font-semibold text-amber-400">
                06:30 • Hedef +20 Puan • Ekran Süresi +20 Puan
              </span>
              <h2 className="text-base font-bold text-white">
                Günlük Çalışma Planı ve Ekran Süresi
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Bugünkü ders/soru hedefini ve telefon ekran süreni gir.
              </p>
            </div>
          </div>

          {planTimeLabel && (
            <span className="shrink-0 rounded-full bg-slate-800 px-2.5 py-1 text-xs text-slate-300">
              Kayıt: {planTimeLabel}
            </span>
          )}
        </div>

        <form onSubmit={handleSavePlan} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="daily-goal-text"
              className="mb-1.5 block text-sm font-semibold text-slate-200"
            >
              Bugünkü Çalışma Hedefim
            </label>
            <textarea
              id="daily-goal-text"
              rows={3}
              required
              minLength={5}
              maxLength={1000}
              value={dailyGoalText}
              onChange={(e) => setDailyGoalText(e.target.value)}
              placeholder="Örn: TYT Matematik 40 soru + Paragraf 30 soru + AYT Fizik elektrik konu tekrarı"
              className="w-full rounded-xl border border-[#262E45] bg-[#090B10] px-3.5 py-3 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Telefon Ekran Süresi */}
            <div className="rounded-xl border border-[#262E45] bg-[#171C2B] p-3.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-200">
                  <Smartphone className="h-4 w-4 text-amber-400" />
                  Telefon Ekran Süresi
                </span>
                <span className="text-xs font-semibold text-amber-300">
                  {formatDurationMinutes(screenTotalMinutes)}
                </span>
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-xs text-slate-400">Saat</span>
                  <input
                    type="number"
                    min={0}
                    max={24}
                    inputMode="numeric"
                    value={screenHoursText}
                    onChange={(e) => setScreenHoursText(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-[#262E45] bg-[#090B10] px-3 text-sm font-semibold text-white focus:border-amber-400 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-slate-400">Dakika</span>
                  <input
                    type="number"
                    min={0}
                    max={59}
                    inputMode="numeric"
                    value={screenMinutesText}
                    onChange={(e) => setScreenMinutesText(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-[#262E45] bg-[#090B10] px-3 text-sm font-semibold text-white focus:border-amber-400 focus:outline-none"
                  />
                </label>
              </div>
              <p className="mt-2 text-[11px] text-slate-400">
                ≤ 2 sa: 20p • 2-3 sa: 14p • 3-4 sa: 8p • 4 sa+: 0p
              </p>
            </div>

            {/* Planlanan Çalışma Süresi (İsteğe bağlı) */}
            <div className="rounded-xl border border-[#262E45] bg-[#171C2B] p-3.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-200">
                  <Clock className="h-4 w-4 text-slate-400" />
                  Hedef Çalışma Süresi
                </span>
                <span className="text-xs text-slate-400">İsteğe bağlı</span>
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-xs text-slate-400">Saat</span>
                  <input
                    type="number"
                    min={0}
                    max={18}
                    inputMode="numeric"
                    placeholder="Örn: 6"
                    value={plannedHoursText}
                    onChange={(e) => setPlannedHoursText(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-[#262E45] bg-[#090B10] px-3 text-sm font-semibold text-white placeholder:text-slate-600 focus:border-amber-400 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-slate-400">Dakika</span>
                  <input
                    type="number"
                    min={0}
                    max={59}
                    inputMode="numeric"
                    placeholder="Örn: 30"
                    value={plannedMinutesText}
                    onChange={(e) => setPlannedMinutesText(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-[#262E45] bg-[#090B10] px-3 text-sm font-semibold text-white placeholder:text-slate-600 focus:border-amber-400 focus:outline-none"
                  />
                </label>
              </div>
              <p className="mt-2 text-[11px] text-slate-400">
                Akşam fiili çalışma sürenle karşılaştırman için saklanır.
              </p>
            </div>
          </div>

          <button
            type="submit"
            disabled={isPlanPending}
            className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-amber-400 px-4 text-sm font-bold text-slate-950 transition hover:bg-amber-300 disabled:opacity-60"
          >
            {isPlanPending
              ? "Günlük Hedef Kaydediliyor..."
              : "Günlük Hedefi ve Ekran Süresini Kaydet"}
          </button>
        </form>
      </section>

      {/* BÖLÜM 3: 22:30 Akşam Tamamlanma Raporu */}
      <section className="rounded-2xl border border-[#262E45] bg-[#121621] p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-400">
              <Moon className="h-5 w-5" />
            </div>
            <div>
              <span className="text-xs font-semibold text-amber-400">
                22:30 • +35 Puan
              </span>
              <h2 className="text-base font-bold text-white">
                Akşam Tamamlanma Raporu
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Sabah koyduğun hedeflerin yüzde kaçını tamamladığını kaydet.
              </p>
            </div>
          </div>

          {eveningTimeLabel && (
            <span className="shrink-0 rounded-full bg-slate-800 px-2.5 py-1 text-xs text-slate-300">
              Kayıt: {eveningTimeLabel}
            </span>
          )}
        </div>

        <form onSubmit={handleSaveEvening} className="mt-4 space-y-4">
          <div className="rounded-xl border border-[#262E45] bg-[#171C2B] p-4">
            <div className="flex items-center justify-between">
              <label
                htmlFor="completion-range"
                className="text-sm font-semibold text-slate-200"
              >
                Hedef Tamamlanma Yüzdesi
              </label>
              <span className="text-2xl font-extrabold text-amber-400">
                %{completionPercent}
              </span>
            </div>

            <input
              id="completion-range"
              type="range"
              min={0}
              max={100}
              step={5}
              value={completionPercent}
              onChange={(e) => setCompletionPercent(Number(e.target.value))}
              className="mt-3 h-3 w-full cursor-pointer rounded-lg bg-[#090B10]"
            />

            <div className="mt-3 grid grid-cols-4 gap-2">
              {QUICK_COMPLETION_STEPS.map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setCompletionPercent(pct)}
                  className={`min-h-[44px] rounded-lg border text-xs font-bold transition ${
                    completionPercent === pct
                      ? "border-amber-400 bg-amber-400/20 text-amber-300"
                      : "border-[#262E45] bg-[#090B10] text-slate-300 hover:border-slate-500"
                  }`}
                >
                  %{pct}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-300">
                Fiili Çalışma (Saat)
              </span>
              <input
                type="number"
                min={0}
                max={18}
                inputMode="numeric"
                placeholder="Örn: 5"
                value={actualHoursText}
                onChange={(e) => setActualHoursText(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-[#262E45] bg-[#090B10] px-3 text-sm font-semibold text-white placeholder:text-slate-600 focus:border-amber-400 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-300">
                Fiili Çalışma (Dakika)
              </span>
              <input
                type="number"
                min={0}
                max={59}
                inputMode="numeric"
                placeholder="Örn: 45"
                value={actualMinutesText}
                onChange={(e) => setActualMinutesText(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-[#262E45] bg-[#090B10] px-3 text-sm font-semibold text-white placeholder:text-slate-600 focus:border-amber-400 focus:outline-none"
              />
            </label>
          </div>

          <div>
            <label
              htmlFor="evening-reflection"
              className="mb-1.5 block text-sm font-semibold text-slate-200"
            >
              Günün Kısa Değerlendirmesi (İsteğe Bağlı)
            </label>
            <textarea
              id="evening-reflection"
              rows={2}
              maxLength={1000}
              value={eveningReflection}
              onChange={(e) => setEveningReflection(e.target.value)}
              placeholder="Bugün seni ne hızlandırdı veya neyin dikkatini dağıttı?"
              className="w-full rounded-xl border border-[#262E45] bg-[#090B10] px-3.5 py-3 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={isEveningPending}
            className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-amber-400 px-4 text-sm font-bold text-slate-950 transition hover:bg-amber-300 disabled:opacity-60"
          >
            {isEveningPending
              ? "Akşam Raporu Kaydediliyor..."
              : "Akşam Raporunu Kaydet"}
          </button>
        </form>
      </section>

      {/* Son 7 Gün Performans Şeridi */}
      <section className="rounded-2xl border border-[#262E45] bg-[#121621] p-4 sm:p-5">
        <h2 className="text-sm font-bold text-white">Son 7 Günlük Çizgin</h2>
        <div className="mt-3 grid grid-cols-7 gap-1.5 sm:gap-2">
          {initialData.recentHistory.map((day) => {
            const isSelected = day.targetDate === initialData.targetDate;
            return (
              <button
                key={day.targetDate}
                type="button"
                onClick={() => handleDateChange(day.targetDate)}
                className={`flex min-h-[68px] flex-col items-center justify-center rounded-xl border px-1 py-2 transition ${
                  isSelected
                    ? "border-amber-400 bg-amber-400/15"
                    : "border-[#262E45] bg-[#171C2B] hover:border-slate-500"
                }`}
              >
                <span className="text-[10px] font-medium text-slate-400">
                  {formatTurkishShortDay(day.targetDate)}
                </span>
                <span
                  className={`mt-1 text-base font-extrabold ${
                    day.effectiveScore >= 80
                      ? "text-emerald-300"
                      : day.effectiveScore >= 50
                        ? "text-amber-300"
                        : "text-slate-400"
                  }`}
                >
                  {day.effectiveScore}
                </span>
                <span className="mt-1 flex gap-1">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      day.morningAttended ? "bg-amber-400" : "bg-slate-700"
                    }`}
                    title="06:00 Sabah Motivasyon"
                  />
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      day.hasEveningReport ? "bg-emerald-400" : "bg-slate-700"
                    }`}
                    title="22:30 Akşam Raporu"
                  />
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </main>
  );
}
