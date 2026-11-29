# Craftline WebStudio Module (Phase 1 — Visual Website Builder)

Craftline WebStudio is a modular drag-and-drop visual website builder integrated cleanly at `/webstudio`, isolated inside `src/components/webstudio/*` and `src/lib/webstudio/*`, and engineered for Firebase **Spark Free Plan** compatibility.

## Phase 1 Scope & Domain Management Foundation

- **Design-Only & Client-Side Export**: Multi-page visual website creation, interactive preview, and full HTML/CSS/JS + assets ZIP export.
- **Website Studio Domains (`/webstudio/domains`)**:
  - Automatic default subdomain reservation (`{website-slug}.craftline.site`) plus optional nested subdomains (`shop.{slug}.craftline.site`) with reserved-label protection and atomic global uniqueness (`webstudioDomains/{fqdn}`).
  - Guided Custom Domain connection (`acme.com`, `www.acme.com`, `shop.acme.com`) generating `_craftline-verify.{domain}` TXT ownership tokens and reading A/CNAME DNS targets strictly from hosting infrastructure environment variables (`NEXT_PUBLIC_WEBSTUDIO_HOSTING_A_RECORDS`, `NEXT_PUBLIC_WEBSTUDIO_HOSTING_CNAME_TARGET`, `NEXT_PUBLIC_WEBSTUDIO_SUBDOMAIN_ROUTING_ACTIVE`, `NEXT_PUBLIC_WEBSTUDIO_SSL_PROVISIONING_ENABLED`) without inventing placeholder IPs.
  - Strict 7-step lifecycle (`domain_added`, `ownership_verification_pending`, `dns_configuration_pending`, `dns_verifying`, `ssl_provisioning_pending`, `connected`, `error`) with live DNS-over-HTTPS / Verifier Worker checks logged to immutable `webstudioDomainVerifications` records.
  - Isolated hostname router at `/site`, pure Next.js middleware helper (`src/lib/webstudio/next-middleware-handler.ts`), and Cloudflare edge router worker (`workers/domain-router/`) enforcing multi-tenant isolation (`organizationId`, `workspaceId`, `websiteId`) and blocking unverified custom domains.
  - Note: Public DNS routing, wildcard `*.craftline.site` edge records, and automated TLS provisioning remain inactive until hosting infrastructure env vars and DNS/Worker bindings are configured; no Firebase deployment is triggered from client code.

## Core Architecture

1. **Module Gating**: Requires `{workspaceId}_website-studio` active in `workspaceModules` (handled by `WebStudioModuleGuard` with one-click activation on `/webstudio` or `/modules`).
2. **State, Undo/Redo & Persistence**:
   - `WebStudioContext` maintains a bounded 60-entry undo/redo snapshot stack, copy/paste/duplicate clipboard, keyboard shortcuts (`Ctrl/Cmd+S`, `Ctrl/Cmd+Z`, `Ctrl+Shift+Z`/`Ctrl+Y`, `Ctrl+C`, `Ctrl+V`, `Ctrl+D`, `Ctrl+G`, `Delete`, arrow nudges), and debounced cloud autosave.
   - Immediate `localStorage` draft recovery banner restores unsaved edits across refreshes.
   - Named version snapshots persist to immutable `webstudioVersions` documents in Firestore.
3. **Hybrid Canvas + Responsive Breakpoints**:
   - Freeform X/Y positioning, 8-handle resizing (Shift aspect lock), rotation (Shift 15° snap), container nesting, smart 6px alignment guides, optional grid snap, rulers, zoom, and Space-drag panning.
   - Flexbox & CSS Grid layout containers alongside 28 draggable elements, 16 section categories (32 multi-variation sections), and 11 multi-page starter templates.
   - 5 cascading breakpoints (`desktop` 1280px, `laptop` 1024px, `tablet` 768px, `mobile_landscape` 568px, `mobile_portrait` 390px) where tablet/mobile overrides do not alter desktop styles.
4. **Asset & Design System Management (Spark Plan Compliant)**:
   - Bitmaps auto-compressed via `HTMLCanvasElement` into inline Data URLs (`<= 340 KB`), SVGs sanitized (`<script>` stripped), custom WOFF2/TTF fonts (`<= 320 KB`) or Google Fonts CSS URLs, and larger videos stored locally in IndexedDB (`idb://<blobId>`) with zero Cloud Storage Blaze billing.
5. **Preview & Multi-Page ZIP Export**:
   - Interactive live iframe preview across all 5 breakpoints and internal page links.
   - `website-exporter.ts` + zero-dependency `zip-writer.ts` package per-page semantic HTML (`index.html`, `<slug>.html`), responsive `@media` CSS (`styles.css`), interaction runtime (`script.js`), extracted binary/SVG assets (`assets/*`), `site.webmanifest.json`, `project.json`, and `README.md`.
