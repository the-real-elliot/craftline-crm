# Craftline Firebase Spark Plan Compatibility Audit

Craftline is engineered to run **strictly on the Firebase Spark Free Plan** without billing enabled or Firebase Blaze upgrades. Official Firebase Spark plan bounds verified before architecture design:

- **Cloud Firestore (Spark)**: `50,000` reads/day, `20,000` writes/day, `20,000` deletes/day, `1 GiB` total storage, `10 GiB/month` egress. Firestore TTL deletes & PITR require Blaze.
- **Firebase Hosting (Spark)**: `10 GiB` storage, `360 MB/day` (~10 GiB/month) transfer, static content (`output: "export"`).
- **Firebase Cloud Functions / Firebase App Hosting**: **Unavailable on Spark** (strictly require Blaze billing).

| Area | Capability | Service Used | Available on Spark? | Spark Limits / Bottlenecks | External Hosting Required? | Paid Infra Required? | Current Implementation State | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Core** | Multi-Tenant Auth & RBAC | Firebase Auth + `firestore.rules` | Yes | 50k MAU free; rules cap 10 `get()/exists()` | No | No ($0) | **Fully Functional** | Authoritative workspace/org isolation in Firestore rules. |
| **Core** | Craftline Web App Frontend | Firebase Hosting (`output: "export"`) | Yes | 10 GiB storage, 360 MB/day egress | No | No ($0) | **Fully Functional** | Next.js SSR (`App Hosting`) deliberately disabled. |
| **Web Analytics** | Aggregated Dashboard & Demo Mode | Firestore `analyticsDaily` & `analyticsHourly` | Yes | 1–90 aggregate docs read per query (never scans raw events) | No | No ($0) | **Fully Functional** | Explicit in-memory Demo Mode isolated from live Firestore aggregates. |
| **Web Analytics** | Live Public Tracker & Ingestion (`/craftline.js`) | Static `/craftline.js` + `workers/platform-gateway` | Partial | 20k Firestore writes/day; Cloudflare Free 100k req/day; free `CF-IPCountry` | Yes (Cloudflare Free) | No ($0) | **External Free Worker Required** | Server-side ingestion prevents clients from manipulating totals directly. |
| **Web Analytics** | Event Log Retention Purge | Manual Admin/Manager Batch Delete (`purgeExpiredAnalyticsEvents`) | Yes | Up to 200 docs/batch inside 20k deletes/day | No | No ($0) | **Fully Functional** | Replaces Blaze-only scheduled functions / Firestore TTL. |
| **API Management** | Cryptographic Keys, Rotation & Interactive Docs | Web Crypto SHA-256 + `apiKeys` Firestore | Yes | Only 64-char SHA-256 hash & prefix persisted | No | No ($0) | **Fully Functional** | Full secret shown once in memory and never logged or stored. |
| **API Management** | Scoped REST Gateway & Rate Limiting | `workers/platform-gateway` + `apiRateLimits` + `apiLogs` | Partial | Single-doc Firestore counter ~1 write/sec contention ceiling | Yes (Cloudflare Free) | No ($0) | **Spark MVP (Limited)** | Production high-RPS distributed rate limiting recommends external Redis/Upstash or Cloudflare Rate Limiting. |
| **Backend Management** | Endpoint Toggles, Public Config & Diagnostics | Firestore `backendEndpoints`, `backendConfigs`, `backendDiagnostics` | Yes | Rejects secrets (`ghp_`, `AIza`, `PRIVATE KEY`) before write | No | No ($0) | **Fully Functional** | Private secrets remain strictly in deployment provider CLI (`wrangler secret put`). |
| **Backend Management** | Firebase Cloud Functions / Cron Jobs | Google Cloud Functions *(Excluded)* | **No** | Strictly requires Blaze plan | Yes | Yes (Excluded) | **Blocked / Replaced** | Replaced by free-tier Cloudflare Workers + manual client batch purge. |
