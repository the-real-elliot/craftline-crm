# CRAFTLINE â€” Next Tasks & Roadmap

**Last Audited:** 2026-11-26  

---

## 1. Immediate Post-Migration Verification Tasks

1. **Confirm Live Firebase & Auth on New Laptop:**
   - Sign in with an existing test account on `http://localhost:3000/login` to verify `.env.local` Firebase config and Firestore connectivity (`craftline-64762`).
2. **Enable & Verify Google Sign-In:**
   - In **Firebase Console -> Authentication -> Sign-in method**, enable **Google** provider and test the popup flow on `/login` and `/register`.
3. **Verify Cloudflare Invitation Dispatcher Worker (if using team email invites):**
   - Ensure `NEXT_PUBLIC_INVITATION_WORKER_URL` is set in `.env.production.local` (and `.env.local` if testing live dispatch).
   - Verify Resend DNS records (`SPF`, `DKIM`, `MX`, `DMARC`) for `craftline.site` are verified.

---

## 2. Next Product Development Tasks

1. **Part 2, Stage 11 â€” ERP Module (`erp`):**
   - Implement `src/lib/types/erp.ts`, validation, Firestore services, `firestore.rules` + `firestore.indexes.json` entries, `ErpModuleGuard`, and `/erp/*` routes (inventory, procurement, operations), then flip `erp` status in `src/lib/constants/modules.ts` from `'coming_soon'` to `'available'`.
2. **Add Automated Test Runner Script:**
   - Configure a `"test"` script in `package.json` to run the existing test suites in `tests/` (`crm.test.ts`, `invitation-dispatcher.test.ts`, `invitations.test.ts`, `permissions-and-validation.test.ts`).
3. **UI & Dependency Cleanup (Technical Debt):**
   - Consolidate `framer-motion` / `motion` duplicate packages in `package.json`.
   - Decide whether to keep or remove standalone unused primitives (`LuminousCard`, `LayeredNumberCard`) in `src/components/ui/`.
4. **Remaining Planned Modules (Stages 12+):**
   - `Business Portals` -> `Website Studio` -> `Web Analytics` -> `Hosting` -> `Backend Management` -> `API Management`.
