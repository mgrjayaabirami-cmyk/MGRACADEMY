# Crestline Academy Firestore Security Specification

## 1. Data Invariants
1. **Identity & Privilege Isolation**: No user may self-assign `role: "Teacher"` or `is_admin: true` during account creation unless their verified email matches the bootstrapped academy owner (`mgrjayaabirami@gmail.com`). Users cannot modify their own `role`, `is_admin`, `uid`, `email`, or `createdAt`.
2. **PII Protection**: `/users/{userId}` documents contain `email`. Read (`get`) is strictly limited to the account owner (`userId == request.auth.uid`) or a verified admin (`isAdmin()`). List queries are restricted to `isAdmin()` or `resource.data.uid == request.auth.uid`.
3. **Role-Gated Content Authoring**: Only verified Teachers (`isTeacher()`, which includes verified Admins) may create, update, or delete `/courses`, `/lessons`, and `/quizzes`.
4. **Relational Integrity**:
   - Every `/lessons/{lessonId}` must reference an existing `/courses/{courseId}` on create.
   - Every `/quizzes/{quizId}` must reference an existing `/lessons/{lessonId}` whose `courseId` matches the quiz's `courseId` on create.
   - Every `/quiz_attempts/{attemptId}` must reference an existing `/quizzes/{quizId}` whose `lessonId` and `courseId` match the attempt on create.
5. **Tamper-Proof Quiz Grading**: On `/quiz_attempts` create, `isCorrect` must equal `(get(quiz).data.correctAnswer == selectedAnswer)`. Attempts are strictly immutable (`allow update: if false`).
6. **Temporal & Schema Integrity**: All `createdAt`, `updatedAt`, and `submittedAt` fields must equal `request.time`. All documents enforce strict `keys().hasAll(...) && keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` on update, strict `.size()` bounds on every string, and safe URL regexes (`https?://` or bundled asset paths for course thumbnails).

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Privilege Escalation (Self-Assign Teacher)**:
   `POST /users/student1` with `{"uid":"student1","email":"s@example.com","fullName":"Eve","role":"Teacher","is_admin":false,"requestedRole":"Teacher","profilePhoto":"","createdAt":"server","updatedAt":"server"}` → **PERMISSION_DENIED**
2. **Privilege Escalation (Self-Assign Admin)**:
   `PATCH /users/student1` with `{"is_admin":true,"updatedAt":"server"}` → **PERMISSION_DENIED**
3. **Email Spoofing Attack**:
   Unverified token (`email_verified: false`) claiming `email: "mgrjayaabirami@gmail.com"` attempting `POST /courses/c1` → **PERMISSION_DENIED**
4. **Shadow Field Injection on User Create**:
   `POST /users/student1` adding `"isVerified": true` → **PERMISSION_DENIED**
5. **PII Scrape Attempt**:
   Student executing `LIST /users` without `uid == auth.uid` → **PERMISSION_DENIED**
6. **Student Creating Course**:
   Student executing `POST /courses/c99` → **PERMISSION_DENIED**
7. **Orphaned Lesson**:
   Teacher executing `POST /lessons/l99` with `courseId: "does_not_exist"` → **PERMISSION_DENIED**
8. **XSS URL Injection**:
   Teacher executing `POST /lessons/l1` with `externalUrl: "javascript:alert(1)"` → **PERMISSION_DENIED**
9. **Mismatched Quiz Parent**:
   Teacher executing `POST /quizzes/q1` where `courseId` does not match `lessons/{lessonId}.courseId` → **PERMISSION_DENIED**
10. **Forged Quiz Score**:
    Student executing `POST /quiz_attempts/a1` with `selectedAnswer: "B"`, `isCorrect: true` when `quiz.correctAnswer == "A"` → **PERMISSION_DENIED**
11. **Attempt Impersonation**:
    Student A executing `POST /quiz_attempts/a2` with `studentId: "studentB"` → **PERMISSION_DENIED**
12. **Resource Poisoning (Oversized ID / String)**:
    Teacher executing `POST /courses/<200-char-id>` or `title` with 2,000 characters → **PERMISSION_DENIED**
