import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { ACADEMY_ASSETS } from './media';
import type {
  AcademyUser,
  Course,
  Lesson,
  LessonType,
  QuizAttempt,
  QuizOptionKey,
  QuizQuestion,
  UserRole,
} from './types';
import { BOOTSTRAPPED_ADMIN_EMAIL } from './types';
import {
  cleanText,
  extractPdfFileId,
  isValidHttpUrl,
  isValidLessonFileUrl,
  isValidThumbnailUrl,
  LIMITS,
  PDF_FILE_PREFIX,
} from './validation';

function bytesToBase64(bytes: Uint8Array): string {
  const sliceSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += sliceSize) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + sliceSize)));
  }
  return btoa(parts.join(''));
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function mapUser(id: string, data: Record<string, unknown>): AcademyUser {
  return {
    id,
    uid: String(data.uid ?? id),
    email: String(data.email ?? ''),
    fullName: String(data.fullName ?? 'Academy Member'),
    role: data.role === 'Teacher' ? 'Teacher' : 'Student',
    is_admin: Boolean(data.is_admin),
    requestedRole: data.requestedRole === 'Teacher' ? 'Teacher' : 'Student',
    profilePhoto: String(data.profilePhoto ?? ''),
    createdAt: (data.createdAt as AcademyUser['createdAt']) ?? null,
    updatedAt: (data.updatedAt as AcademyUser['updatedAt']) ?? null,
  };
}

function mapCourse(id: string, data: Record<string, unknown>): Course {
  return {
    id,
    title: String(data.title ?? ''),
    subject: String(data.subject ?? ''),
    description: String(data.description ?? ''),
    thumbnailUrl: String(data.thumbnailUrl ?? ''),
    createdBy: String(data.createdBy ?? ''),
    createdByName: String(data.createdByName ?? 'Academy Faculty'),
    createdAt: (data.createdAt as Course['createdAt']) ?? null,
    updatedAt: (data.updatedAt as Course['updatedAt']) ?? null,
  };
}

function mapLesson(id: string, data: Record<string, unknown>): Lesson {
  const rawType = String(data.type ?? 'PDF Note');
  const type: LessonType =
    rawType === 'Recorded Video' || rawType === 'Live Class' ? rawType : 'PDF Note';
  return {
    id,
    courseId: String(data.courseId ?? ''),
    title: String(data.title ?? ''),
    chapterName: String(data.chapterName ?? ''),
    type,
    fileUrl: String(data.fileUrl ?? ''),
    fileName: String(data.fileName ?? ''),
    externalUrl: String(data.externalUrl ?? ''),
    scheduledAt: String(data.scheduledAt ?? ''),
    sortOrder: Number.isFinite(Number(data.sortOrder)) ? Math.round(Number(data.sortOrder)) : 0,
    createdBy: String(data.createdBy ?? ''),
    createdAt: (data.createdAt as Lesson['createdAt']) ?? null,
    updatedAt: (data.updatedAt as Lesson['updatedAt']) ?? null,
  };
}

function mapQuiz(id: string, data: Record<string, unknown>): QuizQuestion {
  const rawAnswer = String(data.correctAnswer ?? 'A');
  const correctAnswer: QuizOptionKey =
    rawAnswer === 'B' || rawAnswer === 'C' || rawAnswer === 'D' ? rawAnswer : 'A';
  return {
    id,
    lessonId: String(data.lessonId ?? ''),
    courseId: String(data.courseId ?? ''),
    questionText: String(data.questionText ?? ''),
    optionA: String(data.optionA ?? ''),
    optionB: String(data.optionB ?? ''),
    optionC: String(data.optionC ?? ''),
    optionD: String(data.optionD ?? ''),
    correctAnswer,
    createdBy: String(data.createdBy ?? ''),
    createdAt: (data.createdAt as QuizQuestion['createdAt']) ?? null,
    updatedAt: (data.updatedAt as QuizQuestion['updatedAt']) ?? null,
  };
}

