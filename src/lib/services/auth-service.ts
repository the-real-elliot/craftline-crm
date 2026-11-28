import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
  reauthenticateWithCredential,
  EmailAuthProvider,
  deleteUser,
  type User,
} from 'firebase/auth';
import { requireFirebaseAuth } from '@/lib/firebase/auth';
import { AppError, getAuthErrorMessage, getFirestoreErrorMessage } from '@/lib/utils/errors';
import { deleteUserRecords, ensureUserProfile, updateUserProfile } from './user-service';

function extractFirebaseCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error && typeof (error as { code: unknown }).code === 'string') {
    return (error as { code: string }).code;
  }
  return 'unknown';
}

export interface RegisterResult {
  user: User;
  verificationSent: boolean;
  profileSynced: boolean;
}

export async function registerWithEmail(
  email: string,
  password: string,
  displayName: string
): Promise<RegisterResult> {
  const auth = requireFirebaseAuth();
  let user: User;

  try {
    const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
    user = credential.user;
  } catch (error) {
    const code = extractFirebaseCode(error);
    throw new AppError(getAuthErrorMessage(code), code, 400);
  }

  try {
    await updateProfile(user, { displayName: displayName.trim() });
  } catch {
    // Non-fatal: profile display name will still be stored in Firestore
  }

  let verificationSent = false;
  try {
    await sendEmailVerification(user);
    verificationSent = true;
  } catch {
    // Non-fatal: user can resend verification email on /verify-email
  }

  let profileSynced = false;
  try {
    await ensureUserProfile({
      uid: user.uid,
      email: user.email ?? email.trim(),
      displayName: displayName.trim(),
      photoURL: user.photoURL,
      emailVerified: user.emailVerified,
    });
    profileSynced = true;
  } catch (error) {
    const code = extractFirebaseCode(error);
    if (code === 'permission-denied') {
      throw new AppError(
        'Account created, but Firestore profile creation was denied by Security Rules. Deploy firestore.rules and sign in again.',
        code,
        403
      );
    }
    throw new AppError(getFirestoreErrorMessage(code), code, 500);
  }

  return { user, verificationSent, profileSynced };
}

export async function loginWithEmail(email: string, password: string): Promise<User> {
  const auth = requireFirebaseAuth();
  try {
    const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
    return credential.user;
  } catch (error) {
    const code = extractFirebaseCode(error);
    throw new AppError(getAuthErrorMessage(code), code, 401);
  }
}

export async function loginWithGoogle(): Promise<User> {
  const auth = requireFirebaseAuth();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  try {
    const result = await signInWithPopup(auth, provider);
    const user = result.user;

    await ensureUserProfile({
      uid: user.uid,
      email: user.email ?? '',
      displayName: user.displayName ?? user.email?.split('@')[0] ?? 'User',
      photoURL: user.photoURL,
      emailVerified: user.emailVerified,
    });

    return user;
  } catch (error) {
    const code = extractFirebaseCode(error);
    throw new AppError(getAuthErrorMessage(code), code, 401);
  }
}

export async function logoutUser(): Promise<void> {
  const auth = requireFirebaseAuth();
  try {
    await signOut(auth);
  } catch (error) {
    const code = extractFirebaseCode(error);
    throw new AppError(getAuthErrorMessage(code), code, 500);
  }
}

export async function sendPasswordReset(email: string): Promise<void> {
  const auth = requireFirebaseAuth();
  try {
    await sendPasswordResetEmail(auth, email.trim());
  } catch (error) {
    const code = extractFirebaseCode(error);
    throw new AppError(getAuthErrorMessage(code), code, 400);
  }
}

export async function resendVerificationEmail(): Promise<void> {
  const auth = requireFirebaseAuth();
  const user = auth.currentUser;
  if (!user) {
    throw new AppError('You must be signed in to resend a verification email.', 'auth/no-current-user', 401);
  }
  try {
    await sendEmailVerification(user);
  } catch (error) {
    const code = extractFirebaseCode(error);
    throw new AppError(getAuthErrorMessage(code), code, 400);
  }
}

export async function updateAccountProfile(updates: {
  displayName: string;
  photoURL?: string | null;
}): Promise<void> {
  const auth = requireFirebaseAuth();
  const user = auth.currentUser;
  if (!user) {
    throw new AppError('You must be signed in to update your profile.', 'auth/no-current-user', 401);
  }

  const trimmedName = updates.displayName.trim();
  const nextPhoto = updates.photoURL ?? null;

  try {
    await updateProfile(user, {
      displayName: trimmedName,
      photoURL: nextPhoto,
    });
  } catch (error) {
    const code = extractFirebaseCode(error);
    throw new AppError(getAuthErrorMessage(code), code, 400);
  }

  try {
    await updateUserProfile(user.uid, {
      displayName: trimmedName,
      photoURL: nextPhoto,
    });
  } catch (error) {
    const code = extractFirebaseCode(error);
    if (code === 'not-found') {
      try {
        await ensureUserProfile({
          uid: user.uid,
          email: user.email ?? '',
          displayName: trimmedName,
          photoURL: nextPhoto ?? user.photoURL ?? null,
          emailVerified: user.emailVerified,
        });
        await updateUserProfile(user.uid, {
          displayName: trimmedName,
          photoURL: nextPhoto,
        });
        return;
      } catch (healError) {
        const healCode = extractFirebaseCode(healError);
        throw new AppError(
          healCode === 'permission-denied'
            ? 'Unable to save profile in Firestore due to Security Rules (permission-denied). Deploy firestore.rules to your Firebase project and try again.'
            : getFirestoreErrorMessage(healCode),
          healCode,
          healCode === 'permission-denied' ? 403 : 500
        );
      }
    }

    if (code === 'permission-denied') {
      throw new AppError(
        'Unable to save profile in Firestore due to Security Rules (permission-denied). Deploy firestore.rules to your Firebase project and try again.',
        code,
        403
      );
    }
    throw new AppError(getFirestoreErrorMessage(code), code, 500);
  }
}

export async function deleteCurrentAccount(currentPassword: string): Promise<void> {
  const auth = requireFirebaseAuth();
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new AppError('No authenticated user session found.', 'auth/no-current-user', 401);
  }

  try {
    const credential = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, credential);
  } catch (error) {
    const code = extractFirebaseCode(error);
    throw new AppError(getAuthErrorMessage(code), code, 401);
  }

  // Delete Firestore user-owned records while still authenticated
  try {
    await deleteUserRecords(user.uid);
  } catch (error) {
    const code = extractFirebaseCode(error);
    throw new AppError(getFirestoreErrorMessage(code), code, 500);
  }

  try {
    await deleteUser(user);
  } catch (error) {
    const code = extractFirebaseCode(error);
    throw new AppError(getAuthErrorMessage(code), code, 400);
  }
}
