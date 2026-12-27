import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  BookOpen,
  CheckCircle2,
  FileText,
  HelpCircle,
  Loader2,
  Plus,
  Trash2,
  Upload,
  Users,
  Video,
} from 'lucide-react';
import {
  createCourse,
  createLesson,
  createQuizQuestion,
  deleteCourseCascade,
  deleteLessonCascade,
  deleteQuizQuestion,
  listAllUsersAdmin,
  listQuizzesByLesson,
  seedSampleCurriculum,
  updateUserAccountByAdmin,
  uploadLessonPdf,
} from '../lib/firestore-service';
import { ACADEMY_ASSETS, pickDefaultThumbnail } from '../lib/media';
import type {
  AcademyUser,
  Course,
  Lesson,
  LessonType,
  QuizOptionKey,
  QuizQuestion,
} from '../lib/types';
import {
  formatFileSize,
  formatScheduledDateTime,
  toDatetimeLocalValue,
} from '../lib/validation';
import { ResilientImage } from './ResilientImage';

export type TeacherSection = 'courses' | 'lessons' | 'quizzes' | 'accounts';

interface TeacherDashboardProps {
  teacher: AcademyUser;
  courses: Course[];
  lessons: Lesson[];
  initialSection?: TeacherSection;
  initialCourseId?: string;
  onRefreshData: () => Promise<void>;
  onOpenCoursePreview: (course: Course) => void;
}

