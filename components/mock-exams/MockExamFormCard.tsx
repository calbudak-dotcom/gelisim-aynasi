"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Save,
  Sparkles,
  X,
} from "lucide-react";
import { saveMockExamResultAction } from "@/app/actions/mock-exams";
import { calculateMockExamBreakdown, calculateSubjectNet } from "@/lib/scoring";
import {
  getDefaultTemplateForExamTrack,
  MOCK_EXAM_TEMPLATE_LIST,
  MOCK_EXAM_TEMPLATES,
  type CoachStudentOption,
  type MockExamListItem,
} from "@/lib/types/mock-exam";
import type { ExamTrack, MockExamTemplateKey } from "@/types/database";

interface SubjectDraft {
  correctText: string;
  wrongText: string;
}

interface MockExamFormCardProps {
  mode: "student" | "coach";
  todayIsoDate: string;
  fixedStudentId?: string;
  fixedStudentExamTrack?: ExamTrack | null;
  studentOptions?: CoachStudentOption[];
  editingExam?: MockExamListItem | null;
  onCancelEdit?: () => void;
  onSaved: (message: string) => void;
}

function createEmptyDrafts(
  templateKey: MockExamTemplateKey
): Record<string, SubjectDraft> {
  const drafts: Record<string, SubjectDraft> = {};
  for (const subj of MOCK_EXAM_TEMPLATES[templateKey].subjects) {
    drafts[subj.key] = { correctText: "", wrongText: "" };
  }
  return drafts;
}

function createDraftsFromExam(
  exam: MockExamListItem
): Record<string, SubjectDraft> {
  const drafts = createEmptyDrafts(exam.examTemplate);
  for (const subj of exam.subjectScores) {
    drafts[subj.key] = {
      correctText: String(subj.correct),
      wrongText: String(subj.wrong),
    };
  }
  return drafts;
}

function parseNonNegativeInt(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) {
    return 0;
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return 0;
  }
  return Math.floor(parsed);
}

