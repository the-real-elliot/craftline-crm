# Craftline — Firestore Database Schema

All collections are defined as constants in `src/lib/firebase/firestore.ts` (`COLLECTIONS`).

## Collections Overview

| Collection | Purpose | Document ID | Ownership / Isolation |
|------------|---------|-------------|-----------------------|
| `users` | User profile & onboarding state | `{uid}` | User-owned (`request.auth.uid == uid`) |
| `organizations` | Top-level tenant organization | Auto-ID | Organization members; updated by Owner/Admin |
| `workspaces` | Isolated workspace inside an org | Auto-ID | Scoped by `organizationId`; workspace members |
| `workspaceMembers` | User-to-workspace membership & role | `{workspaceId}_{uid}` | Deterministic ID prevents duplicate memberships |
| `invitations` | Pending workspace invitations | Auto-ID | Scoped by `organizationId` & `workspaceId` |
| `workspaceModules` | Activated modules per workspace | `{workspaceId}_{moduleId}` | Scoped by `workspaceId` & `organizationId` |
| `notifications` | In-app notifications per user/workspace | Auto-ID | Scoped by `userId`, `workspaceId`, `organizationId` |
| `activityLogs` | Workspace audit trail | Auto-ID | Scoped by `workspaceId` & `organizationId` |
| `userPreferences` | Per-user theme, sidebar, & notification prefs | `{uid}` | User-owned (`request.auth.uid == uid`) |

## Entity Relationships

```
users (uid)
  └──< workspaceMembers ({workspaceId}_{uid}) >── workspaces (workspaceId)
                                                      ├── organizationId ──> organizations (orgId)
                                                      ├──< workspaceModules ({workspaceId}_{moduleId})
                                                      ├──< invitations
                                                      ├──< notifications (userId + workspaceId)
                                                      └──< activityLogs (workspaceId)
```

## Design Principles

- **No unbounded arrays:** Membership, modules, and activity logs use dedicated collections instead of arrays inside `organizations` or `workspaces`.
- **Deterministic IDs:** `workspaceMembers` (`{workspaceId}_{userId}`) and `workspaceModules` (`{workspaceId}_{moduleId}`) prevent duplicates and enable direct `get()` lookups in Firestore Security Rules.
- **Spark-compatible:** No Cloud Functions triggers; timestamps use `serverTimestamp()` from the client SDK.
