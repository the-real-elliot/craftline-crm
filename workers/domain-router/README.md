# Craftline Website Studio — Edge Hostname & DNS Verification Worker

Optional edge companion worker enabling multi-tenant hostname resolution (`{slug}.craftline.site`, custom domains) and server-side DNS-over-HTTPS verification alongside Craftline's Firebase Spark static build.

## Capabilities

1. **Incoming Host Routing**:
   - Platform hosts (`craftline.site`, `www.craftline.site`, `app.craftline.site`) pass through to the Craftline SaaS application cleanly.
   - Customer hosts (`acme.craftline.site`, `shop.acme.com`) resolve against Firestore (`webstudioDomains` + `webstudioSitePublications`), enforcing organization/website isolation and rejecting unverified/unconnected domains.
2. **DNS Verification (`GET /verify-dns?name=...&type=TXT|CNAME|A`)**:
   - Performs server-side DNS-over-HTTPS queries against Cloudflare DoH (`https://cloudflare-dns.com/dns-query`).

> **Deployment Note**: Do not point public wildcard or custom-domain DNS here until this worker is deployed and configured with a Firebase service account/token or public read projection.
