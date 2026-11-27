"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Edit3,
  Search,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import { deleteMockExamResultAction } from "@/app/actions/mock-exams";
import { MockExamFormCard } from "@/components/mock-exams/MockExamFormCard";
import { formatTurkishShortDay } from "@/lib/date";
import {
  MOCK_EXAM_TEMPLATES,
  type CoachMockExamsPageData,
  type MockExamListItem,
} from "@/lib/types/mock-exam";
import type { MockExamType } from "@/types/database";

type ExamTypeFilter = "ALL" | MockExamType;

interface CoachMockExamsClientProps {
  initialData: CoachMockExamsPageData;
}

export function CoachMockExamsClient({
  initialData,
}: CoachMockExamsClientProps) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [typeFilter, setTypeFilter] = useState<ExamTypeFilter>("ALL");
  const [studentFilter, setStudentFilter] = useState<string>("ALL");
  const [editingExam, setEditingExam] = useState<MockExamListItem | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const filteredExams = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase("tr-TR");
    return initialData.exams.filter((exam) => {
      if (typeFilter !== "ALL" && exam.examType !== typeFilter) {
        return false;
      }
      if (studentFilter !== "ALL" && exam.studentId !== studentFilter) {
        return false;
      }
      if (query) {
        const studentMatch = exam.studentName
          .toLocaleLowerCase("tr-TR")
          .includes(query);
        const examMatch = exam.examName
          .toLocaleLowerCase("tr-TR")
          .includes(query);
        const noteMatch = (exam.notes ?? "")
          .toLocaleLowerCase("tr-TR")
          .includes(query);
        if (!studentMatch && !examMatch && !noteMatch) {
          return false;
        }
      }
      return true;
    });
  }, [initialData.exams, searchQuery, typeFilter, studentFilter]);

  function handleSaved(message: string) {
    setFeedback({ type: "success", text: message });
    setEditingExam(null);
    router.refresh();
  }

  function handleDelete(exam: MockExamListItem) {
    setFeedback(null);
    setDeletingId(exam.id);

    startTransition(async () => {
      const res = await deleteMockExamResultAction({ examId: exam.id });
      setDeletingId(null);

      if (!res.ok) {
        setFeedback({ type: "error", text: res.message });
        return;
      }

      if (editingExam?.id === exam.id) {
        setEditingExam(null);
      }
      setFeedback({ type: "success", text: res.message });
      router.refresh();
    });
  }

  const { stats } = initialData;

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      {/* Başlık */}
      <section>
        <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
          100 Puanlık Model • Sütun 3 (0–25 Puan)
        </p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
          Deneme ve Sınav Sonuçları (TYT / AYT / LGS)
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Tüm aktif öğrencilerin deneme netlerini girin, ders bazlı doğruluk ve
          önceki denemeye göre net değişimlerini takip edin.
        </p>
      </section>

      {/* Özet İstatistik Kartları */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[#262E45] bg-[#121621] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Toplam Deneme</span>
            <BarChart3 className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold text-white">
            {stats.totalExams}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            TYT {stats.tytCount} • AYT {stats.aytCount} • LGS {stats.lgsCount}
          </p>
        </div>

        <div className="rounded-2xl border border-[#262E45] bg-[#121621] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Katılan Öğrenci</span>
            <Users className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold text-white">
            {stats.studentsWithExamsCount}
            <span className="text-sm font-semibold text-slate-400">
              {" "}
              / {stats.activeStudentCount}
            </span>
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">Aktif öğrenci</p>
        </div>

        <div className="rounded-2xl border border-[#262E45] bg-[#121621] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Ort. Model Puanı</span>
            <Sparkles className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold text-amber-300">
            {stats.averageWeightedScore !== null
              ? stats.averageWeightedScore
              : "—"}
            <span className="text-xs text-slate-400"> / 25</span>
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">Sınıf ortalaması</p>
        </div>

        <div className="rounded-2xl border border-[#262E45] bg-[#121621] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Filtrelenen Kayıt</span>
            <TrendingUp className="h-4 w-4 text-sky-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold text-white">
            {filteredExams.length}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">Ekrandaki sonuç</p>
        </div>
      </section>

      {feedback && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm ${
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

      {/* Koç Deneme Ekleme / Düzenleme Formu */}
      <MockExamFormCard
        mode="coach"
        todayIsoDate={initialData.todayIsoDate}
        studentOptions={initialData.students}
        editingExam={editingExam}
        onCancelEdit={() => setEditingExam(null)}
        onSaved={handleSaved}
      />

      {/* Filtre Barı */}
      <section className="space-y-3 rounded-2xl border border-[#262E45] bg-[#121621] p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Öğrenci adı, deneme adı veya not ara..."
              className="min-h-[44px] w-full rounded-xl border border-[#262E45] bg-[#090B10] pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <select
            aria-label="Öğrenciye göre filtrele"
            value={studentFilter}
            onChange={(e) => setStudentFilter(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-[#262E45] bg-[#090B10] px-3.5 text-sm text-white focus:border-amber-400 focus:outline-none"
          >
            <option value="ALL">Tüm Aktif Öğrenciler</option>
            {initialData.students.map((student) => (
              <option key={student.id} value={student.id}>
                {student.fullName}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          {(["ALL", "TYT", "AYT", "LGS"] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setTypeFilter(key)}
              className={`min-h-[38px] rounded-xl border px-3.5 text-xs font-bold transition ${
                typeFilter === key
                  ? "border-amber-400 bg-amber-400 text-slate-950"
                  : "border-[#262E45] bg-[#090B10] text-slate-300 hover:border-amber-400/50 hover:text-white"
              }`}
            >
              {key === "ALL" ? "Tüm Sınavlar" : key}
            </button>
          ))}
        </div>
      </section>

      {/* Sonuç Listesi */}
      {filteredExams.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-[#262E45] bg-[#121621]/60 p-8 text-center">
          <BarChart3 className="mx-auto h-8 w-8 text-slate-500" />
          <h2 className="mt-3 text-base font-bold text-white">
            Bu Filtrede Deneme Sonucu Bulunamadı
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Yukarıdaki formdan seçili öğrenci için yeni bir TYT, AYT veya LGS
            denemesi ekleyebilirsiniz.
          </p>
        </section>
      ) : (
        <section className="space-y-3">
          {filteredExams.map((exam) => (
            <article
              key={exam.id}
              className="rounded-2xl border border-[#262E45] bg-[#121621] p-4 sm:p-5"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-amber-400/35 bg-amber-400/10 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                      {MOCK_EXAM_TEMPLATES[exam.examTemplate].shortLabel}
                    </span>
                    <h2 className="text-base font-bold text-white">
                      {exam.studentName}
                    </h2>
                    <span className="text-sm font-semibold text-slate-300">
                      • {exam.examName}
                    </span>
                    {exam.netDelta !== null && (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${
                          exam.netDelta >= 0
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-rose-500/15 text-rose-300"
                        }`}
                      >
                        {exam.netDelta >= 0 ? (
                          <TrendingUp className="h-3 w-3" />
                        ) : (
                          <TrendingDown className="h-3 w-3" />
                        )}
                        {exam.netDelta >= 0 ? `+${exam.netDelta}` : exam.netDelta}{" "}
                        net
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    {formatTurkishShortDay(exam.examDate)} • {exam.totalCorrect} D /{" "}
                    {exam.totalWrong} Y / {exam.totalBlank} B
                    {exam.studentGradeLevel ? ` • ${exam.studentGradeLevel}` : ""}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="rounded-xl border border-amber-400/30 bg-[#090B10] px-3 py-1.5 text-right">
                    <p className="font-mono text-sm font-extrabold text-white">
                      {exam.totalNet}{" "}
                      <span className="text-[11px] text-slate-400">
                        / {exam.maxQuestions} net
                      </span>
                    </p>
                    <p className="font-mono text-xs font-bold text-amber-400">
                      {exam.weightedScore} / 25 puan
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setEditingExam(exam);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    aria-label={`${exam.studentName} - ${exam.examName} düzenle`}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#262E45] bg-[#090B10] text-slate-300 hover:border-amber-400/50 hover:text-amber-300"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={isPending && deletingId === exam.id}
                    onClick={() => handleDelete(exam)}
                    aria-label={`${exam.studentName} - ${exam.examName} sil`}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#262E45] bg-[#090B10] text-slate-400 hover:border-rose-400/50 hover:text-rose-300 disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {exam.subjectScores.map((subj) => (
                  <div
                    key={subj.key}
                    className="rounded-lg border border-[#1E2538] bg-[#090B10] px-2.5 py-2"
                  >
                    <p className="truncate text-[11px] text-slate-400">
                      {subj.label}
                    </p>
                    <p className="mt-0.5 font-mono text-xs font-bold text-white">
                      {subj.net} net{" "}
                      <span className="font-normal text-slate-400">
                        ({subj.correct}D {subj.wrong}Y)
                      </span>
                    </p>
                  </div>
                ))}
              </div>

              {exam.notes && (
                <p className="mt-3 rounded-lg border-l-2 border-amber-400/60 bg-[#090B10] px-3 py-2 text-xs text-slate-200">
                  {exam.notes}
                </p>
              )}
            </article>
          ))}
        </section>
      )}
    </main>
  );
}
