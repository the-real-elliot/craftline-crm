# CRAFTLINE

**The unified operating platform for growing businesses.**

Craftline is a modular multi-tenant business SaaS ecosystem built with Next.js App Router, React, TypeScript, Tailwind CSS, Firebase Authentication, and Cloud Firestore — engineered to operate within the **Firebase Spark** and **Vercel Free/Hobby** tiers with zero AI dependencies.

---

## Tech Stack

- **Frontend:** Next.js 16 (App Router, Turbopack), React 19, TypeScript (strict)
- **Styling:** Tailwind CSS v4 with centralized light/dark design tokens
- **Icons:** Lucide React
- **Backend & Auth:** Firebase Authentication + Cloud Firestore (Client Web SDK v13)
- **Hosting:** Vercel Free/Hobby

---

## Project Structure

```
src/
├── app/                  # Next.js App Router pages, layouts, and global styles
├── components/
│   ├── ui/               # Reusable UI primitives (Button, Input, Card, Dialog, etc.)
│   └── feedback/         # Loading, Empty, Error states, and Toast notifications
└── lib/
    ├── constants/        # Module registry, role definitions, routes
    ├── contexts/         # React contexts (ThemeProvider, etc.)
    ├── firebase/         # Modular Firebase initialization (config, auth, firestore)
    ├── types/            # Strict TypeScript interfaces & RBAC permission matrix
    └── utils/            # Validation, formatting, and error mapping
docs/
├── firebase-setup.md     # Firebase Console setup & environment variables
└── firestore-schema.md   # Firestore collections & relationships
```

---

## Getting Started

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure Firebase:**
   Follow [docs/firebase-setup.md](docs/firebase-setup.md) to create `.env.local` from `.env.example`.

3. **Run development server:**
   ```bash
   npm run dev
   ```

4. **Verify types, lint, and production build:**
   ```bash
   npx tsc --noEmit
   npm run lint
   npm run build
   ```

---

## Current Status

See [PROJECT_STATUS.md](PROJECT_STATUS.md) for current milestone progress, pending configuration, and next tasks.
