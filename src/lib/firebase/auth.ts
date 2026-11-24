import { getAuth, connectAuthEmulator, type Auth } from 'firebase/auth';
import { getFirebaseApp, getFirebaseConfigStatus } from './config';
import { AppError } from '@/lib/utils/errors';

let cachedAuth: Auth | null = null;
let emulatorConnected = false;

/**
 * Returns the singleton Firebase Auth instance, or null if Firebase is not configured.
 */
export function getFirebaseAuth(): Auth | null {
  if (cachedAuth) return cachedAuth;

  const app = getFirebaseApp();
  if (!app) return null;

  cachedAuth = getAuth(app);

  if (
    !emulatorConnected &&
    typeof window !== 'undefined' &&
    getFirebaseConfigStatus().useEmulators &&
    window.location.hostname === 'localhost'
  ) {
    connectAuthEmulator(cachedAuth, 'http://127.0.0.1:9099', { disableWarnings: true });
    emulatorConnected = true;
  }

  return cachedAuth;
}

/**
 * Returns the Firebase Auth instance or throws a clear AppError if unconfigured.
 */
export function requireFirebaseAuth(): Auth {
  const authInstance = getFirebaseAuth();
  if (!authInstance) {
    throw new AppError(
      'Firebase Authentication is not configured. Check your .env.local settings.',
      'firebase/not-configured',
      500
    );
  }
  return authInstance;
}
