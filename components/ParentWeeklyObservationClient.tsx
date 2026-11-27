"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  HeartHandshake,
  Save,
  Sparkles,
  User,
} from "lucide-react";
import { saveParentWeeklyObservationAction } from "@/app/actions/parent-observations";
import { formatTurkishWeekRange, shiftWeekIsoDate } from "@/lib/date";
import {
  calculateParentObservationBreakdown,
  PARENT_OBSERVATION_SCORE_RULES,
} from "@/lib/scoring";
import {
  PARENT_OBSERVATION_CRITERIA,
  type ParentObservationCriteriaScores,
  type ParentObservationCriterionKey,
  type ParentObservationPageData,
} from "@/lib/types/parent-observation";
import type { ExamTrack, ParentWeeklyObservationRow } from "@/types/database";

interface ParentWeeklyObservationClientProps {
  initialData: ParentObservationPageData;
}

const SCORE_BUTTON_VALUES: readonly number[] = [0, 1, 2, 3, 4, 5];

const EXAM_TRACK_LABELS: Record<ExamTrack, string> = {
  YKS_SAY: "YKS SAY",
  YKS_EA: "YKS EA",
  YKS_SOZ: "YKS SÖZ",
  YKS_DIL: "YKS DİL",
  LGS: "LGS",
};

function getInitialScores(
  obs: ParentWeeklyObservationRow | null
): ParentObservationCriteriaScores {
  if (!obs) {
    return {
      studyRoutineScore: 3,
      focusAttentionScore: 3,
      screenSleepDisciplineScore: 3,
      motivationMoodScore: 3,
    };
  }
  return {
    studyRoutineScore: obs.study_routine_score,
    focusAttentionScore: obs.focus_attention_score,
    screenSleepDisciplineScore: obs.screen_sleep_discipline_score,
    motivationMoodScore: obs.motivation_mood_score,
  };
}

