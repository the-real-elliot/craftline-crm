# Craftline Salesforce-Inspired CRM Module (`/crm`)

The CRM workspace is completely isolated under `src/app/crm/*`, `src/components/crm/*`, and `src/lib/services/crm-*`, leaving the Craftline landing page, auth pages, platform dashboard, and settings untouched.

## Implemented Routes & Capabilities

| Route | Module | Key Features |
| :--- | :--- | :--- |
| `/crm` | **Sales & Service Console** | Timeframe (`all`, `30d`, `90d`, `365d`) and owner scope (`all`, `mine`) filters; 6 live KPI cards; SVG pipeline funnel, monthly closed-won revenue chart, lead source donut; Key Accounts, Activities, Upcoming Meetings, and Open Tasks panels. |
| `/crm/accounts` | **Accounts / Companies** | Industry, tier (`enterprise`/`mid_market`/`smb`/`startup`), and status filters; bulk status updates; CSV export; Account 360° drawer with linked Contacts, Deals, Cases, Meetings, Interactions, and quick-create modals. |
| `/crm/leads` | **Lead Management** | Lead scoring (`0-100`), hot/warm/cold rating, estimated value, bulk status updates, interactive status path inside Lead 360° drawer, and atomic single-batch Lead Conversion (creates/links Account + Contact + optional Opening Deal). |
| `/crm/contacts` | **Contact Management** | Account linking, department & LinkedIn fields, customizable table columns, bulk status updates, CSV export, Contact 360° drawer with Interaction logging and quick Deal/Task creation. |
| `/crm/pipeline` | **Sales Kanban Pipeline** | Interactive HTML5 drag-and-drop stage board + stage transition controls, owner/account/search filters, weighted value totals, Stage Probability Configuration modal, and Won/Lost Outcome modal. |
| `/crm/deals` | **Opportunities & Deals** | Deal types (`new_business`, `expansion`, `renewal`), customizable columns, weighted forecast metrics, Deal 360° drawer with clickable Salesforce-style Stage Path, next-step tracking, and CSV export. |
| `/crm/support` | **Customer Service / Cases** | Dual Table and Support Queue Board views, automated SLA deadline computation & breach detection, priority/status/category filters, Case 360° drawer with resolution summary & interaction thread. |
| `/crm/tasks` | **Tasks & Follow-ups** | Multi-entity linking (Account, Lead, Contact, Deal, Case), `Open` / `Overdue` / `Due Today` / `Completed` / `All` tabs, quick completion toggle, and workspace reminder panel. |
| `/crm/calendar` | **Calendar & Meetings** | Month grid + Agenda list displaying scheduled `crmMeetings`, CRM task due dates, and deal expected close dates; full Meeting CRUD with attendee emails, meeting links, and entity linking. |
| `/crm/activities` | **Activities & Audit Logs** | Customer touchpoints feed + read-only Immutable Workspace Audit Logs tab (`activityLogs`) with search & CSV export. |
| `/crm/reports` | **Reports & Analytics** | Conversion funnel, monthly closed-won revenue trend, lead attribution breakdown, support priority & SLA adherence report, Rep Leaderboard, and one-click CSV report exports. |
| `/crm/team` | **CRM Team & RBAC** | Rep pipeline & case workload breakdown, direct team member invitation modal, role assignment (`owner`, `admin`, `member`, `accountant`, `viewer`), and live permission matrix. |
| `/crm/settings` | **CRM Customization** | Currency selector (`USD`, `EUR`, `GBP`, `INR`, `CAD`, `AUD`), fiscal year start month, default deal close window, lead auto-scoring toggle, priority SLA hour targets, custom dropdown lists, and pipeline probability editor. |

## Architecture & Spark Free Plan Optimizations

- **Shared `CrmDataProvider`** (`src/components/crm/crm-data-context.tsx`): Centralizes workspace CRM reads with a 45-second in-memory TTL cache and optimistic mutations across all 13 CRM pages, avoiding duplicate reads on tab navigation or unbounded `onSnapshot` listeners.
- **Query Caps & Composite Indexes**: Workspace queries use explicit `where('workspaceId', '==', ...)` filters with `limit(120)`–`limit(250)` and indexed `orderBy` clauses.
- **Isolated Light / Dark CRM Theme**: `.crm-workspace[data-crm-theme="dark"]` in `src/components/crm/crm-theme.css` scopes dark mode strictly to `/crm/*` without touching marketing/platform themes.
- **Global Command Search (`⌘K` / `Ctrl+K`)**: Client-side instant search across cached Accounts, Contacts, Leads, Deals, Support Cases, and Meetings (zero extra Firestore reads).
