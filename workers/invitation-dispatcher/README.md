# Craftline Invitation Dispatcher (Cloudflare Worker)

Serverless dispatcher compatible with **Firebase Spark (Free)**, **Cloudflare Workers (Free)**, and **Resend (Free)**.

## Responsibilities

1. Verifies the caller's Firebase ID token (`RS256` against Google's JWK endpoint) and confirms `email_verified === true`.
2. Checks workspace membership and RBAC (`owner` / `admin` / `manager` role hierarchy) via Firestore REST API using a **least-privilege GCP Service Account**.
3. Looks up whether the invited email already belongs to a Firebase Auth account via Identity Toolkit `accounts:lookup`:
   - If present, idempotently writes `notifications/invite_{invitationId}_{uid}` (`type: "invitation"`) independently of email delivery.
   - Never discloses account existence in any Worker HTTP response or `invitations` field.
4. Acquires a Firestore `updateTime`-guarded lock (`emailStatus = "sending"`) with automatic stale-lock recovery (`>= 120s`) before calling Resend with `Idempotency-Key`.

## Least-Privilege GCP Service Account Setup

1. In Google Cloud Console -> **IAM & Admin -> Service Accounts**, create a dedicated service account (e.g., `craftline-invite-dispatcher@craftline-64762.iam.gserviceaccount.com`).
2. Assign **only**:
   - `roles/datastore.user` (Cloud Datastore User â€” read/write Firestore documents)
   - `roles/firebaseauth.viewer` (Firebase Authentication Viewer â€” read-only `accounts:lookup` by email; cannot modify users or delete accounts)
3. Generate a JSON key and keep it strictly offline / inside Cloudflare Worker secrets.

## Cloudflare Encrypted Secrets

From `workers/invitation-dispatcher/`:

```bash
wrangler secret put FIREBASE_SERVICE_ACCOUNT_EMAIL
wrangler secret put FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY
wrangler secret put RESEND_API_KEY
```

For `FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY`, paste the `private_key` value from the Service Account JSON (newlines or `\n` escapes are both supported).

## GoDaddy DNS Records Required by Resend (`craftline.site`)

Wait until Resend generates exact domain values in **Resend -> Domains -> Add Domain (`craftline.site`)**, then configure in GoDaddy DNS (without purchasing GoDaddy email hosting):

- **SPF (`TXT`)**: Resend-generated `send` subdomain TXT record (`v=spf1 include:amazonses.com ~all` as provided by Resend)
- **DKIM (`TXT`)**: Resend-generated `resend._domainkey` TXT record
- **MX**: Resend-generated `send` MX bounce record
- **DMARC (`TXT`)**: `_dmarc` -> `v=DMARC1; p=none; rua=mailto:dmarc@craftline.site` (optional `p=quarantine` once verified)

## Frontend Configuration

Set the deployed Worker URL in `.env.production.local` (or `.env.local` for local preview):

```bash
NEXT_PUBLIC_INVITATION_WORKER_URL=https://craftline-invitation-dispatcher.<your-subdomain>.workers.dev
```

Then rebuild and redeploy Firebase Hosting.
