# Craftline Cloud Firestore Schema

Craftline operates on **Firebase Spark Plan** multi-tenant Cloud Firestore collections. Every workspace and CRM document is scoped by `organizationId` and `workspaceId` with audit attribution (`createdBy`, `createdAt`, `updatedAt`).

## Platform & Multi-Tenant Collections

| Collection | Document ID | Purpose |
| :--- | :--- | :--- |
| `users` | `{uid}` | Authenticated user profile (`uid`, `email`, `displayName`, `photoURL`, `defaultWorkspaceId`). |
| `userPreferences` | `{uid}` | User theme (`theme`), sidebar state, and localization preferences. |
| `organizations` | `{orgId}` | Top-level tenant organization (`name`, `slug`, `businessType`, `ownerId`). |
| `organizationMembers` | `{organizationId}_{userId}` | Organization-level directory & role projection (`organizationId`, `workspaceId`, `userId`, `role`, `displayName`, `email`, `photoURL`). |
| `workspaces` | `{workspaceId}` | Workspace belonging to an organization (`organizationId`, `name`, `slug`, `ownerId`). |
| `workspaceMembers` | `{workspaceId}_{userId}` | Authoritative workspace RBAC membership (`owner`, `admin`, `member`, `accountant`, `viewer`). |
| `invitations` | `{invitationId}` | Pending/accepted/declined workspace invitations with token and email delivery state. |
| `workspaceModules` | `{workspaceId}_{moduleId}` | Activation state per module (CRM gating checks `{workspaceId}_crm`). |
| `notifications` | `{notificationId}` | Recipient-scoped in-app notifications (`userId`, `workspaceId`, `read`, `type`, `link`). |
| `activityLogs` | `{logId}` | Append-only workspace security and operational audit trail. |

## CRM Collections (Spark-Compatible, Isolated in `/crm/*`)

