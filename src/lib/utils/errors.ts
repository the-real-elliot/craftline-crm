export class AppError extends Error {
  code: string;
  statusCode: number;

  constructor(message: string, code: string, statusCode: number = 400) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

const FIREBASE_AUTH_ERRORS: Record<string, string> = {
  'auth/email-already-in-use': 'An account with this email already exists.',
  'auth/invalid-email': 'Please enter a valid email address.',
  'auth/operation-not-allowed': 'This sign-in method is not enabled.',
  'auth/weak-password': 'Password must be at least 6 characters.',
  'auth/user-disabled': 'This account has been disabled.',
  'auth/user-not-found': 'No account found with this email.',
  'auth/wrong-password': 'Incorrect password.',
  'auth/too-many-requests': 'Too many attempts. Please try again later.',
  'auth/invalid-credential': 'Invalid email or password.',
  'auth/network-request-failed': 'Network error. Check your connection.',
  'auth/popup-closed-by-user': 'Sign-in was cancelled.',
  'auth/popup-blocked': 'Popup blocked by your browser. Please allow popups for this site and try again.',
  'auth/cancelled-popup-request': 'Another sign-in popup is already open. Please complete or close it first.',
  'auth/web-storage-unsupported': 'Sign-in requires browser storage and cookies to be enabled.',
  'auth/internal-error': 'Authentication service encountered an unexpected error. Please try again.',
  'auth/unauthorized-domain': 'This domain is not authorized for sign-in. Please contact your administrator.',
  'auth/account-exists-with-different-credential': 'An account already exists with this email using a different sign-in method.',
  'auth/requires-recent-login': 'Please sign in again to complete this action.',
};

export function getAuthErrorMessage(errorCode: string): string {
  return FIREBASE_AUTH_ERRORS[errorCode] ?? 'An unexpected error occurred. Please try again.';
}

export function getFirestoreErrorMessage(errorCode: string): string {
  const errors: Record<string, string> = {
    'permission-denied': 'You do not have permission to perform this action.',
    'not-found': 'The requested resource was not found.',
    'already-exists': 'This resource already exists.',
    'resource-exhausted': 'Service temporarily unavailable. Please try again.',
    'unavailable': 'Service temporarily unavailable. Please try again.',
  };
  return errors[errorCode] ?? 'A database error occurred. Please try again.';
}
