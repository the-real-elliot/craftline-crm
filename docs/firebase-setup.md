# Craftline — Firebase Setup Guide

Craftline uses the **Firebase Web SDK** (modular v13) on the **Firebase Spark Plan** (zero-cost tier). No Cloud Functions, Firebase Admin SDK, or service-account private keys are used.

---

## 1. Create or Select a Firebase Project

1. Open the [Firebase Console](https://console.firebase.google.com/).
2. Click **Add project** (or select your existing Craftline project).
3. Enter a project name (e.g., `craftline-prod` or `craftline-dev`).
4. Google Analytics is optional and not required for Craftline.
5. Click **Create project** and wait for provisioning.

---

## 2. Register a Web App

1. In the Firebase Console project overview, click the **Web (`</>`)** icon under **Get started by adding Firebase to your app**.
2. Enter an app nickname (e.g., `craftline-web`).
3. Leave **Firebase Hosting** unchecked (Craftline deploys to Vercel Free/Hobby).
4. Click **Register app**.
5. Copy the `firebaseConfig` object displayed on screen.

---

## 3. Enable Email/Password Authentication

1. In the left sidebar, go to **Build > Authentication**.
2. Click **Get started**.
3. Under **Sign-in method**, select **Email/Password**.
4. Toggle **Enable** (leave "Email link (passwordless sign-in)" off unless desired) and click **Save**.
5. Under **Settings > Authorized domains**, verify `localhost` is listed for local development.

---

## 4. Create Cloud Firestore

1. In the left sidebar, go to **Build > Firestore Database**.
2. Click **Create database**.
3. Choose **Start in production mode** (never leave unrestricted read/write rules).
4. Select the Cloud Firestore location closest to your users and click **Enable**.

---

## 5. Environment Variables

Copy `.env.example` to `.env.local` in the project root:

```bash
cp .env.example .env.local
```

Populate the required client-side variables:

| Variable | Required | Description |
|----------|----------|-------------|
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Yes | Web API key from `firebaseConfig.apiKey` |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Yes | Auth domain from `firebaseConfig.authDomain` |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Yes | Project ID from `firebaseConfig.projectId` |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Yes | App ID from `firebaseConfig.appId` |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Optional | Sender ID from `firebaseConfig.messagingSenderId` |
| `NEXT_PUBLIC_USE_FIREBASE_EMULATORS` | Optional | Set to `true` to use local Firebase Emulator Suite |

> [!CAUTION]
> Never commit `.env.local` to version control, and never add Firebase Admin service-account keys or private secrets to any `NEXT_PUBLIC_*` variable.

---

## 6. Firebase Spark Plan Compatibility

| Service | Plan | Notes |
|---------|------|-------|
| Firebase Authentication | Spark (Free) | Email/Password enabled |
| Cloud Firestore | Spark (Free) | 1 GiB storage, 50K reads/day, 20K writes/day |
| Firestore Security Rules | Spark (Free) | Enforces multi-tenant isolation & RBAC |
| Cloud Functions | Blaze (Paid) | **Not used** — all logic runs via client SDK + Security Rules |
