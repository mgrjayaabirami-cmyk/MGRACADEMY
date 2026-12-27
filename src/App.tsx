import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  GraduationCap,
  LayoutDashboard,
  Loader2,
  User,
  Video,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { CourseDetailView } from './components/CourseDetailView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LessonViewer } from './components/LessonViewer';
import { QuizScreen } from './components/QuizScreen';
import { CoursesTab, LiveClassesTab, ProfileTab } from './components/StudentTabs';
import { TeacherDashboard, type TeacherSection } from './components/TeacherDashboard';
import { AuthProvider, useAuth } from './context/AuthContext';
import {
  deleteLessonCascade,
  listAllLessons,
  listAllLiveClasses,
  listCourses,
  listQuizzesByCourse,
  listStudentAttempts,
} from './lib/firestore-service';
import type { Course, Lesson, QuizAttempt, QuizQuestion } from './lib/types';

type AppTab = 'courses' | 'live' | 'teacher' | 'profile';

function AcademyApp() {
  const { authReady, profile, needsEmailVerification, refreshAuthAndProfile, logout } = useAuth();

  const isTeacher = profile?.role === 'Teacher';

  const [activeTab, setActiveTab] = useState<AppTab>('courses');
  const didAutoRouteRef = useRef(false);

  const [courses, setCourses] = useState<Course[]>([]);
  const [allLessons, setAllLessons] = useState<Lesson[]>([]);
  const [liveClasses, setLiveClasses] = useState<Lesson[]>([]);
  const [studentAttempts, setStudentAttempts] = useState<QuizAttempt[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  // Drill-down navigation state
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [courseQuizzes, setCourseQuizzes] = useState<QuizQuestion[]>([]);
  const [loadingCourseDetail, setLoadingCourseDetail] = useState(false);
  const [selectedLesson, setSelectedLesson] = useState<Lesson | null>(null);
  const [takingQuiz, setTakingQuiz] = useState(false);

  // Teacher dashboard deep link state
  const [teacherSection, setTeacherSection] = useState<TeacherSection>('courses');
  const [teacherCourseId, setTeacherCourseId] = useState('');

  // Auto-route Teachers directly to Teacher Dashboard and Students to Courses on login
  useEffect(() => {
    if (!profile) {
      didAutoRouteRef.current = false;
      setSelectedCourse(null);
      setSelectedLesson(null);
      setTakingQuiz(false);
      return;
    }
    if (!didAutoRouteRef.current) {
      didAutoRouteRef.current = true;
      setActiveTab(profile.role === 'Teacher' ? 'teacher' : 'courses');
    }
  }, [profile]);

  const loadCoreData = useCallback(async () => {
    if (!profile) return;
    setLoadingData(true);
    try {
      const [courseList, lessonList, liveList, attemptList] = await Promise.all([
        listCourses(),
        listAllLessons(),
        listAllLiveClasses(),
        listStudentAttempts(profile.uid),
      ]);
      setCourses(courseList);
      setAllLessons(lessonList);
      setLiveClasses(liveList);
      setStudentAttempts(attemptList);
    } finally {
      setLoadingData(false);
    }
  }, [profile]);

  useEffect(() => {
    if (profile) {
      void loadCoreData();
    }
  }, [profile, loadCoreData]);

  const openCourse = useCallback(async (course: Course) => {
    setSelectedCourse(course);
    setSelectedLesson(null);
    setTakingQuiz(false);
    setLoadingCourseDetail(true);
    try {
      const qList = await listQuizzesByCourse(course.id);
      setCourseQuizzes(qList);
    } finally {
      setLoadingCourseDetail(false);
    }
  }, []);

  const openLessonDirect = useCallback(
    async (lesson: Lesson) => {
      const parentCourse = courses.find((c) => c.id === lesson.courseId);
      if (!parentCourse) return;
      setSelectedCourse(parentCourse);
      setSelectedLesson(lesson);
      setTakingQuiz(false);
      setLoadingCourseDetail(true);
      try {
        const qList = await listQuizzesByCourse(parentCourse.id);
        setCourseQuizzes(qList);
      } finally {
        setLoadingCourseDetail(false);
      }
    },
    [courses],
  );

  const courseById = useMemo(() => {
    const map: Record<string, Course> = {};
    courses.forEach((c) => {
      map[c.id] = c;
    });
    return map;
  }, [courses]);

  const lessonCountByCourse = useMemo(() => {
    const map: Record<string, number> = {};
    allLessons.forEach((l) => {
      map[l.courseId] = (map[l.courseId] ?? 0) + 1;
    });
    return map;
  }, [allLessons]);

  const selectedCourseLessons = useMemo(
    () => (selectedCourse ? allLessons.filter((l) => l.courseId === selectedCourse.id) : []),
    [allLessons, selectedCourse],
  );

  const selectedLessonQuizzes = useMemo(
    () => (selectedLesson ? courseQuizzes.filter((q) => q.lessonId === selectedLesson.id) : []),
    [courseQuizzes, selectedLesson],
  );

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-7 h-7 text-[#1D4ED8] animate-spin" />
        <p className="text-sm text-slate-600">Loading Crestline Academy...</p>
      </div>
    );
  }

  if (!profile || needsEmailVerification) {
    return <AuthScreen />;
  }

  // Focused drill-down screens (Quiz -> Lesson -> Course)
  if (selectedCourse && selectedLesson && takingQuiz) {
    return (
      <div className="min-h-screen bg-[#F8FAFC]">
        <QuizScreen
          lesson={selectedLesson}
          questions={selectedLessonQuizzes}
          studentId={profile.uid}
          onBack={() => setTakingQuiz(false)}
          onSubmitted={() => {
            void listStudentAttempts(profile.uid).then(setStudentAttempts);
          }}
        />
      </div>
    );
  }

  if (selectedCourse && selectedLesson) {
    return (
      <div className="min-h-screen bg-[#F8FAFC]">
        <LessonViewer
          course={selectedCourse}
          lesson={selectedLesson}
          quizzes={selectedLessonQuizzes}
          studentAttempts={studentAttempts}
          onBack={() => setSelectedLesson(null)}
          onStartQuiz={() => setTakingQuiz(true)}
        />
      </div>
    );
  }

  if (selectedCourse) {
    return (
      <div className="min-h-screen bg-[#F8FAFC]">
        <CourseDetailView
          course={selectedCourse}
          lessons={selectedCourseLessons}
          quizzes={courseQuizzes}
          loading={loadingCourseDetail}
          isTeacher={isTeacher}
          onBack={() => setSelectedCourse(null)}
          onSelectLesson={(lesson) => setSelectedLesson(lesson)}
          onAddLesson={
            isTeacher
              ? () => {
                  setTeacherSection('lessons');
                  setTeacherCourseId(selectedCourse.id);
                  setSelectedCourse(null);
                  setActiveTab('teacher');
                }
              : undefined
          }
          onDeleteLesson={
            isTeacher
              ? (lesson) => {
                  void deleteLessonCascade(lesson.id).then(() => loadCoreData());
                }
              : undefined
          }
        />
      </div>
    );
  }

  const tabs: Array<{ id: AppTab; label: string; icon: typeof BookOpen }> = isTeacher
    ? [
        { id: 'teacher', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'courses', label: 'Courses', icon: BookOpen },
        { id: 'live', label: 'Live Classes', icon: Video },
        { id: 'profile', label: 'Profile', icon: User },
      ]
    : [
        { id: 'courses', label: 'Courses', icon: BookOpen },
        { id: 'live', label: 'Live Classes', icon: Video },
        { id: 'profile', label: 'Profile', icon: User },
      ];

  const firstName = profile.fullName.split(' ')[0] || 'Student';

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      {/* Desktop Top Bar (3-zone contract) / Compact Mobile Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 pt-safe">
        <div className="max-w-6xl mx-auto px-4 h-14 lg:h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line brand title */}
          <button
            type="button"
            onClick={() => setActiveTab(isTeacher ? 'teacher' : 'courses')}
            className="text-lg font-bold tracking-tight text-slate-900 flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <GraduationCap className="w-5 h-5 text-[#1D4ED8]" />
            Crestline Academy
          </button>

          {/* Zone 2: Desktop concise nav links */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-semibold text-slate-600">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-1.5 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                    active
                      ? 'text-[#1D4ED8] border-[#1D4ED8]'
                      : 'text-slate-600 border-transparent hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single primary contextual button */}
          <div className="flex items-center shrink-0">
            {isTeacher ? (
              <button
                type="button"
                onClick={() => {
                  setTeacherSection('courses');
                  setActiveTab('teacher');
                }}
                className="min-h-[38px] px-4 rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] active:scale-[0.98] transition whitespace-nowrap shrink-0"
              >
                Manage Courses
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab('live')}
                className="min-h-[38px] px-4 rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] active:scale-[0.98] transition whitespace-nowrap shrink-0"
              >
                Live Schedule
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {activeTab === 'courses' && (
          <CoursesTab
            courses={courses}
            lessonCountByCourse={lessonCountByCourse}
            loading={loadingData}
            onSelectCourse={(c) => void openCourse(c)}
            userFirstName={firstName}
          />
        )}

        {activeTab === 'live' && (
          <LiveClassesTab
            liveClasses={liveClasses}
            courseById={courseById}
            loading={loadingData}
            onOpenLesson={(l) => void openLessonDirect(l)}
          />
        )}

        {activeTab === 'teacher' && isTeacher && (
          <TeacherDashboard
            teacher={profile}
            courses={courses}
            lessons={allLessons}
            initialSection={teacherSection}
            initialCourseId={teacherCourseId}
            onRefreshData={loadCoreData}
            onOpenCoursePreview={(c) => void openCourse(c)}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileTab
            profile={profile}
            attempts={studentAttempts}
            onProfileUpdated={refreshAuthAndProfile}
            onLogout={logout}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Tab Navigation (<= 15% aggregate sticky height with top bar) */}
      <nav
        aria-label="Primary navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div
          className={`grid h-16 items-center ${
            tabs.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
          }`}
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
                  active ? 'text-[#1D4ED8]' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 1.9} />
                <span className="text-[11px] font-semibold tracking-tight leading-none whitespace-nowrap">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AcademyApp />
      </AuthProvider>
    </ErrorBoundary>
  );
}
