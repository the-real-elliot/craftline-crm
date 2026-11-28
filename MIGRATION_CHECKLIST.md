# CRAFTLINE â€” Migration Checklist

**Last Audited:** 2026-11-26  
**Git Branch:** `master` @ `027093f`  

---

## 1. Git Synchronization Status (Source Machine)

- **Remote Status:** `git remote -v` returned **no configured remote** on this local clone.
- **Uncommitted Changes:** Working tree is **dirty** with:
  - **29 modified tracked files** (including `package.json`, `package-lock.json`, `src/app/layout.tsx`, `src/app/globals.css`, `src/app/(auth)/login/page.tsx`, `src/app/crm/*`, `src/app/dashboard/page.tsx`, `src/app/modules/page.tsx`, `src/components/landing/*`, `src/components/layout/*`, etc.)
  - **1 deleted tracked file:** `src/app/page.tsx` (replaced by `src/app/(marketing)/page.tsx`)
  - **25+ untracked files/directories:** `commercial/`, `public/images/halo-ring/`, `scripts/`, `src/app/(marketing)/`, `src/components/crm/crm-shell.tsx`, `src/components/landing/applications-showcase.*`, `src/components/landing/imagine-without-toggle.tsx`, `src/components/ui/*` (Uiverse & 3D components), `src/lib/utils/index.ts`, plus these 8 handover docs.

---

## 2. Pre-Transfer Checklist (Old Laptop)

- [ ] **Stop running dev servers** (e.g. Next.js dev server PID `22148` on port `3000`).
- [ ] **Verify `.gitignore`** still excludes `.env*`, `node_modules`, `.next`, `out`, `.firebase`.
- [ ] **Commit all intended code changes** (or create a clean transfer archive excluding `node_modules/`, `.next/`, `out/`, `.firebase/`):
  ```bash
  git status
  git add -A
  git commit -m "chore: snapshot landing, UI components, and migration handoff docs"
  ```
- [ ] **Push to a private GitHub repository** (recommended) OR copy the clean project archive via encrypted drive.
- [ ] **Back up secrets separately** (encrypted password manager / USB):
  - `.env.local`
  - `.env.production.local`
  - GCP Service Account JSON key (if stored locally)
- [ ] **Copy Global Antigravity Config**:
  - `C:\Users\soura\.gemini\config\skills\`
  - `C:\Users\soura\.gemini\config\config.json`
  - `C:\Users\soura\.gemini\config\mcp_config.json`

---

## 3. Post-Transfer Checklist (New Laptop)

- [ ] Install **Node.js** (`v26.13.1` or LTS >=20), **Git**, and **Antigravity**.
- [ ] Restore `%USERPROFILE%\.gemini\config\skills\`, `config.json`, and `mcp_config.json`.
- [ ] Restart Antigravity and verify all global skills appear in Available Skills.
- [ ] Clone/copy `CRAFTLINE` to workspace directory.
- [ ] Restore `.env.local` and `.env.production.local` into `CRAFTLINE/`.
- [ ] Install dependencies:
  ```bash
  npm install
  ```
- [ ] Verify TypeScript, lint, and build:
  ```bash
  npx tsc --noEmit
  npm run lint
  npm run build
  ```
- [ ] Start dev server (`npm run dev`) and verify `http://localhost:3000/` and `http://localhost:3000/login`.
- [ ] Re-authenticate external CLIs if deploying:
  ```bash
  npx -y firebase-tools@latest login
  npx -y firebase-tools@latest use craftline-64762
  ```
- [ ] Re-authenticate any Antigravity Plugins in **Plugins Manager**.
