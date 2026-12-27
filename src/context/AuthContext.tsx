import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { auth, googleProvider } from '../lib/firebase';
import { ensureUserProfile, fetchUserProfile } from '../lib/firestore-service';
import type { AcademyUser, UserRole } from '../lib/types';

interface AuthContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  profile: AcademyUser | null;
  needsEmailVerification: boolean;
  profileError: string | null;
  signInWithGoogle: (requestedRole: UserRole) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (input: {
    fullName: string;
    email: string;
    password: string;
    requestedRole: UserRole;
  }) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshAuthAndProfile: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const PENDING_ROLE_KEY = 'crestline_pending_requested_role';

function readPendingRole(): UserRole {
  try {
    return localStorage.getItem(PENDING_ROLE_KEY) === 'Teacher' ? 'Teacher' : 'Student';
  } catch {
    return 'Student';
  }
}

function savePendingRole(role: UserRole): void {
  try {
    localStorage.setItem(PENDING_ROLE_KEY, role);
  } catch {
    // Ignore storage errors
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<AcademyUser | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const syncProfile = useCallback(async (user: User, preferredRole?: UserRole) => {
    setProfileError(null);
    if (!user.emailVerified) {
      setProfile(null);
      return;
    }
    try {
      const roleToRequest = preferredRole ?? readPendingRole();
      const loaded = await ensureUserProfile({
        uid: user.uid,
        email: user.email ?? '',
        emailVerified: user.emailVerified,
        fullName: user.displayName || user.email?.split('@')[0] || 'Academy Member',
        profilePhoto: user.photoURL ?? '',
        requestedRole: roleToRequest,
      });
      setProfile(loaded);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to load user profile.');
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setProfileError(null);
        setAuthReady(true);
        return;
      }
      void syncProfile(user).finally(() => {
        setAuthReady(true);
      });
    });
    return unsubscribe;
  }, [syncProfile]);

  const signInWithGoogle = useCallback(
    async (requestedRole: UserRole) => {
      savePendingRole(requestedRole);
      const result = await signInWithPopup(auth, googleProvider);
      await syncProfile(result.user, requestedRole);
    },
    [syncProfile],
  );

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      const result = await signInWithEmailAndPassword(auth, email.trim(), password);
      await syncProfile(result.user);
    },
    [syncProfile],
  );

  const signUpWithEmail = useCallback(
    async (input: {
      fullName: string;
      email: string;
      password: string;
      requestedRole: UserRole;
    }) => {
      savePendingRole(input.requestedRole);
      const result = await createUserWithEmailAndPassword(auth, input.email.trim(), input.password);
      await updateProfile(result.user, { displayName: input.fullName.trim() });
      await sendEmailVerification(result.user);
      setFirebaseUser(result.user);
      await syncProfile(result.user, input.requestedRole);
    },
    [syncProfile],
  );

  const resendVerificationEmail = useCallback(async () => {
    if (auth.currentUser && !auth.currentUser.emailVerified) {
      await sendEmailVerification(auth.currentUser);
    }
  }, []);

  const refreshAuthAndProfile = useCallback(async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    const updatedUser = auth.currentUser;
    setFirebaseUser(updatedUser);
    if (updatedUser.emailVerified) {
      const existing = await fetchUserProfile(updatedUser.uid);
      if (existing) {
        setProfile(existing);
      } else {
        await syncProfile(updatedUser);
      }
    }
  }, [syncProfile]);

  const logout = useCallback(async () => {
    await signOut(auth);
    setProfile(null);
    setFirebaseUser(null);
    setProfileError(null);
  }, []);

  const needsEmailVerification = Boolean(firebaseUser && !firebaseUser.emailVerified);

  return (
    <AuthContext.Provider
      value={{
        authReady,
        firebaseUser,
        profile,
        needsEmailVerification,
        profileError,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        resendVerificationEmail,
        refreshAuthAndProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
