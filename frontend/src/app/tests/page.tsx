"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, ClipboardCheck, Clock, KeyRound, Lock, Plus, ShieldAlert, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { EmptyState, ErrorState, LoadingState, SuccessBanner } from "@/components/ui/StateFeedback";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

interface QuestionDraft {
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_option: "A" | "B" | "C" | "D";
}

interface TestSummary {
  id: string;
  title: string;
  description?: string | null;
  creator_name: string;
  duration_minutes: number;
  max_warnings: number;
  question_count: number;
  already_submitted: boolean;
  my_score?: number | null;
}

interface ManagedTest {
  id: string;
  title: string;
  description?: string | null;
  pass_key: string;
  duration_minutes: number;
  max_warnings: number;
  question_count: number;
  submission_count: number;
}

interface ActiveExam {
  id: string;
  title: string;
  description?: string | null;
  duration_minutes: number;
  max_warnings: number;
  questions: {
    id: string;
    question_text: string;
    option_a: string;
    option_b: string;
    option_c: string;
    option_d: string;
    order_index: number;
  }[];
}

interface SubmissionItem {
  id: string;
  student_name: string;
  student_email: string;
  score: number;
  total_questions: number;
  violations_count: number;
  submitted_at: string;
}

const emptyQuestion = (): QuestionDraft => ({
  question_text: "",
  option_a: "",
  option_b: "",
  option_c: "",
  option_d: "",
  correct_option: "A",
});

