import type { User as FirebaseUser } from 'firebase/auth';
import type { ThemeMode } from '@/lib/theme/theme-config';

export interface AuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  emailVerified: boolean;
}

export type AccountStatus = 'active' | 'pending_verification';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string | null;
  accountStatus: AccountStatus;
  onboardingComplete: boolean;
  onboardingStep: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserPreferences {
  theme: ThemeMode;
  sidebarCollapsed: boolean;
  lastWorkspaceId: string | null;
  lastOrganizationId: string | null;
  notificationSettings: {
    emailUpdates: boolean;
    inAppAlerts: boolean;
  };
  updatedAt: Date;
}

export interface AuthState {
  user: AuthUser | null;
  profile: UserProfile | null;
  loading: boolean;
  error: string | null;
}

export type AuthAction = 'login' | 'register' | 'logout' | 'reset-password' | 'verify-email';

export function mapFirebaseUser(firebaseUser: FirebaseUser): AuthUser {
  return {
    uid: firebaseUser.uid,
    email: firebaseUser.email,
    displayName: firebaseUser.displayName,
    photoURL: firebaseUser.photoURL,
    emailVerified: firebaseUser.emailVerified,
  };
}
