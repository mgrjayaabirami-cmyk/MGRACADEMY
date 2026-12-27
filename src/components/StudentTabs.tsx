import { useMemo, useState, type FormEvent } from 'react';
import {
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Loader2,
  LogOut,
  Save,
  Video,
} from 'lucide-react';
import { updateOwnProfile } from '../lib/firestore-service';
import type { AcademyUser, Course, Lesson, QuizAttempt } from '../lib/types';
import {
  formatRelativeSchedule,
  formatScheduledDateTime,
  isValidSafeExternalLink,
} from '../lib/validation';
import { ResilientImage } from './ResilientImage';

// -----------------------------------------------------------------------------
// Courses Tab
// -----------------------------------------------------------------------------
interface CoursesTabProps {
  courses: Course[];
  lessonCountByCourse: Record<string, number>;
  loading: boolean;
  onSelectCourse: (course: Course) => void;
  userFirstName: string;
}

export function CoursesTab({
  courses,
  lessonCountByCourse,
  loading,
  onSelectCourse,
  userFirstName,
}: CoursesTabProps) {
  const [selectedSubject, setSelectedSubject] = useState<string>('All');

  const subjects = useMemo(() => {
    const set = new Set<string>();
    courses.forEach((c) => {
      if (c.subject) set.add(c.subject);
    });
    return ['All', ...Array.from(set).sort()];
  }, [courses]);

  const filtered = useMemo(() => {
    if (selectedSubject === 'All') return courses;
    return courses.filter((c) => c.subject === selectedSubject);
  }, [courses, selectedSubject]);

  return (
    <div className="max-w-6xl mx-auto px-4 pt-5 pb-24 lg:pb-12 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Courses
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Welcome back, {userFirstName}. Choose a course to open chapters and study materials.
          </p>
        </div>
        <div className="text-xs font-medium text-slate-500 tabular-nums">
          {filtered.length} {filtered.length === 1 ? 'course' : 'courses'} available
        </div>
      </div>

      {/* Subject Filter Buttons */}
      {subjects.length > 2 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-4 px-4 sm:mx-0 sm:px-0">
          {subjects.map((subject) => {
            const active = selectedSubject === subject;
            return (
              <button
                key={subject}
                type="button"
                onClick={() => setSelectedSubject(subject)}
                className={`min-h-[40px] px-4 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 transition ${
                  active
                    ? 'bg-[#1D4ED8] text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {subject}
              </button>
            );
          })}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-72 rounded-2xl bg-white border border-slate-200 animate-pulse"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
          <div className="w-12 h-12 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center mx-auto mb-3">
            <BookOpen className="w-6 h-6" />
          </div>
          <h2 className="text-base font-semibold text-slate-900 mb-1">No courses published yet</h2>
          <p className="text-sm text-slate-600 max-w-sm mx-auto">
            Once your teachers create courses and upload study materials, they will appear right
            here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((course) => {
            const lessonCount = lessonCountByCourse[course.id] ?? 0;
            return (
              <button
                key={course.id}
                type="button"
                onClick={() => onSelectCourse(course)}
                className="group text-left bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col hover:border-[#93C5FD] transition active:scale-[0.99]"
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100">
                  <ResilientImage
                    src={course.thumbnailUrl}
                    alt={course.title}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                    fallbackLabel={course.subject}
                  />
                </div>
                <div className="p-5 flex flex-col flex-1">
                  <div className="flex items-center gap-2 text-xs text-slate-500 mb-1.5">
                    <span className="font-semibold text-[#1D4ED8]">{course.subject}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {lessonCount} {lessonCount === 1 ? 'lesson' : 'lessons'}
                    </span>
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 tracking-tight mb-1.5">
                    {course.title}
                  </h2>
                  <p className="text-sm text-slate-600 line-clamp-2 leading-relaxed mb-4 flex-1">
                    {course.description || 'Structured chapters, notes, videos, and quizzes.'}
                  </p>
                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs font-medium text-slate-600">
                    <span className="truncate">{course.createdByName}</span>
                    <span className="inline-flex items-center gap-1 text-[#1D4ED8] font-semibold shrink-0">
                      Open
                      <ChevronRight className="w-4 h-4" />
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// -----------------------------------------------------------------------------
// Live Classes Schedule Tab
// -----------------------------------------------------------------------------
interface LiveClassesTabProps {
  liveClasses: Lesson[];
  courseById: Record<string, Course>;
  loading: boolean;
  onOpenLesson: (lesson: Lesson) => void;
}

export function LiveClassesTab({
  liveClasses,
  courseById,
  loading,
  onOpenLesson,
}: LiveClassesTabProps) {
  return (
    <div className="max-w-4xl mx-auto px-4 pt-5 pb-24 lg:pb-12 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
          Live Classes
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Upcoming online sessions sorted by start time. Tap Join to open the meeting link.
        </p>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-28 rounded-2xl bg-white border border-slate-200 animate-pulse"
            />
          ))}
        </div>
      ) : liveClasses.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
          <div className="w-12 h-12 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center mx-auto mb-3">
            <Video className="w-6 h-6" />
          </div>
          <h2 className="text-base font-semibold text-slate-900 mb-1">
            No live classes scheduled
          </h2>
          <p className="text-sm text-slate-600 max-w-sm mx-auto">
            Check back soon for upcoming Google Meet or Zoom classes posted by your teachers.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {liveClasses.map((lesson) => {
            const course = courseById[lesson.courseId];
            const schedule = formatRelativeSchedule(lesson.scheduledAt);
            const hasLink = isValidSafeExternalLink(lesson.externalUrl);

            return (
              <div
                key={lesson.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <button
                  type="button"
                  onClick={() => onOpenLesson(lesson)}
                  className="text-left min-w-0 flex-1"
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs mb-1">
                    <span className="font-semibold text-[#1D4ED8]">
                      {course?.subject || 'Course'}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="text-slate-600 truncate">
                      {course?.title || 'Academy Course'}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span
                      className={
                        schedule.isLiveNow
                          ? 'font-semibold text-emerald-700'
                          : schedule.isPast
                            ? 'text-slate-400'
                            : 'font-medium text-slate-700'
                      }
                    >
                      {schedule.label}
                    </span>
                  </div>
                  <h2 className="text-base font-bold text-slate-900 truncate">{lesson.title}</h2>
                  <div className="flex items-center gap-1.5 text-xs text-slate-600 mt-1.5 tabular-nums">
                    <CalendarClock className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>{formatScheduledDateTime(lesson.scheduledAt)}</span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="truncate">{lesson.chapterName}</span>
                  </div>
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  {hasLink ? (
                    <a
                      href={lesson.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 sm:flex-none min-h-[48px] px-6 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] active:scale-[0.98] transition inline-flex items-center justify-center gap-2 whitespace-nowrap"
                    >
                      <Video className="w-4 h-4" />
                      Join
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenLesson(lesson)}
                      className="flex-1 sm:flex-none min-h-[48px] px-5 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold hover:bg-slate-200 transition whitespace-nowrap"
                    >
                      Details
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// -----------------------------------------------------------------------------
// Profile Tab
// -----------------------------------------------------------------------------
interface ProfileTabProps {
  profile: AcademyUser;
  attempts: QuizAttempt[];
  onProfileUpdated: () => Promise<void>;
  onLogout: () => Promise<void>;
}

export function ProfileTab({
  profile,
  attempts,
  onProfileUpdated,
  onLogout,
}: ProfileTabProps) {
  const [fullName, setFullName] = useState(profile.fullName);
  const [profilePhoto, setProfilePhoto] = useState(profile.profilePhoto);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const totalAttempts = attempts.length;
  const correctAttempts = attempts.filter((a) => a.isCorrect).length;
  const accuracy = totalAttempts > 0 ? Math.round((correctAttempts / totalAttempts) * 100) : 0;

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      await updateOwnProfile(profile.uid, {
        fullName,
        profilePhoto,
        requestedRole: profile.requestedRole,
      });
      await onProfileUpdated();
      setMessage('Profile updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  }

  async function handleRequestTeacher() {
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      await updateOwnProfile(profile.uid, {
        fullName: profile.fullName,
        profilePhoto: profile.profilePhoto,
        requestedRole: 'Teacher',
      });
      await onProfileUpdated();
      setMessage('Teacher access request sent to your academy admin.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send request.');
    } finally {
      setSaving(false);
    }
  }

  const initials = profile.fullName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  return (
    <div className="max-w-2xl mx-auto px-4 pt-5 pb-24 lg:pb-12 space-y-5">
      <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">Profile</h1>

      {/* Identity Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex items-center gap-4">
        <div className="w-16 h-16 rounded-2xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center text-xl font-bold overflow-hidden shrink-0">
          {profile.profilePhoto ? (
            <img
              src={profile.profilePhoto}
              alt={profile.fullName}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : (
            initials || 'U'
          )}
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold text-slate-900 truncate">{profile.fullName}</h2>
          <p className="text-sm text-slate-600 truncate">{profile.email}</p>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#1D4ED8] mt-1">
            <span>{profile.role}</span>
            {profile.is_admin && (
              <>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span>Admin</span>
              </>
            )}
            {profile.role === 'Student' && profile.requestedRole === 'Teacher' && (
              <>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span className="text-amber-700">Teacher request pending</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Quiz Practice Stats */}
      <div className="grid grid-cols-2 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">Quiz Answers Submitted</div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{totalAttempts}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">Quiz Accuracy</div>
          <div className="text-2xl font-bold text-[#1D4ED8] tabular-nums mt-1">
            {totalAttempts > 0 ? `${accuracy}%` : '—'}
          </div>
        </div>
      </div>

      {/* Account Settings Form */}
      <form
        onSubmit={(e) => void handleSave(e)}
        className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
      >
        <h3 className="text-base font-semibold text-slate-900">Account Details</h3>

        {message && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-sm text-[#1E40AF]">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{message}</span>
          </div>
        )}
        {error && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="profile-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Full Name
          </label>
          <input
            id="profile-name"
            type="text"
            required
            maxLength={100}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:border-[#2563EB]"
          />
        </div>

        <div>
          <label htmlFor="profile-photo" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Profile Photo URL (optional)
          </label>
          <input
            id="profile-photo"
            type="url"
            maxLength={500}
            value={profilePhoto}
            onChange={(e) => setProfilePhoto(e.target.value)}
            placeholder="https://..."
            className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB]"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full min-h-[48px] px-5 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] active:scale-[0.98] transition flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save Changes
        </button>
      </form>

      {profile.role === 'Student' && profile.requestedRole !== 'Teacher' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-slate-900">Part of the teaching team?</div>
            <p className="text-xs text-slate-600 mt-0.5">
              Request Teacher access so your academy admin can enable course authoring.
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleRequestTeacher()}
            className="min-h-[44px] px-4 rounded-xl border border-[#1D4ED8] text-[#1D4ED8] text-xs font-semibold hover:bg-[#EFF6FF] transition whitespace-nowrap shrink-0"
          >
            Request Teacher Role
          </button>
        </div>
      )}

      <button
        type="button"
        onClick={() => void onLogout()}
        className="w-full min-h-[48px] px-5 rounded-xl bg-white border border-slate-300 text-slate-800 text-sm font-semibold hover:bg-slate-50 active:scale-[0.98] transition flex items-center justify-center gap-2"
      >
        <LogOut className="w-4 h-4" />
        Sign Out
      </button>
    </div>
  );
}
