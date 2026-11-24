# Craftline — CRM Module (Stage 10)

The CRM module operates inside Craftline's multi-tenant workspace architecture and is gated by workspace module activation (`workspaceModules/{workspaceId}_crm`).

---

## Routes

- `/crm` — CRM Dashboard (contacts, leads, active deals, pipeline breakdown, conversion rate, upcoming follow-ups, recent interactions, recent CRM activity)
- `/crm/contacts` — Contact CRUD, search, status filter, sorting, pagination, and interaction history
- `/crm/leads` — Lead CRUD, qualification status, history, and duplicate-safe conversion to Contact
- `/crm/pipeline` — Configurable 7-stage pipeline board (`New`, `Contacted`, `Qualified`, `Proposal`, `Negotiation`, `Won`, `Lost`) with validated stage transitions
- `/crm/deals` — Deal CRUD, contact association, assignment, stage history, and interactions
- `/crm/tasks` — Follow-up tasks, priorities, due dates, completion tracking, and in-app reminder notifications

---

## Firestore Collections

- `crmContacts`
- `crmLeads`
- `crmDeals`
- `crmTasks`
- `crmInteractions`
- `crmPipelines`

All collections require `isWorkspaceMember(workspaceId)` and `isCrmActive(workspaceId)` in `firestore.rules`, with role-based write/delete enforcement.