export default function TestsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isStaff = user?.role === "TEACHER" || user?.role === "ADMIN";

  // Staff: Create test form
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [duration, setDuration] = useState(20);
  const [maxWarnings, setMaxWarnings] = useState(3);
  const [questions, setQuestions] = useState<QuestionDraft[]>([emptyQuestion()]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [viewSubsTestId, setViewSubsTestId] = useState<string | null>(null);

  // Student: Pass key modal + Fullscreen Lockdown Exam state
  const [selectedTest, setSelectedTest] = useState<TestSummary | null>(null);
  const [passKeyInput, setPassKeyInput] = useState("");
  const [activeExam, setActiveExam] = useState<ActiveExam | null>(null);
  const [activePassKey, setActivePassKey] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [violations, setViolations] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(true);
  const [warningMsg, setWarningMsg] = useState<string | null>(null);
  const [currentQIdx, setCurrentQIdx] = useState(0);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [submittedResult, setSubmittedResult] = useState<SubmissionItem | null>(null);
  const examSubmittedRef = useRef(false);

  const studentTestsQ = useQuery({
    queryKey: ["student-tests"],
    queryFn: () => apiFetch<TestSummary[]>("/tests"),
    enabled: Boolean(user) && !activeExam,
    staleTime: 60_000,
  });

  const manageTestsQ = useQuery({
    queryKey: ["manage-tests"],
    queryFn: () => apiFetch<ManagedTest[]>("/tests/manage"),
    enabled: isStaff && !activeExam,
    staleTime: 60_000,
  });

  const subsQ = useQuery({
    queryKey: ["test-submissions", viewSubsTestId],
    queryFn: () => apiFetch<SubmissionItem[]>(`/tests/${viewSubsTestId}/submissions`),
    enabled: Boolean(viewSubsTestId) && isStaff,
  });

  const createTestMutation = useMutation({
    mutationFn: () =>
      apiFetch<ManagedTest>("/tests", {
        method: "POST",
        body: JSON.stringify({ title, description, duration_minutes: duration, max_warnings: maxWarnings, questions }),
      }),
    onSuccess: (created) => {
      setFeedback(`Test "${created.title}" created! 4-Digit Pass Key: ${created.pass_key} (Max ${created.max_warnings} warnings)`);
      setShowCreate(false);
      setTitle("");
      setDescription("");
      setMaxWarnings(3);
      setQuestions([emptyQuestion()]);
      queryClient.invalidateQueries({ queryKey: ["manage-tests"] });
      queryClient.invalidateQueries({ queryKey: ["student-tests"] });
    },
  });

  const deleteTestMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/tests/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      setFeedback("Test deleted.");
      queryClient.invalidateQueries({ queryKey: ["manage-tests"] });
      queryClient.invalidateQueries({ queryKey: ["student-tests"] });
    },
  });

  const startTestMutation = useMutation({
    mutationFn: async () => {
      if (!selectedTest) throw new Error("No test selected");
      const exam = await apiFetch<ActiveExam>(`/tests/${selectedTest.id}/start`, {
        method: "POST",
        body: JSON.stringify({ pass_key: passKeyInput.trim() }),
      });
      return exam;
    },
    onSuccess: async (exam) => {
      examSubmittedRef.current = false;
      setActiveExam(exam);
      setActivePassKey(passKeyInput.trim());
      setAnswers({});
      setViolations(0);
      setCurrentQIdx(0);
      setShowSubmitConfirm(false);
      setWarningMsg(null);
      setSecondsLeft(exam.duration_minutes * 60);
      setSelectedTest(null);
      setPassKeyInput("");
      try {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } catch {
        setIsFullscreen(false);
        setWarningMsg("Please enter Fullscreen mode to begin the exam.");
      }
    },
  });

  const submitExamMutation = useMutation({
    mutationFn: async (vars: { examId: string; passKey: string; ans: Record<string, string>; viol: number }) =>
      apiFetch<SubmissionItem>(`/tests/${vars.examId}/submit`, {
        method: "POST",
        body: JSON.stringify({ pass_key: vars.passKey, answers: vars.ans, violations_count: vars.viol }),
      }),
    onSuccess: async (res) => {
      examSubmittedRef.current = true;
      setSubmittedResult(res);
      setActiveExam(null);
      setWarningMsg(null);
      if (document.fullscreenElement) {
        try {
          await document.exitFullscreen();
        } catch {
          // ignore
        }
      }
      queryClient.invalidateQueries({ queryKey: ["student-tests"] });
    },
  });

  const handleFinishExam = useCallback(() => {
    if (!activeExam || examSubmittedRef.current) return;
    examSubmittedRef.current = true;
    submitExamMutation.mutate({
      examId: activeExam.id,
      passKey: activePassKey,
      ans: answers,
      viol: violations,
    });
  }, [activeExam, activePassKey, answers, violations, submitExamMutation]);

  // Countdown timer
  useEffect(() => {
    if (!activeExam) return;
    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          handleFinishExam();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [activeExam, handleFinishExam]);

  // Auto-submit if student reaches the configured warning limit
  useEffect(() => {
    if (!activeExam) return;
    if (violations >= activeExam.max_warnings && !examSubmittedRef.current) {
      handleFinishExam();
    }
  }, [activeExam, violations, handleFinishExam]);

  // High-Security Lockdown Listeners: Fullscreen exit, Esc, Tab Switch, Copy/Paste/DevTools
  useEffect(() => {
    if (!activeExam) return;

    const onFullscreenChange = () => {
      const inFs = Boolean(document.fullscreenElement);
      setIsFullscreen(inFs);
      if (!inFs && !examSubmittedRef.current) {
        setViolations((v) => v + 1);
        setWarningMsg("WARNING: You exited fullscreen! Return to fullscreen immediately to continue your test.");
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden && !examSubmittedRef.current) {
        setViolations((v) => v + 1);
        setWarningMsg("WARNING: Tab switching or window minimizing is prohibited and has been recorded!");
      }
    };

    const onWindowBlur = () => {
      if (!examSubmittedRef.current) {
        setViolations((v) => v + 1);
        setWarningMsg("WARNING: Focus left the exam window. Stay inside the test screen!");
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === "F12" ||
        e.key === "Escape" ||
        (e.ctrlKey && ["c", "v", "x", "u", "s", "p", "a"].includes(e.key.toLowerCase())) ||
        (e.ctrlKey && e.shiftKey && ["i", "j", "c"].includes(e.key.toLowerCase()))
      ) {
        e.preventDefault();
        e.stopPropagation();
        if (e.key === "Escape") {
          setWarningMsg("WARNING: Escape is disabled during the secure exam!");
        }
      }
    };

    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };

    document.addEventListener("fullscreenchange", onFullscreenChange);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("blur", onWindowBlur);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("beforeunload", onBeforeUnload);

    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("blur", onWindowBlur);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [activeExam]);

  const reenterFullscreen = async () => {
    try {
      await document.documentElement.requestFullscreen();
      setIsFullscreen(true);
    } catch {
      setWarningMsg("Browser blocked automatic fullscreen. Please allow fullscreen to continue.");
    }
  };

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60).toString().padStart(2, "0");
    const s = (secs % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  // Fullscreen Lockdown Exam Screen
  if (activeExam) {
    const totalQs = activeExam.questions.length;
    const currentQ = activeExam.questions[currentQIdx] || activeExam.questions[0];
    const answeredCount = activeExam.questions.filter((q) => Boolean(answers[q.id])).length;
    const unansweredCount = totalQs - answeredCount;
    const watermarkText = user?.email || "skillswap@mbu.asia";

    return (
      <div
        className="fixed inset-0 z-[100] bg-slate-50 text-slate-900 overflow-y-auto select-none flex flex-col"
        onContextMenu={(e) => e.preventDefault()}
        onCopy={(e) => e.preventDefault()}
        onPaste={(e) => e.preventDefault()}
        onCut={(e) => e.preventDefault()}
      >
        {/* Subtle Diagonal Email Watermark Pattern */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none fixed inset-0 z-10 overflow-hidden opacity-[0.06]"
        >
          <div className="grid grid-cols-3 gap-16 -rotate-12 scale-125 py-10">
            {Array.from({ length: 24 }).map((_, i) => (
              <div key={i} className="text-sm font-semibold tracking-wide text-[#0f294a] whitespace-nowrap text-center">
                {watermarkText}
              </div>
            ))}
          </div>
        </div>

        {/* Top Lockdown Bar */}
        <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 bg-[#0f294a] text-white px-4 sm:px-8 py-3 shadow-md">
          <div className="flex items-center gap-2.5">
            <Lock className="h-5 w-5 text-amber-400" />
            <div>
              <p className="font-bold text-sm sm:text-base">{activeExam.title}</p>
              <p className="text-[11px] text-blue-200">{watermarkText} · Secure Lockdown Active</p>
            </div>
          </div>
          <div className="flex items-center gap-3 sm:gap-4">
            <span className="rounded-full bg-red-500/20 border border-red-400/50 px-3 py-1 text-xs font-semibold text-red-200">
              Warnings: {violations} / {activeExam.max_warnings}
            </span>
            <span className="flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1 text-sm font-mono font-bold">
              <Clock className="h-4 w-4 text-amber-300" />
              {formatTimer(secondsLeft)}
            </span>
            <Button
              size="sm"
              variant="amber"
              onClick={() => setShowSubmitConfirm(true)}
              disabled={submitExamMutation.isPending}
            >
              {submitExamMutation.isPending ? "Submitting..." : "Submit Test"}
            </Button>
          </div>
        </div>

        {/* Fullscreen Exit Blocker Overlay */}
        {!isFullscreen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/95 p-6 text-center text-white">
            <div className="max-w-md space-y-4 rounded-2xl border border-red-500/50 bg-slate-900 p-8 shadow-2xl">
              <ShieldAlert className="h-14 w-14 text-red-500 mx-auto" />
              <h2 className="text-2xl font-bold text-red-400">Fullscreen Required!</h2>
              <p className="text-sm text-slate-300">
                {warningMsg || "You exited fullscreen mode. Exiting or switching tabs is recorded as a security violation."}
              </p>
              <p className="text-xs font-semibold text-amber-300">
                Total Security Warnings: {violations} / {activeExam.max_warnings} (Auto-submits at limit)
              </p>
              <Button size="lg" variant="amber" className="w-full" onClick={reenterFullscreen}>
                Return to Fullscreen Immediately
              </Button>
            </div>
          </div>
        )}

        {/* Submit Confirmation Modal */}
        {showSubmitConfirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
            <Card className="w-full max-w-md space-y-4 shadow-xl">
              <CardTitle className="text-lg">Confirm Test Submission</CardTitle>
              <p className="text-sm text-slate-600">
                Are you sure you want to finish and submit <strong>{activeExam.title}</strong>? You cannot change your answers after submitting.
              </p>
              <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 border border-slate-200 p-3 text-center text-xs">
                <div>
                  <p className="text-slate-500">Answered</p>
                  <p className="text-base font-bold text-emerald-700">{answeredCount}/{totalQs}</p>
                </div>
                <div>
                  <p className="text-slate-500">Unanswered</p>
                  <p className={`text-base font-bold ${unansweredCount > 0 ? "text-amber-600" : "text-slate-700"}`}>
                    {unansweredCount}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Warnings</p>
                  <p className="text-base font-bold text-red-600">{violations} / {activeExam.max_warnings}</p>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <Button variant="outline" onClick={() => setShowSubmitConfirm(false)}>
                  Review Questions
                </Button>
                <Button
                  variant="primary"
                  onClick={() => {
                    setShowSubmitConfirm(false);
                    handleFinishExam();
                  }}
                  disabled={submitExamMutation.isPending}
                >
                  Confirm &amp; Submit
                </Button>
              </div>
            </Card>
          </div>
        )}

        {/* Warning Banner inside Fullscreen */}
        {isFullscreen && warningMsg && (
          <div className="relative z-20 mx-auto w-full max-w-6xl mt-4 px-4 sm:px-8">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
              <span className="flex items-center gap-2 font-medium">
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                {warningMsg}
              </span>
              <button onClick={() => setWarningMsg(null)} className="text-xs underline cursor-pointer">
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Split-Screen Exam Body: Question on Left, Options on Right */}
        <div className="relative z-20 flex-1 mx-auto w-full max-w-6xl p-4 sm:p-8 flex flex-col justify-between gap-6">
          {/* Question Number Pills */}
          <div className="flex flex-wrap items-center gap-2">
            {activeExam.questions.map((q, idx) => {
              const isCurrent = idx === currentQIdx;
              const isAnswered = Boolean(answers[q.id]);
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrentQIdx(idx)}
                  className={`h-8 min-w-8 px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer border ${
                    isCurrent
                      ? "bg-[#0f294a] text-white border-[#0f294a]"
                      : isAnswered
                      ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                      : "bg-white text-slate-600 border-slate-300 hover:bg-slate-100"
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          {currentQ && (
            <div className="grid gap-6 lg:grid-cols-12 items-start flex-1">
              {/* Left Side: Question */}
              <Card className="lg:col-span-6 h-full flex flex-col justify-between p-6">
                <div className="space-y-3">
                  <span className="inline-block rounded-full bg-blue-50 border border-blue-200 px-3 py-1 text-xs font-semibold text-[#0f294a]">
                    Question {currentQIdx + 1} of {totalQs}
                  </span>
                  <h2 className="text-lg sm:text-xl font-semibold text-slate-900 leading-relaxed">
                    {currentQ.question_text}
                  </h2>
                </div>
                <p className="mt-6 text-xs text-slate-400">
                  Select one option on the right. Your progress is saved automatically.
                </p>
              </Card>

              {/* Right Side: Options */}
              <Card className="lg:col-span-6 p-6 space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Choose Your Answer
                </p>
                <div className="space-y-3">
                  {(["A", "B", "C", "D"] as const).map((opt) => {
                    const text = currentQ[`option_${opt.toLowerCase()}` as "option_a" | "option_b" | "option_c" | "option_d"];
                    const selected = answers[currentQ.id] === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setAnswers((prev) => ({ ...prev, [currentQ.id]: opt }))}
                        className={`flex w-full items-center gap-3.5 rounded-xl border p-4 text-left text-sm transition-all cursor-pointer ${
                          selected
                            ? "border-[#0f294a] bg-blue-50 font-semibold text-[#0f294a] ring-2 ring-[#0f294a]/15"
                            : "border-slate-200 bg-white hover:bg-slate-50"
                        }`}
                      >
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${
                            selected ? "bg-[#0f294a] text-white border-[#0f294a]" : "border-slate-300 text-slate-600"
                          }`}
                        >
                          {opt}
                        </span>
                        <span className="leading-snug">{text}</span>
                      </button>
                    );
                  })}
                </div>
              </Card>
            </div>
          )}

          {/* Bottom Prev / Next / Submit Controls */}
          <div className="flex items-center justify-between pt-2 border-t border-slate-200">
            <Button
              variant="outline"
              disabled={currentQIdx === 0}
              onClick={() => setCurrentQIdx((i) => Math.max(0, i - 1))}
            >
              Previous
            </Button>
            <div className="flex gap-2">
              {currentQIdx < totalQs - 1 ? (
                <Button onClick={() => setCurrentQIdx((i) => Math.min(totalQs - 1, i + 1))}>
                  Next Question
                </Button>
              ) : (
                <Button variant="amber" onClick={() => setShowSubmitConfirm(true)}>
                  Review &amp; Submit Test
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <AppShell>
      <RoleGuard>
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-2xl bg-gradient-to-r from-cyan-700 via-blue-700 to-[#0f294a] p-6 text-white shadow-sm">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-cyan-100 mb-2">
                <Lock className="h-3.5 w-3.5" /> Proctored Fullscreen Assessments
              </span>
              <h1 className="text-2xl sm:text-3xl font-bold">Secure Tests &amp; Quizzes</h1>
              <p className="mt-1 text-sm text-cyan-100">
                Enter your instructor&apos;s 4-digit pass key to start a locked fullscreen test.
              </p>
            </div>
            {isStaff && (
              <Button variant="white" onClick={() => setShowCreate(!showCreate)} className="text-cyan-800 shrink-0">
                <Plus className="h-4 w-4" />
                Create Secure Test
              </Button>
            )}
          </div>

          {feedback && <SuccessBanner message={feedback} />}

          {submittedResult && (
            <Card className="border-l-4 border-l-emerald-600 bg-emerald-50/50">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-6 w-6 text-emerald-600" />
                <div>
                  <CardTitle>Test Submitted Successfully!</CardTitle>
                  <p className="text-sm text-slate-700 mt-0.5">
                    Your Score: <strong>{submittedResult.score} / {submittedResult.total_questions}</strong> · Security Warnings:{" "}
                    <strong>{submittedResult.violations_count}</strong>
                  </p>
                </div>
              </div>
            </Card>
          )}

          {/* Teacher / Admin Create Test Form */}
          {isStaff && showCreate && (
            <Card className="space-y-4 border-t-4 border-t-cyan-600">
              <CardTitle>Create a New Secure Test (Auto-Generates 4-Digit Pass Key)</CardTitle>
              {createTestMutation.error && <ErrorState message={(createTestMutation.error as Error).message} />}
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="sm:col-span-2">
                  <Input label="Test Title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g., Data Structures Mid-Term" />
                </div>
                <Input label="Duration (Minutes)" type="number" min={1} max={240} value={duration} onChange={(e) => setDuration(Number(e.target.value))} />
                <Input label="Warning Limit (Auto-Submit)" type="number" min={1} max={20} value={maxWarnings} onChange={(e) => setMaxWarnings(Number(e.target.value))} />
              </div>
              <Input label="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Topics covered or instructions" />

              <div className="space-y-4 pt-2">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-slate-800">Questions ({questions.length})</p>
                  <Button size="sm" variant="outline" onClick={() => setQuestions((q) => [...q, emptyQuestion()])}>
                    <Plus className="h-3.5 w-3.5" /> Add Question
                  </Button>
                </div>
                {questions.map((q, idx) => (
                  <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-600">Question {idx + 1}</span>
                      {questions.length > 1 && (
                        <button
                          onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-xs text-red-600 hover:underline flex items-center gap-1"
                        >
                          <Trash2 className="h-3 w-3" /> Remove
                        </button>
                      )}
                    </div>
                    <Input
                      placeholder="Question text..."
                      value={q.question_text}
                      onChange={(e) => {
                        const next = [...questions];
                        next[idx].question_text = e.target.value;
                        setQuestions(next);
                      }}
                    />
                    <div className="grid gap-2 sm:grid-cols-2">
                      {(["a", "b", "c", "d"] as const).map((letter) => (
                        <Input
                          key={letter}
                          placeholder={`Option ${letter.toUpperCase()}`}
                          value={q[`option_${letter}`]}
                          onChange={(e) => {
                            const next = [...questions];
                            next[idx][`option_${letter}`] = e.target.value;
                            setQuestions(next);
                          }}
                        />
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="text-xs font-medium text-slate-700">Correct Answer:</label>
                      <select
                        value={q.correct_option}
                        onChange={(e) => {
                          const next = [...questions];
                          next[idx].correct_option = e.target.value as "A" | "B" | "C" | "D";
                          setQuestions(next);
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                      >
                        <option value="A">Option A</option>
                        <option value="B">Option B</option>
                        <option value="C">Option C</option>
                        <option value="D">Option D</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setShowCreate(false)}>Cancel</Button>
                <Button
                  onClick={() => createTestMutation.mutate()}
                  disabled={!title || questions.some((q) => !q.question_text || !q.option_a || !q.option_b) || createTestMutation.isPending}
                >
                  {createTestMutation.isPending ? "Creating..." : "Create Test & Generate Pass Key"}
                </Button>
              </div>
            </Card>
          )}

          {/* Teacher / Admin Managed Tests List */}
          {isStaff && (
            <Card className="space-y-3">
              <CardTitle>Managed Tests &amp; 4-Digit Pass Keys</CardTitle>
              {manageTestsQ.isLoading ? (
                <LoadingState />
              ) : (manageTestsQ.data?.length || 0) === 0 ? (
                <EmptyState title="No tests created yet" />
              ) : (
                <div className="space-y-3">
                  {manageTestsQ.data?.map((t) => (
                    <div key={t.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 p-4">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-[#0f294a]">{t.title}</span>
                          <Badge variant="blue">
                            <KeyRound className="h-3 w-3 mr-1" /> Pass Key: {t.pass_key}
                          </Badge>
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          {t.question_count} questions · {t.duration_minutes} mins · Max {t.max_warnings} warnings · {t.submission_count} submissions
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" onClick={() => setViewSubsTestId(viewSubsTestId === t.id ? null : t.id)}>
                          View Results
                        </Button>
                        <Button size="sm" variant="danger" onClick={() => deleteTestMutation.mutate(t.id)}>
                          Delete
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {viewSubsTestId && (
                <div className="mt-4 border-t border-slate-200 pt-4 space-y-2">
                  <p className="text-sm font-semibold text-[#0f294a]">Student Submissions</p>
                  {subsQ.isLoading ? (
                    <LoadingState />
                  ) : (subsQ.data?.length || 0) === 0 ? (
                    <p className="text-xs text-slate-500">No students have submitted this test yet.</p>
                  ) : (
                    subsQ.data?.map((s) => (
                      <div key={s.id} className="flex items-center justify-between rounded-lg bg-slate-50 p-3 text-xs">
                        <div>
                          <span className="font-semibold text-slate-800">{s.student_name}</span> ({s.student_email})
                        </div>
                        <div className="flex items-center gap-3">
                          <Badge variant="green">Score: {s.score}/{s.total_questions}</Badge>
                          <Badge variant={s.violations_count > 0 ? "red" : "default"}>
                            Warnings: {s.violations_count}
                          </Badge>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </Card>
          )}

          {/* Student Available Tests */}
          <div className="space-y-3">
            <h2 className="text-lg font-semibold text-[#0f294a]">Available Tests</h2>
            {studentTestsQ.isLoading ? (
              <LoadingState />
            ) : (studentTestsQ.data?.length || 0) === 0 ? (
              <EmptyState title="No active tests available" description="Check back when your teacher or admin schedules a test." />
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {studentTestsQ.data?.map((t) => (
                  <Card key={t.id} className="flex flex-col justify-between border-t-4 border-t-cyan-600">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <CardTitle className="flex items-center gap-2">
                          <ClipboardCheck className="h-4 w-4 text-cyan-600 shrink-0" />
                          {t.title}
                        </CardTitle>
                        {t.already_submitted && <Badge variant="green">Submitted</Badge>}
                      </div>
                      <p className="text-xs text-slate-500 mt-1">By {t.creator_name}</p>
                      {t.description && <p className="mt-2 text-sm text-slate-600">{t.description}</p>}
                      <p className="mt-3 text-xs font-medium text-slate-600">
                        {t.question_count} Questions · {t.duration_minutes} Minutes · Max {t.max_warnings} Warnings
                      </p>
                      {t.already_submitted && t.my_score !== null && (
                        <p className="mt-2 text-sm font-bold text-emerald-700">
                          Your Score: {t.my_score} / {t.question_count}
                        </p>
                      )}
                    </div>
                    {!t.already_submitted && (
                      <Button className="mt-4 w-full" size="sm" onClick={() => setSelectedTest(t)}>
                        <KeyRound className="h-3.5 w-3.5" />
                        Enter Pass Key &amp; Start
                      </Button>
                    )}
                  </Card>
                ))}
              </div>
            )}
          </div>

          {/* 4-Digit Pass Key Modal */}
          {selectedTest && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
              <Card className="w-full max-w-sm space-y-4">
                <CardTitle>Enter 4-Digit Pass Key</CardTitle>
                <p className="text-xs text-slate-600">
                  Test: <strong>{selectedTest.title}</strong> ({selectedTest.duration_minutes} mins). Starting will lock your screen in Fullscreen Mode.
                </p>
                {startTestMutation.error && <ErrorState message={(startTestMutation.error as Error).message} />}
                <Input
                  label="4-Digit Pass Key"
                  placeholder="e.g., 4829"
                  maxLength={4}
                  value={passKeyInput}
                  onChange={(e) => setPassKeyInput(e.target.value)}
                />
                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={() => { setSelectedTest(null); setPassKeyInput(""); }}>
                    Cancel
                  </Button>
                  <Button
                    disabled={passKeyInput.trim().length !== 4 || startTestMutation.isPending}
                    onClick={() => startTestMutation.mutate()}
                  >
                    {startTestMutation.isPending ? "Verifying..." : "Start Locked Exam"}
                  </Button>
                </div>
              </Card>
            </div>
          )}
        </div>
      </RoleGuard>
    </AppShell>
  );
}
