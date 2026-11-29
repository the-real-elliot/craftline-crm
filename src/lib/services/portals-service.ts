import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { COLLECTIONS, requireFirebaseDb } from '@/lib/firebase/firestore';
import type { ErpOrder, FinanceInvoice } from '@/lib/types/finance';
import type {
  ExternalPortalRole,
  PortalActivityEntry,
  PortalConversation,
  PortalDocument,
  PortalDocumentCategory,
  PortalInvitation,
  PortalMessage,
  PortalPurchaseOrder,
  PortalQuotation,
  PortalSettings,
  PortalThreadStatus,
  PortalUserRecord,
} from '@/lib/types/portals';
import {
  calculateQuoteOrPoTotals,
  canExternalUserAccessDocument,
  filterInvoicesForClient,
  filterOrdersForClient,
  filterPurchaseOrdersForVendor,
  filterQuotationsForClient,
  generatePortalInvitationToken,
  normalizePortalSlug,
  sha256Hex,
  validateSparkDocumentPayload,
} from '@/lib/portals/portal-core';
import { saveOrIssueInvoice } from '@/lib/services/finance-service';
import { AppError } from '@/lib/utils/errors';

function toDate(value: unknown): Date {
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as Timestamp).toDate === 'function'
  ) {
    return (value as Timestamp).toDate();
  }
  return value instanceof Date ? value : new Date();
}

function toNullableDate(value: unknown): Date | null {
  if (!value) return null;
  if (
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as Timestamp).toDate === 'function'
  ) {
    return (value as Timestamp).toDate();
  }
  return value instanceof Date ? value : null;
}

