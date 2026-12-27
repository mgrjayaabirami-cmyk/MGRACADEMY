import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  HelpCircle,
  Loader2,
  PlayCircle,
  Video,
} from 'lucide-react';
import { loadPdfBlob } from '../lib/firestore-service';
import type { Course, Lesson, QuizAttempt, QuizQuestion } from '../lib/types';
import {
  extractPdfFileId,
  formatFileSize,
  formatRelativeSchedule,
  formatScheduledDateTime,
  getYouTubeEmbedUrl,
  isValidSafeExternalLink,
} from '../lib/validation';

interface LessonViewerProps {
  course: Course;
  lesson: Lesson;
  quizzes: QuizQuestion[];
  studentAttempts: QuizAttempt[];
  onBack: () => void;
  onStartQuiz: () => void;
}

export function LessonViewer({
  course,
  lesson,
  quizzes,
  studentAttempts,
  onBack,
  onStartQuiz,
}: LessonViewerProps) {
  const embedUrl = lesson.type === 'Recorded Video' ? getYouTubeEmbedUrl(lesson.externalUrl) : null;
  const safeExternalUrl = isValidSafeExternalLink(lesson.externalUrl) ? lesson.externalUrl : '';
  const safeFileUrl = isValidSafeExternalLink(lesson.fileUrl) ? lesson.fileUrl : '';
  const internalPdfId = lesson.type === 'PDF Note' ? extractPdfFileId(lesson.fileUrl) : null;
  const schedule = lesson.type === 'Live Class' ? formatRelativeSchedule(lesson.scheduledAt) : null;

  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [pdfSizeBytes, setPdfSizeBytes] = useState(0);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  useEffect(() => {
    if (!internalPdfId) {
      setPdfBlobUrl(null);
      setPdfSizeBytes(0);
      setPdfError(null);
      setPdfLoading(false);
      return;
    }

    let cancelled = false;
    let createdUrl: string | null = null;
    setPdfLoading(true);
    setPdfError(null);

    loadPdfBlob(internalPdfId)
      .then((res) => {
        if (cancelled) return;
        createdUrl = URL.createObjectURL(res.blob);
        setPdfBlobUrl(createdUrl);
        setPdfSizeBytes(res.sizeBytes);
      })
      .catch((err) => {
        if (!cancelled) {
          setPdfError(err instanceof Error ? err.message : 'Unable to load PDF file.');
        }
      })
      .finally(() => {
        if (!cancelled) setPdfLoading(false);
      });

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [internalPdfId]);

  // Latest attempt score per quiz question for this lesson
  const latestByQuiz = new Map<string, QuizAttempt>();
  for (const att of studentAttempts) {
    if (att.lessonId === lesson.id && !latestByQuiz.has(att.quizId)) {
      latestByQuiz.set(att.quizId, att);
    }
  }
  const attemptedCount = quizzes.filter((q) => latestByQuiz.has(q.id)).length;
  const correctCount = quizzes.filter((q) => latestByQuiz.get(q.id)?.isCorrect).length;

  return (
    <div className="max-w-3xl mx-auto pb-10">
      <div className="sticky top-0 z-20 bg-[#F8FAFC]/95 backdrop-blur-md border-b border-slate-200 px-2 py-2 flex items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to course"
          className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-700 hover:bg-slate-200/70 transition"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="min-w-0 flex-1 pr-2">
          <div className="text-xs text-slate-500 truncate">{course.title}</div>
          <h1 className="text-sm font-semibold text-slate-900 truncate">{lesson.title}</h1>
        </div>
      </div>

      <div className="px-4 pt-5 space-y-5">
        {/* Heading Block */}
        <div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-[#1D4ED8] mb-1.5">
            <span>{lesson.type}</span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span className="text-slate-600">{lesson.chapterName}</span>
          </div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight text-balance">
            {lesson.title}
          </h2>
        </div>

        {/* PDF Note Panel */}
        {lesson.type === 'PDF Note' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center shrink-0">
                <FileText className="w-6 h-6" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-semibold text-slate-900">Study Material PDF</h3>
                <p className="text-sm text-slate-600 mt-0.5 break-all">
                  {lesson.fileName || 'Lesson worksheet and summary notes'}
                  {pdfSizeBytes > 0 ? ` · ${formatFileSize(pdfSizeBytes)}` : ''}
                </p>
              </div>
            </div>

            {internalPdfId ? (
              pdfLoading ? (
                <div className="min-h-[120px] rounded-xl bg-slate-50 border border-slate-200 flex flex-col items-center justify-center gap-2 text-sm text-slate-600">
                  <Loader2 className="w-5 h-5 text-[#1D4ED8] animate-spin" />
                  Loading PDF document...
                </div>
              ) : pdfError ? (
                <div className="flex items-start gap-2.5 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{pdfError}</span>
                </div>
              ) : pdfBlobUrl ? (
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <a
                      href={pdfBlobUrl}
                      download={lesson.fileName || `${lesson.title}.pdf`}
                      className="flex-1 min-h-[52px] px-5 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] active:scale-[0.98] transition flex items-center justify-center gap-2"
                    >
                      <Download className="w-5 h-5" />
                      Download PDF
                    </a>
                    <a
                      href={pdfBlobUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[52px] px-5 rounded-xl bg-white border border-slate-300 text-slate-800 text-sm font-semibold hover:bg-slate-50 active:scale-[0.98] transition flex items-center justify-center gap-2 whitespace-nowrap"
                    >
                      <ExternalLink className="w-4 h-4" />
                      Open PDF
                    </a>
                  </div>
                  <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50 h-[440px]">
                    <iframe
                      src={pdfBlobUrl}
                      title={lesson.fileName || lesson.title}
                      className="w-full h-full"
                    />
                  </div>
                </div>
              ) : null
            ) : safeFileUrl ? (
              <div className="space-y-3">
                <a
                  href={safeFileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[52px] px-5 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] active:scale-[0.98] transition flex items-center justify-center gap-2"
                >
                  <Download className="w-5 h-5" />
                  View or Download PDF
                </a>
                {safeFileUrl.toLowerCase().endsWith('.pdf') && (
                  <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50 h-[420px]">
                    <iframe
                      src={safeFileUrl}
                      title={lesson.fileName || lesson.title}
                      className="w-full h-full"
                    />
                  </div>
                )}
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-600">
                No PDF link has been attached to this lesson yet.
              </div>
            )}
          </div>
        )}

        {/* Recorded Video Panel */}
        {lesson.type === 'Recorded Video' && (
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            {embedUrl ? (
              <div className="aspect-video w-full bg-slate-900">
                <iframe
                  src={embedUrl}
                  title={lesson.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full"
                />
              </div>
            ) : (
              <div className="p-8 bg-[#EFF6FF] flex flex-col items-center justify-center text-center">
                <PlayCircle className="w-12 h-12 text-[#1D4ED8] mb-3" />
                <p className="text-sm font-semibold text-slate-900">Recorded Lesson Video</p>
                <p className="text-xs text-slate-600 mt-1 max-w-sm">
                  Open the video link below to watch this recorded lecture in your browser or app.
                </p>
              </div>
            )}

            <div className="p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="text-sm text-slate-600">
                Having trouble playing inside the app? Open the lecture directly.
              </div>
              {safeExternalUrl ? (
                <a
                  href={safeExternalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[48px] px-5 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] active:scale-[0.98] transition inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                >
                  <ExternalLink className="w-4 h-4" />
                  Open Video
                </a>
              ) : (
                <span className="text-xs text-slate-500">No video URL attached yet.</span>
              )}
            </div>
          </div>
        )}

        {/* Live Class Panel */}
        {lesson.type === 'Live Class' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center shrink-0">
                <Video className="w-6 h-6" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-semibold text-slate-900">Online Live Session</h3>
                  {schedule && (
                    <span
                      className={`text-xs font-semibold ${
                        schedule.isLiveNow ? 'text-[#1D4ED8]' : 'text-slate-500'
                      }`}
                    >
                      · {schedule.label}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-sm text-slate-600 mt-1 tabular-nums">
                  <CalendarClock className="w-4 h-4 shrink-0 text-slate-400" />
                  <span>{formatScheduledDateTime(lesson.scheduledAt)}</span>
                </div>
              </div>
            </div>

            {safeExternalUrl ? (
              <a
                href={safeExternalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[54px] px-6 rounded-xl bg-[#1D4ED8] text-white text-base font-semibold hover:bg-[#1E40AF] active:scale-[0.98] transition flex items-center justify-center gap-2.5 shadow-sm"
              >
                <Video className="w-5 h-5" />
                Join Live Class
              </a>
            ) : (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-600">
                Your teacher will add the Google Meet or Zoom link before class begins.
              </div>
            )}
          </div>
        )}

        {/* Linked Quiz Card */}
        {quizzes.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center shrink-0">
                {attemptedCount === quizzes.length ? (
                  <CheckCircle2 className="w-5 h-5" />
                ) : (
                  <HelpCircle className="w-5 h-5" />
                )}
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-900">Practice Quiz</h3>
                <p className="text-sm text-slate-600 tabular-nums mt-0.5">
                  {quizzes.length} multiple-choice {quizzes.length === 1 ? 'question' : 'questions'}
                  {attemptedCount > 0 && (
                    <>
                      {' '}
                      · Latest score {correctCount}/{quizzes.length}
                    </>
                  )}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onStartQuiz}
              className="min-h-[48px] px-6 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] active:scale-[0.98] transition whitespace-nowrap shrink-0"
            >
              {attemptedCount > 0 ? 'Retake Quiz' : 'Take Quiz'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
