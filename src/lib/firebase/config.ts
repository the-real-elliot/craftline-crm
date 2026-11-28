import { initializeApp, getApps, getApp, type FirebaseApp, type FirebaseOptions } from 'firebase/app';

const firebaseConfig: FirebaseOptions = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() || undefined,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() || undefined,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() || undefined,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim() || undefined,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim() || undefined,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim() || undefined,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID?.trim() || undefined,
};

const REQUIRED_ENV_VARS = [
  { key: 'NEXT_PUBLIC_FIREBASE_API_KEY', value: firebaseConfig.apiKey },
  { key: 'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN', value: firebaseConfig.authDomain },
  { key: 'NEXT_PUBLIC_FIREBASE_PROJECT_ID', value: firebaseConfig.projectId },
  { key: 'NEXT_PUBLIC_FIREBASE_APP_ID', value: firebaseConfig.appId },
] as const;

export interface FirebaseConfigStatus {
  configured: boolean;
  missingKeys: string[];
  projectId: string | null;
  useEmulators: boolean;
}

export function getFirebaseConfigStatus(): FirebaseConfigStatus {
  const missingKeys = REQUIRED_ENV_VARS
    .filter((entry) => !entry.value || entry.value.startsWith('your-'))
    .map((entry) => entry.key);

  return {
    configured: missingKeys.length === 0,
    missingKeys,
    projectId:
      firebaseConfig.projectId && !firebaseConfig.projectId.startsWith('your-')
        ? firebaseConfig.projectId
        : null,
    useEmulators: process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === 'true',
  };
}

export function isFirebaseConfigured(): boolean {
  return getFirebaseConfigStatus().configured;
}

let cachedApp: FirebaseApp | null = null;

/**
 * Safely returns the singleton FirebaseApp instance, or null if required
 * environment variables are not yet configured.
 */
export function getFirebaseApp(): FirebaseApp | null {
  if (cachedApp) return cachedApp;

  const status = getFirebaseConfigStatus();
  if (!status.configured) {
    if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
      console.warn(
        `[Craftline Firebase] Missing or placeholder environment variables: ${status.missingKeys.join(', ')}. Configure .env.local to connect.`
      );
    }
    return null;
  }

  cachedApp = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
  return cachedApp;
}
