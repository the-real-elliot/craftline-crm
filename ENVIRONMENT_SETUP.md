# CRAFTLINE â€” Environment Setup Guide

**Last Audited:** 2026-11-26  

---

## 1. Required Software & Versions

| Tool | Observed Version on Source Machine | Notes |
| :--- | :--- | :--- |
| **Node.js** | `v26.13.1` | `commercial/` specifies `>=20.19.0 \|\| >=22.13.0 \|\| >=24` |
| **npm** | `11.20.0` | Package manager (`package-lock.json` present) |
| **Git** | Standard Git CLI | Required for repo transfer/sync |
| **Firebase CLI** | `firebase-tools` (`npx -y firebase-tools@latest`) | For Firestore rules, indexes, emulators, and Hosting deploy |
| **Wrangler CLI** | `^4.0.0` (local devDependency in `workers/invitation-dispatcher`) | Only needed when modifying/deploying the Cloudflare Worker |

---

## 2. Environment Variable Names (No Secret Values Included)

### Frontend â€” `.env.local` (Local Development)
Create `.env.local` in the project root (copy from `.env.example` or transfer securely from the old laptop):
- `NEXT_PUBLIC_FIREBASE_API_KEY`
- `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
- `NEXT_PUBLIC_FIREBASE_PROJECT_ID` (project: `craftline-64762`)
- `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
- `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
- `NEXT_PUBLIC_FIREBASE_APP_ID`
- `NEXT_PUBLIC_USE_FIREBASE_EMULATORS` (`false` for live Firebase, `true` for local emulators)
- `NEXT_PUBLIC_APP_URL` (optional locally, e.g. `http://localhost:3000`)
- `NEXT_PUBLIC_INVITATION_WORKER_URL` (optional locally; URL of deployed Cloudflare Worker)

### Frontend â€” `.env.production.local` (Production Build)
- `NEXT_PUBLIC_APP_URL` (canonical URL: `https://craftline.site`)
- Plus `NEXT_PUBLIC_INVITATION_WORKER_URL` when deploying invitation email dispatch.

### Cloudflare Worker â€” `workers/invitation-dispatcher`
Non-secret `[vars]` in `workers/invitation-dispatcher/wrangler.toml`:
- `FIREBASE_PROJECT_ID` (`craftline-64762`)
- `APP_BASE_URL` (`https://craftline.site`)
- `ALLOWED_ORIGINS`
- `RESEND_FROM_EMAIL`
- `STALE_LOCK_MS`

Encrypted Cloudflare Secrets (set via `wrangler secret put`):
- `FIREBASE_SERVICE_ACCOUNT_EMAIL`
- `FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY`
- `RESEND_API_KEY`

---

## 3. Dependency Installation & Startup Commands

```bash
# 1. Install root Next.js dependencies
npm install

# 2. Verify TypeScript & ESLint
npx tsc --noEmit
npm run lint

# 3. Start local development server (http://localhost:3000)
npm run dev

# 4. Production static build (outputs to out/ and runs postbuild flatten-rsc.mjs)
npm run build
```

Optional sub-projects:
```bash
# Cloudflare Worker (if developing/deploying invitation emails)
cd workers/invitation-dispatcher
npm install
npm run typecheck
npm run dev

# Remotion Commercial (if rendering promo videos)
cd commercial
npm install
npm run dev
```

---

## 4. Firebase & External Services Setup on New Laptop

```bash
# Authenticate Firebase CLI on the new laptop
npx -y firebase-tools@latest login
npx -y firebase-tools@latest use craftline-64762

# Deploy rules & indexes if modified
npx -y firebase-tools@latest deploy --only firestore:rules,firestore:indexes

# Or run local Firebase Emulators (Auth :9099, Firestore :8080, UI enabled)
npx -y firebase-tools@latest emulators:start
```

---

## 5. Files & Folders That Should NOT Be Transferred

Do **not** copy generated/cached folders (recreate via `npm install` / `npm run build`):
- `node_modules/` (root, `workers/invitation-dispatcher/node_modules/`, `commercial/node_modules/`)
- `.next/` (Next.js dev/build cache)
- `out/` (static build output â€” Note: `out/craftline-commercial.mp4` is a rendered video artifact; back up separately if needed)
- `.firebase/` (Firebase Hosting cache)
- `tsconfig.tsbuildinfo`

**Must be transferred securely (not in Git):**
- `.env.local`
- `.env.production.local`
- Any offline GCP Service Account JSON key (if stored outside Cloudflare secrets)