function mapAttempt(id: string, data: Record<string, unknown>): QuizAttempt {
  const rawSelected = String(data.selectedAnswer ?? 'A');
  const selectedAnswer: QuizOptionKey =
    rawSelected === 'B' || rawSelected === 'C' || rawSelected === 'D' ? rawSelected : 'A';
  return {
    id,
    studentId: String(data.studentId ?? ''),
    quizId: String(data.quizId ?? ''),
    lessonId: String(data.lessonId ?? ''),
    courseId: String(data.courseId ?? ''),
    selectedAnswer,
    isCorrect: Boolean(data.isCorrect),
    submittedAt: (data.submittedAt as QuizAttempt['submittedAt']) ?? null,
  };
}

// -----------------------------------------------------------------------------
// Users
// -----------------------------------------------------------------------------
export async function fetchUserProfile(uid: string): Promise<AcademyUser | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return mapUser(snap.id, snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function ensureUserProfile(input: {
  uid: string;
  email: string;
  emailVerified: boolean;
  fullName: string;
  profilePhoto: string;
  requestedRole: UserRole;
}): Promise<AcademyUser | null> {
  const existing = await fetchUserProfile(input.uid);
  if (existing) {
    // If bootstrapped admin has verified email but profile wasn't elevated yet, upgrade via admin update rule.
    if (
      input.emailVerified &&
      input.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL &&
      (existing.role !== 'Teacher' || !existing.is_admin)
    ) {
      await updateUserAccountByAdmin(existing.id, {
        role: 'Teacher',
        is_admin: true,
        fullName: existing.fullName,
      });
      return {
        ...existing,
        role: 'Teacher',
        is_admin: true,
      };
    }
    return existing;
  }

  if (!input.emailVerified) {
    return null;
  }

  const isBootstrapOwner = input.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;
  const safeName = cleanText(input.fullName || input.email.split('@')[0] || 'Student', LIMITS.FULL_NAME_MAX);
  const safePhoto = isValidHttpUrl(input.profilePhoto) ? input.profilePhoto.trim().slice(0, LIMITS.URL_SHORT_MAX) : '';

  const payload = {
    uid: input.uid,
    email: cleanText(input.email.toLowerCase(), LIMITS.EMAIL_MAX),
    fullName: safeName,
    role: isBootstrapOwner ? 'Teacher' : 'Student',
    is_admin: isBootstrapOwner,
    requestedRole: isBootstrapOwner ? 'Teacher' : input.requestedRole,
    profilePhoto: safePhoto,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', input.uid), payload);
    const created = await fetchUserProfile(input.uid);
    return created;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${input.uid}`);
  }
}

export async function updateOwnProfile(
  uid: string,
  updates: { fullName: string; profilePhoto: string; requestedRole: UserRole },
): Promise<void> {
  const safeName = cleanText(updates.fullName, LIMITS.FULL_NAME_MAX);
  if (!safeName) {
    throw new Error('Full name is required.');
  }
  const safePhoto = updates.profilePhoto.trim();
  if (safePhoto && !isValidHttpUrl(safePhoto)) {
    throw new Error('Profile photo must be a valid http(s) URL.');
  }
  try {
    await updateDoc(doc(db, 'users', uid), {
      fullName: safeName,
      profilePhoto: safePhoto.slice(0, LIMITS.URL_SHORT_MAX),
      requestedRole: updates.requestedRole,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function listAllUsersAdmin(): Promise<AcademyUser[]> {
  try {
    const q = query(collection(db, 'users'), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapUser(d.id, d.data()))
      .sort((a, b) => {
        if (a.role !== b.role) return a.role === 'Teacher' ? -1 : 1;
        return a.fullName.localeCompare(b.fullName);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function updateUserAccountByAdmin(
  targetUid: string,
  updates: { role: UserRole; is_admin: boolean; fullName: string },
): Promise<void> {
  const safeName = cleanText(updates.fullName, LIMITS.FULL_NAME_MAX);
  if (!safeName) {
    throw new Error('Full name cannot be empty.');
  }
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      role: updates.role,
      is_admin: updates.is_admin,
      fullName: safeName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
  }
}

// -----------------------------------------------------------------------------
// Courses
// -----------------------------------------------------------------------------
export async function listCourses(): Promise<Course[]> {
  try {
    const q = query(collection(db, 'courses'), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapCourse(d.id, d.data()))
      .sort((a, b) => a.title.localeCompare(b.title));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'courses');
  }
}

export async function createCourse(input: {
  title: string;
  subject: string;
  description: string;
  thumbnailUrl: string;
  createdBy: string;
  createdByName: string;
}): Promise<string> {
  const title = cleanText(input.title, LIMITS.COURSE_TITLE_MAX);
  const subject = cleanText(input.subject, LIMITS.SUBJECT_MAX);
  const description = cleanText(input.description, LIMITS.DESCRIPTION_MAX);
  const thumbnailUrl = input.thumbnailUrl.trim();
  if (!title || !subject) {
    throw new Error('Course title and subject are required.');
  }
  if (!isValidThumbnailUrl(thumbnailUrl)) {
    throw new Error('Thumbnail URL must be a valid https:// URL or academy cover.');
  }
  const refDoc = doc(collection(db, 'courses'));
  try {
    await setDoc(refDoc, {
      title,
      subject,
      description,
      thumbnailUrl: thumbnailUrl.slice(0, LIMITS.URL_SHORT_MAX),
      createdBy: input.createdBy,
      createdByName: cleanText(input.createdByName || 'Academy Faculty', LIMITS.FULL_NAME_MAX),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return refDoc.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `courses/${refDoc.id}`);
  }
}

export async function updateCourse(
  courseId: string,
  input: {
    title: string;
    subject: string;
    description: string;
    thumbnailUrl: string;
    createdByName: string;
  },
): Promise<void> {
  const title = cleanText(input.title, LIMITS.COURSE_TITLE_MAX);
  const subject = cleanText(input.subject, LIMITS.SUBJECT_MAX);
  const description = cleanText(input.description, LIMITS.DESCRIPTION_MAX);
  const thumbnailUrl = input.thumbnailUrl.trim();
  if (!title || !subject) {
    throw new Error('Course title and subject are required.');
  }
  if (!isValidThumbnailUrl(thumbnailUrl)) {
    throw new Error('Thumbnail URL must be a valid https:// URL or academy cover.');
  }
  try {
    await updateDoc(doc(db, 'courses', courseId), {
      title,
      subject,
      description,
      thumbnailUrl: thumbnailUrl.slice(0, LIMITS.URL_SHORT_MAX),
      createdByName: cleanText(input.createdByName || 'Academy Faculty', LIMITS.FULL_NAME_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `courses/${courseId}`);
  }
}

export async function deleteCourseCascade(courseId: string): Promise<void> {
  let quizSnap;
  try {
    quizSnap = await getDocs(
      query(collection(db, 'quizzes'), where('courseId', '==', courseId), limit(200)),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'quizzes');
  }

  let lessonSnap;
  try {
    lessonSnap = await getDocs(
      query(collection(db, 'lessons'), where('courseId', '==', courseId), limit(200)),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'lessons');
  }

  const pdfFileIds = lessonSnap.docs
    .map((d) => extractPdfFileId(String(d.data().fileUrl ?? '')))
    .filter((id): id is string => Boolean(id));

  try {
    const batch = writeBatch(db);
    quizSnap.docs.forEach((d) => batch.delete(d.ref));
    lessonSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'courses', courseId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `courses/${courseId}`);
  }

  for (const fileId of pdfFileIds) {
    await deletePdfFileById(fileId);
  }
}

// -----------------------------------------------------------------------------
// Lessons
// -----------------------------------------------------------------------------
export async function listLessonsByCourse(courseId: string): Promise<Lesson[]> {
  try {
    const q = query(
      collection(db, 'lessons'),
      where('courseId', '==', courseId),
      limit(150),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapLesson(d.id, d.data()))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.chapterName.localeCompare(b.chapterName));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'lessons');
  }
}

export async function listAllLiveClasses(): Promise<Lesson[]> {
  try {
    const q = query(
      collection(db, 'lessons'),
      where('type', '==', 'Live Class'),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapLesson(d.id, d.data()))
      .sort((a, b) => {
        const tA = a.scheduledAt ? new Date(a.scheduledAt).getTime() : Number.MAX_SAFE_INTEGER;
        const tB = b.scheduledAt ? new Date(b.scheduledAt).getTime() : Number.MAX_SAFE_INTEGER;
        return tA - tB;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'lessons');
  }
}

export async function listAllLessons(): Promise<Lesson[]> {
  try {
    const q = query(collection(db, 'lessons'), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapLesson(d.id, d.data()))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.title.localeCompare(b.title));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'lessons');
  }
}

export async function createLesson(input: {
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
}): Promise<string> {
  const title = cleanText(input.title, LIMITS.LESSON_TITLE_MAX);
  const chapterName = cleanText(input.chapterName, LIMITS.CHAPTER_NAME_MAX);
  if (!input.courseId || !title || !chapterName) {
    throw new Error('Course, chapter name, and lesson title are required.');
  }
  const fileUrl = input.fileUrl.trim();
  const externalUrl = input.externalUrl.trim();
  if (!isValidLessonFileUrl(fileUrl)) {
    throw new Error('PDF file URL must be an uploaded PDF or begin with http:// or https://.');
  }
  if (!isValidHttpUrl(externalUrl)) {
    throw new Error('External link must begin with http:// or https://.');
  }
  const sortOrder = Math.max(
    LIMITS.SORT_ORDER_MIN,
    Math.min(LIMITS.SORT_ORDER_MAX, Math.round(Number(input.sortOrder) || 0)),
  );
  const refDoc = doc(collection(db, 'lessons'));
  try {
    await setDoc(refDoc, {
      courseId: input.courseId,
      title,
      chapterName,
      type: input.type,
      fileUrl: fileUrl.slice(0, LIMITS.URL_LONG_MAX),
      fileName: cleanText(input.fileName, LIMITS.FILE_NAME_MAX),
      externalUrl: externalUrl.slice(0, LIMITS.URL_LONG_MAX),
      scheduledAt: cleanText(input.scheduledAt, LIMITS.SCHEDULED_AT_MAX),
      sortOrder,
      createdBy: input.createdBy,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return refDoc.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `lessons/${refDoc.id}`);
  }
}

export async function deleteLessonCascade(lessonId: string): Promise<void> {
  let pdfFileId: string | null = null;
  try {
    const lessonSnap = await getDoc(doc(db, 'lessons', lessonId));
    if (lessonSnap.exists()) {
      pdfFileId = extractPdfFileId(String(lessonSnap.data().fileUrl ?? ''));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `lessons/${lessonId}`);
  }

  let quizSnap;
  try {
    quizSnap = await getDocs(
      query(collection(db, 'quizzes'), where('lessonId', '==', lessonId), limit(100)),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'quizzes');
  }

  try {
    const batch = writeBatch(db);
    quizSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'lessons', lessonId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `lessons/${lessonId}`);
  }

  if (pdfFileId) {
    await deletePdfFileById(pdfFileId);
  }
}

async function deletePdfFileById(fileId: string): Promise<void> {
  try {
    const chunkSnap = await getDocs(
      query(collection(db, 'pdf_files', fileId, 'chunks'), limit(LIMITS.PDF_MAX_CHUNKS + 5)),
    );
    const batch = writeBatch(db);
    chunkSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'pdf_files', fileId));
    await batch.commit();
  } catch {
    // Non-fatal cleanup error; lesson deletion already succeeded.
  }
}

export async function uploadLessonPdf(
  courseId: string,
  file: File,
  teacherUid: string,
  onProgress?: (percent: number) => void,
): Promise<{ fileUrl: string; fileName: string; sizeBytes: number }> {
  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!isPdf) {
    throw new Error('Please choose a PDF file (.pdf).');
  }
  if (file.size === 0) {
    throw new Error('The selected PDF file is empty.');
  }
  if (file.size > LIMITS.PDF_MAX_BYTES) {
    throw new Error(
      'This PDF is larger than 5 MB. Upload it to Google Drive and paste the share link below.',
    );
  }

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const chunkCount = Math.ceil(bytes.length / LIMITS.PDF_CHUNK_BYTES);
  if (chunkCount > LIMITS.PDF_MAX_CHUNKS) {
    throw new Error(
      'This PDF is too large for direct upload. Please paste a Google Drive or HTTPS link below.',
    );
  }

  const safeName = cleanText(file.name || 'lesson.pdf', LIMITS.FILE_NAME_MAX);
  const fileRef = doc(collection(db, 'pdf_files'));

  onProgress?.(5);
  try {
    await setDoc(fileRef, {
      courseId,
      fileName: safeName,
      contentType: 'application/pdf',
      sizeBytes: bytes.length,
      chunkCount,
      createdBy: teacherUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `pdf_files/${fileRef.id}`);
  }

  const createdChunks: string[] = [];
  try {
    for (let i = 0; i < chunkCount; i++) {
      const start = i * LIMITS.PDF_CHUNK_BYTES;
      const end = Math.min(start + LIMITS.PDF_CHUNK_BYTES, bytes.length);
      const data = bytesToBase64(bytes.subarray(start, end));
      const chunkId = `chunk-${i}`;
      await setDoc(doc(db, 'pdf_files', fileRef.id, 'chunks', chunkId), {
        index: i,
        data,
      });
      createdChunks.push(chunkId);
      onProgress?.(Math.round(((i + 1) / chunkCount) * 95) + 5);
    }
  } catch (error) {
    // Roll back partial upload so no orphaned chunks remain.
    try {
      const batch = writeBatch(db);
      createdChunks.forEach((cid) => batch.delete(doc(db, 'pdf_files', fileRef.id, 'chunks', cid)));
      batch.delete(fileRef);
      await batch.commit();
    } catch {
      // Ignore rollback errors
    }
    handleFirestoreError(error, OperationType.CREATE, `pdf_files/${fileRef.id}/chunks`);
  }

  return {
    fileUrl: `${PDF_FILE_PREFIX}${fileRef.id}`,
    fileName: safeName,
    sizeBytes: bytes.length,
  };
}

export async function loadPdfBlob(
  fileId: string,
): Promise<{ blob: Blob; fileName: string; sizeBytes: number }> {
  let metaSnap;
  try {
    metaSnap = await getDoc(doc(db, 'pdf_files', fileId));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `pdf_files/${fileId}`);
  }
  if (!metaSnap.exists()) {
    throw new Error('This PDF file could not be found. It may have been removed.');
  }
  const meta = metaSnap.data();

  let chunkSnap;
  try {
    chunkSnap = await getDocs(
      query(collection(db, 'pdf_files', fileId, 'chunks'), limit(LIMITS.PDF_MAX_CHUNKS + 5)),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `pdf_files/${fileId}/chunks`);
  }

  const ordered = chunkSnap.docs
    .map((d) => ({
      index: Number(d.data().index ?? 0),
      data: String(d.data().data ?? ''),
    }))
    .sort((a, b) => a.index - b.index);

  if (ordered.length === 0) {
    throw new Error('PDF data is incomplete or unavailable.');
  }

  const byteParts = ordered.map((c) => base64ToBytes(c.data));
  const totalLength = byteParts.reduce((sum, part) => sum + part.byteLength, 0);
  const combined = new Uint8Array(totalLength);
  let offset = 0;
  for (const part of byteParts) {
    combined.set(part, offset);
    offset += part.byteLength;
  }

  return {
    blob: new Blob([combined], { type: 'application/pdf' }),
    fileName: String(meta.fileName ?? 'document.pdf'),
    sizeBytes: Number(meta.sizeBytes ?? totalLength),
  };
}

// -----------------------------------------------------------------------------
// Quizzes
// -----------------------------------------------------------------------------
export async function listQuizzesByLesson(lessonId: string): Promise<QuizQuestion[]> {
  try {
    const q = query(
      collection(db, 'quizzes'),
      where('lessonId', '==', lessonId),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapQuiz(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'quizzes');
  }
}

export async function listQuizzesByCourse(courseId: string): Promise<QuizQuestion[]> {
  try {
    const q = query(
      collection(db, 'quizzes'),
      where('courseId', '==', courseId),
      limit(200),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapQuiz(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'quizzes');
  }
}

export async function createQuizQuestion(input: {
  lessonId: string;
  courseId: string;
  questionText: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctAnswer: QuizOptionKey;
  createdBy: string;
}): Promise<string> {
  const questionText = cleanText(input.questionText, LIMITS.QUESTION_MAX);
  const optionA = cleanText(input.optionA, LIMITS.OPTION_MAX);
  const optionB = cleanText(input.optionB, LIMITS.OPTION_MAX);
  const optionC = cleanText(input.optionC, LIMITS.OPTION_MAX);
  const optionD = cleanText(input.optionD, LIMITS.OPTION_MAX);
  if (!input.lessonId || !input.courseId || !questionText || !optionA || !optionB || !optionC || !optionD) {
    throw new Error('Please fill in the question and all four options.');
  }
  const refDoc = doc(collection(db, 'quizzes'));
  try {
    await setDoc(refDoc, {
      lessonId: input.lessonId,
      courseId: input.courseId,
      questionText,
      optionA,
      optionB,
      optionC,
      optionD,
      correctAnswer: input.correctAnswer,
      createdBy: input.createdBy,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return refDoc.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `quizzes/${refDoc.id}`);
  }
}

export async function deleteQuizQuestion(quizId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'quizzes', quizId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `quizzes/${quizId}`);
  }
}

// -----------------------------------------------------------------------------
// Quiz Attempts
// -----------------------------------------------------------------------------
export async function submitQuizAttemptsBatch(
  studentId: string,
  answers: Array<{
    quiz: QuizQuestion;
    selectedAnswer: QuizOptionKey;
  }>,
): Promise<Array<{ quizId: string; selectedAnswer: QuizOptionKey; isCorrect: boolean }>> {
  const batch = writeBatch(db);
  const results: Array<{ quizId: string; selectedAnswer: QuizOptionKey; isCorrect: boolean }> = [];

  for (const item of answers) {
    const isCorrect = item.quiz.correctAnswer === item.selectedAnswer;
    const refDoc = doc(collection(db, 'quiz_attempts'));
    batch.set(refDoc, {
      studentId,
      quizId: item.quiz.id,
      lessonId: item.quiz.lessonId,
      courseId: item.quiz.courseId,
      selectedAnswer: item.selectedAnswer,
      isCorrect,
      submittedAt: serverTimestamp(),
    });
    results.push({
      quizId: item.quiz.id,
      selectedAnswer: item.selectedAnswer,
      isCorrect,
    });
  }

  try {
    await batch.commit();
    return results;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'quiz_attempts');
  }
}

export async function listStudentAttempts(studentId: string): Promise<QuizAttempt[]> {
  try {
    const q = query(
      collection(db, 'quiz_attempts'),
      where('studentId', '==', studentId),
      limit(200),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapAttempt(d.id, d.data()))
      .sort((a, b) => (b.submittedAt?.toMillis() ?? 0) - (a.submittedAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'quiz_attempts');
  }
}

// -----------------------------------------------------------------------------
// One-time sample curriculum loader (explicit teacher click, 10 docs total)
// -----------------------------------------------------------------------------
export async function seedSampleCurriculum(teacher: {
  uid: string;
  fullName: string;
}): Promise<void> {
  const batch = writeBatch(db);
  const now = new Date();
  const inTwoHours = new Date(now.getTime() + 2 * 60 * 60 * 1000).toISOString();
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();

  const mathCourseRef = doc(db, 'courses', 'sample-calculus-foundations');
  const physicsCourseRef = doc(db, 'courses', 'sample-optics-and-waves');
  const csCourseRef = doc(db, 'courses', 'sample-python-algorithms');

  batch.set(mathCourseRef, {
    title: 'Calculus Foundations',
    subject: 'Mathematics',
    description:
      'Limits, derivatives, and integration techniques structured with worked PDF worksheets and weekly problem-solving sessions.',
    thumbnailUrl: ACADEMY_ASSETS.courses[0].url,
    createdBy: teacher.uid,
    createdByName: cleanText(teacher.fullName, LIMITS.FULL_NAME_MAX),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(physicsCourseRef, {
    title: 'Optics & Wave Physics',
    subject: 'Physics',
    description:
      'Explore reflection, refraction, prism dispersion, and interference through recorded demonstrations and live Q&A classes.',
    thumbnailUrl: ACADEMY_ASSETS.courses[1].url,
    createdBy: teacher.uid,
    createdByName: cleanText(teacher.fullName, LIMITS.FULL_NAME_MAX),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(csCourseRef, {
    title: 'Algorithms & Problem Solving',
    subject: 'Computer Science',
    description:
      'Core data structures, time complexity intuition, and interview-ready practice exercises taught step by step.',
    thumbnailUrl: ACADEMY_ASSETS.courses[2].url,
    createdBy: teacher.uid,
    createdByName: cleanText(teacher.fullName, LIMITS.FULL_NAME_MAX),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const lessonPdfRef = doc(db, 'lessons', 'sample-math-limits-notes');
  const lessonVideoRef = doc(db, 'lessons', 'sample-physics-prism-video');
  const lessonLive1Ref = doc(db, 'lessons', 'sample-math-live-clinic');
  const lessonLive2Ref = doc(db, 'lessons', 'sample-cs-live-workshop');

  batch.set(lessonPdfRef, {
    courseId: mathCourseRef.id,
    title: 'Limits & Continuity Summary Sheet',
    chapterName: 'Chapter 1: Limits',
    type: 'PDF Note',
    fileUrl: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
    fileName: 'Chapter1_Limits_Continuity.pdf',
    externalUrl: '',
    scheduledAt: '',
    sortOrder: 1,
    createdBy: teacher.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(lessonVideoRef, {
    courseId: physicsCourseRef.id,
    title: 'Snell’s Law & Prism Refraction',
    chapterName: 'Chapter 1: Geometric Optics',
    type: 'Recorded Video',
    fileUrl: '',
    fileName: '',
    externalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    scheduledAt: '',
    sortOrder: 1,
    createdBy: teacher.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(lessonLive1Ref, {
    courseId: mathCourseRef.id,
    title: 'Weekly Derivatives Problem Clinic',
    chapterName: 'Chapter 2: Derivatives',
    type: 'Live Class',
    fileUrl: '',
    fileName: '',
    externalUrl: 'https://meet.google.com/',
    scheduledAt: inTwoHours,
    sortOrder: 2,
    createdBy: teacher.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(lessonLive2Ref, {
    courseId: csCourseRef.id,
    title: 'Binary Search & Recursion Lab',
    chapterName: 'Chapter 1: Searching',
    type: 'Live Class',
    fileUrl: '',
    fileName: '',
    externalUrl: 'https://meet.google.com/',
    scheduledAt: tomorrow,
    sortOrder: 1,
    createdBy: teacher.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const q1Ref = doc(db, 'quizzes', 'sample-quiz-limits-1');
  const q2Ref = doc(db, 'quizzes', 'sample-quiz-limits-2');
  const q3Ref = doc(db, 'quizzes', 'sample-quiz-optics-1');

  batch.set(q1Ref, {
    lessonId: lessonPdfRef.id,
    courseId: mathCourseRef.id,
    questionText: 'What is the limit of (sin x) / x as x approaches 0 (in radians)?',
    optionA: '0',
    optionB: '1',
    optionC: 'Infinity',
    optionD: 'Undefined',
    correctAnswer: 'B',
    createdBy: teacher.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(q2Ref, {
    lessonId: lessonPdfRef.id,
    courseId: mathCourseRef.id,
    questionText: 'For a function f(x) to be continuous at x = a, which condition must hold?',
    optionA: 'f(a) must be zero',
    optionB: 'f(x) must be linear near a',
    optionC: 'The limit as x approaches a equals f(a)',
    optionD: 'The derivative at a must be positive',
    correctAnswer: 'C',
    createdBy: teacher.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(q3Ref, {
    lessonId: lessonVideoRef.id,
    courseId: physicsCourseRef.id,
    questionText: 'When light passes from air into glass at an angle, it bends:',
    optionA: 'Toward the normal line',
    optionB: 'Away from the normal line',
    optionC: 'Parallel to the surface',
    optionD: 'It never changes direction',
    correctAnswer: 'A',
    createdBy: teacher.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'sample_curriculum');
  }
}