| Collection | Document ID | Key Fields & Relationships |
| :--- | :--- | :--- |
| `crmAccounts` | `{accountId}` | `organizationId`, `workspaceId`, `name`, `industry`, `website`, `phone`, `email`, `billingAddress`, `city`, `country`, `employeeCount`, `annualRevenue`, `accountTier` (`enterprise`/`mid_market`/`smb`/`startup`), `status` (`prospect`/`customer`/`partner`/`churned`/`inactive`), `assignedTo`, `tags[]`, `description`, `createdBy`, `createdAt`, `updatedAt`. |
| `crmContacts` | `{contactId}` | `organizationId`, `workspaceId`, `fullName`, `email`, `phone`, `company`, `accountId`, `accountName`, `department`, `linkedinUrl`, `jobTitle`, `source`, `tags[]`, `status` (`active`/`inactive`/`archived`), `assignedTo`, `originLeadId`, `notes`, `createdBy`, `createdAt`, `updatedAt`. |
| `crmLeads` | `{leadId}` | `organizationId`, `workspaceId`, `fullName`, `email`, `phone`, `company`, `jobTitle`, `source`, `status` (`new`/`contacted`/`qualified`/`unqualified`/`converted`), `rating` (`hot`/`warm`/`cold`), `estimatedValue`, `assignedTo`, `notes`, `convertedContactId`, `convertedAccountId`, `convertedDealId`, `convertedAt`, `history[]`, `createdBy`, `createdAt`, `updatedAt`. |
| `crmDeals` | `{dealId}` | `organizationId`, `workspaceId`, `title`, `value`, `stage` (`new`/`contacted`/`qualified`/`proposal`/`negotiation`/`won`/`lost`), `status` (`open`/`won`/`lost`), `dealType` (`new_business`/`expansion`/`renewal`), `nextStep`, `leadSource`, `expectedCloseDate`, `accountId`, `accountName`, `contactId`, `contactName`, `assignedTo`, `outcomeNote`, `notes`, `history[]`, `createdBy`, `createdAt`, `updatedAt`. |
| `crmPipelines` | `{workspaceId}` | `workspaceId`, `organizationId`, `stages[]` (`id`, `label`, `order`, `probability`), `updatedAt`. |
| `crmTasks` | `{taskId}` | `organizationId`, `workspaceId`, `title`, `description`, `priority` (`low`/`medium`/`high`/`urgent`), `dueDate` (`YYYY-MM-DD`), `completed`, `completedAt`, `assignedTo`, `accountId`, `leadId`, `contactId`, `dealId`, `ticketId`, `reminderSent`, `createdBy`, `createdAt`, `updatedAt`. |
| `crmMeetings` | `{meetingId}` | `organizationId`, `workspaceId`, `title`, `description`, `meetingType` (`discovery`/`demo`/`follow_up`/`qbr`/`support`/`internal`), `status` (`scheduled`/`completed`/`cancelled`), `startAt`, `endAt`, `locationOrUrl`, `attendeeIds[]`, `attendeeEmails[]`, `accountId`, `accountName`, `contactId`, `contactName`, `dealId`, `ticketId`, `assignedTo`, `createdBy`, `createdAt`, `updatedAt`. |
| `crmTickets` | `{ticketId}` | `organizationId`, `workspaceId`, `ticketNumber`, `subject`, `description`, `status` (`new`/`open`/`in_progress`/`waiting_on_customer`/`resolved`/`closed`), `priority` (`low`/`medium`/`high`/`urgent`), `category` (`technical`/`billing`/`onboarding`/`feature_request`/`account`/`other`), `channel` (`email`/`phone`/`portal`/`chat`/`internal`), `accountId`, `accountName`, `contactId`, `contactName`, `dealId`, `assignedTo`, `slaDueAt`, `resolvedAt`, `resolutionSummary`, `tags[]`, `createdBy`, `createdAt`, `updatedAt`. |
| `crmInteractions` | `{interactionId}` | `organizationId`, `workspaceId`, `entityType` (`contact`/`lead`/`deal`/`account`/`ticket`), `entityId`, `entityName`, `type` (`call`/`meeting`/`email`/`note`/`other`), `summary`, `details`, `occurredAt`, `createdBy`, `createdAt`. |
| `crmActivities` | `{activityId}` | Append-only timeline event feed (`organizationId`, `workspaceId`, `activityType`, `entityType`, `entityId`, `entityName`, `subject`, `details`, `actorId`, `actorName`, `occurredAt`, `createdAt`). |
| `crmSettings` | `{workspaceId}` | Workspace CRM customization (`currency`, `fiscalYearStartMonth`, `defaultDealCloseDays`, `autoScoreLeads`, `slaHours`, `customLeadSources[]`, `customIndustries[]`, `customTicketCategories[]`, `customTags[]`, `updatedBy`, `updatedAt`). |

## WebStudio Collections (Phase 1 — Visual Website Builder, Isolated in `/webstudio`)

| Collection | Document ID | Key Fields & Relationships |
| :--- | :--- | :--- |
| `webstudioProjects` | `{projectId}` | `organizationId`, `workspaceId`, `name`, `description`, `templateId`, `pageCount` (1..50), `snapshotJson` (multi-page nodes, reusable components, designSystem, globalSettings up to 900 KB), `createdBy`, `updatedBy`, `createdAt`, `updatedAt`. |
| `webstudioVersions` | `{versionId}` | Immutable milestone snapshots (`projectId`, `workspaceId`, `organizationId`, `label`, `summary`, `snapshotJson`, `createdBy`, `createdAt`). |
| `webstudioAssets` | `{assetId}` | `organizationId`, `workspaceId`, `projectId` (nullable), `name`, `kind` (`image`/`svg`/`video`/`font`), `mimeType`, `urlOrData` (inline compressed Data URL, sanitized SVG URL, external URL, or `idb://<blobId>` local blob ref), `width`, `height`, `sizeBytes`, `altText`, `tags[]`, `createdBy`, `createdAt`, `updatedAt`. |
| `webstudioDomains` | `{fqdn}` | Deterministic FQDN document ID guaranteeing atomic uniqueness (`organizationId`, `workspaceId`, `websiteId`, `websiteName`, `domain`, `kind`, `subdomainLabel`, `rootDomain`, `isPrimary`, `status`, `ownershipStatus`, `dnsStatus`, `sslStatus`, `verificationRecordName`, `verificationToken`, `expectedDnsTarget`, `expectedARecords[]`, `lastCheckedAt`, `lastError`, `verifiedAt`, `createdBy`, `updatedBy`, `createdAt`, `updatedAt`). |
| `webstudioDomainVerifications` | `{verificationId}` | Immutable DNS & SSL verification audit log (`domainId`, `domain`, `organizationId`, `workspaceId`, `websiteId`, `checkType`, `result`, `observedRecords[]`, `message`, `checkedBy`, `checkedAt`). |
| `webstudioSitePublications` | `{websiteId}` | Multi-tenant hostname publication metadata (`websiteId`, `organizationId`, `workspaceId`, `websiteName`, `siteSlug`, `defaultSubdomain`, `primaryDomain`, `publicationStatus`, `pageCount`, `lastSyncedAt`, `updatedBy`, `createdAt`, `updatedAt`). |

