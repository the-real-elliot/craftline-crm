# Craftline — Authentication & User Management

Craftline uses **Firebase Authentication** (Email/Password and Google Sign-In providers via modular Web SDK v13) paired with **Cloud Firestore** user profile (`users/{uid}`) and preference (`userPreferences/{uid}`) documents.

---

## Architecture

- **Firebase Auth Layer:** `src/lib/firebase/auth.ts` (`getFirebaseAuth`, `requireFirebaseAuth`)
- **User Firestore Service:** `src/lib/services/user-service.ts` (`getUserProfile`, `ensureUserProfile`, `updateUserProfile`, `getUserPreferences`, `updateUserPreferences`, `deleteUserRecords`)
- **Auth Service:** `src/lib/services/auth-service.ts` (`registerWithEmail`, `loginWithEmail`, `logoutUser`, `sendPasswordReset`, `resendVerificationEmail`, `updateAccountProfile`, `deleteCurrentAccount`)
- **Auth Context & Hook:** `src/lib/contexts/auth-context.tsx` (`AuthProvider`) and `src/lib/hooks/use-auth.ts` (`useAuth`)
- **Route Guards:** `src/components/auth/auth-guard.tsx` (`AuthGuard`, `GuestGuard`)

---

## Implemented Routes

| Route | Guard | Purpose |
|-------|-------|---------|
| `/login` | `GuestGuard` | Email/password sign-in with validation & error mapping |
| `/register` | `GuestGuard` | Account creation, verification email, Firestore profile init |
| `/forgot-password` | `GuestGuard` | Password reset email trigger |
| `/verify-email` | `AuthGuard` | Email verification status check, resend, sign-out |
| `/settings/profile` | `AuthGuard` | Profile editing, theme/notification prefs, password reset, account deletion |
| `/onboarding` | `AuthGuard (requireVerified)` | Protected onboarding entry (full flow in next milestone) |
| `/dashboard` | `AuthGuard` | Protected dashboard entry (full shell in next milestone) |

---

## Security Practices

- **No plaintext passwords:** Passwords are never stored in Firestore or localStorage.
- **Session persistence:** Configured with `browserLocalPersistence` and monitored via `onIdTokenChanged`.
- **Re-authentication for deletion:** `deleteCurrentAccount` requires the user's current password (`reauthenticateWithCredential`), deletes Firestore `users/{uid}` and `userPreferences/{uid}` while authenticated, and then calls `deleteUser`.
- **Server-side enforcement:** Frontend route guards (`AuthGuard` / `GuestGuard`) control UX navigation; actual data isolation is enforced by `firestore.rules` (`request.auth.uid == userId`).
