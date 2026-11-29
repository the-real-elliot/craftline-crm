# Craftline Security Rules Architecture (`firestore.rules`)

Craftline enforces database-level multi-tenant isolation, RBAC permissions, module gating, and schema validation directly in `firestore.rules` without Cloud Functions or Blaze dependencies.

## Core Security Invariants

1. **Zero Public Access & Explicit Default Deny**: Root fallback `match /{document=**} { allow read, write: if false; }`. Never uses `allow read, write: if true;`.
2. **Multi-Tenant Workspace & Organization Isolation**: Every CRM read/write validates `workspaceMembers/{workspaceId}_{request.auth.uid}` existence and checks `workspaces/{workspaceId}.organizationId == request.resource.data.organizationId` on create.
3. **CRM Module Gating**: All CRM collection operations require `workspaceModules/{workspaceId}_crm` to exist with `isActive == true`.
4. **Role-Based Access Control (RBAC)**:
   - `owner` / `admin`: Full CRM CRUD, delete access (`canDeleteCrm`), pipeline stage customization (`crmPipelines`), and workspace CRM settings (`crmSettings`).
   - `member`: Read/create/update CRM records (`canWriteCrm`), convert qualified leads, move pipeline stages, manage cases/tasks/meetings; cannot delete CRM records or change CRM settings/pipeline stages.
   - `accountant` / `viewer`: Strictly read-only (`canReadCrm`); all creates, updates, and deletes are rejected at the Firestore layer.
5. **Immutable Audit & Ownership Fields**: Updates to CRM documents enforce `immutableCrmAuditFields()` (`workspaceId`, `organizationId`, `createdBy`, `createdAt` cannot change).
6. **Privilege Escalation Protection (`organizationMembers`)**: Creating or updating `organizationMembers/{organizationId}_{userId}` validates either organization ownership (`organizations/{orgId}.ownerId == request.auth.uid` for `'owner'`) or a matching role/org record in `workspaceMembers/{workspaceId}_{request.auth.uid}`.
7. **State Machine & Append-Only Protection**:
   - `crmLeads`: Enforces valid status progression; converted leads cannot be edited back to open states; `convertedContactId` unlinking on contact deletion is restricted to `canDeleteCrm`.
   - `crmDeals`: Enforces allowed stage transitions via `isValidDealStageTransition` and stage/status synchronization (`won`/`lost`/`open`).
   - `crmInteractions` & `crmActivities`: Append-only timeline records (`allow update: if false;`).
   - `crmTickets`: Immutable `ticketNumber` after creation.
8. **Payload Bounds**: Allowlists exact keys (`keys().hasAll` / `keys().hasOnly`), caps string sizes (`maxLen`), array lengths (`tags <= 20`, `attendees <= 30`, `stages <= 12`), and validates URLs (`https?://`), dates (`YYYY-MM-DD`), and SLA ranges.
9. **WebStudio Module Gating & Spark Storage Safety**:
   - All `webstudioProjects`, `webstudioVersions`, and `webstudioAssets` reads/writes require `workspaceModules/{workspaceId}_website-studio` with `isActive == true`.
   - Write access grants `owner`, `admin`, `manager`, and `member` edit capabilities (`canWriteWebStudio`), while project/version deletion is restricted to `owner`, `admin`, and `manager` (`canDeleteWebStudio`); creators can also delete their own assets.
   - `webstudioVersions` snapshots are strictly immutable after creation (`allow update: if false;`), and all `snapshotJson` payloads are bounded to `900,000` characters (`urlOrData` to `480,000` chars) to remain strictly compatible with Firebase Spark Plan Firestore limits.
10. **WebStudio Domain Uniqueness, Ownership & Anti-Takeover (`webstudioDomains`, `webstudioDomainVerifications`, `webstudioSitePublications`)**:
   - `webstudioDomains/{fqdn}` uses the normalized hostname as its deterministic document ID and enforces `!exists(...)` on `create` to guarantee atomic domain uniqueness across all organizations.
   - Domain mutations require `canManageWebStudioDomains(workspaceId)` (`owner`, `admin`, `manager` with active `website-studio` module) plus `websiteBelongsToTenant(websiteId, workspaceId, orgId)`, blocking cross-organization hijack attempts.
   - `webstudioDomains` locks `organizationId`, `workspaceId`, `websiteId`, `domain`, `kind`, `rootDomain`, `verificationRecordName`, `verificationToken`, `createdBy`, and `createdAt` after creation; `webstudioDomainVerifications` is strictly immutable (`allow update: if false;`).
11. **Web Analytics, API Management & Backend Security (`analyticsDaily`, `analyticsHourly`, `analyticsEvents`, `apiKeys`, `apiLogs`, `apiRateLimits`, `backendEndpoints`, `backendConfigs`, `backendDiagnostics`)**:
   - `organizations/{orgId}/analyticsDaily` & `analyticsHourly` disallow ALL client writes (`allow create, update, delete: if false;`), preventing client manipulation of analytics totals; reads require `isWorkspaceMember` + active `web-analytics` module.
   - `organizations/{orgId}/analyticsEvents` allows client `delete` only for `owner`/`admin`/`manager` with `web-analytics` active so retention cleanup works on Spark without paid Blaze TTL/Cloud Functions.
   - `apiKeys` enforces 64-character `keyHashSha256`, capped masked `keyPrefix` (`<= 30` chars), immutable key hash/scopes on update, no deletion (`allow delete: if false;`), and `owner`/`admin`/`manager` RBAC + `api-management` module gating.
   - `apiLogs` and `apiRateLimits` deny all client writes (`apiRateLimits` denies all client reads & writes).
   - `backendConfigs` blocks secret patterns (`ghp_`, `AIza`, `PRIVATE KEY`) and protects call counters on `backendEndpoints`; `backendDiagnostics` is strictly append-only.

## Validating & Deploying Rules

```bash
# Dry-run compile syntax check (works offline)
npx firebase-tools@latest deploy --only firestore:rules --dry-run

# Local Emulator Suite (requires Java 11+ installed)
npx firebase-tools@latest emulators:start --only auth,firestore

# Deploy rules and composite indexes to craftline-64762
npx firebase-tools@latest login
npx firebase-tools@latest use craftline-64762
npx firebase-tools@latest deploy --only firestore:rules,firestore:indexes
```