## Web Analytics, API Management & Backend Management Collections (Spark Plan)

| Collection | Document ID | Key Fields & Relationships |
| :--- | :--- | :--- |
| `organizations/{orgId}/analyticsDaily` | `{websiteId}_{YYYY-MM-DD}` | Daily pre-aggregated totals (`organizationId`, `workspaceId`, `websiteId`, `websiteName`, `date`, `pageViews`, `sessions`, `bounces`, `totalDurationMs`, `conversions`, `uniqueVisitorHashes[]`, `estimatedUniqueVisitors`, map breakdowns). Server-written only via Gateway. |
| `organizations/{orgId}/analyticsHourly` | `{websiteId}_{YYYY-MM-DDTHH}` | Compact hourly rollups (`organizationId`, `workspaceId`, `websiteId`, `hourBucket`, `pageViews`, `sessions`, `conversions`, `updatedAt`). |
| `organizations/{orgId}/analyticsEvents` | `{eventId}` | Retention-bounded privacy-safe raw beacons (`websiteId`, `eventType`, `eventName`, `path`, `referrerHost`, `source`, `deviceType`, `browser`, `country`, `sessionId`, `visitorHash`, `durationMs`, `occurredAt`, `expiresAt`). |
| `apiKeys` | `{keyId}` | Hashed API keys (`organizationId`, `workspaceId`, `name`, `description`, `keyPrefix`, `keyHashSha256` 64-char SHA-256 digest, `scopes[]`, `status`, `rateLimitPerMinute`, `expiresAt`, `lastUsedAt`, `totalRequests`, `rotatedFromKeyId`, `revokedAt`, `revokedBy`). Raw secret NEVER persisted. |
| `apiLogs` | `{logId}` | Sanitized gateway audit logs (`organizationId`, `workspaceId`, `apiKeyId`, `keyPrefix`, `endpoint`, `method`, `statusCode`, `responseTimeMs`, `rateLimited`, `errorCode`, `timestamp`). Zero auth headers/secrets. |
| `apiRateLimits` | `{keyId}` | Fixed-minute server-side Spark rate counter MVP (`organizationId`, `workspaceId`, `apiKeyId`, `windowKey`, `count`, `updatedAt`). |
| `backendEndpoints` | `{workspaceId}_{endpointKey}` | Workspace endpoint registry & enable/disable toggle (`endpointKey`, `method`, `path`, `requiredScope`, `backingEntity`, `sparkStatus`, `enabled`, `totalCalls`, `errorCount`, `lastError`). |
| `backendConfigs` | `{workspaceId}` | Public env config (`environmentLabel`, `gatewayBaseUrl`, `analyticsRetentionDays`, `defaultConsentRequired`, `publicVars`, `integrationSettings`). Private secrets blocked cleanly. |
| `backendDiagnostics` | `{diagId}` | Append-only live health check probes (`serviceName`, `status`, `latencyMs`, `summary`, `checkedBy`, `checkedAt`). |

