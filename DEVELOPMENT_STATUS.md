# CRAFTLINE — Development Status

**Last Audited:** 2026-11-26  
**Baseline Commit:** `027093f` + uncommitted UI/marketing/component updates  

---

## 1. Completed Features

- **Core Multi-Tenant Platform (Part 1, Stages 1–8):**
  - Authentication flows: Email/password login, registration, forgot password, email verification (`/login`, `/register`, `/forgot-password`, `/verify-email`), `AuthGuard` & `GuestGuard`.
  - Onboarding (`/onboarding`), organization & workspace creation, workspace switcher (`WorkspaceContext`).
  - Five-role RBAC (`owner`, `admin`, `manager`, `member`, `viewer`) enforced in `firestore.rules` and `usePermissions`.
  - Team invitations lifecycle (`/settings/team`, `PendingInvitationsPanel`, verified-email atomic acceptance in `firestore.rules`).
  - Settings suite (`/settings/profile`, `/organization`, `/workspace`, `/team`, `/security`, `/appearance`, `/notifications`).
  - In-app notifications (`/notifications`) and activity logging (`activity-service.ts`).
  - Module Manager (`/modules`) with unified search/activation grid and `SidebarModuleGroup` collapsible navigation.
- **CRM Module (Part 2, Stage 10):**
  - Full CRUD services and UI for Contacts (`/crm/contacts`), Leads (`/crm/leads`), Deals (`/crm/deals`), 7-stage Pipeline (`/crm/pipeline`), Tasks (`/crm/tasks`), Overview (`/crm`), and Interaction timeline (`InteractionPanel`).
  - Hardened `firestore.rules` and composite indexes in `firestore.indexes.json`.
- **Cloudflare Invitation Email Dispatcher (`workers/invitation-dispatcher`):**
  - Implemented Worker (`src/index.ts`, `src/lib/invitation-dispatch-core.ts`) with Firebase RS256 ID token verification, RBAC check, Identity Toolkit `accounts:lookup`, idempotent notification creation, stale-lock recovery, and Resend email dispatch.
- **Marketing & Auth UI Refinements (Uncommitted Local Work):**
  - Modularized landing page under `src/app/(marketing)/page.tsx` and `src/components/landing/*`.
  - Optimized `HaloRingHero` WebGL 3D ring (deduplicated texture loading, pre-decoding, 360×640 textures, visibility pause).
  - Odoo-style icon-only 4×2 `ApplicationsShowcase` with 3D wobble tiles and `"Imagine without Craftline"` toggle (`FaceSwitch` + `#433bff` / `#2f27ce` handwritten `Caveat` annotations & SVG arrows/brackets).
  - Login card focus-triggered Luminous lighting effect (`emailFocused || passwordFocused`).
  - Additional Uiverse UI primitives added in `src/components/ui/` (`LuminousCard`, `LayeredNumberCard`, `FaceSwitch`, `SmartLigerCard`, `JellyButton`, `TiltCard`, etc.).

---

## 2. Partially Implemented / Pending Verification

- **Google Sign-In (`loginWithGoogle`):** Implemented in `src/lib/services/auth-service.ts` and wired on `/login` & `/register`, but requires enabling the **Google** provider in Firebase Console (`Authentication -> Sign-in method`) and live browser popup testing.
- **Cloudflare Worker Production Rollout:** Worker code is committed (`027093f`), but `.env.local` does not currently list `NEXT_PUBLIC_INVITATION_WORKER_URL` (present in `.env.example`), and Resend DNS records (`SPF`, `DKIM`, `MX`, `DMARC`) for `craftline.site` + Cloudflare secrets must be confirmed active in production.
- **Remotion Commercial (`commercial/`):** Untracked sub-project for generating marketing video (`out/craftline-commercial.mp4` exists); separate from the SaaS app runtime.

---

## 3. Not Yet Started (Planned Modules)

All 7 remaining modules in `src/lib/constants/modules.ts` are currently `status: 'coming_soon'` placeholders:
1. **ERP** (`erp`) — Inventory, procurement, operations (Next planned stage: Part 2, Stage 11)
2. **Business Portals** (`portals`) — Client/vendor collaboration portals
3. **Website Studio** (`website-studio`) — Visual website builder
4. **Web Analytics** (`web-analytics`) — Traffic & conversion tracking (depends on `website-studio`)
5. **Hosting** (`hosting`) — Domain & SSL management
6. **Backend Management** (`backend`) — Endpoints & serverless functions
7. **API Management** (`api-management`) — Gateway, docs, rate limiting (depends on `backend`)

---

## 4. Known Issues, Technical Debt & Architectural Decisions

- **Static Export (`output: "export"`):** `next.config.ts` exports a static SPA bundle to `out/` with `images.unoptimized: true` and a `postbuild` script (`scripts/flatten-rsc.mjs`). Any future SSR/API route features would require removing `output: "export"` or offloading to Cloudflare Workers.
- **Uncommitted Working Tree:** ~30 modified files and ~25 untracked files/directories are not yet committed to Git (including deletion of legacy `src/app/page.tsx` moved to `src/app/(marketing)/page.tsx`).
- **Two Motion Libraries Installed:** Both `framer-motion` (`^14.14.0`) and `motion` (`^14.14.0`) plus `gsap` (`^3.15.1`) and `styled-components` (`^6.7.0`) are in `package.json`; future cleanup can consolidate `framer-motion`/`motion`.
- **No `test` Script in `package.json`:** `tests/` contains 4 test files (`crm.test.ts`, `invitation-dispatcher.test.ts`, `invitations.test.ts`, `permissions-and-validation.test.ts`), but `package.json` has no `"test"` script configured.
- **Unused UI Primitives:** `LuminousCard` (`src/components/ui/luminous-card.tsx`) and `LayeredNumberCard` (`src/components/ui/layered-number-card.tsx`) exist as standalone primitives in `src/components/ui/` (their lighting/3D concepts were adapted into `/login` and `ApplicationsShowcase`).
