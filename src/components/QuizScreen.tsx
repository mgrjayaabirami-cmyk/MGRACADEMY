import { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { submitQuizAttemptsBatch } from '../lib/firestore-service';
import type { Lesson, QuizOptionKey, QuizQuestion } from '../lib/types';

interface QuizScreenProps {
  lesson: Lesson;
  questions: QuizQuestion[];
  studentId: string;
  onBack: () => void;
  onSubmitted: () => void;
}

const OPTION_KEYS: QuizOptionKey[] = ['A', 'B', 'C', 'D'];

function getOptionText(q: QuizQuestion, key: QuizOptionKey): string {
  if (key === 'A') return q.optionA;
  if (key === 'B') return q.optionB;
  if (key === 'C') return q.optionC;
  return q.optionD;
}

export function QuizScreen({
  lesson,
  questions,
  studentId,
  onBack,
  onSubmitted,
}: QuizScreenProps) {
  const [viewMode, setViewMode] = useState<'single' | 'list'>('single');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, QuizOptionKey>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Array<{
    quizId: string;
    selectedAnswer: QuizOptionKey;
    isCorrect: boolean;
  }> | null>(null);

  const answeredCount = questions.filter((q) => Boolean(answers[q.id])).length;
  const allAnswered = answeredCount === questions.length && questions.length > 0;

  async function handleSubmit() {
    if (!allAnswered) return;
    setSubmitting(true);
    setError(null);
    try {
      const payload = questions.map((quiz) => ({
        quiz,
        selectedAnswer: answers[quiz.id],
      }));
      const saved = await submitQuizAttemptsBatch(studentId, payload);
      setResult(saved);
      onSubmitted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit quiz answers.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleReset() {
    setAnswers({});
    setResult(null);
    setCurrentIndex(0);
    setError(null);
  }

  if (result) {
    const score = result.filter((r) => r.isCorrect).length;
    const percent = questions.length > 0 ? Math.round((score / questions.length) * 100) : 0;

    return (
      <div className="max-w-3xl mx-auto pb-12">
        <div className="sticky top-0 z-20 bg-[#F8FAFC]/95 backdrop-blur-md border-b border-slate-200 px-2 py-2 flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to lesson"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-700 hover:bg-slate-200/70 transition"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-base font-semibold text-slate-900 truncate">Quiz Results</h1>
        </div>

        <div className="px-4 pt-6 space-y-5">
          {/* Score Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center">
            <div className="text-xs font-semibold text-[#1D4ED8] mb-2">{lesson.title}</div>
            <div className="text-5xl font-bold text-slate-900 tabular-nums tracking-tight mb-1">
              {score} / {questions.length}
            </div>
            <div className="text-sm font-medium text-slate-600 tabular-nums mb-5">
              {percent}% accuracy · Attempt saved
            </div>
            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden max-w-xs mx-auto mb-6">
              <div
                className="h-full bg-[#1D4ED8] rounded-full transition-all"
                style={{ width: `${percent}%` }}
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <button
                type="button"
                onClick={handleReset}
                className="min-h-[48px] px-5 rounded-xl bg-white border border-slate-300 text-slate-800 text-sm font-semibold hover:bg-slate-50 active:scale-[0.98] transition inline-flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                Try Again
              </button>
              <button
                type="button"
                onClick={onBack}
                className="min-h-[48px] px-6 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] active:scale-[0.98] transition"
              >
                Back to Lesson
              </button>
            </div>
          </div>

          {/* Review List */}
          <div className="space-y-3">
            {questions.map((q, idx) => {
              const r = result.find((item) => item.quizId === q.id);
              const isCorrect = Boolean(r?.isCorrect);
              return (
                <div key={q.id} className="bg-white border border-slate-200 rounded-2xl p-5">
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <span className="text-xs font-semibold text-slate-500 tabular-nums">
                      Question {idx + 1}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-semibold ${
                        isCorrect ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {isCorrect ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Correct
                        </>
                      ) : (
                        <>
                          <XCircle className="w-3.5 h-3.5" />
                          Incorrect
                        </>
                      )}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900 mb-3">{q.questionText}</p>
                  <div className="space-y-1.5 text-sm">
                    <div className="text-slate-700">
                      Your answer:{' '}
                      <span className="font-semibold">
                        {r?.selectedAnswer}. {r ? getOptionText(q, r.selectedAnswer) : ''}
                      </span>
                    </div>
                    {!isCorrect && (
                      <div className="text-emerald-700">
                        Correct answer:{' '}
                        <span className="font-semibold">
                          {q.correctAnswer}. {getOptionText(q, q.correctAnswer)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  const activeQuestion = questions[currentIndex];
  const progressPct = questions.length > 0 ? Math.round((answeredCount / questions.length) * 100) : 0;

  return (
    <div className="max-w-3xl mx-auto pb-28">
      <div className="sticky top-0 z-20 bg-[#F8FAFC]/95 backdrop-blur-md border-b border-slate-200 px-2 py-2 flex items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Exit quiz"
          className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-700 hover:bg-slate-200/70 transition"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="text-xs text-slate-500 truncate">{lesson.title}</div>
          <h1 className="text-sm font-semibold text-slate-900 tabular-nums">
            {answeredCount} of {questions.length} answered
          </h1>
        </div>
        <div className="flex items-center p-1 bg-slate-200/70 rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('single')}
            className={`min-h-[32px] px-2.5 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
              viewMode === 'single' ? 'bg-white text-[#1D4ED8] shadow-sm' : 'text-slate-600'
            }`}
          >
            One by one
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`min-h-[32px] px-2.5 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
              viewMode === 'list' ? 'bg-white text-[#1D4ED8] shadow-sm' : 'text-slate-600'
            }`}
          >
            All
          </button>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="h-1 bg-slate-200 w-full">
        <div
          className="h-full bg-[#1D4ED8] transition-all duration-200"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="px-4 pt-5 space-y-5">
        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        )}

        {viewMode === 'single' && activeQuestion ? (
          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-6">
              <div className="text-xs font-semibold text-[#1D4ED8] mb-2 tabular-nums">
                Question {currentIndex + 1} of {questions.length}
              </div>
              <h2 className="text-lg font-semibold text-slate-900 leading-snug mb-5">
                {activeQuestion.questionText}
              </h2>
              <div className="space-y-2.5">
                {OPTION_KEYS.map((key) => {
                  const selected = answers[activeQuestion.id] === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        setAnswers((prev) => ({ ...prev, [activeQuestion.id]: key }))
                      }
                      className={`w-full min-h-[54px] px-4 py-3 rounded-xl border text-left flex items-center gap-3.5 transition active:scale-[0.99] ${
                        selected
                          ? 'bg-[#EFF6FF] border-[#2563EB] text-[#1E3A8A]'
                          : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${
                          selected
                            ? 'bg-[#1D4ED8] text-white'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {key}
                      </span>
                      <span className="text-sm font-medium leading-snug">
                        {getOptionText(activeQuestion, key)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                className="min-h-[48px] px-4 rounded-xl bg-white border border-slate-300 text-slate-800 text-sm font-semibold hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1"
              >
                <ChevronLeft className="w-4 h-4" />
                Previous
              </button>
              {currentIndex < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
                  className="min-h-[48px] px-5 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] inline-flex items-center gap-1"
                >
                  Next
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!allAnswered || submitting}
                  onClick={() => void handleSubmit()}
                  className="min-h-[48px] px-6 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] disabled:opacity-50 inline-flex items-center gap-2"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  Submit Quiz
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {questions.map((q, idx) => (
              <div key={q.id} className="bg-white border border-slate-200 rounded-2xl p-5">
                <div className="text-xs font-semibold text-[#1D4ED8] mb-1.5 tabular-nums">
                  Question {idx + 1} of {questions.length}
                </div>
                <h2 className="text-base font-semibold text-slate-900 leading-snug mb-4">
                  {q.questionText}
                </h2>
                <div className="space-y-2">
                  {OPTION_KEYS.map((key) => {
                    const selected = answers[q.id] === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: key }))}
                        className={`w-full min-h-[50px] px-3.5 py-2.5 rounded-xl border text-left flex items-center gap-3 transition active:scale-[0.99] ${
                          selected
                            ? 'bg-[#EFF6FF] border-[#2563EB] text-[#1E3A8A]'
                            : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                        }`}
                      >
                        <span
                          className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${
                            selected ? 'bg-[#1D4ED8] text-white' : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {key}
                        </span>
                        <span className="text-sm font-medium leading-snug">
                          {getOptionText(q, key)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Sticky Submit Footer */}
      {viewMode === 'list' && (
        <div className="fixed bottom-0 left-0 right-0 z-30 p-4 bg-gradient-to-t from-[#F8FAFC] via-[#F8FAFC] to-transparent">
          <div className="max-w-3xl mx-auto">
            <button
              type="button"
              disabled={!allAnswered || submitting}
              onClick={() => void handleSubmit()}
              className="w-full min-h-[52px] rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] active:scale-[0.98] transition disabled:opacity-50 flex items-center justify-center gap-2 shadow-lg shadow-blue-900/10"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {allAnswered
                ? 'Submit Quiz'
                : `Answer ${questions.length - answeredCount} more to submit`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
