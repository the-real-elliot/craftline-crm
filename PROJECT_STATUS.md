# CRAFTLINE â€” Project Status

**Last Updated:** 2026-11-25  
**Current Phase:** Part 2, Stage 10 (CRM Module) Complete

---

## Completed Milestones

- **Part 1 (Stages 1â€“8):** Complete (`c8794f8`).
- **Part 2, Stage 10 â€” Complete CRM Module:**
  - Types & Validation: `src/lib/types/crm.ts`, `src/lib/utils/crm-validation.ts`.
  - Firestore Services: `crm-contacts-service.ts`, `crm-leads-service.ts`, `crm-deals-service.ts`, `crm-tasks-service.ts`, `crm-interactions-service.ts`.
  - Shell & Guards: `src/components/crm/crm-module-guard.tsx`, `crm-subnav.tsx`, `interaction-panel.tsx`, and dynamic CRM sidebar links in `PlatformShell`.
  - Pages: `/crm`, `/crm/contacts`, `/crm/leads`, `/crm/pipeline`, `/crm/deals`, `/crm/tasks`.
  - Security & Indexes: Added CRM collections to `firestore.rules` (workspace-isolated, `crm`-module-gated, RBAC-enforced) and composite indexes to `firestore.indexes.json`.
  - Unit Tests & Docs: `tests/crm.test.ts` and `docs/crm-module.md`.

- **Part 2, Stage 10.8 â€” Live CRM Verification, RBAC Audit & Google Sign-In:**
  - Verified live Firestore CRM CRUD, indexed queries, cross-tenant isolation, and RBAC (`viewer`, `member`, `manager`, `owner`) against `craftline-64762`.
  - Added Google Sign-In (`loginWithGoogle` via `GoogleAuthProvider` + `signInWithPopup`) on `/login` and `/register`.
- **UI Refinement 01 â€” Module Manager Simplification + Collapsible Sidebar + GSAP Polish:**
  - Removed category filter tabs from `/modules`; unified all 8 modules into one responsive grid with search and active count.
  - Added `SidebarModuleGroup` (`src/components/layout/sidebar-module-group.tsx`) driven by `MODULE_REGISTRY` (`navItems` & `baseHref`) with independent expand/collapse, `aria-expanded`, `localStorage` persistence, and GSAP height/opacity transitions respecting `prefers-reduced-motion`.
  - Added GSAP entrance/dialog/search transitions (`gsap` + `@gsap/react`) and refined primary button contrast (`#287FC1` fill).

---

## Pending / Unverified Items

- Enable **Google** under **Firebase Console > Build > Authentication > Sign-in method** to use Google Sign-In in live browsers.
- Live browser click-through of Google Sign-In popup.

---

## Next Exact Development Task

Await user authorization to begin **Part 2, Stage 11 (ERP Module)**.
