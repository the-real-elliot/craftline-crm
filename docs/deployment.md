# Craftline â€” Deployment Guide (Vercel Free/Hobby + Firebase Spark)

Craftline is engineered for **zero-cost** deployment on **Vercel Free/Hobby** and **Firebase Spark**.

---

## 1. Deploy Firestore Rules & Indexes

Before deploying the frontend, publish `firestore.rules` and `firestore.indexes.json` to your Firebase project (`craftline-64762`):

1. Using Firebase CLI:
   ```bash
   npx -y firebase-tools@latest login
   npx -y firebase-tools@latest use craftline-64762
   npx -y firebase-tools@latest deploy --only firestore:rules,firestore:indexes
   ```
2. Or paste the contents of `firestore.rules` into **Firebase Console > Firestore Database > Rules** and click **Publish**.

---

## 2. Deploy to Vercel Free/Hobby

1. Push the repository to **GitHub** (ensure `.env.local` is not tracked).
2. Import the repository in [Vercel](https://vercel.com/new).
3. Add these **Environment Variables** in Vercel Project Settings:
   - `NEXT_PUBLIC_FIREBASE_API_KEY`
   - `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
   - `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
   - `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
   - `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
   - `NEXT_PUBLIC_FIREBASE_APP_ID`
   - `NEXT_PUBLIC_USE_FIREBASE_EMULATORS` = `false`
4. Click **Deploy**.
5. Add your Vercel production domain (`*.vercel.app` or custom domain) to **Firebase Console > Authentication > Settings > Authorized domains**.
