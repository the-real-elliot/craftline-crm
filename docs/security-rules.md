# Craftline — Firestore Security Rules & RBAC

Craftline enforces all tenant isolation and role-based permissions at the database layer using `firestore.rules`. Frontend visibility checks (`usePermissions`) only improve UX and are never treated as a security boundary.

---

## Roles & Hierarchy

1. **Owner (`owner`)**: Full control over organization, workspaces, members, modules, and records.
2. **Administrator (`admin`)**: Manage workspaces, invite/remove members (below Owner), activate/deactivate modules, manage records.
3. **Manager (`manager`)**: Invite members, configure modules, manage records, view reports.
4. **Member (`member`)**: Create and update records, view reports.
5. **Viewer (`viewer`)**: Read-only access to records and reports.

---

## Security Guarantees in `firestore.rules`

- **Default Deny:** Any collection not explicitly matched is denied (`allow read, write: if false`).
- **Workspace Isolation:** Membership is verified via deterministic `workspaceMembers/{workspaceId}_{uid}` documents.
- **No Self-Promotion:** `workspaceMembers` updates explicitly forbid `resource.data.userId == request.auth.uid` and prevent non-owners from assigning `admin` or `owner` roles.
- **Atomic Owner Bootstrapping:** Creating a workspace's initial `owner` membership uses `getAfter()` to verify the caller is the `ownerId` of the workspace being created in the same batch.
- **Immutable Audit Logs:** `activityLogs` allows member creation (`userId == request.auth.uid`) and member reads, while `update` and `delete` are unconditionally denied.
