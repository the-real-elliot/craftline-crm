# Firebase Spark Plan Setup Instructions (`craftline-64762`)

Craftline is configured for Firebase project **`craftline-64762`** and operates 100% on the **Firebase Spark (Free) Plan** — zero Cloud Functions or paid add-ons are required.

## 1. Environment Variables (`.env.local`)

Create `.env.local` in `CRAFTLINE/` from `.env.example` using your Firebase Console Web App config for **`craftline-64762`** (`.env.local` is git-ignored):

```env
NEXT_PUBLIC_FIREBASE_API_KEY=<your-firebase-api-key>
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=craftline-64762.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=craftline-64762
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=craftline-64762.firebasestorage.app
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=<your-messaging-sender-id>
NEXT_PUBLIC_FIREBASE_APP_ID=<your-firebase-app-id>
NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID=<your-measurement-id>
```

## 2. Firebase Console One-Time Setup for `craftline-64762`

1. Open [Firebase Console — craftline-64762](https://console.firebase.google.com/project/craftline-64762).
2. **Authentication**:
   - Enable **Email/Password** sign-in provider.
   - Optionally enable **Google** sign-in provider.
   - Add your hosting/custom domains under **Authentication -> Settings -> Authorized domains** (`craftline-64762.web.app`, `craftline-64762.firebaseapp.com`, `localhost`).
3. **Cloud Firestore**:
   - Create the Firestore Database in **Production mode** (select your preferred multi-region/region).

## 3. Deploy Firestore Rules, Indexes & Static Hosting

Run these commands inside `CRAFTLINE/`:

```bash
# 1. Authenticate Firebase CLI
npx firebase-tools@latest login

# 2. Verify active project (already set in .firebaserc -> craftline-64762)
npx firebase-tools@latest use craftline-64762

# 3. Deploy Firestore Security Rules & Composite Indexes
npx firebase-tools@latest deploy --only firestore:rules,firestore:indexes

# 4. Build static Next.js bundle (outputs to out/) & deploy Firebase Hosting
npm run build
npx firebase-tools@latest deploy --only hosting
```

## 4. Optional External Integration (Spark-Compatible)

- **Invitation Emails (`workers/invitation-dispatcher`)**: Because Spark plan does not include Blaze Cloud Functions, Craftline uses a free-tier Cloudflare Worker + Resend (optional). Without configuring `NEXT_PUBLIC_INVITATION_WORKER_URL`, workspace invitations automatically fall back to manual copyable invite links on Spark.
