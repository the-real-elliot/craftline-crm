# CRAFTLINE — Project Architecture

**Last Audited:** 2026-11-26  

---

## 1. Repository & Folder Hierarchy

```text
CRAFTLINE/
├── src/
│   ├── app/                          # Next.js 16 App Router
│   │   ├── (auth)/                   # Public auth routes (login, register, forgot-password, verify-email)
│   │   ├── (marketing)/              # Public marketing landing page (/)
│   │   ├── crm/                      # CRM module routes (/crm, /contacts, /leads, /pipeline, /deals, /tasks)
│   │   ├── dashboard/                # Authenticated workspace dashboard
│   │   ├── modules/                  # Module activation & registry manager
│   │   ├── notifications/            # In-app notifications center
│   │   ├── onboarding/               # Organization & first workspace creation
│   │   ├── settings/                 # Profile, organization, workspace, team, security, appearance, notifications
│   │   ├── globals.css               # Tailwind v4 + centralized CSS design tokens + Uiverse component styles
│   │   └── layout.tsx                # Root layout (Inter, JetBrains_Mono, Caveat fonts + Providers + Sonner)
│   ├── components/
│   │   ├── auth/                     # AuthGuard, GuestGuard, auth-motion, Google icon
│   │   ├── crm/                      # CrmModuleGuard, CrmShell, CrmSubnav, InteractionPanel
│   │   ├── feedback/                 # LoadingScreen, EmptyState, ErrorState, ToastProvider
│   │   ├── landing/                  # ApplicationsShowcase, ImagineWithoutToggle, ArchitectureStory, PermissionsShowcase, ModuleEcosystem, PublicNavbar, PublicFooter, ProductPreview, WorkspaceShowcase
│   │   ├── layout/                   # PlatformShell, SidebarModuleGroup
│   │   ├── ui/                       # Design system primitives + Uiverse/3D components (HaloRingHero, FaceSwitch, LuminousCard, LayeredNumberCard, SmartLigerCard, TextLoop, ContainerScroll, TiltCard, etc.)
│   │   └── workspace/                # PendingInvitationsPanel
│   └── lib/
│       ├── constants/                # modules.ts, roles.ts, routes.ts
│       ├── contexts/                 # auth-context.tsx, theme-context.tsx, workspace-context.tsx
│       ├── firebase/                 # config.ts, auth.ts, firestore.ts
│       ├── hooks/                    # use-auth.ts, use-permissions.ts, use-workspace.ts
│       ├── services/                 # activity, auth, crm-*, member, module, notification, organization, user, workspace
│       ├── types/                    # auth, crm, member, module, notification, organization, permissions, workspace
│       └── utils/                    # crm-validation, csv, errors, format, index, invitations, validation
├── workers/
│   └── invitation-dispatcher/        # Cloudflare Worker (TypeScript) for invitation email + notification dispatch
├── commercial/                       # Remotion 4.0.547 video project (marketing/promo scenes & audio)
├── docs/                             # Project documentation (authentication, crm-module, deployment, firebase-setup, firestore-schema, security-rules)
├── public/                           # Static assets (images/halo-ring/*, images/backgrounds/*, audio/*, captures/*)
├── scripts/                          # Build/utility scripts (flatten-rsc.mjs)
├── tests/                            # Unit test files (crm.test.ts, invitation-dispatcher.test.ts, invitations.test.ts, permissions-and-validation.test.ts)
├── AGENTS.md                         # Next.js 16 agent rules notice
├── firebase.json                     # Hosting (out/), Firestore rules/indexes, Emulator ports
├── firestore.rules                   # Multi-tenant RBAC security rules (393 lines)
├── firestore.indexes.json            # 11 composite Firestore indexes
├── next.config.ts                    # output: "export", images.unoptimized: true, Turbopack CSS rule
└── package.json                      # Dependencies & scripts
```

---

## 2. Technology Stack