export function MockExamFormCard({
  mode,
  todayIsoDate,
  fixedStudentId,
  fixedStudentExamTrack,
  studentOptions = [],
  editingExam = null,
  onCancelEdit,
  onSaved,
}: MockExamFormCardProps) {
  const defaultStudentId =
    mode === "student"
      ? fixedStudentId ?? ""
      : editingExam?.studentId ?? studentOptions[0]?.id ?? "";

  const defaultTrack =
    mode === "student"
      ? fixedStudentExamTrack
      : studentOptions.find((s) => s.id === defaultStudentId)?.examTrack ?? null;

  const [selectedStudentId, setSelectedStudentId] =
    useState<string>(defaultStudentId);
  const [examTemplate, setExamTemplate] = useState<MockExamTemplateKey>(() =>
    editingExam
      ? editingExam.examTemplate
      : getDefaultTemplateForExamTrack(defaultTrack)
  );
  const [examName, setExamName] = useState<string>(
    editingExam?.examName ?? ""
  );
  const [examDate, setExamDate] = useState<string>(
    editingExam?.examDate ?? todayIsoDate
  );
  const [notes, setNotes] = useState<string>(editingExam?.notes ?? "");
  const [subjectDrafts, setSubjectDrafts] = useState<
    Record<string, SubjectDraft>
  >(() =>
    editingExam
      ? createDraftsFromExam(editingExam)
      : createEmptyDrafts(getDefaultTemplateForExamTrack(defaultTrack))
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!editingExam) {
      return;
    }
    setSelectedStudentId(editingExam.studentId);
    setExamTemplate(editingExam.examTemplate);
    setExamName(editingExam.examName);
    setExamDate(editingExam.examDate);
    setNotes(editingExam.notes ?? "");
    setSubjectDrafts(createDraftsFromExam(editingExam));
    setErrorMessage(null);
  }, [editingExam]);

  const template = MOCK_EXAM_TEMPLATES[examTemplate];

  const subjectInputs = useMemo(
    () =>
      template.subjects.map((def) => {
        const draft = subjectDrafts[def.key] ?? {
          correctText: "",
          wrongText: "",
        };
        return {
          key: def.key,
          correct: parseNonNegativeInt(draft.correctText),
          wrong: parseNonNegativeInt(draft.wrongText),
        };
      }),
    [template.subjects, subjectDrafts]
  );

  const overflowSubjects = useMemo(() => {
    const map = new Set<string>();
    for (const def of template.subjects) {
      const input = subjectInputs.find((i) => i.key === def.key);
      if (input && input.correct + input.wrong > def.maxQuestions) {
        map.add(def.key);
      }
    }
    return map;
  }, [template.subjects, subjectInputs]);

  const breakdown = useMemo(
    () => calculateMockExamBreakdown(examTemplate, subjectInputs),
    [examTemplate, subjectInputs]
  );

  function handleSelectTemplate(nextTemplate: MockExamTemplateKey) {
    setExamTemplate(nextTemplate);
    setSubjectDrafts(createEmptyDrafts(nextTemplate));
    setErrorMessage(null);
  }

  function handleCoachStudentChange(nextStudentId: string) {
    setSelectedStudentId(nextStudentId);
    const chosen = studentOptions.find((s) => s.id === nextStudentId);
    if (chosen && !editingExam) {
      const recommended = getDefaultTemplateForExamTrack(chosen.examTrack);
      setExamTemplate(recommended);
      setSubjectDrafts(createEmptyDrafts(recommended));
    }
    setErrorMessage(null);
  }

  function updateSubjectField(
    key: string,
    field: "correctText" | "wrongText",
    value: string
  ) {
    const digitsOnly = value.replace(/[^\d]/g, "");
    setSubjectDrafts((prev) => ({
      ...prev,
      [key]: {
        correctText: prev[key]?.correctText ?? "",
        wrongText: prev[key]?.wrongText ?? "",
        [field]: digitsOnly,
      },
    }));
  }

  function resetForm() {
    setExamName("");
    setExamDate(todayIsoDate);
    setNotes("");
    setSubjectDrafts(createEmptyDrafts(examTemplate));
    setErrorMessage(null);
    onCancelEdit?.();
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);

    if (!selectedStudentId) {
      setErrorMessage("Lütfen bir öğrenci seçin.");
      return;
    }

    if (overflowSubjects.size > 0) {
      setErrorMessage(
        "Kırmızı işaretli derslerde doğru + yanlış toplamı ders soru sayısını aşıyor."
      );
      return;
    }

    startTransition(async () => {
      const result = await saveMockExamResultAction({
        id: editingExam?.id,
        studentId: selectedStudentId,
        examTemplate,
        examName,
        examDate,
        subjects: subjectInputs,
        notes,
      });

      if (!result.ok) {
        setErrorMessage(result.message);
        return;
      }

      onSaved(result.message);
      resetForm();
    });
  }

  return (
    <section className="rounded-2xl border border-[#262E45] bg-[#121621] p-4 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-400">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white sm:text-lg">
              {editingExam ? "Deneme Sonucunu Düzenle" : "Yeni Deneme Neti Ekle"}
            </h2>
            <p className="text-xs text-slate-400">
              4 yanlış = 1 doğru kuralıyla ders netleri ve 100 puanlık modelde
              0–25 ağırlıklı puan otomatik hesaplanır.
            </p>
          </div>
        </div>

        {editingExam && onCancelEdit && (
          <button
            type="button"
            onClick={resetForm}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[#262E45] bg-[#090B10] px-3 text-xs font-semibold text-slate-300 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
            <span>Vazgeç</span>
          </button>
        )}
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-3 text-xs text-rose-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{errorMessage}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        {/* Koç modunda öğrenci seçimi */}
        {mode === "coach" && (
          <div>
            <label
              htmlFor="mock-exam-student-select"
              className="mb-1.5 block text-xs font-semibold text-slate-300"
            >
              Öğrenci Seçin *
            </label>
            <select
              id="mock-exam-student-select"
              required
              disabled={Boolean(editingExam)}
              value={selectedStudentId}
              onChange={(e) => handleCoachStudentChange(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-[#262E45] bg-[#090B10] px-3.5 text-sm text-white focus:border-amber-400 focus:outline-none disabled:opacity-60"
            >
              {studentOptions.length === 0 ? (
                <option value="">Aktif öğrenci bulunamadı</option>
              ) : (
                studentOptions.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.fullName}
                    {student.examTrack ? ` (${student.examTrack.replace("_", " ")})` : ""}
                  </option>
                ))
              )}
            </select>
          </div>
        )}

        {/* Sınav Şablonu Seçimi */}
        <div>
          <span className="mb-1.5 block text-xs font-semibold text-slate-300">
            Sınav Türü ve Şablonu *
          </span>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {MOCK_EXAM_TEMPLATE_LIST.map((tpl) => {
              const selected = examTemplate === tpl.key;
              return (
                <button
                  key={tpl.key}
                  type="button"
                  onClick={() => handleSelectTemplate(tpl.key)}
                  aria-pressed={selected}
                  className={`min-h-[46px] rounded-xl border px-3 py-2 text-left transition ${
                    selected
                      ? "border-amber-400 bg-amber-400/15 text-amber-200"
                      : "border-[#262E45] bg-[#090B10] text-slate-300 hover:border-slate-500"
                  }`}
                >
                  <p className="text-xs font-bold">{tpl.shortLabel}</p>
                  <p className="text-[11px] opacity-80">{tpl.maxQuestions} soru</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Deneme Adı ve Tarihi */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="mock-exam-name"
              className="mb-1.5 block text-xs font-semibold text-slate-300"
            >
              Deneme Adı / Yayın *
            </label>
            <input
              id="mock-exam-name"
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={examName}
              onChange={(e) => setExamName(e.target.value)}
              placeholder={
                examTemplate === "LGS"
                  ? "Örn. Hız Yayınları LGS-4"
                  : examTemplate === "TYT"
                    ? "Örn. Özdebir TYT-3"
                    : "Örn. 3D Yayınları AYT-2"
              }
              className="min-h-[46px] w-full rounded-xl border border-[#262E45] bg-[#090B10] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="mock-exam-date"
              className="mb-1.5 block text-xs font-semibold text-slate-300"
            >
              Deneme Tarihi *
            </label>
            <input
              id="mock-exam-date"
              type="date"
              required
              max={todayIsoDate}
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-[#262E45] bg-[#090B10] px-3.5 text-sm text-white focus:border-amber-400 focus:outline-none"
            />
          </div>
        </div>

        {/* Ders Bazlı Doğru / Yanlış Girişi */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300">
              Ders Bazlı Doğru ve Yanlış Sayıları ({template.label})
            </span>
            <span className="text-[11px] text-slate-400">4 yanlış = 1 doğru</span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {template.subjects.map((def) => {
              const draft = subjectDrafts[def.key] ?? {
                correctText: "",
                wrongText: "",
              };
              const correct = parseNonNegativeInt(draft.correctText);
              const wrong = parseNonNegativeInt(draft.wrongText);
              const isOverflow = overflowSubjects.has(def.key);
              const blank = Math.max(0, def.maxQuestions - correct - wrong);
              const net = calculateSubjectNet(correct, wrong);

              return (
                <div
                  key={def.key}
                  className={`rounded-xl border p-3 transition ${
                    isOverflow
                      ? "border-rose-500/60 bg-rose-500/10"
                      : "border-[#262E45] bg-[#090B10]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">
                      {def.label}
                    </span>
                    <span className="font-mono text-[11px] text-amber-300">
                      {def.maxQuestions} soru • Net: {net}
                    </span>
                  </div>

                  <div className="mt-2 grid grid-cols-3 gap-2">
                    <div>
                      <label
                        htmlFor={`subj-${def.key}-c`}
                        className="mb-1 block text-[10px] font-semibold text-emerald-300"
                      >
                        Doğru
                      </label>
                      <input
                        id={`subj-${def.key}-c`}
                        type="text"
                        inputMode="numeric"
                        value={draft.correctText}
                        onChange={(e) =>
                          updateSubjectField(def.key, "correctText", e.target.value)
                        }
                        placeholder="0"
                        className="min-h-[44px] w-full rounded-lg border border-[#262E45] bg-[#121621] px-2.5 text-center font-mono text-sm font-bold text-white focus:border-amber-400 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={`subj-${def.key}-w`}
                        className="mb-1 block text-[10px] font-semibold text-rose-300"
                      >
                        Yanlış
                      </label>
                      <input
                        id={`subj-${def.key}-w`}
                        type="text"
                        inputMode="numeric"
                        value={draft.wrongText}
                        onChange={(e) =>
                          updateSubjectField(def.key, "wrongText", e.target.value)
                        }
                        placeholder="0"
                        className="min-h-[44px] w-full rounded-lg border border-[#262E45] bg-[#121621] px-2.5 text-center font-mono text-sm font-bold text-white focus:border-amber-400 focus:outline-none"
                      />
                    </div>

                    <div>
                      <span className="mb-1 block text-[10px] font-semibold text-slate-400">
                        Boş
                      </span>
                      <div className="flex min-h-[44px] items-center justify-center rounded-lg border border-[#1E2538] bg-[#0F131E] font-mono text-sm font-semibold text-slate-300">
                        {isOverflow ? "Hata" : blank}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Canlı Net ve 0..25 Puan Önizleme Bandı */}
        <div className="rounded-xl border border-amber-400/35 bg-gradient-to-r from-[#171C2B] to-[#111521] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Canlı Net ve 100 Puanlık Model Katkısı</span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-baseline gap-4">
                <div>
                  <span className="font-mono text-2xl font-extrabold text-white">
                    {breakdown.totalNet}
                  </span>
                  <span className="text-xs text-slate-400">
                    {" "}
                    / {breakdown.maxQuestions} net
                  </span>
                </div>
                <div className="border-l border-[#262E45] pl-4">
                  <span className="font-mono text-2xl font-extrabold text-amber-400">
                    {breakdown.weightedScore}
                  </span>
                  <span className="text-xs text-slate-400"> / 25 puan</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 font-mono text-xs">
              <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-emerald-300">
                {breakdown.totalCorrect} D
              </span>
              <span className="rounded-lg bg-rose-500/15 px-2.5 py-1 text-rose-300">
                {breakdown.totalWrong} Y
              </span>
              <span className="rounded-lg bg-slate-700/40 px-2.5 py-1 text-slate-300">
                {breakdown.totalBlank} B
              </span>
            </div>
          </div>
        </div>

        {/* Opsiyonel Analiz Notu */}
        <div>
          <label
            htmlFor="mock-exam-notes"
            className="mb-1.5 block text-xs font-semibold text-slate-300"
          >
            Deneme Analiz Notu (İsteğe Bağlı)
          </label>
          <textarea
            id="mock-exam-notes"
            rows={2}
            maxLength={1000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Örn. Matematikte zaman yönetimi gelişti, paragraf sorularında 3 dikkat hatası çıktı..."
            className="w-full rounded-xl border border-[#262E45] bg-[#090B10] p-3 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={isPending || (mode === "coach" && studentOptions.length === 0)}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 text-sm font-bold text-slate-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
        >
          {editingExam ? (
            <CheckCircle2 className="h-4 w-4" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          <span>
            {isPending
              ? "Deneme Kaydediliyor..."
              : editingExam
                ? "Deneme Sonucunu Güncelle"
                : "Deneme Netini Kaydet"}
          </span>
        </button>
      </form>
    </section>
  );
}