## Finance & Accounting Collections (Spark Plan)

| Collection | Document ID | Key Fields & Relationships |
| :--- | :--- | :--- |
| `financeSettings` | `{workspaceId}` | Workspace tax & currency config (`currency`, `countryCode`, `stateCode`, `gstin`, `defaultTaxMode`, `defaultGstRate`, `invoicePrefix`, `fiscalYearStartMonth`, `brandTagline`, `paymentInstructions`). |
| `chartOfAccounts` | `{workspaceId}_{code}` | Account master (`code`, `name`, `accountType`, `category`, `openingBalance`, `isSystem`, `isActive`). |
| `journalEntries` | `{entryId}` | Double-entry journals (`entryNumber`, `entryDate`, `status`: `draft`/`posted`/`reversed`, `sourceType`, `sourceId`, `idempotencyKey`, `reversalOfEntryId`, `reversedByEntryId`, `lines[]`, `totalDebit`, `totalCredit`). Immutable once posted. |
| `financeInvoices` | `{invoiceId}` | GST/tax invoices (`invoiceNumber`, `customerId`, `customerName`, `customerEmail`, `customerGstin`, `customerStateCode`, `workspaceStateCode`, `status`, `taxMode`, `lineItems[]`, `cgstTotal`, `sgstTotal`, `igstTotal`, `totalAmount`, `paidAmount`, `balanceDue`, `portalVisible`, `journalEntryId`). |
| `financeCreditNotes` | `{creditNoteId}` | Invoice reversals/adjustments (`creditNoteNumber`, `invoiceId`, `subtotal`, `taxTotal`, `totalAmount`, `journalEntryId`). |
| `financeExpenses` | `{expenseId}` | Expenses (`expenseNumber`, `category`, `vendorId`, `vendorName`, `amount`, `gstRate`, `taxAmount`, `totalAmount`, `receiptDataOrUrl` `<= 480 KB`, `status`: `pending_approval`/`approved`/`rejected`/`paid`, `journalEntryId`). |
| `financePayments` | `{payId}` | Idempotent settlement records (`paymentNumber`, `direction`, `entityType`, `entityId`, `invoiceId`, `expenseId`, `amount`, `paymentMethod`, `referenceNumber`, `verificationSource`: `manual_finance_record`/`external_gateway_verified`, `idempotencyKey`, `journalEntryId`). |
| `financeAuditLogs` | `{logId}` | Append-only financial mutation audit log (`action`, `entityType`, `entityId`, `summary`, `actorId`, `timestamp`). |
| `erpCatalogItems` | `{itemId}` | Shared ERP products & services (`sku`, `name`, `kind`: `product`/`service`, `hsnSacCode`, `unitPrice`, `gstRate`, `stockQuantity`, `isActive`). |
| `erpOrders` | `{orderId}` | Atomic ERP/CRM/Website order checkouts (`orderNumber`, `source`, `customerId`, `items[]`, `totalAmount`, `invoiceId`, `idempotencyKey`). |

## Business Portals Collections (Isolated External Client & Vendor Access)