### Frontend (`CRAFTLINE` Root)
- **Framework:** Next.js `^16.4.6` (App Router, Turbopack, static export `output: "export"`, `postbuild` script `node scripts/flatten-rsc.mjs`)
- **UI Library:** React `^19.3.1`, React DOM `^19.3.1`
- **Language:** TypeScript `^5` (`strict: true`, path alias `@/* -> ./src/*`)
- **Styling:** Tailwind CSS `4.3.3` (`@tailwindcss/turbopack`), `styled-components` `^6.7.0`, CSS custom properties (`--cl-*` tokens)
- **Fonts:** `Inter` (`--font-inter`), `JetBrains_Mono` (`--font-jetbrains-mono`), `Caveat` (`--font-handwriting`) via `next/font/google`
- **Icons & Notifications:** `lucide-react` `^1.79.0`, `sonner` `^2.0.8`
- **Motion & 3D:** `gsap` `^3.15.1`, `@gsap/react` `^2.1.2`, `motion` `^14.14.0`, `framer-motion` `^14.14.0`, `three` `^0.187.0`

### Backend & Serverless
- **Auth & Database:** Firebase Client SDK `^13.4.0` (Firebase Auth + Cloud Firestore)
- **Email & Invitation Dispatcher:** Cloudflare Worker (`workers/invitation-dispatcher`, TypeScript + `wrangler` `^4.0.0`), verifying Firebase ID tokens (`RS256` via Google JWKs), authenticating to Firestore REST & Identity Toolkit via a least-privilege GCP Service Account (`roles/datastore.user`, `roles/firebaseauth.viewer`), and sending emails via **Resend** (`https://craftline.site`).
- **Hosting:** Firebase Hosting (`public: "out"`, `cleanUrls: true`) and/or Vercel Free/Hobby.

### Companion Sub-Project (`commercial/`)
- **Video Engine:** Remotion `4.0.547` (`@remotion/cli`, `@remotion/google-fonts`, `@remotion/media`), React `19.3.1`, TypeScript `5.9.3`, Puppeteer Core `^25.19.0`.

---

## 3. Multi-Tenancy & RBAC Architecture

- **Hierarchy:** `User` -> `Organization` (`ownerId`) -> `Workspace` (`organizationId`, `ownerId`) -> `WorkspaceMember` (`{workspaceId}_{userId}`).
- **Five-Role RBAC (`src/lib/constants/roles.ts` & `firestore.rules`):**
  1. `owner` — Full control over organization, workspaces, billing/deletion, and all roles including `admin`.
  2. `admin` — Manage workspaces, members (`manager`/`member`/`viewer`), and modules.
  3. `manager` — Configure modules, invite `member`/`viewer`, and manage records.
  4. `member` — Create and edit records within activated modules.
  5. `viewer` — Read-only access to records and reports.
- **Enforcement:** Enforced both client-side (`usePermissions`, `AuthGuard`, `CrmModuleGuard`) and server-side in `firestore.rules` using deterministic `workspaceMembers/{workspaceId}_{uid}` lookups.

---

## 4. Database Architecture (Cloud Firestore)

All 15 top-level collections defined in `firestore.rules`:
- **Identity & Preferences:** `users/{userId}`, `userPreferences/{userId}`
- **Tenancy & Access:** `organizations/{orgId}`, `workspaces/{workspaceId}`, `workspaceMembers/{memberId}`, `invitations/{invitationId}`
- **Platform:** `workspaceModules/{docId}`, `notifications/{notificationId}`, `activityLogs/{logId}`
- **CRM Module:** `crmContacts/{contactId}`, `crmLeads/{leadId}`, `crmDeals/{dealId}`, `crmTasks/{taskId}`, `crmInteractions/{interactionId}`, `crmPipelines/{workspaceId}`

11 composite indexes are configured in `firestore.indexes.json` covering `notifications`, `activityLogs`, `crmContacts`, `crmLeads`, `crmDeals`, `crmTasks`, `crmInteractions`, and `invitations`.

---

## 5. Module Registry & Design System

- **Module Registry (`src/lib/constants/modules.ts`):**
  - **Available:** `crm` (6 views: Overview, Contacts, Leads, Pipeline, Deals, Tasks)
  - **Planned (`coming_soon`):** `erp`, `portals`, `website-studio`, `web-analytics`, `hosting`, `backend`, `api-management`
- **Brand & Palette:**
  - Marketing surface: `#fbfbfe` background, `#050315` primary ink, `#433bff` / `#2f27ce` indigo-blue primary accent, `#dedcff` soft lavender tint.
  - Platform app tokens: CSS variables (`--cl-bg`, `--cl-surface`, `--cl-primary`, `--cl-border`, etc.) in `src/app/globals.css` with `ThemeProvider`.
