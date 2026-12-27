import { useMemo } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  FileText,
  PlayCircle,
  Plus,
  Trash2,
  Video,
} from 'lucide-react';
import type { Course, Lesson, QuizQuestion } from '../lib/types';
import { formatRelativeSchedule, formatScheduledDateTime } from '../lib/validation';
import { ResilientImage } from './ResilientImage';

interface CourseDetailViewProps {
  course: Course;
  lessons: Lesson[];
  quizzes: QuizQuestion[];
  loading: boolean;
  isTeacher: boolean;
  onBack: () => void;
  onSelectLesson: (lesson: Lesson) => void;
  onAddLesson?: () => void;
  onDeleteLesson?: (lesson: Lesson) => void;
}

function getLessonIcon(type: Lesson['type']) {
  if (type === 'PDF Note') return FileText;
  if (type === 'Recorded Video') return PlayCircle;
  return Video;
}

export function CourseDetailView({
  course,
  lessons,
  quizzes,
  loading,
  isTeacher,
  onBack,
  onSelectLesson,
  onAddLesson,
  onDeleteLesson,
}: CourseDetailViewProps) {
  const quizCountByLesson = useMemo(() => {
    const map: Record<string, number> = {};
    for (const q of quizzes) {
      map[q.lessonId] = (map[q.lessonId] ?? 0) + 1;
    }
    return map;
  }, [quizzes]);

  const chapters = useMemo(() => {
    const grouped = new Map<string, Lesson[]>();
    const sorted = [...lessons].sort(
      (a, b) => a.sortOrder - b.sortOrder || a.title.localeCompare(b.title),
    );
    for (const lesson of sorted) {
      const list = grouped.get(lesson.chapterName) ?? [];
      list.push(lesson);
      grouped.set(lesson.chapterName, list);
    }
    return Array.from(grouped.entries());
  }, [lessons]);

  return (
    <div className="max-w-4xl mx-auto pb-8">
      <div className="sticky top-0 z-20 bg-[#F8FAFC]/95 backdrop-blur-md border-b border-slate-200 px-2 py-2 flex items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to courses"
          className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-700 hover:bg-slate-200/70 transition"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="text-base font-semibold text-slate-900 truncate flex-1">{course.title}</h1>
        {isTeacher && onAddLesson && (
          <button
            type="button"
            onClick={onAddLesson}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] active:scale-[0.98] transition inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add Lesson
          </button>
        )}
      </div>

      <div className="px-4 pt-5 space-y-6">
        {/* Course Summary Header */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden md:grid md:grid-cols-[280px_1fr] md:items-stretch">
          <div className="aspect-[16/9] md:aspect-auto md:h-full bg-slate-100">
            <ResilientImage
              src={course.thumbnailUrl}
              alt={course.title}
              className="w-full h-full object-cover"
              fallbackLabel={course.subject}
            />
          </div>
          <div className="p-5 flex flex-col justify-center">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-[#1D4ED8] mb-2">
              <span>{course.subject}</span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="text-slate-600">{course.createdByName}</span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="text-slate-600 tabular-nums">
                {lessons.length} {lessons.length === 1 ? 'lesson' : 'lessons'}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mb-2">
              {course.title}
            </h2>
            {course.description && (
              <p className="text-sm text-slate-600 leading-relaxed">{course.description}</p>
            )}
          </div>
        </div>

        {/* Chapters & Lessons */}
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-20 rounded-2xl bg-white border border-slate-200 animate-pulse"
              />
            ))}
          </div>
        ) : chapters.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
            <p className="text-base font-semibold text-slate-900 mb-1">No lessons added yet</p>
            <p className="text-sm text-slate-600 mb-5">
              {isTeacher
                ? 'Add PDF notes, recorded videos, or live classes to start building this course.'
                : 'Your teacher will upload study materials and class links here soon.'}
            </p>
            {isTeacher && onAddLesson && (
              <button
                type="button"
                onClick={onAddLesson}
                className="min-h-[48px] px-5 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] active:scale-[0.98] transition inline-flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                Add First Lesson
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {chapters.map(([chapterName, chapterLessons]) => (
              <section key={chapterName}>
                <div className="flex items-baseline justify-between mb-2.5 px-1">
                  <h3 className="text-sm font-semibold text-slate-900">{chapterName}</h3>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {chapterLessons.length} {chapterLessons.length === 1 ? 'item' : 'items'}
                  </span>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100">
                  {chapterLessons.map((lesson) => {
                    const Icon = getLessonIcon(lesson.type);
                    const qCount = quizCountByLesson[lesson.id] ?? 0;
                    const schedule =
                      lesson.type === 'Live Class'
                        ? formatRelativeSchedule(lesson.scheduledAt)
                        : null;

                    return (
                      <div key={lesson.id} className="flex items-center hover:bg-slate-50/80 transition">
                        <button
                          type="button"
                          onClick={() => onSelectLesson(lesson)}
                          className="flex-1 min-h-[68px] px-4 py-3 flex items-center gap-3.5 text-left"
                        >
                          <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center shrink-0">
                            <Icon className="w-5 h-5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-semibold text-slate-900 truncate">
                              {lesson.title}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mt-0.5">
                              <span
                                className={
                                  schedule?.isLiveNow
                                    ? 'font-semibold text-[#1D4ED8]'
                                    : undefined
                                }
                              >
                                {schedule?.isLiveNow ? 'Live now' : lesson.type}
                              </span>
                              {lesson.type === 'Live Class' && lesson.scheduledAt && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="tabular-nums">
                                    {formatScheduledDateTime(lesson.scheduledAt)}
                                  </span>
                                </>
                              )}
                              {qCount > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-[#1D4ED8] font-medium tabular-nums">
                                    {qCount} quiz {qCount === 1 ? 'question' : 'questions'}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                        </button>

                        {isTeacher && onDeleteLesson && (
                          <button
                            type="button"
                            onClick={() => onDeleteLesson(lesson)}
                            aria-label={`Delete ${lesson.title}`}
                            className="min-h-[44px] min-w-[44px] mr-2 rounded-xl flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 transition shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
