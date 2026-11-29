# Craftline Platform Gateway Worker (Firebase Spark Compatible)

Free-tier **Cloudflare Worker** powering:
1. First-party **Web Analytics ingestion** (`POST /v1/analytics/collect`) updating Spark-efficient `analyticsDaily` & `analyticsHourly` aggregates plus bounded `analyticsEvents`.
2. Scoped **CRM / Website API Gateway** (`/v1/customers`, `/v1/accounts`, `/v1/leads`, `/v1/orders`, `/v1/tickets`, `/v1/websites`) authenticating hashed `cl_live_*` keys via SHA-256 without storing raw secrets or logging credentials.
3. **Spark Rate-Limiting MVP**: Isolate-level burst guard + fixed-minute `apiRateLimits` document counter.
4. **Health Probe** (`GET /health` & `GET /v1/health`).

No Firebase Blaze plan or Firebase Cloud Functions are required.