| Collection | Document ID | Key Fields & Relationships |
| :--- | :--- | :--- |
| `portalSettings` | `{workspaceId}` | Portal branding (`portalName`, `welcomeMessage`, `brandPrimaryColor`, `logoDataOrUrl`, `portalSlug`, `features`, `announcements[]`). |
| `portalUsers` | `{workspaceId}_{uid}` | External portal identities strictly separated from `workspaceMembers` (`userId`, `role`: `client`/`vendor`, `email`, `displayName`, `companyName`, `linkedEntityId`, `status`: `active`/`suspended`). |
| `portalInvitations` | `{inviteId}` | One-time invite tokens (`email`, `role`, `linkedEntityId`, `tokenHash` SHA-256, `inviteTokenPreview`, `status`, `emailDeliveryStatus`, `expiresAt`). |
| `portalQuotations` | `{quoteId}` | Client quotes (`quoteNumber`, `customerId`, `customerEmail`, `status`: `draft`/`sent`/`accepted`/`rejected`/`converted`, `lineItems[]`, `totalAmount`, `convertedInvoiceId`). |
| `portalPurchaseOrders` | `{poId}` | Vendor purchase orders (`poNumber`, `vendorId`, `vendorEmail`, `status`, `deliveryTrackingNote`, `vendorInvoiceRef`, `totalAmount`). |
| `portalConversations` | `{threadId}` | Scoped partner threads (`portalUserId`, `participantEntityId`, `participantRole`, `subject`, `status`, `unreadByStaff`, `unreadByExternal`). |
| `portalMessages` | `{msgId}` | Messages within `portalConversations` (`threadId`, `senderId`, `senderRole`, `body`, `createdAt`). |
| `portalDocuments` | `{docId}` | Role & entity scoped shared files (`title`, `category`, `targetRole`, `assignedUserId`, `assignedEntityId`, `fileDataOrUrl` `<= 480 KB`, `expiresAt`, `downloadCount`, `history[]`). |
| `portalActivity` | `{activityId}` | Append-only portal security & partner activity log. |

## Composite Indexes (`firestore.indexes.json`)

1. `notifications`: `(userId ASC, workspaceId ASC, createdAt DESC)` and `(userId ASC, type ASC, createdAt DESC)`
2. `activityLogs`: `(workspaceId ASC, createdAt DESC)`
3. `invitations`: `(workspaceId ASC, createdAt DESC)` and `(email ASC, status ASC, createdAt DESC)`
4. `crmAccounts`: `(workspaceId ASC, updatedAt DESC)`
5. `crmContacts`: `(workspaceId ASC, updatedAt DESC)`
6. `crmLeads`: `(workspaceId ASC, updatedAt DESC)`
7. `crmDeals`: `(workspaceId ASC, updatedAt DESC)`
8. `crmTasks`: `(workspaceId ASC, dueDate ASC)`
9. `crmMeetings`: `(workspaceId ASC, startAt ASC)`
10. `crmTickets`: `(workspaceId ASC, updatedAt DESC)`
11. `crmInteractions`: `(workspaceId ASC, occurredAt DESC)` and `(workspaceId ASC, entityType ASC, entityId ASC, occurredAt DESC)`
12. `crmActivities`: `(workspaceId ASC, occurredAt DESC)`
13. `webstudioProjects`: `(workspaceId ASC, updatedAt DESC)`
14. `webstudioVersions`: `(workspaceId ASC, projectId ASC, createdAt DESC)`
15. `webstudioAssets`: `(workspaceId ASC, updatedAt DESC)`
16. `webstudioDomains`: `(workspaceId ASC, createdAt DESC)`
17. `webstudioDomainVerifications`: `(workspaceId ASC, checkedAt DESC)` and `(workspaceId ASC, domainId ASC, checkedAt DESC)`
18. `webstudioSitePublications`: `(workspaceId ASC, updatedAt DESC)`
19. `analyticsDaily` (COLLECTION_GROUP): `(workspaceId ASC, date DESC)`
20. `apiKeys`: `(workspaceId ASC, createdAt DESC)`
21. `apiLogs`: `(workspaceId ASC, timestamp DESC)`
22. `backendDiagnostics`: `(workspaceId ASC, checkedAt DESC)`
23. `financeInvoices`: `(workspaceId ASC, customerId ASC, portalVisible ASC, status ASC)`
24. `journalEntries`: `(workspaceId ASC, entryDate DESC)`
25. `erpOrders`: `(workspaceId ASC, customerId ASC, createdAt DESC)`
26. `portalQuotations`: `(workspaceId ASC, customerId ASC, status ASC)`
27. `portalDocuments`: `(workspaceId ASC, assignedUserId ASC, targetRole ASC, assignedEntityId ASC)`
28. `portalPurchaseOrders`: `(workspaceId ASC, vendorId ASC, createdAt DESC)`
29. `portalConversations`: `(workspaceId ASC, portalUserId ASC, lastMessageAt DESC)`
30. `portalMessages`: `(workspaceId ASC, threadId ASC, createdAt ASC)`