export function ParentWeeklyObservationClient({
  initialData,
}: ParentWeeklyObservationClientProps) {
  const router = useRouter();
  const firstStudentId = initialData.linkedStudents[0]?.id ?? "";

  const [selectedStudentId, setSelectedStudentId] =
    useState<string>(firstStudentId);
  const [observationsByStudent, setObservationsByStudent] = useState<
    Record<string, ParentWeeklyObservationRow | null>
  >(initialData.currentWeekObservationsByStudent);

  const initialObs = observationsByStudent[firstStudentId] ?? null;

  const [scores, setScores] = useState<ParentObservationCriteriaScores>(() =>
    getInitialScores(initialObs)
  );
  const [parentNote, setParentNote] = useState<string>(
    initialObs?.parent_note ?? ""
  );
  const [supportNeeded, setSupportNeeded] = useState<boolean>(
    initialObs?.support_needed ?? false
  );
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const selectedStudent = useMemo(
    () =>
      initialData.linkedStudents.find((s) => s.id === selectedStudentId) ?? null,
    [initialData.linkedStudents, selectedStudentId]
  );

  const existingObservation = observationsByStudent[selectedStudentId] ?? null;
  const studentHistory = initialData.historyByStudent[selectedStudentId] ?? [];
  const breakdown = useMemo(
    () => calculateParentObservationBreakdown(scores),
    [scores]
  );

  const canGoNextWeek =
    initialData.selectedWeekStart < initialData.currentWeekStart;

  function handleSelectStudent(nextStudentId: string) {
    setSelectedStudentId(nextStudentId);
    const nextObs = observationsByStudent[nextStudentId] ?? null;
    setScores(getInitialScores(nextObs));
    setParentNote(nextObs?.parent_note ?? "");
    setSupportNeeded(nextObs?.support_needed ?? false);
    setFeedback(null);
  }

  function handleChangeWeek(targetWeekStart: string) {
    if (targetWeekStart > initialData.currentWeekStart) {
      return;
    }
    router.push(`/veli/gozlem-formu?hafta=${targetWeekStart}`);
  }

  function handleCriterionChange(
    key: ParentObservationCriterionKey,
    value: number
  ) {
    setScores((prev) => ({
      ...prev,
      [key]: value,
    }));
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedStudentId) {
      return;
    }
    setFeedback(null);

    startTransition(async () => {
      const result = await saveParentWeeklyObservationAction({
        studentId: selectedStudentId,
        weekStartDate: initialData.selectedWeekStart,
        studyRoutineScore: scores.studyRoutineScore,
        focusAttentionScore: scores.focusAttentionScore,
        screenSleepDisciplineScore: scores.screenSleepDisciplineScore,
        motivationMoodScore: scores.motivationMoodScore,
        parentNote,
        supportNeeded,
      });

      if (!result.ok || !result.data) {
        setFeedback({ type: "error", text: result.message });
        return;
      }

      const savedRow = result.data;
      setObservationsByStudent((prev) => ({
        ...prev,
        [selectedStudentId]: savedRow,
      }));
      setFeedback({ type: "success", text: result.message });
      router.refresh();
    });
  }

  if (initialData.linkedStudents.length === 0) {
    return (
      <main className="mx-auto max-w-xl px-4 py-12">
        <section className="rounded-2xl border border-amber-400/30 bg-[#121621] p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-400/15 text-amber-400">
            <User className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-white">
            Bağlı Öğrenci Bulunamadı
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            Veli hesabınız henüz bir öğrenciyle eşleştirilmemiş. Lütfen Cüneyt
            Hocam ile iletişime geçerek öğrencinizin hesabınıza bağlanmasını
            isteyin.
          </p>
        </section>
      </main>
    );
  }

  const progressPercent = Math.round(
    (breakdown.rawScore / PARENT_OBSERVATION_SCORE_RULES.maxRawScore) * 100
  );

  return (
    <main className="mx-auto max-w-3xl space-y-5 px-4 py-5 pb-12 sm:px-6 sm:py-8">
      {/* Üst Başlık ve Hafta Seçici */}
      <section className="rounded-2xl border border-[#262E45] bg-[#121621] p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
              100 Puanlık Model • Sütun 2 (0–15 Puan)
            </p>
            <h1 className="mt-1 text-xl font-extrabold text-white sm:text-2xl">
              Veli Haftalık Gözlem Formu
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              Haftalık ev içi çalışma düzeni ve odaklanma gözleminizi 0–5 arası
              puanlayın.
            </p>
          </div>
        </div>

        {/* Hafta Değiştirici */}
        <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-[#262E45] bg-[#090B10] p-2">
          <button
            type="button"
            onClick={() =>
              handleChangeWeek(shiftWeekIsoDate(initialData.selectedWeekStart, -1))
            }
            aria-label="Önceki hafta"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#262E45] bg-[#121621] text-slate-200 transition hover:border-amber-400/50 hover:text-amber-300"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <div className="min-w-0 text-center">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300">
              <Calendar className="h-3.5 w-3.5" />
              <span>
                {initialData.selectedWeekStart === initialData.currentWeekStart
                  ? "Bu Hafta"
                  : "Geçmiş Hafta"}
              </span>
            </div>
            <p className="truncate text-sm font-semibold text-white">
              {formatTurkishWeekRange(initialData.selectedWeekStart)}
            </p>
          </div>

          <button
            type="button"
            disabled={!canGoNextWeek}
            onClick={() =>
              handleChangeWeek(shiftWeekIsoDate(initialData.selectedWeekStart, 1))
            }
            aria-label="Sonraki hafta"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#262E45] bg-[#121621] text-slate-200 transition hover:border-amber-400/50 hover:text-amber-300 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        {canGoNextWeek && (
          <div className="mt-2 text-center">
            <button
              type="button"
              onClick={() => handleChangeWeek(initialData.currentWeekStart)}
              className="text-xs font-semibold text-amber-300 underline-offset-2 hover:underline"
            >
              İçinde bulunduğumuz haftaya dön
            </button>
          </div>
        )}
      </section>

      {/* Öğrenci Seçici (Birden fazla bağlı öğrenci varsa) */}
      {initialData.linkedStudents.length > 1 ? (
        <section className="rounded-2xl border border-[#262E45] bg-[#121621] p-4">
          <p className="text-xs font-semibold text-slate-300">
            Gözlem Gireceğiniz Öğrenciyi Seçin
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {initialData.linkedStudents.map((student) => {
              const selected = student.id === selectedStudentId;
              const hasSubmitted = Boolean(observationsByStudent[student.id]);
              return (
                <button
                  key={student.id}
                  type="button"
                  onClick={() => handleSelectStudent(student.id)}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 text-sm font-bold transition ${
                    selected
                      ? "border-amber-400 bg-amber-400 text-slate-950"
                      : "border-[#262E45] bg-[#090B10] text-slate-200 hover:border-amber-400/50"
                  }`}
                >
                  <span>{student.fullName}</span>
                  {hasSubmitted && (
                    <CheckCircle2
                      className={`h-4 w-4 ${
                        selected ? "text-slate-950" : "text-emerald-400"
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </section>
      ) : (
        selectedStudent && (
          <section className="flex items-center justify-between gap-3 rounded-2xl border border-[#262E45] bg-[#121621] px-4 py-3.5">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Değerlendirilen Öğrenci
              </p>
              <div className="mt-0.5 flex flex-wrap items-center gap-2">
                <span className="text-base font-bold text-white">
                  {selectedStudent.fullName}
                </span>
                {selectedStudent.examTrack && (
                  <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                    {EXAM_TRACK_LABELS[selectedStudent.examTrack]}
                  </span>
                )}
                {selectedStudent.gradeLevel && (
                  <span className="text-xs text-slate-400">
                    {selectedStudent.gradeLevel}
                  </span>
                )}
              </div>
            </div>

            {existingObservation ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Kayıtlı</span>
              </span>
            ) : (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-xs font-bold text-amber-300">
                <Clock className="h-3.5 w-3.5" />
                <span>Bekleniyor</span>
              </span>
            )}
          </section>
        )
      )}

      {/* Canlı Puan Özet Kartı */}
      <section className="rounded-2xl border border-amber-400/35 bg-gradient-to-br from-[#171C2B] to-[#111521] p-5 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Canlı Haftalık Gözlem Puanı</span>
            </div>
            <div className="mt-2 flex items-baseline gap-4">
              <div>
                <span className="text-3xl font-extrabold text-white">
                  {breakdown.rawScore}
                </span>
                <span className="text-sm font-semibold text-slate-400">
                  {" "}
                  / 20 ham
                </span>
              </div>
              <div className="border-l border-[#262E45] pl-4">
                <span className="text-2xl font-extrabold text-amber-400">
                  {breakdown.weightedScore}
                </span>
                <span className="text-xs font-semibold text-slate-400">
                  {" "}
                  / 15 model katkısı
                </span>
              </div>
            </div>
          </div>

          <span className="rounded-xl border border-amber-400/30 bg-amber-400/15 px-3 py-1.5 text-xs font-bold text-amber-200">
            {breakdown.levelLabel}
          </span>
        </div>

        <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-[#090B10]">
          <div
            className="h-full rounded-full bg-amber-400 transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </section>

      {/* Geri Bildirim Mesajı */}
      {feedback && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3.5 text-sm ${
            feedback.type === "success"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
              : "border-rose-500/40 bg-rose-500/10 text-rose-200"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
          ) : (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* 4 Kriterli Gözlem Formu */}
      <form onSubmit={handleSubmit} className="space-y-4">
        {PARENT_OBSERVATION_CRITERIA.map((criterion, index) => {
          const currentValue = scores[criterion.key];
          return (
            <section
              key={criterion.key}
              className="rounded-2xl border border-[#262E45] bg-[#121621] p-4 sm:p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                    Kriter {index + 1} / 4
                  </span>
                  <h2 className="mt-0.5 text-base font-bold text-white">
                    {criterion.label}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">
                    {criterion.description}
                  </p>
                </div>
                <span className="shrink-0 rounded-lg border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 font-mono text-sm font-bold text-amber-300">
                  {currentValue}/5
                </span>
              </div>

              <div
                role="radiogroup"
                aria-label={criterion.label}
                className="mt-4 grid grid-cols-6 gap-2"
              >
                {SCORE_BUTTON_VALUES.map((val) => {
                  const selected = currentValue === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => handleCriterionChange(criterion.key, val)}
                      className={`min-h-[46px] rounded-xl border text-base font-extrabold transition ${
                        selected
                          ? "border-amber-400 bg-amber-400 text-slate-950 shadow-md"
                          : "border-[#262E45] bg-[#090B10] text-slate-200 hover:border-amber-400/50"
                      }`}
                    >
                      {val}
                    </button>
                  );
                })}
              </div>

              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                <span>{criterion.lowHint}</span>
                <span>{criterion.highHint}</span>
              </div>
            </section>
          );
        })}

        {/* Ev İçi Gözlem Notu ve Koç Destek Talebi */}
        <section className="space-y-4 rounded-2xl border border-[#262E45] bg-[#121621] p-4 sm:p-5">
          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="parent-weekly-note"
                className="text-sm font-bold text-white"
              >
                Haftalık Ev İçi Gözlem Notunuz (İsteğe Bağlı)
              </label>
              <span className="text-[11px] text-slate-400">
                {parentNote.length}/1000
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Bu hafta gözlemlediğiniz olumlu gelişmeleri veya Cüneyt Hocam&apos;ın
              bilmesini istediğiniz durumları yazabilirsiniz.
            </p>
            <textarea
              id="parent-weekly-note"
              rows={4}
              maxLength={1000}
              value={parentNote}
              onChange={(e) => setParentNote(e.target.value)}
              placeholder="Örn. Bu hafta sabah 06:00 oturumlarına düzenli kalktı, akşamları telefon süresini belirgin şekilde azalttı..."
              className="mt-2.5 w-full rounded-xl border border-[#262E45] bg-[#090B10] p-3.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={supportNeeded}
            onClick={() => setSupportNeeded((prev) => !prev)}
            className={`flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition ${
              supportNeeded
                ? "border-rose-500/50 bg-rose-500/15 text-rose-100"
                : "border-[#262E45] bg-[#090B10] text-slate-200 hover:border-amber-400/40"
            }`}
          >
            <div className="flex items-center gap-3">
              <HeartHandshake
                className={`h-5 w-5 shrink-0 ${
                  supportNeeded ? "text-rose-400" : "text-slate-400"
                }`}
              />
              <div>
                <p className="text-sm font-bold">
                  Cüneyt Hocam ile bu hafta görüşme / destek istiyorum
                </p>
                <p className="text-xs opacity-80">
                  İşaretlerseniz Koç panelinde öncelikli destek talebi olarak
                  öne çıkar.
                </p>
              </div>
            </div>
            <span
              className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${
                supportNeeded
                  ? "bg-rose-500 text-white"
                  : "bg-[#1C2336] text-slate-400"
              }`}
            >
              {supportNeeded ? "Açık" : "Kapalı"}
            </span>
          </button>

          <button
            type="submit"
            disabled={isPending}
            className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 text-sm font-bold text-slate-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            <span>
              {isPending
                ? "Haftalık Gözlem Kaydediliyor..."
                : existingObservation
                  ? "Haftalık Gözlemi Güncelle"
                  : "Haftalık Gözlemi Kaydet"}
            </span>
          </button>
        </section>
      </form>

      {/* Son Haftalar Özeti */}
      <section className="rounded-2xl border border-[#262E45] bg-[#121621] p-4 sm:p-5">
        <h2 className="text-sm font-bold text-white">
          Önceki Haftalık Gözlemleriniz
        </h2>
        {studentHistory.length === 0 ? (
          <p className="mt-2 text-xs text-slate-400">
            Bu öğrenci için henüz kayıtlı bir haftalık gözlem bulunmuyor.
          </p>
        ) : (
          <div className="mt-3 space-y-2">
            {studentHistory.map((item) => {
              const isSelected =
                item.weekStartDate === initialData.selectedWeekStart;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleChangeWeek(item.weekStartDate)}
                  className={`flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition ${
                    isSelected
                      ? "border-amber-400/50 bg-amber-400/10"
                      : "border-[#262E45] bg-[#090B10] hover:border-slate-500"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white">
                      {formatTurkishWeekRange(item.weekStartDate)}
                    </p>
                    {item.parentNote && (
                      <p className="mt-0.5 truncate text-[11px] text-slate-400">
                        {item.parentNote}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {item.supportNeeded && (
                      <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                        Destek
                      </span>
                    )}
                    <span className="rounded-lg bg-[#161C2C] px-2.5 py-1 font-mono text-xs font-bold text-amber-300">
                      {item.rawScore}/20 ({item.weightedScore}/15)
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
