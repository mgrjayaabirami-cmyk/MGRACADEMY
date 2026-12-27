import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'Teacher' | 'Student';
export type LessonType = 'PDF Note' | 'Recorded Video' | 'Live Class';
export type QuizOptionKey = 'A' | 'B' | 'C' | 'D';

export interface AcademyUser {
  id: string;
  uid: string;
  email: string;
  fullName: string;
  role: UserRole;
  is_admin: boolean;
  requestedRole: UserRole;
  profilePhoto: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Course {
  id: string;
  title: string;
  subject: string;
  description: string;
  thumbnailUrl: string;
  createdBy: string;
  createdByName: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Lesson {
  id: string;
  courseId: string;
  title: string;
  chapterName: string;
  type: LessonType;
  fileUrl: string;
  fileName: string;
  externalUrl: string;
  scheduledAt: string;
  sortOrder: number;
  createdBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface QuizQuestion {
  id: string;
  lessonId: string;
  courseId: string;
  questionText: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctAnswer: QuizOptionKey;
  createdBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface QuizAttempt {
  id: string;
  studentId: string;
  quizId: string;
  lessonId: string;
  courseId: string;
  selectedAnswer: QuizOptionKey;
  isCorrect: boolean;
  submittedAt: Timestamp | null;
}

export const BOOTSTRAPPED_ADMIN_EMAIL = 'mgrjayaabirami@gmail.com';