function mapPortalSettings(id: string, data: Record<string, unknown>): PortalSettings {
  const feats = (data.features && typeof data.features === 'object'
    ? data.features
    : {}) as Record<string, unknown>;
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? id),
    portalName: String(data.portalName ?? 'Craftline Partner Portal'),
    welcomeMessage: String(
      data.welcomeMessage ?? 'View your invoices, quotations, orders, documents, and messages.'
    ),
    brandPrimaryColor: String(data.brandPrimaryColor ?? '#2563eb'),
    logoDataOrUrl: String(data.logoDataOrUrl ?? ''),
    portalSlug: String(data.portalSlug ?? normalizePortalSlug(id)),
    features: {
      invoices: feats.invoices !== false,
      quotations: feats.quotations !== false,
      orders: feats.orders !== false,
      purchaseOrders: feats.purchaseOrders !== false,
      documents: feats.documents !== false,
      supportMessages: feats.supportMessages !== false,
    },
    announcements: Array.isArray(data.announcements) ? data.announcements : [],
    updatedBy: String(data.updatedBy ?? ''),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapPortalUser(id: string, data: Record<string, unknown>): PortalUserRecord {
  return {
    id,
    userId: String(data.userId ?? ''),
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    role: data.role === 'vendor' ? 'vendor' : 'client',
    email: String(data.email ?? ''),
    displayName: String(data.displayName ?? ''),
    companyName: String(data.companyName ?? ''),
    phone: String(data.phone ?? ''),
    address: String(data.address ?? ''),
    gstin: String(data.gstin ?? ''),
    linkedEntityId: String(data.linkedEntityId ?? ''),
    status: data.status === 'suspended' ? 'suspended' : 'active',
    invitationId: typeof data.invitationId === 'string' ? data.invitationId : null,
    lastLoginAt: toNullableDate(data.lastLoginAt),
    createdBy: String(data.createdBy ?? ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapPortalInvite(id: string, data: Record<string, unknown>): PortalInvitation {
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    portalName: String(data.portalName ?? ''),
    email: String(data.email ?? ''),
    displayName: String(data.displayName ?? ''),
    companyName: String(data.companyName ?? ''),
    role: data.role === 'vendor' ? 'vendor' : 'client',
    linkedEntityId: String(data.linkedEntityId ?? ''),
    tokenHash: String(data.tokenHash ?? ''),
    inviteTokenPreview: String(data.inviteTokenPreview ?? ''),
    status: (data.status as PortalInvitation['status']) ?? 'pending',
    emailDeliveryStatus:
      data.emailDeliveryStatus === 'worker_sent' || data.emailDeliveryStatus === 'failed'
        ? data.emailDeliveryStatus
        : 'manual_link',
    invitedBy: String(data.invitedBy ?? ''),
    acceptedBy: typeof data.acceptedBy === 'string' ? data.acceptedBy : null,
    expiresAt: toDate(data.expiresAt),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapQuotation(id: string, data: Record<string, unknown>): PortalQuotation {
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    quoteNumber: String(data.quoteNumber ?? id),
    customerId: String(data.customerId ?? ''),
    customerName: String(data.customerName ?? ''),
    customerEmail: String(data.customerEmail ?? ''),
    validUntil: String(data.validUntil ?? ''),
    status: (data.status as PortalQuotation['status']) ?? 'sent',
    lineItems: Array.isArray(data.lineItems) ? data.lineItems : [],
    subtotal: Number(data.subtotal ?? 0),
    taxTotal: Number(data.taxTotal ?? 0),
    totalAmount: Number(data.totalAmount ?? 0),
    notes: String(data.notes ?? ''),
    clientDecisionNote: String(data.clientDecisionNote ?? ''),
    decidedAt: toNullableDate(data.decidedAt),
    convertedInvoiceId:
      typeof data.convertedInvoiceId === 'string' ? data.convertedInvoiceId : null,
    createdBy: String(data.createdBy ?? ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapPurchaseOrder(id: string, data: Record<string, unknown>): PortalPurchaseOrder {
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    poNumber: String(data.poNumber ?? id),
    vendorId: String(data.vendorId ?? ''),
    vendorName: String(data.vendorName ?? ''),
    vendorEmail: String(data.vendorEmail ?? ''),
    expectedDeliveryDate: String(data.expectedDeliveryDate ?? ''),
    status: (data.status as PortalPurchaseOrder['status']) ?? 'issued',
    lineItems: Array.isArray(data.lineItems) ? data.lineItems : [],
    subtotal: Number(data.subtotal ?? 0),
    taxTotal: Number(data.taxTotal ?? 0),
    totalAmount: Number(data.totalAmount ?? 0),
    deliveryTrackingNote: String(data.deliveryTrackingNote ?? ''),
    vendorInvoiceRef: String(data.vendorInvoiceRef ?? ''),
    vendorDecisionNote: String(data.vendorDecisionNote ?? ''),
    updatedByRole: data.updatedByRole === 'vendor' ? 'vendor' : 'staff',
    createdBy: String(data.createdBy ?? ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapConversation(id: string, data: Record<string, unknown>): PortalConversation {
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    portalUserId: String(data.portalUserId ?? ''),
    participantEntityId: String(data.participantEntityId ?? ''),
    participantRole: data.participantRole === 'vendor' ? 'vendor' : 'client',
    participantName: String(data.participantName ?? ''),
    participantEmail: String(data.participantEmail ?? ''),
    subject: String(data.subject ?? ''),
    status: (data.status as PortalThreadStatus) ?? 'open',
    unreadByStaff: Boolean(data.unreadByStaff),
    unreadByExternal: Boolean(data.unreadByExternal),
    lastMessagePreview: String(data.lastMessagePreview ?? ''),
    lastMessageAt: toDate(data.lastMessageAt),
    createdAt: toDate(data.createdAt),
  };
}

function mapMessage(id: string, data: Record<string, unknown>): PortalMessage {
  return {
    id,
    threadId: String(data.threadId ?? ''),
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    senderId: String(data.senderId ?? ''),
    senderRole:
      data.senderRole === 'client' || data.senderRole === 'vendor'
        ? data.senderRole
        : 'staff',
    senderName: String(data.senderName ?? ''),
    body: String(data.body ?? ''),
    attachmentName: String(data.attachmentName ?? ''),
    attachmentDataOrUrl: String(data.attachmentDataOrUrl ?? ''),
    createdAt: toDate(data.createdAt),
  };
}

function mapDocument(id: string, data: Record<string, unknown>): PortalDocument {
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    title: String(data.title ?? ''),
    category: (data.category as PortalDocumentCategory) ?? 'other',
    targetRole:
      data.targetRole === 'client' || data.targetRole === 'vendor'
        ? data.targetRole
        : 'all_portal',
    assignedUserId: String(data.assignedUserId ?? ''),
    assignedEntityId: String(data.assignedEntityId ?? ''),
    uploadedBy: String(data.uploadedBy ?? ''),
    uploadedByRole:
      data.uploadedByRole === 'client' || data.uploadedByRole === 'vendor'
        ? data.uploadedByRole
        : 'staff',
    mimeType: String(data.mimeType ?? 'application/octet-stream'),
    sizeBytes: Number(data.sizeBytes ?? 0),
    fileDataOrUrl: String(data.fileDataOrUrl ?? ''),
    expiresAt: toNullableDate(data.expiresAt),
    downloadCount: Number(data.downloadCount ?? 0),
    history: Array.isArray(data.history) ? data.history : [],
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapActivity(id: string, data: Record<string, unknown>): PortalActivityEntry {
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    actorId: String(data.actorId ?? ''),
    actorRole:
      data.actorRole === 'client' || data.actorRole === 'vendor'
        ? data.actorRole
        : 'staff',
    action: String(data.action ?? ''),
    targetType: String(data.targetType ?? ''),
    targetId: String(data.targetId ?? ''),
    summary: String(data.summary ?? ''),
    timestamp: toDate(data.timestamp),
  };
}

async function queryWorkspacePortalDocs<T>(
  col: string,
  workspaceId: string,
  mapper: (id: string, data: Record<string, unknown>) => T,
  maxItems = 150
): Promise<T[]> {
  const db = requireFirebaseDb();
  const snap = await getDocs(
    query(collection(db, col), where('workspaceId', '==', workspaceId), limit(maxItems))
  );
  return snap.docs.map((d) => mapper(d.id, d.data()));
}

async function appendPortalActivity(params: {
  organizationId: string;
  workspaceId: string;
  actorId: string;
  actorRole?: 'staff' | ExternalPortalRole;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
}): Promise<void> {
  try {
    const db = requireFirebaseDb();
    await setDoc(doc(collection(db, COLLECTIONS.PORTAL_ACTIVITY)), {
      organizationId: params.organizationId,
      workspaceId: params.workspaceId,
      actorId: params.actorId,
      actorRole: params.actorRole ?? 'staff',
      action: params.action.slice(0, 80),
      targetType: params.targetType.slice(0, 60),
      targetId: params.targetId.slice(0, 128),
      summary: params.summary.slice(0, 380),
      timestamp: serverTimestamp(),
    });
  } catch {
    // Non-blocking audit log write
  }
}

export async function getAdminPortalsBundle(workspaceId: string): Promise<{
  settings: PortalSettings | null;
  users: PortalUserRecord[];
  invitations: PortalInvitation[];
  quotations: PortalQuotation[];
  purchaseOrders: PortalPurchaseOrder[];
  conversations: PortalConversation[];
  documents: PortalDocument[];
  activity: PortalActivityEntry[];
}> {
  const db = requireFirebaseDb();
  const [
    settingsSnap,
    users,
    invitations,
    quotations,
    purchaseOrders,
    conversations,
    documents,
    activity,
  ] = await Promise.all([
    getDoc(doc(db, COLLECTIONS.PORTAL_SETTINGS, workspaceId)),
    queryWorkspacePortalDocs(COLLECTIONS.PORTAL_USERS, workspaceId, mapPortalUser, 150),
    queryWorkspacePortalDocs(COLLECTIONS.PORTAL_INVITATIONS, workspaceId, mapPortalInvite, 150),
    queryWorkspacePortalDocs(COLLECTIONS.PORTAL_QUOTATIONS, workspaceId, mapQuotation, 150),
    queryWorkspacePortalDocs(
      COLLECTIONS.PORTAL_PURCHASE_ORDERS,
      workspaceId,
      mapPurchaseOrder,
      150
    ),
    queryWorkspacePortalDocs(
      COLLECTIONS.PORTAL_CONVERSATIONS,
      workspaceId,
      mapConversation,
      150
    ),
    queryWorkspacePortalDocs(COLLECTIONS.PORTAL_DOCUMENTS, workspaceId, mapDocument, 150),
    queryWorkspacePortalDocs(COLLECTIONS.PORTAL_ACTIVITY, workspaceId, mapActivity, 80),
  ]);

  return {
    settings: settingsSnap.exists() ? mapPortalSettings(settingsSnap.id, settingsSnap.data()) : null,
    users: users.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
    invitations: invitations.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
    quotations: quotations.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
    purchaseOrders: purchaseOrders.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
    conversations: conversations.sort(
      (a, b) => b.lastMessageAt.getTime() - a.lastMessageAt.getTime()
    ),
    documents: documents.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
    activity: activity.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime()),
  };
}

export async function savePortalSettings(params: {
  organizationId: string;
  workspaceId: string;
  portalName: string;
  welcomeMessage: string;
  brandPrimaryColor: string;
  logoDataOrUrl: string;
  portalSlug: string;
  features: PortalSettings['features'];
  announcements: PortalSettings['announcements'];
  actorId: string;
}): Promise<PortalSettings> {
  const db = requireFirebaseDb();
  const ref = doc(db, COLLECTIONS.PORTAL_SETTINGS, params.workspaceId);
  const payload = {
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    portalName: params.portalName.trim().slice(0, 120) || 'Craftline Partner Portal',
    welcomeMessage: params.welcomeMessage.trim().slice(0, 500),
    brandPrimaryColor: /^#[0-9a-fA-F]{6}$/.test(params.brandPrimaryColor)
      ? params.brandPrimaryColor
      : '#2563eb',
    logoDataOrUrl: params.logoDataOrUrl.trim().slice(0, 120_000),
    portalSlug: normalizePortalSlug(params.portalSlug || params.workspaceId),
    features: params.features,
    announcements: params.announcements.slice(0, 15),
    updatedBy: params.actorId,
    updatedAt: serverTimestamp(),
  };
  await setDoc(ref, payload);
  return { id: params.workspaceId, ...payload, updatedAt: new Date() };
}

export async function createPortalInvitation(params: {
  organizationId: string;
  workspaceId: string;
  portalName: string;
  email: string;
  displayName: string;
  companyName: string;
  role: ExternalPortalRole;
  linkedEntityId: string;
  baseUrl: string;
  actorId: string;
}): Promise<{ invitation: PortalInvitation; inviteUrl: string }> {
  const cleanEmail = params.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new AppError('Enter a valid customer/vendor email address.', 'portal/invalid-email', 400);
  }
  const { rawToken, tokenHash, inviteTokenPreview } = await generatePortalInvitationToken();
  const db = requireFirebaseDb();
  const ref = doc(collection(db, COLLECTIONS.PORTAL_INVITATIONS));
  const expiresAt = new Date(Date.now() + 7 * 86_400_000);

  const payload = {
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    portalName: params.portalName.trim().slice(0, 120) || 'Craftline Portal',
    email: cleanEmail,
    displayName: params.displayName.trim().slice(0, 100) || cleanEmail,
    companyName: params.companyName.trim().slice(0, 120),
    role: params.role,
    linkedEntityId: params.linkedEntityId.trim().slice(0, 128) || ref.id,
    tokenHash,
    inviteTokenPreview,
    status: 'pending' as const,
    emailDeliveryStatus: 'manual_link' as const,
    invitedBy: params.actorId,
    acceptedBy: null,
    expiresAt,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await setDoc(ref, payload);
  await appendPortalActivity({
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    actorId: params.actorId,
    action: 'portal_invite.created',
    targetType: 'portalInvitation',
    targetId: ref.id,
    summary: `Invited ${cleanEmail} (${params.role})`,
  });
  const now = new Date();
  const queryParams = new URLSearchParams({
    ws: params.workspaceId,
    invite: ref.id,
    token: rawToken,
  });
  const inviteUrl = `${params.baseUrl.replace(/\/+$/, '')}/portal/login?${queryParams.toString()}`;

  return {
    inviteUrl,
    invitation: {
      id: ref.id,
      ...payload,
      createdAt: now,
      updatedAt: now,
    },
  };
}

export async function revokePortalInvitation(inviteId: string): Promise<void> {
  const db = requireFirebaseDb();
  await updateDoc(doc(db, COLLECTIONS.PORTAL_INVITATIONS, inviteId), {
    status: 'revoked',
    updatedAt: serverTimestamp(),
  });
}

export async function setPortalUserStatus(params: {
  portalUserDocId: string;
  status: 'active' | 'suspended';
}): Promise<void> {
  const db = requireFirebaseDb();
  await updateDoc(doc(db, COLLECTIONS.PORTAL_USERS, params.portalUserDocId), {
    status: params.status,
    updatedAt: serverTimestamp(),
  });
}

export async function acceptPortalInvitation(params: {
  inviteId: string;
  rawToken: string;
  uid: string;
  email: string;
  displayName: string;
}): Promise<PortalUserRecord> {
  const db = requireFirebaseDb();
  const invRef = doc(db, COLLECTIONS.PORTAL_INVITATIONS, params.inviteId);
  const computedHash = await sha256Hex(params.rawToken);
  const normEmail = params.email.trim().toLowerCase();

  let createdRecord!: PortalUserRecord;

  await runTransaction(db, async (tx) => {
    const invSnap = await tx.get(invRef);
    if (!invSnap.exists()) throw new AppError('Portal invitation not found.', 'portal/invite-not-found', 404);
    const inv = mapPortalInvite(invSnap.id, invSnap.data() as Record<string, unknown>);
    if (inv.status !== 'pending') {
      throw new AppError(`Invitation is ${inv.status}.`, 'portal/invite-inactive', 400);
    }
    if (inv.expiresAt.getTime() <= Date.now()) {
      throw new AppError('This portal invitation has expired.', 'portal/invite-expired', 400);
    }
    if (inv.tokenHash !== computedHash) {
      throw new AppError('Invalid portal invitation token.', 'portal/invalid-token', 403);
    }
    if (inv.email !== normEmail) {
      throw new AppError(
        `This invitation is bound to ${inv.email}. Sign in with that exact email address.`,
        'portal/email-mismatch',
        403
      );
    }

    const userDocId = `${inv.workspaceId}_${params.uid}`;
    const userRef = doc(db, COLLECTIONS.PORTAL_USERS, userDocId);
    const actRef = doc(collection(db, COLLECTIONS.PORTAL_ACTIVITY));

    const userPayload = {
      userId: params.uid,
      organizationId: inv.organizationId,
      workspaceId: inv.workspaceId,
      role: inv.role,
      email: normEmail,
      displayName: params.displayName.trim() || inv.displayName || normEmail,
      companyName: inv.companyName,
      phone: '',
      address: '',
      gstin: '',
      linkedEntityId: inv.linkedEntityId,
      status: 'active' as const,
      invitationId: inv.id,
      lastLoginAt: serverTimestamp(),
      createdBy: inv.invitedBy,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    tx.set(userRef, userPayload);
    tx.update(invRef, {
      status: 'accepted',
      acceptedBy: params.uid,
      updatedAt: serverTimestamp(),
    });
    tx.set(actRef, {
      organizationId: inv.organizationId,
      workspaceId: inv.workspaceId,
      actorId: params.uid,
      actorRole: inv.role,
      action: 'portal_user.accepted_invite',
      targetType: 'portalInvitation',
      targetId: inv.id,
      summary: `${normEmail} joined as ${inv.role}`,
      timestamp: serverTimestamp(),
    });

    const now = new Date();
    createdRecord = {
      id: userDocId,
      ...userPayload,
      lastLoginAt: now,
      createdAt: now,
      updatedAt: now,
    };
  });

  return createdRecord;
}

export async function createPortalQuotation(params: {
  organizationId: string;
  workspaceId: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  validUntil: string;
  lineItems: Array<{ description: string; quantity: number; unitPrice: number; gstRate: number }>;
  notes: string;
  actorId: string;
}): Promise<PortalQuotation> {
  const totals = calculateQuoteOrPoTotals(
    params.lineItems.map((l) => ({
      quantity: l.quantity,
      unitPriceOrCost: l.unitPrice,
      gstRate: l.gstRate,
    }))
  );
  const db = requireFirebaseDb();
  const ref = doc(collection(db, COLLECTIONS.PORTAL_QUOTATIONS));
  const quoteNumber = `QT-${Date.now().toString(36).toUpperCase()}`;

  const payload = {
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    quoteNumber,
    customerId: params.customerId.trim() || 'walkin',
    customerName: params.customerName.trim().slice(0, 120),
    customerEmail: params.customerEmail.trim().toLowerCase().slice(0, 140),
    validUntil: params.validUntil,
    status: 'sent' as const,
    lineItems: params.lineItems,
    subtotal: totals.subtotal,
    taxTotal: totals.taxTotal,
    totalAmount: totals.totalAmount,
    notes: params.notes.trim().slice(0, 400),
    clientDecisionNote: '',
    decidedAt: null,
    convertedInvoiceId: null,
    createdBy: params.actorId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await setDoc(ref, payload);
  await appendPortalActivity({
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    actorId: params.actorId,
    action: 'portal_quote.created',
    targetType: 'portalQuotation',
    targetId: ref.id,
    summary: `Sent quotation ${quoteNumber} to ${payload.customerName}`,
  });
  const now = new Date();
  return { id: ref.id, ...payload, createdAt: now, updatedAt: now };
}

export async function clientRespondToQuotation(params: {
  quote: PortalQuotation;
  decision: 'accepted' | 'rejected';
  note: string;
  actorId: string;
}): Promise<void> {
  const db = requireFirebaseDb();
  await updateDoc(doc(db, COLLECTIONS.PORTAL_QUOTATIONS, params.quote.id), {
    status: params.decision,
    clientDecisionNote: params.note.trim().slice(0, 300),
    decidedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function convertQuotationToInvoice(params: {
  quote: PortalQuotation;
  workspaceStateCode: string;
  currency: string;
  actorId: string;
}): Promise<FinanceInvoice> {
  if (params.quote.convertedInvoiceId) {
    throw new AppError('Quotation already converted to an invoice.', 'portal/already-converted', 409);
  }
  const today = new Date().toISOString().slice(0, 10);
  const due = new Date(Date.now() + 15 * 86_400_000).toISOString().slice(0, 10);
  const invoice = await saveOrIssueInvoice({
    organizationId: params.quote.organizationId,
    workspaceId: params.quote.workspaceId,
    invoiceNumber: `INV-${params.quote.quoteNumber.replace(/^QT-/, '')}`,
    customerId: params.quote.customerId,
    customerName: params.quote.customerName,
    customerEmail: params.quote.customerEmail,
    customerGstin: '',
    customerStateCode: params.workspaceStateCode,
    workspaceStateCode: params.workspaceStateCode,
    status: 'sent',
    issueDate: today,
    dueDate: due,
    paymentTerms: 'Net 15',
    taxMode: 'exclusive',
    currency: params.currency,
    rawItems: params.quote.lineItems.map((l, idx) => ({
      id: `qline-${idx + 1}`,
      description: l.description,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      gstRate: l.gstRate,
    })),
    recurringEnabled: false,
    recurringFrequency: 'none',
    nextRecurringDate: '',
    portalVisible: true,
    notes: `Converted from Quotation ${params.quote.quoteNumber}`,
    actorId: params.actorId,
  });

  const db = requireFirebaseDb();
  await updateDoc(doc(db, COLLECTIONS.PORTAL_QUOTATIONS, params.quote.id), {
    status: 'converted',
    convertedInvoiceId: invoice.id,
    updatedAt: serverTimestamp(),
  });
  await appendPortalActivity({
    organizationId: params.quote.organizationId,
    workspaceId: params.quote.workspaceId,
    actorId: params.actorId,
    action: 'portal_quote.converted',
    targetType: 'portalQuotation',
    targetId: params.quote.id,
    summary: `Converted ${params.quote.quoteNumber} to invoice ${invoice.invoiceNumber}`,
  });

  return invoice;
}

export async function createPortalPurchaseOrder(params: {
  organizationId: string;
  workspaceId: string;
  vendorId: string;
  vendorName: string;
  vendorEmail: string;
  expectedDeliveryDate: string;
  lineItems: Array<{ description: string; quantity: number; unitCost: number; gstRate: number }>;
  actorId: string;
}): Promise<PortalPurchaseOrder> {
  const totals = calculateQuoteOrPoTotals(
    params.lineItems.map((l) => ({
      quantity: l.quantity,
      unitPriceOrCost: l.unitCost,
      gstRate: l.gstRate,
    }))
  );
  const db = requireFirebaseDb();
  const ref = doc(collection(db, COLLECTIONS.PORTAL_PURCHASE_ORDERS));
  const poNumber = `PO-${Date.now().toString(36).toUpperCase()}`;

  const payload = {
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    poNumber,
    vendorId: params.vendorId.trim() || 'vendor',
    vendorName: params.vendorName.trim().slice(0, 120),
    vendorEmail: params.vendorEmail.trim().toLowerCase().slice(0, 140),
    expectedDeliveryDate: params.expectedDeliveryDate,
    status: 'issued' as const,
    lineItems: params.lineItems,
    subtotal: totals.subtotal,
    taxTotal: totals.taxTotal,
    totalAmount: totals.totalAmount,
    deliveryTrackingNote: '',
    vendorInvoiceRef: '',
    vendorDecisionNote: '',
    updatedByRole: 'staff' as const,
    createdBy: params.actorId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await setDoc(ref, payload);
  await appendPortalActivity({
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    actorId: params.actorId,
    action: 'portal_po.created',
    targetType: 'portalPurchaseOrder',
    targetId: ref.id,
    summary: `Issued PO ${poNumber} to ${payload.vendorName}`,
  });
  const now = new Date();
  return { id: ref.id, ...payload, createdAt: now, updatedAt: now };
}

export async function vendorUpdatePurchaseOrder(params: {
  poId: string;
  status: PortalPurchaseOrder['status'];
  deliveryTrackingNote: string;
  vendorInvoiceRef: string;
  vendorDecisionNote: string;
}): Promise<void> {
  const db = requireFirebaseDb();
  await updateDoc(doc(db, COLLECTIONS.PORTAL_PURCHASE_ORDERS, params.poId), {
    status: params.status,
    deliveryTrackingNote: params.deliveryTrackingNote.trim().slice(0, 300),
    vendorInvoiceRef: params.vendorInvoiceRef.trim().slice(0, 80),
    vendorDecisionNote: params.vendorDecisionNote.trim().slice(0, 300),
    updatedByRole: 'vendor',
    updatedAt: serverTimestamp(),
  });
}

export async function createPortalConversation(params: {
  organizationId: string;
  workspaceId: string;
  portalUserId: string;
  participantEntityId: string;
  participantRole: ExternalPortalRole;
  participantName: string;
  participantEmail: string;
  subject: string;
  initialBody: string;
  senderId: string;
  senderRole: 'staff' | ExternalPortalRole;
  senderName: string;
}): Promise<PortalConversation> {
  const db = requireFirebaseDb();
  const threadRef = doc(collection(db, COLLECTIONS.PORTAL_CONVERSATIONS));
  const msgRef = doc(collection(db, COLLECTIONS.PORTAL_MESSAGES));
  const body = params.initialBody.trim().slice(0, 2000);

  await runTransaction(db, async (tx) => {
    tx.set(threadRef, {
      organizationId: params.organizationId,
      workspaceId: params.workspaceId,
      portalUserId: params.portalUserId,
      participantEntityId: params.participantEntityId,
      participantRole: params.participantRole,
      participantName: params.participantName.trim().slice(0, 120),
      participantEmail: params.participantEmail.trim().toLowerCase().slice(0, 140),
      subject: params.subject.trim().slice(0, 160),
      status: 'open',
      unreadByStaff: params.senderRole !== 'staff',
      unreadByExternal: params.senderRole === 'staff',
      lastMessagePreview: body.slice(0, 140),
      lastMessageAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    });
    tx.set(msgRef, {
      threadId: threadRef.id,
      organizationId: params.organizationId,
      workspaceId: params.workspaceId,
      senderId: params.senderId,
      senderRole: params.senderRole,
      senderName: params.senderName.trim().slice(0, 100),
      body,
      attachmentName: '',
      attachmentDataOrUrl: '',
      createdAt: serverTimestamp(),
    });
  });

  const now = new Date();
  return {
    id: threadRef.id,
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    portalUserId: params.portalUserId,
    participantEntityId: params.participantEntityId,
    participantRole: params.participantRole,
    participantName: params.participantName,
    participantEmail: params.participantEmail.toLowerCase(),
    subject: params.subject,
    status: 'open',
    unreadByStaff: params.senderRole !== 'staff',
    unreadByExternal: params.senderRole === 'staff',
    lastMessagePreview: body.slice(0, 140),
    lastMessageAt: now,
    createdAt: now,
  };
}

export async function getConversationMessages(
  workspaceId: string,
  threadId: string
): Promise<PortalMessage[]> {
  const db = requireFirebaseDb();
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.PORTAL_MESSAGES),
      where('workspaceId', '==', workspaceId),
      where('threadId', '==', threadId),
      limit(120)
    )
  );
  return snap.docs
    .map((d) => mapMessage(d.id, d.data()))
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
}

export async function sendPortalMessage(params: {
  thread: PortalConversation;
  senderId: string;
  senderRole: 'staff' | ExternalPortalRole;
  senderName: string;
  body: string;
}): Promise<PortalMessage> {
  const cleanBody = params.body.trim().slice(0, 2000);
  if (!cleanBody) throw new AppError('Message cannot be empty.', 'portal/empty-message', 400);
  const db = requireFirebaseDb();
  const threadRef = doc(db, COLLECTIONS.PORTAL_CONVERSATIONS, params.thread.id);
  const msgRef = doc(collection(db, COLLECTIONS.PORTAL_MESSAGES));

  await runTransaction(db, async (tx) => {
    tx.set(msgRef, {
      threadId: params.thread.id,
      organizationId: params.thread.organizationId,
      workspaceId: params.thread.workspaceId,
      senderId: params.senderId,
      senderRole: params.senderRole,
      senderName: params.senderName.trim().slice(0, 100),
      body: cleanBody,
      attachmentName: '',
      attachmentDataOrUrl: '',
      createdAt: serverTimestamp(),
    });
    tx.update(threadRef, {
      status: params.senderRole === 'staff' ? 'waiting_for_response' : 'in_progress',
      unreadByStaff: params.senderRole !== 'staff',
      unreadByExternal: params.senderRole === 'staff',
      lastMessagePreview: cleanBody.slice(0, 140),
      lastMessageAt: serverTimestamp(),
    });
  });

  return {
    id: msgRef.id,
    threadId: params.thread.id,
    organizationId: params.thread.organizationId,
    workspaceId: params.thread.workspaceId,
    senderId: params.senderId,
    senderRole: params.senderRole,
    senderName: params.senderName,
    body: cleanBody,
    attachmentName: '',
    attachmentDataOrUrl: '',
    createdAt: new Date(),
  };
}

export async function updateConversationStatus(
  threadId: string,
  status: PortalThreadStatus
): Promise<void> {
  const db = requireFirebaseDb();
  await updateDoc(doc(db, COLLECTIONS.PORTAL_CONVERSATIONS, threadId), {
    status,
    unreadByStaff: false,
  });
}

export async function uploadPortalDocument(params: {
  organizationId: string;
  workspaceId: string;
  title: string;
  category: PortalDocumentCategory;
  targetRole: 'all_portal' | ExternalPortalRole;
  assignedUserId: string;
  assignedEntityId: string;
  uploadedBy: string;
  uploadedByRole: 'staff' | ExternalPortalRole;
  mimeType: string;
  sizeBytes: number;
  fileDataOrUrl: string;
  expiresAt: Date | null;
}): Promise<PortalDocument> {
  const check = validateSparkDocumentPayload({
    fileDataOrUrl: params.fileDataOrUrl,
    sizeBytes: params.sizeBytes,
    mimeType: params.mimeType,
  });
  if (!check.valid) throw new AppError(check.error ?? 'Invalid document.', 'portal/invalid-document', 400);

  const db = requireFirebaseDb();
  const ref = doc(collection(db, COLLECTIONS.PORTAL_DOCUMENTS));
  const nowIso = new Date().toISOString();

  const payload = {
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    title: params.title.trim().slice(0, 140),
    category: params.category,
    targetRole: params.targetRole,
    assignedUserId: params.assignedUserId.trim().slice(0, 128),
    assignedEntityId: params.assignedEntityId.trim().slice(0, 128),
    uploadedBy: params.uploadedBy,
    uploadedByRole: params.uploadedByRole,
    mimeType: params.mimeType.slice(0, 120),
    sizeBytes: Math.round(params.sizeBytes),
    fileDataOrUrl: params.fileDataOrUrl.trim(),
    expiresAt: params.expiresAt ?? null,
    downloadCount: 0,
    history: [
      {
        action: 'uploaded' as const,
        actorId: params.uploadedBy,
        actorRole: params.uploadedByRole,
        at: nowIso,
      },
    ],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await setDoc(ref, payload);
  await appendPortalActivity({
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    actorId: params.uploadedBy,
    actorRole: params.uploadedByRole,
    action: 'portal_document.shared',
    targetType: 'portalDocument',
    targetId: ref.id,
    summary: `Shared document "${payload.title}"`,
  });
  const now = new Date();
  return { id: ref.id, ...payload, createdAt: now, updatedAt: now };
}

export async function getExternalPortalMembershipsForUser(uid: string): Promise<PortalUserRecord[]> {
  const db = requireFirebaseDb();
  const snap = await getDocs(
    query(collection(db, COLLECTIONS.PORTAL_USERS), where('userId', '==', uid), limit(20))
  );
  return snap.docs.map((d) => mapPortalUser(d.id, d.data()));
}

export async function updateExternalPortalProfile(params: {
  portalUserDocId: string;
  displayName: string;
  phone: string;
  address: string;
  gstin: string;
}): Promise<void> {
  const db = requireFirebaseDb();
  await updateDoc(doc(db, COLLECTIONS.PORTAL_USERS, params.portalUserDocId), {
    displayName: params.displayName.trim().slice(0, 100),
    phone: params.phone.trim().slice(0, 30),
    address: params.address.trim().slice(0, 300),
    gstin: params.gstin.trim().toUpperCase().slice(0, 20),
    updatedAt: serverTimestamp(),
  });
}

export async function loadExternalPortalData(portalUser: PortalUserRecord): Promise<{
  settings: PortalSettings | null;
  invoices: ReturnType<typeof filterInvoicesForClient>;
  quotations: PortalQuotation[];
  orders: ErpOrder[];
  purchaseOrders: PortalPurchaseOrder[];
  conversations: PortalConversation[];
  documents: PortalDocument[];
}> {
  const db = requireFirebaseDb();
  const wsId = portalUser.workspaceId;

  const settingsSnap = await getDoc(doc(db, COLLECTIONS.PORTAL_SETTINGS, wsId));
  const settings = settingsSnap.exists()
    ? mapPortalSettings(settingsSnap.id, settingsSnap.data())
    : null;

  const [rawInvoices, rawQuotes, rawOrders, rawPos, rawThreads, rawUserDocs, rawUploadedDocs, rawRoleDocs, rawAllDocs] = await Promise.all([
    portalUser.role === 'client'
      ? getDocs(
          query(
            collection(db, COLLECTIONS.FINANCE_INVOICES),
            where('workspaceId', '==', wsId),
            where('customerId', '==', portalUser.linkedEntityId),
            where('portalVisible', '==', true),
            where('status', '!=', 'draft'),
            limit(100)
          )
        ).catch(() => null)
      : Promise.resolve(null),
    portalUser.role === 'client'
      ? getDocs(
          query(
            collection(db, COLLECTIONS.PORTAL_QUOTATIONS),
            where('workspaceId', '==', wsId),
            where('customerId', '==', portalUser.linkedEntityId),
            where('status', '!=', 'draft'),
            limit(80)
          )
        ).catch(() => null)
      : Promise.resolve(null),
    portalUser.role === 'client'
      ? getDocs(
          query(
            collection(db, COLLECTIONS.ERP_ORDERS),
            where('workspaceId', '==', wsId),
            where('customerId', '==', portalUser.linkedEntityId),
            limit(80)
          )
        ).catch(() => null)
      : Promise.resolve(null),
    portalUser.role === 'vendor'
      ? getDocs(
          query(
            collection(db, COLLECTIONS.PORTAL_PURCHASE_ORDERS),
            where('workspaceId', '==', wsId),
            where('vendorId', '==', portalUser.linkedEntityId),
            limit(80)
          )
        ).catch(() => null)
      : Promise.resolve(null),
    getDocs(
      query(
        collection(db, COLLECTIONS.PORTAL_CONVERSATIONS),
        where('workspaceId', '==', wsId),
        where('portalUserId', '==', portalUser.userId),
        limit(80)
      )
    ).catch(() => null),
    getDocs(
      query(
        collection(db, COLLECTIONS.PORTAL_DOCUMENTS),
        where('workspaceId', '==', wsId),
        where('assignedUserId', '==', portalUser.userId),
        limit(50)
      )
    ).catch(() => null),
    getDocs(
      query(
        collection(db, COLLECTIONS.PORTAL_DOCUMENTS),
        where('workspaceId', '==', wsId),
        where('uploadedBy', '==', portalUser.userId),
        limit(50)
      )
    ).catch(() => null),
    getDocs(
      query(
        collection(db, COLLECTIONS.PORTAL_DOCUMENTS),
        where('workspaceId', '==', wsId),
        where('assignedUserId', '==', ''),
        where('targetRole', '==', portalUser.role),
        where('assignedEntityId', 'in', ['', portalUser.linkedEntityId]),
        limit(50)
      )
    ).catch(() => null),
    getDocs(
      query(
        collection(db, COLLECTIONS.PORTAL_DOCUMENTS),
        where('workspaceId', '==', wsId),
        where('assignedUserId', '==', ''),
        where('targetRole', '==', 'all_portal'),
        where('assignedEntityId', 'in', ['', portalUser.linkedEntityId]),
        limit(50)
      )
    ).catch(() => null),
  ]);

  const invoices = rawInvoices
    ? filterInvoicesForClient({
        invoices: rawInvoices.docs.map((d) => ({
          ...(d.data() as unknown as FinanceInvoice),
          id: d.id,
        })),
        linkedEntityId: portalUser.linkedEntityId,
        clientEmail: portalUser.email,
      })
    : [];

  const quotations = rawQuotes
    ? filterQuotationsForClient(
        rawQuotes.docs.map((d) => mapQuotation(d.id, d.data())),
        portalUser.linkedEntityId,
        portalUser.email
      )
    : [];

  const orders = rawOrders
    ? filterOrdersForClient(
        rawOrders.docs.map((d) => ({ ...(d.data() as unknown as ErpOrder), id: d.id })),
        portalUser.linkedEntityId,
        portalUser.email
      )
    : [];

  const purchaseOrders = rawPos
    ? filterPurchaseOrdersForVendor(
        rawPos.docs.map((d) => mapPurchaseOrder(d.id, d.data())),
        portalUser.linkedEntityId,
        portalUser.email
      )
    : [];

  const conversations = rawThreads
    ? rawThreads.docs
        .map((d) => mapConversation(d.id, d.data()))
        .sort((a, b) => b.lastMessageAt.getTime() - a.lastMessageAt.getTime())
    : [];

  const docMap = new Map<string, PortalDocument>();
  for (const snap of [rawUserDocs, rawUploadedDocs, rawRoleDocs, rawAllDocs]) {
    if (!snap) continue;
    for (const d of snap.docs) {
      const mapped = mapDocument(d.id, d.data());
      if (
        canExternalUserAccessDocument({
          doc: mapped,
          uid: portalUser.userId,
          role: portalUser.role,
          linkedEntityId: portalUser.linkedEntityId,
        })
      ) {
        docMap.set(mapped.id, mapped);
      }
    }
  }
  const documents = Array.from(docMap.values()).sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
  );

  return {
    settings,
    invoices,
    quotations,
    orders,
    purchaseOrders,
    conversations,
    documents,
  };
}
