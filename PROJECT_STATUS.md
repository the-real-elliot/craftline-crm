# CRAFTLINE — Project Status

**Last Updated:** 2026-11-25  
**Current Phase:** Part 1 — Stage 5 Milestone 5.1 (Authentication & User Management) Complete

---

## Completed Milestones

1. **Stage 1: Environment Audit**
2. **Stage 2: Architecture Planning**
3. **Stage 3: Project Foundation** (`6444608`)
4. **Stage 4: Firebase Configuration & Real Backend Integration** (`1fe9a07`)
5. **Stage 5 (Milestone 5.1): Authentication & User Management**
   - `src/lib/types/auth.ts`: Added `AccountStatus` and `UserPreferences`.
   - `src/lib/services/user-service.ts`: Firestore CRUD for `users/{uid}` and `userPreferences/{uid}`, duplicate-profile prevention, and account record cleanup.
   - `src/lib/services/auth-service.ts`: Registration, login, logout, password reset, email verification, profile update, and re-authenticated account deletion.
   - `src/lib/contexts/auth-context.tsx` & `src/lib/hooks/use-auth.ts`: `AuthProvider` with `browserLocalPersistence` and `onIdTokenChanged`.
   - `src/components/auth/auth-guard.tsx`: `AuthGuard` and `GuestGuard`.
   - Auth routes: `/login`, `/register`, `/forgot-password`, `/verify-email`.
   - Account settings: `/settings/profile` (profile editing, verification status, password reset, theme & notification prefs, account deletion modal).
   - Protected placeholders: `/onboarding`, `/dashboard`.
   - Docs: `docs/authentication.md`.
   - Verified `tsc --noEmit`, `eslint`, `next build`, and live Firebase Auth workflows (register, profile update, verification email, logout, invalid credentials, valid login, delete user).

---

## Remaining Milestones

- **Stage 5 (Remaining Platform Milestones):**
  - Milestone 5.2: Onboarding multi-step flow (`/onboarding`)
  - Milestone 5.3: Organizations, Workspaces, Membership & RBAC (`workspaceMembers`, `usePermissions`)
  - Milestone 5.4: Global Application Shell, Central Dashboard, Module Manager (`/modules`), Centralized Settings (`/settings/*`), and In-App Notifications (`/notifications`)
- **Stage 6:** Security Implementation (Full multi-tenant `firestore.rules` deployment & testing)
- **Stage 7:** Testing & Documentation
- **Stage 8:** Completion Report

---

## Current Architecture

- **Frontend:** Next.js App Router + React 19 + TypeScript (strict) + Tailwind CSS v4
- **Backend / Auth / DB:** Firebase Auth + Cloud Firestore (Client Web SDK v13, project `craftline-65861`, Spark Plan)
- **Hosting Target:** Vercel Free/Hobby
- **AI Features:** None

---

## Known Errors / Pending Actions

- Live Firestore writes to `users/{uid}` currently return `PERMISSION_DENIED` until [firestore.rules](firestore.rules) is deployed to `craftline-65861` (currently running default production-mode `allow read, write: if false`).

---

## Next Exact Development Task

Deploy baseline `firestore.rules` (or proceed to **Stage 5 Milestone 5.2: Onboarding, Organizations, Workspaces & RBAC**).
