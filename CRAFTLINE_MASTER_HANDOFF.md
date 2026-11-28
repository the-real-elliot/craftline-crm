# CRAFTLINE â€” Master Migration Handoff

**Audit Date:** 2026-11-26  
**Source Machine Path:** `c:\Users\soura\Desktop\CRAFTLINE`  
**Git Branch / HEAD:** `master` @ `027093f` (with uncommitted local changes â€” see `MIGRATION_CHECKLIST.md`)  
**Firebase Project:** `craftline-64762` (`.firebaserc`)  
**Production Domain:** `https://craftline.site`  

---

## 1. Executive Summary

Craftline is a multi-tenant modular business SaaS platform built with **Next.js 16.4.6 (App Router, Turbopack, static export `output: "export"`)**, **React 19.3.1**, **TypeScript 5 (strict)**, **Tailwind CSS v4**, **Firebase Authentication**, and **Cloud Firestore**. It is designed to operate within **Firebase Spark (Free)** / **Firebase Hosting** (or Vercel Free/Hobby) alongside a **Cloudflare Worker** (`workers/invitation-dispatcher`) using **Resend** for transactional team invitation emails.

Currently, **Core Platform (Part 1, Stages 1â€“8)**, **CRM Module (Part 2, Stage 10)**, **Team Invitation Lifecycle + Cloudflare Email Dispatcher**, and the **Redesigned Marketing Landing & Login Experience** are implemented. Seven additional ecosystem modules (`ERP`, `Business Portals`, `Website Studio`, `Web Analytics`, `Hosting`, `Backend Management`, `API Management`) are registered in `src/lib/constants/modules.ts` with status `coming_soon`.

---

## 2. Handover Documentation Index

| Document | Purpose |
| :--- | :--- |
| [PROJECT_ARCHITECTURE.md](./PROJECT_ARCHITECTURE.md) | Complete folder hierarchy, frontend/backend architecture, Firestore schema, RBAC, multi-tenancy, and UI/branding system |
| [DEVELOPMENT_STATUS.md](./DEVELOPMENT_STATUS.md) | Completed, partial, and unstarted features, known gaps/bugs, pending integrations, and technical debt |
| [ENVIRONMENT_SETUP.md](./ENVIRONMENT_SETUP.md) | Required runtimes, package managers, env var names (no secrets), Firebase/Cloudflare setup, and exclusions |
| [ANTIGRAVITY_CONFIGURATION.md](./ANTIGRAVITY_CONFIGURATION.md) | Global vs workspace Antigravity config, `AGENTS.md`, plugins, MCP config, and manual transfer steps |
| [SKILLS_INVENTORY.md](./SKILLS_INVENTORY.md) | Complete inventory of all global and builtin Antigravity skills discovered on this machine |
| [MIGRATION_CHECKLIST.md](./MIGRATION_CHECKLIST.md) | Git synchronization status, uncommitted files, transfer exclusion list, and step-by-step verification checklist |
| [NEXT_TASKS.md](./NEXT_TASKS.md) | Immediate post-migration tasks and prioritized product roadmap (Stage 11 ERP & pending integrations) |

---

## 3. Quick-Start Summary for the New Laptop

1. **Commit or bundle uncommitted work** on the old laptop before transferring (never commit `.env*` files).
2. **Copy `.env.local` and `.env.production.local` securely** (out-of-band, never via Git).
3. **Copy `C:\Users\<user>\.gemini\config\`** (which holds 38 user-installed global skills, `config.json`, `mcp_config.json`, and `plugins/`) to the new laptop's `%USERPROFILE%\.gemini\config\`.
4. **Install prerequisites** on the new laptop: Node.js `v26.13.1` (or LTS >=20), npm `11.20.0`, Git, Firebase CLI (`firebase-tools`), and Cloudflare Wrangler (`wrangler` v4 if deploying the worker).
5. **Run on the new laptop**:
   ```bash
   npm install
   npx tsc --noEmit
   npm run lint
   npm run dev
   ```

---

## 4. Critical Migration Warnings

- **Uncommitted Changes:** The working tree currently has modified and untracked files (including the marketing landing page redesign, Uiverse UI components, `commercial/` Remotion sub-project, `public/images/halo-ring/`, and `scripts/`). These **must** be committed or transferred before wiping/leaving the old machine.
- **No Remote Configured Check:** Verify `git remote -v` on the old machine (no remote was printed in `git remote -v` output during audit) â€” if no GitHub remote is linked yet, add a private remote or transfer the full repository folder (excluding `node_modules/`, `.next/`, `out/`, `.firebase/`).
- **Secrets Are Excluded from Git:** `.env.local`, `.env.production.local`, and Cloudflare Worker secrets (`FIREBASE_SERVICE_ACCOUNT_EMAIL`, `FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY`, `RESEND_API_KEY`) do **not** live in Git and must be transferred securely or re-entered.
- **Google Sign-In Provider:** `loginWithGoogle` is implemented in code, but Google Auth provider must be enabled in Firebase Console (`Authentication -> Sign-in method`) and authorized domains updated if deploying to a new domain.
