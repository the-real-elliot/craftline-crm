'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  browserLocalPersistence,
  onIdTokenChanged,
  setPersistence,
  type User as FirebaseUser,
} from 'firebase/auth';
import { getFirebaseAuth } from '@/lib/firebase/auth';
import { isFirebaseConfigured } from '@/lib/firebase/config';
import { mapFirebaseUser, type AuthUser, type UserProfile } from '@/lib/types/auth';
import { ensureUserProfile, getUserProfile, updateUserProfile } from '@/lib/services/user-service';
import { logoutUser } from '@/lib/services/auth-service';
import { clearPendingInviteId } from '@/lib/utils/invitations';

interface AuthContextValue {
  user: AuthUser | null;
  profile: UserProfile | null;
  loading: boolean;
  error: string | null;
  isConfigured: boolean;
  refreshUserAndProfile: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const configured = isFirebaseConfigured();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(configured);
  const [error, setError] = useState<string | null>(
    configured ? null : 'Firebase is not configured.'
  );

  const syncUserProfile = useCallback(async (firebaseUser: FirebaseUser) => {
    const mapped = mapFirebaseUser(firebaseUser);
    setUser(mapped);

    try {
      let userProfile = await getUserProfile(firebaseUser.uid);
      if (!userProfile) {
        userProfile = await ensureUserProfile({
          uid: firebaseUser.uid,
          email: firebaseUser.email ?? '',
          displayName: firebaseUser.displayName ?? firebaseUser.email?.split('@')[0] ?? 'User',
          photoURL: firebaseUser.photoURL,
          emailVerified: firebaseUser.emailVerified,
        });
      } else if (firebaseUser.emailVerified && userProfile.accountStatus === 'pending_verification') {
        await updateUserProfile(firebaseUser.uid, { accountStatus: 'active' });
        userProfile = { ...userProfile, accountStatus: 'active' };
      }
      setProfile(userProfile);
      setError(null);
    } catch (err) {
      setProfile(null);
      setError(err instanceof Error ? err.message : 'Unable to load user profile.');
    }
  }, []);

  useEffect(() => {
    const auth = getFirebaseAuth();
    if (!auth) {
      return;
    }

    let active = true;

    setPersistence(auth, browserLocalPersistence).catch(() => {
      // Persistence fallback handled by Firebase default
    });

    const unsubscribe = onIdTokenChanged(auth, async (firebaseUser) => {
      if (!active) return;

      if (!firebaseUser) {
        setUser(null);
        setProfile(null);
        setError(null);
        setLoading(false);
        return;
      }

      await syncUserProfile(firebaseUser);
      if (active) {
        setLoading(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [syncUserProfile]);

  const refreshUserAndProfile = useCallback(async () => {
    const auth = getFirebaseAuth();
    const currentUser = auth?.currentUser;
    if (!currentUser) return;

    await currentUser.reload();
    if (auth.currentUser) {
      if (auth.currentUser.emailVerified) {
        await auth.currentUser.getIdToken(true);
      }
      await syncUserProfile(auth.currentUser);
    }
  }, [syncUserProfile]);

  const logout = useCallback(async () => {
    clearPendingInviteId();
    await logoutUser();
    setUser(null);
    setProfile(null);
  }, []);

  return (
    <AuthContext
      value={{
        user,
        profile,
        loading,
        error,
        isConfigured: configured,
        refreshUserAndProfile,
        logout,
      }}
    >
      {children}
    </AuthContext>
  );
}

export function useAuthContext(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuthContext must be used within AuthProvider');
  }
  return ctx;
}