export function TeacherDashboard({
  teacher,
  courses,
  lessons,
  initialSection = 'courses',
  initialCourseId = '',
  onRefreshData,
  onOpenCoursePreview,
}: TeacherDashboardProps) {
  const [section, setSection] = useState<TeacherSection>(initialSection);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Course Form
  const [courseTitle, setCourseTitle] = useState('');
  const [courseSubject, setCourseSubject] = useState('');
  const [courseDesc, setCourseDesc] = useState('');
  const [courseThumb, setCourseThumb] = useState<string>(ACADEMY_ASSETS.courses[0].url);

  // Lesson Form
  const [lessonCourseId, setLessonCourseId] = useState(initialCourseId || courses[0]?.id || '');
  const [lessonChapter, setLessonChapter] = useState('');
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonType, setLessonType] = useState<LessonType>('PDF Note');
  const [lessonFileUrl, setLessonFileUrl] = useState('');
  const [lessonFileName, setLessonFileName] = useState('');
  const [lessonFileSize, setLessonFileSize] = useState(0);
  const [lessonExternalUrl, setLessonExternalUrl] = useState('');
  const [lessonScheduledLocal, setLessonScheduledLocal] = useState('');
  const [lessonSortOrder, setLessonSortOrder] = useState(1);
  const [uploadPct, setUploadPct] = useState<number | null>(null);

  // Quiz Form
  const [quizCourseId, setQuizCourseId] = useState(initialCourseId || courses[0]?.id || '');
  const [quizLessonId, setQuizLessonId] = useState('');
  const [quizQuestion, setQuizQuestion] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [correctAnswer, setCorrectAnswer] = useState<QuizOptionKey>('A');
  const [lessonQuizzes, setLessonQuizzes] = useState<QuizQuestion[]>([]);
  const [loadingQuizzes, setLoadingQuizzes] = useState(false);

  // Accounts Admin List
  const [users, setUsers] = useState<AcademyUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

  useEffect(() => {
    if (initialSection) setSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    if (initialCourseId) {
      setLessonCourseId(initialCourseId);
      setQuizCourseId(initialCourseId);
    }
  }, [initialCourseId]);

  useEffect(() => {
    if (!lessonCourseId && courses[0]?.id) {
      setLessonCourseId(courses[0].id);
    }
    if (!quizCourseId && courses[0]?.id) {
      setQuizCourseId(courses[0].id);
    }
  }, [courses, lessonCourseId, quizCourseId]);

  const quizCourseLessons = useMemo(
    () =>
      lessons
        .filter((l) => l.courseId === quizCourseId)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [lessons, quizCourseId],
  );

  useEffect(() => {
    if (quizCourseLessons.length === 0) {
      setQuizLessonId('');
      setLessonQuizzes([]);
      return;
    }
    if (!quizCourseLessons.some((l) => l.id === quizLessonId)) {
      setQuizLessonId(quizCourseLessons[0].id);
    }
  }, [quizCourseLessons, quizLessonId]);

  useEffect(() => {
    if (section !== 'quizzes' || !quizLessonId) return;
    let active = true;
    setLoadingQuizzes(true);
    listQuizzesByLesson(quizLessonId)
      .then((list) => {
        if (active) setLessonQuizzes(list);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load quiz questions.');
      })
      .finally(() => {
        if (active) setLoadingQuizzes(false);
      });
    return () => {
      active = false;
    };
  }, [section, quizLessonId]);

  useEffect(() => {
    if (section !== 'accounts' || !teacher.is_admin) return;
    let active = true;
    setLoadingUsers(true);
    listAllUsersAdmin()
      .then((list) => {
        if (active) setUsers(list);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load user accounts.');
      })
      .finally(() => {
        if (active) setLoadingUsers(false);
      });
    return () => {
      active = false;
    };
  }, [section, teacher.is_admin]);

  function clearFeedback() {
    setNotice(null);
    setError(null);
  }

  async function handleSeedSample() {
    clearFeedback();
    setBusy(true);
    try {
      await seedSampleCurriculum({ uid: teacher.uid, fullName: teacher.fullName });
      await onRefreshData();
      setNotice('Sample courses, live classes, and quiz questions loaded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load sample curriculum.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateCourse(e: FormEvent) {
    e.preventDefault();
    clearFeedback();
    setBusy(true);
    try {
      const id = await createCourse({
        title: courseTitle,
        subject: courseSubject,
        description: courseDesc,
        thumbnailUrl: courseThumb || pickDefaultThumbnail(courseSubject),
        createdBy: teacher.uid,
        createdByName: teacher.fullName,
      });
      setCourseTitle('');
      setCourseSubject('');
      setCourseDesc('');
      setLessonCourseId(id);
      setQuizCourseId(id);
      await onRefreshData();
      setNotice('Course created successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create course.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteCourse(course: Course) {
    clearFeedback();
    setBusy(true);
    try {
      await deleteCourseCascade(course.id);
      await onRefreshData();
      setNotice(`Removed "${course.title}" and its lessons.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete course.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePdfFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!lessonCourseId) {
      setError('Select a course first before uploading a PDF.');
      e.target.value = '';
      return;
    }
    clearFeedback();
    setUploadPct(1);
    try {
      const uploaded = await uploadLessonPdf(lessonCourseId, file, teacher.uid, (pct) =>
        setUploadPct(pct),
      );
      setLessonFileUrl(uploaded.fileUrl);
      setLessonFileName(uploaded.fileName);
      setLessonFileSize(uploaded.sizeBytes);
      setNotice(`Uploaded ${uploaded.fileName} (${formatFileSize(uploaded.sizeBytes)}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF upload failed.');
    } finally {
      setUploadPct(null);
      e.target.value = '';
    }
  }

  async function handleCreateLesson(e: FormEvent) {
    e.preventDefault();
    clearFeedback();
    setBusy(true);
    try {
      const effectiveLocal =
        lessonScheduledLocal || toDatetimeLocalValue(new Date(Date.now() + 3600000).toISOString());
      const scheduledIso =
        lessonType === 'Live Class' && effectiveLocal
          ? new Date(effectiveLocal).toISOString()
          : '';
      await createLesson({
        courseId: lessonCourseId,
        title: lessonTitle,
        chapterName: lessonChapter,
        type: lessonType,
        fileUrl: lessonType === 'PDF Note' ? lessonFileUrl : '',
        fileName: lessonType === 'PDF Note' ? lessonFileName : '',
        externalUrl: lessonType !== 'PDF Note' ? lessonExternalUrl : '',
        scheduledAt: scheduledIso,
        sortOrder: lessonSortOrder,
        createdBy: teacher.uid,
      });
      setLessonTitle('');
      setLessonFileUrl('');
      setLessonFileName('');
      setLessonFileSize(0);
      setLessonExternalUrl('');
      setLessonScheduledLocal('');
      setLessonSortOrder((s) => s + 1);
      await onRefreshData();
      setNotice('Lesson added to course.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add lesson.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteLesson(lesson: Lesson) {
    clearFeedback();
    setBusy(true);
    try {
      await deleteLessonCascade(lesson.id);
      await onRefreshData();
      setNotice(`Removed lesson "${lesson.title}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete lesson.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateQuiz(e: FormEvent) {
    e.preventDefault();
    clearFeedback();
    if (!quizLessonId || !quizCourseId) {
      setError('Select a course and lesson first.');
      return;
    }
    setBusy(true);
    try {
      await createQuizQuestion({
        lessonId: quizLessonId,
        courseId: quizCourseId,
        questionText: quizQuestion,
        optionA: optA,
        optionB: optB,
        optionC: optC,
        optionD: optD,
        correctAnswer,
        createdBy: teacher.uid,
      });
      setQuizQuestion('');
      setOptA('');
      setOptB('');
      setOptC('');
      setOptD('');
      const refreshed = await listQuizzesByLesson(quizLessonId);
      setLessonQuizzes(refreshed);
      setNotice('Quiz question saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save quiz question.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteQuiz(quizId: string) {
    clearFeedback();
    setBusy(true);
    try {
      await deleteQuizQuestion(quizId);
      setLessonQuizzes((prev) => prev.filter((q) => q.id !== quizId));
      setNotice('Quiz question deleted.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete quiz question.');
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateUserRole(target: AcademyUser, nextRole: 'Teacher' | 'Student', nextAdmin: boolean) {
    clearFeedback();
    setBusy(true);
    try {
      await updateUserAccountByAdmin(target.uid, {
        role: nextRole,
        is_admin: nextAdmin,
        fullName: target.fullName,
      });
      setUsers((prev) =>
        prev.map((u) =>
          u.uid === target.uid ? { ...u, role: nextRole, is_admin: nextAdmin } : u,
        ),
      );
      setNotice(`Updated ${target.fullName} to ${nextRole}${nextAdmin ? ' (Admin)' : ''}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update user account.');
    } finally {
      setBusy(false);
    }
  }

  const courseNameById = useMemo(() => {
    const map: Record<string, string> = {};
    courses.forEach((c) => {
      map[c.id] = c.title;
    });
    return map;
  }, [courses]);

  const liveCount = useMemo(
    () => lessons.filter((l) => l.type === 'Live Class').length,
    [lessons],
  );

  const navItems: Array<{ id: TeacherSection; label: string; icon: typeof BookOpen }> = [
    { id: 'courses', label: 'Courses', icon: BookOpen },
    { id: 'lessons', label: 'Add Lesson', icon: FileText },
    { id: 'quizzes', label: 'Add Quiz', icon: HelpCircle },
    ...(teacher.is_admin ? [{ id: 'accounts' as const, label: 'Accounts', icon: Users }] : []),
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 pt-5 pb-24 lg:pb-12 space-y-6">
      {/* Header Banner */}
      <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-white">
        <div className="absolute inset-0">
          <ResilientImage
            src={ACADEMY_ASSETS.bannerBlue}
            alt="Minimal geometric academy banner"
            className="w-full h-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-white/95 via-white/85 to-[#EFF6FF]/65" />
        </div>
        <div className="relative z-10 p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-[#1D4ED8] mb-1">
              Teacher Dashboard{teacher.is_admin ? ' · Admin' : ''}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Manage Crestline Academy
            </h1>
            <p className="text-sm text-slate-600 mt-1 tabular-nums">
              {courses.length} courses · {lessons.length} lessons · {liveCount} live classes
            </p>
          </div>
          {courses.length === 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSeedSample()}
              className="min-h-[48px] px-5 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] active:scale-[0.98] transition inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Load Sample Curriculum
            </button>
          )}
        </div>
      </div>

      {/* Section Navigation */}
      <div className="flex items-center gap-1.5 p-1 bg-slate-200/70 rounded-xl overflow-x-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                clearFeedback();
                setSection(item.id);
              }}
              className={`flex-1 min-h-[44px] px-3.5 rounded-lg text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition ${
                active
                  ? 'bg-white text-[#1D4ED8] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {notice && (
        <div className="flex items-center gap-2.5 p-3.5 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-sm text-[#1E40AF]">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* COURSES MANAGER */}
      {section === 'courses' && (
        <div className="grid grid-cols-1 lg:grid-cols-[400px_1fr] gap-6 items-start">
          <form
            onSubmit={(e) => void handleCreateCourse(e)}
            className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
          >
            <h2 className="text-base font-bold text-slate-900">Create New Course</h2>

            <div>
              <label htmlFor="course-title" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Course Title
              </label>
              <input
                id="course-title"
                type="text"
                required
                maxLength={120}
                value={courseTitle}
                onChange={(e) => setCourseTitle(e.target.value)}
                placeholder="Organic Chemistry Essentials"
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB]"
              />
            </div>

            <div>
              <label htmlFor="course-subject" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Subject
              </label>
              <input
                id="course-subject"
                type="text"
                required
                maxLength={60}
                value={courseSubject}
                onChange={(e) => setCourseSubject(e.target.value)}
                placeholder="Chemistry"
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB]"
              />
            </div>

            <div>
              <label htmlFor="course-desc" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Description
              </label>
              <textarea
                id="course-desc"
                rows={3}
                maxLength={1000}
                value={courseDesc}
                onChange={(e) => setCourseDesc(e.target.value)}
                placeholder="What students will master in this course..."
                className="w-full p-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB]"
              />
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-2">Cover Image</span>
              <div className="grid grid-cols-4 gap-2 mb-2">
                {ACADEMY_ASSETS.courses.map((asset) => {
                  const selected = courseThumb === asset.url;
                  return (
                    <button
                      key={asset.url}
                      type="button"
                      onClick={() => setCourseThumb(asset.url)}
                      aria-label={`Use ${asset.label} cover`}
                      className={`aspect-[4/3] rounded-lg overflow-hidden border-2 transition ${
                        selected ? 'border-[#1D4ED8]' : 'border-transparent hover:border-slate-300'
                      }`}
                    >
                      <img
                        src={asset.url}
                        alt={asset.label}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
              <input
                type="text"
                maxLength={500}
                value={courseThumb}
                onChange={(e) => setCourseThumb(e.target.value)}
                placeholder="Or paste an https:// image URL"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-xs text-slate-700 placeholder:text-slate-400"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[48px] px-5 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] active:scale-[0.98] transition flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Create Course
            </button>
          </form>

          <div className="space-y-3">
            <h2 className="text-base font-bold text-slate-900 px-1">Published Courses</h2>
            {courses.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-600">
                No courses yet. Create your first course on the left or click Load Sample
                Curriculum above.
              </div>
            ) : (
              <div className="space-y-3">
                {courses.map((course) => {
                  const count = lessons.filter((l) => l.courseId === course.id).length;
                  return (
                    <div
                      key={course.id}
                      className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center gap-4"
                    >
                      <div className="w-20 h-16 rounded-xl overflow-hidden bg-slate-100 shrink-0">
                        <ResilientImage
                          src={course.thumbnailUrl}
                          alt={course.title}
                          fallbackLabel={course.subject}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium text-[#1D4ED8]">
                          {course.subject} · <span className="text-slate-500 tabular-nums">{count} lessons</span>
                        </div>
                        <div className="text-sm font-bold text-slate-900 truncate">
                          {course.title}
                        </div>
                        <div className="text-xs text-slate-500 truncate mt-0.5">
                          {course.createdByName}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onOpenCoursePreview(course)}
                          className="min-h-[40px] px-3 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] text-xs font-semibold hover:bg-[#DBEAFE] transition whitespace-nowrap"
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDeleteCourse(course)}
                          aria-label={`Delete ${course.title}`}
                          className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ADD LESSON MANAGER */}
      {section === 'lessons' && (
        <div className="grid grid-cols-1 lg:grid-cols-[440px_1fr] gap-6 items-start">
          <form
            onSubmit={(e) => void handleCreateLesson(e)}
            className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
          >
            <h2 className="text-base font-bold text-slate-900">Add Lesson or Live Class</h2>

            <div>
              <label htmlFor="lesson-course" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Course
              </label>
              <select
                id="lesson-course"
                required
                value={lessonCourseId}
                onChange={(e) => setLessonCourseId(e.target.value)}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:border-[#2563EB]"
              >
                {courses.length === 0 && <option value="">Create a course first</option>}
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[1fr_100px] gap-3">
              <div>
                <label htmlFor="lesson-chapter" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Chapter Name
                </label>
                <input
                  id="lesson-chapter"
                  type="text"
                  required
                  maxLength={100}
                  value={lessonChapter}
                  onChange={(e) => setLessonChapter(e.target.value)}
                  placeholder="Chapter 1: Fundamentals"
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label htmlFor="lesson-order" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Order
                </label>
                <input
                  id="lesson-order"
                  type="number"
                  min={0}
                  max={10000}
                  value={lessonSortOrder}
                  onChange={(e) => setLessonSortOrder(Number(e.target.value))}
                  className="w-full min-h-[48px] px-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 tabular-nums focus:border-[#2563EB]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="lesson-title" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Lesson Title
              </label>
              <input
                id="lesson-title"
                type="text"
                required
                maxLength={140}
                value={lessonTitle}
                onChange={(e) => setLessonTitle(e.target.value)}
                placeholder="Linear Equations Worksheet"
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:border-[#2563EB]"
              />
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-2">Lesson Type</span>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl">
                {(['PDF Note', 'Recorded Video', 'Live Class'] as LessonType[]).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setLessonType(type)}
                    className={`min-h-[42px] px-2 rounded-lg text-xs font-semibold transition ${
                      lessonType === type
                        ? 'bg-white text-[#1D4ED8] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {type === 'PDF Note' ? 'PDF Note' : type === 'Recorded Video' ? 'Video' : 'Live Class'}
                  </button>
                ))}
              </div>
            </div>

            {lessonType === 'PDF Note' && (
              <div className="space-y-3">
                <label className="w-full min-h-[52px] px-4 rounded-xl border border-dashed border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer hover:bg-[#DBEAFE] transition">
                  {uploadPct !== null ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  {uploadPct !== null ? `Uploading ${uploadPct}%...` : 'Upload PDF / Worksheet'}
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    disabled={uploadPct !== null}
                    className="sr-only"
                    onChange={(e) => void handlePdfFileChange(e)}
                  />
                </label>
                <p className="text-xs text-slate-500">
                  PDF files up to 5 MB upload directly. For larger files, paste a Google Drive or
                  direct HTTPS link below.
                </p>

                {lessonFileUrl.startsWith('pdf-file://') ? (
                  <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                    <div className="min-w-0 flex items-center gap-2.5">
                      <FileText className="w-4 h-4 text-emerald-700 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-emerald-900 truncate">
                          {lessonFileName || 'Uploaded PDF'}
                        </div>
                        {lessonFileSize > 0 && (
                          <div className="text-[11px] text-emerald-700 tabular-nums">
                            Ready · {formatFileSize(lessonFileSize)}
                          </div>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setLessonFileUrl('');
                        setLessonFileName('');
                        setLessonFileSize(0);
                      }}
                      className="text-xs font-semibold text-emerald-800 hover:text-red-700 px-2 py-1 rounded-lg transition shrink-0"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <input
                    type="url"
                    maxLength={1000}
                    value={lessonFileUrl}
                    onChange={(e) => {
                      setLessonFileUrl(e.target.value);
                      setLessonFileSize(0);
                    }}
                    placeholder="Or paste PDF link (https://drive.google.com/...)"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB]"
                  />
                )}

                <input
                  type="text"
                  maxLength={180}
                  value={lessonFileName}
                  onChange={(e) => setLessonFileName(e.target.value)}
                  placeholder="File display name (e.g. Chapter1_Notes.pdf)"
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB]"
                />
              </div>
            )}

            {lessonType === 'Recorded Video' && (
              <div>
                <label htmlFor="lesson-video-url" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  YouTube Unlisted or Video URL
                </label>
                <input
                  id="lesson-video-url"
                  type="url"
                  maxLength={1000}
                  value={lessonExternalUrl}
                  onChange={(e) => setLessonExternalUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB]"
                />
              </div>
            )}

            {lessonType === 'Live Class' && (
              <div className="space-y-3">
                <div>
                  <label htmlFor="lesson-meet-url" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Google Meet or Zoom Link
                  </label>
                  <input
                    id="lesson-meet-url"
                    type="url"
                    maxLength={1000}
                    value={lessonExternalUrl}
                    onChange={(e) => setLessonExternalUrl(e.target.value)}
                    placeholder="https://meet.google.com/abc-defg-hij"
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label htmlFor="lesson-time" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Scheduled Date & Time
                  </label>
                  <input
                    id="lesson-time"
                    type="datetime-local"
                    required
                    value={lessonScheduledLocal || toDatetimeLocalValue(new Date(Date.now() + 3600000).toISOString())}
                    onChange={(e) => setLessonScheduledLocal(e.target.value)}
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 tabular-nums focus:border-[#2563EB]"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={busy || courses.length === 0 || uploadPct !== null}
              className="w-full min-h-[48px] px-5 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] active:scale-[0.98] transition flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {busy || uploadPct !== null ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              {uploadPct !== null ? `Uploading PDF (${uploadPct}%)...` : 'Save Lesson'}
            </button>
          </form>

          <div className="space-y-3">
            <h2 className="text-base font-bold text-slate-900 px-1">All Course Lessons</h2>
            {lessons.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-600">
                No lessons added yet.
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100">
                {lessons.map((lesson) => (
                  <div key={lesson.id} className="px-4 py-3.5 flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center shrink-0">
                      {lesson.type === 'Live Class' ? (
                        <Video className="w-4 h-4" />
                      ) : (
                        <FileText className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {lesson.title}
                      </div>
                      <div className="text-xs text-slate-500 truncate mt-0.5 tabular-nums">
                        {courseNameById[lesson.courseId] || 'Course'} · {lesson.type}
                        {lesson.type === 'Live Class' && lesson.scheduledAt
                          ? ` · ${formatScheduledDateTime(lesson.scheduledAt)}`
                          : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDeleteLesson(lesson)}
                      aria-label={`Delete ${lesson.title}`}
                      className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 transition shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ADD QUIZ MANAGER */}
      {section === 'quizzes' && (
        <div className="grid grid-cols-1 lg:grid-cols-[440px_1fr] gap-6 items-start">
          <form
            onSubmit={(e) => void handleCreateQuiz(e)}
            className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
          >
            <h2 className="text-base font-bold text-slate-900">Add MCQ Quiz Question</h2>

            <div>
              <label htmlFor="quiz-course" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Course
              </label>
              <select
                id="quiz-course"
                value={quizCourseId}
                onChange={(e) => setQuizCourseId(e.target.value)}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:border-[#2563EB]"
              >
                {courses.length === 0 && <option value="">No courses available</option>}
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="quiz-lesson" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Linked Lesson
              </label>
              <select
                id="quiz-lesson"
                value={quizLessonId}
                onChange={(e) => setQuizLessonId(e.target.value)}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:border-[#2563EB]"
              >
                {quizCourseLessons.length === 0 && (
                  <option value="">Add a lesson to this course first</option>
                )}
                {quizCourseLessons.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.chapterName} — {l.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="quiz-q" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Question Text
              </label>
              <textarea
                id="quiz-q"
                rows={2}
                required
                maxLength={500}
                value={quizQuestion}
                onChange={(e) => setQuizQuestion(e.target.value)}
                placeholder="Write the multiple-choice question..."
                className="w-full p-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:border-[#2563EB]"
              />
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              {(
                [
                  ['A', optA, setOptA],
                  ['B', optB, setOptB],
                  ['C', optC, setOptC],
                  ['D', optD, setOptD],
                ] as const
              ).map(([key, value, setter]) => (
                <div key={key} className="flex items-center gap-2">
                  <span className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center shrink-0">
                    {key}
                  </span>
                  <input
                    type="text"
                    required
                    maxLength={200}
                    value={value}
                    onChange={(e) => setter(e.target.value)}
                    placeholder={`Option ${key}`}
                    className="flex-1 min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:border-[#2563EB]"
                  />
                </div>
              ))}
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-2">Correct Answer</span>
              <div className="grid grid-cols-4 gap-2">
                {(['A', 'B', 'C', 'D'] as QuizOptionKey[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCorrectAnswer(key)}
                    className={`min-h-[44px] rounded-xl border text-sm font-bold transition ${
                      correctAnswer === key
                        ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                        : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {key}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={busy || !quizLessonId}
              className="w-full min-h-[48px] px-5 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] active:scale-[0.98] transition flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Add Question
            </button>
          </form>

          <div className="space-y-3">
            <h2 className="text-base font-bold text-slate-900 px-1">
              Questions for Selected Lesson
            </h2>
            {loadingQuizzes ? (
              <div className="h-32 rounded-2xl bg-white border border-slate-200 animate-pulse" />
            ) : lessonQuizzes.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-600">
                No questions linked to this lesson yet.
              </div>
            ) : (
              <div className="space-y-3">
                {lessonQuizzes.map((q, idx) => (
                  <div key={q.id} className="bg-white border border-slate-200 rounded-2xl p-5">
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <span className="text-xs font-semibold text-[#1D4ED8] tabular-nums">
                        Q{idx + 1} · Answer: {q.correctAnswer}
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDeleteQuiz(q.id)}
                        aria-label="Delete quiz question"
                        className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-sm font-semibold text-slate-900 mb-3">{q.questionText}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-slate-600">
                      <div className={q.correctAnswer === 'A' ? 'font-semibold text-emerald-700' : ''}>
                        A. {q.optionA}
                      </div>
                      <div className={q.correctAnswer === 'B' ? 'font-semibold text-emerald-700' : ''}>
                        B. {q.optionB}
                      </div>
                      <div className={q.correctAnswer === 'C' ? 'font-semibold text-emerald-700' : ''}>
                        C. {q.optionC}
                      </div>
                      <div className={q.correctAnswer === 'D' ? 'font-semibold text-emerald-700' : ''}>
                        D. {q.optionD}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ACCOUNTS ADMIN MANAGER */}
      {section === 'accounts' && teacher.is_admin && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5">
            <h2 className="text-base font-bold text-slate-900">Academy Team & Accounts</h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Promote approved educators to Teacher so they can create courses, lessons, and
              quizzes.
            </p>
          </div>

          {loadingUsers ? (
            <div className="h-40 rounded-2xl bg-white border border-slate-200 animate-pulse" />
          ) : users.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-600">
              No registered user profiles found.
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100">
              {users.map((u) => {
                const isSelf = u.uid === teacher.uid;
                const pendingTeacher = u.role === 'Student' && u.requestedRole === 'Teacher';
                return (
                  <div
                    key={u.uid}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{u.fullName}</span>
                        <span className="text-xs font-semibold text-[#1D4ED8]">
                          {u.role}
                          {u.is_admin ? ' · Admin' : ''}
                        </span>
                        {pendingTeacher && (
                          <span className="text-xs font-semibold text-amber-700">
                            · Requested Teacher
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 truncate mt-0.5">{u.email}</div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {u.role === 'Student' ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleUpdateUserRole(u, 'Teacher', u.is_admin)}
                          className="min-h-[40px] px-3.5 rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] transition whitespace-nowrap"
                        >
                          Make Teacher
                        </button>
                      ) : (
                        !isSelf && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleUpdateUserRole(u, 'Student', false)}
                            className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition whitespace-nowrap"
                          >
                            Set Student
                          </button>
                        )
                      )}

                      {!isSelf && u.role === 'Teacher' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleUpdateUserRole(u, 'Teacher', !u.is_admin)}
                          className="min-h-[40px] px-3.5 rounded-xl border border-[#2563EB] text-[#1D4ED8] text-xs font-semibold hover:bg-[#EFF6FF] transition whitespace-nowrap"
                        >
                          {u.is_admin ? 'Remove Admin' : 'Make Admin'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
