import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { COLLECTIONS, requireFirebaseDb } from '@/lib/firebase/firestore';
import {
  deriveDealStatus,
  type CrmLead,
  type CrmLeadHistoryEntry,
  type CrmLeadRating,
  type CrmLeadStatus,
  type CrmSource,
  type DealStage,
} from '@/lib/types/crm';
import { AppError } from '@/lib/utils/errors';

function toDate(value: unknown): Date {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate();
  }
  return value instanceof Date ? value : new Date();
}

function mapLead(id: string, data: Record<string, unknown>): CrmLead {
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    fullName: String(data.fullName ?? ''),
    email: String(data.email ?? ''),
    phone: String(data.phone ?? ''),
    company: String(data.company ?? ''),
    jobTitle: String(data.jobTitle ?? ''),
    source: (data.source as CrmSource) || 'other',
    status: (data.status as CrmLeadStatus) || 'new',
    rating:
      data.rating === 'hot' || data.rating === 'warm' || data.rating === 'cold'
        ? data.rating
        : undefined,
    estimatedValue: typeof data.estimatedValue === 'number' ? data.estimatedValue : undefined,
    assignedTo: typeof data.assignedTo === 'string' ? data.assignedTo : null,
    notes: String(data.notes ?? ''),
    convertedContactId: typeof data.convertedContactId === 'string' ? data.convertedContactId : null,
    convertedAccountId: typeof data.convertedAccountId === 'string' ? data.convertedAccountId : null,
    convertedDealId: typeof data.convertedDealId === 'string' ? data.convertedDealId : null,
    convertedAt: data.convertedAt ? toDate(data.convertedAt) : null,
    history: Array.isArray(data.history) ? (data.history as CrmLeadHistoryEntry[]) : [],
    createdBy: String(data.createdBy ?? ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

async function assertNoDuplicateLeadEmail(
  workspaceId: string,
  normalizedEmail: string,
  excludeLeadId?: string
): Promise<void> {
  const db = requireFirebaseDb();
  const dupQuery = query(
    collection(db, COLLECTIONS.CRM_LEADS),
    where('workspaceId', '==', workspaceId),
    where('email', '==', normalizedEmail)
  );
  const dupSnap = await getDocs(dupQuery);
  const conflict = dupSnap.docs.find((d) => d.id !== excludeLeadId);
  if (conflict) {
    throw new AppError(
      `A lead with email "${normalizedEmail}" already exists in this workspace.`,
      'crm/duplicate-lead',
      409
    );
  }
}

export async function getWorkspaceLeads(
  workspaceId: string,
  maxItems: number = 250
): Promise<CrmLead[]> {
  const db = requireFirebaseDb();
  const q = query(
    collection(db, COLLECTIONS.CRM_LEADS),
    where('workspaceId', '==', workspaceId),
    orderBy('updatedAt', 'desc'),
    limit(maxItems)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => mapLead(d.id, d.data()));
}

export async function createLead(params: {
  organizationId: string;
  workspaceId: string;
  createdBy: string;
  fullName: string;
  email: string;
  phone?: string;
  company?: string;
  jobTitle?: string;
  source?: CrmSource;
  status?: CrmLeadStatus;
  rating?: CrmLeadRating;
  estimatedValue?: number;
  assignedTo?: string | null;
  notes?: string;
}): Promise<CrmLead> {
  const db = requireFirebaseDb();
  const normalizedEmail = params.email.trim().toLowerCase();

  await assertNoDuplicateLeadEmail(params.workspaceId, normalizedEmail);

  const ref = doc(collection(db, COLLECTIONS.CRM_LEADS));
  const initialHistory: CrmLeadHistoryEntry[] = [
    { action: 'Lead created', by: params.createdBy, at: new Date().toISOString() },
  ];

  await setDoc(ref, {
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    fullName: params.fullName.trim(),
    email: normalizedEmail,
    phone: (params.phone ?? '').trim(),
    company: (params.company ?? '').trim(),
    jobTitle: (params.jobTitle ?? '').trim(),
    source: params.source ?? 'inbound',
    status: params.status ?? 'new',
    rating: params.rating ?? 'warm',
    estimatedValue: typeof params.estimatedValue === 'number' ? params.estimatedValue : 0,
    assignedTo: params.assignedTo ?? null,
    notes: (params.notes ?? '').trim(),
    convertedContactId: null,
    convertedAccountId: null,
    convertedDealId: null,
    convertedAt: null,
    history: initialHistory,
    createdBy: params.createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return {
    id: ref.id,
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    fullName: params.fullName.trim(),
    email: normalizedEmail,
    phone: (params.phone ?? '').trim(),
    company: (params.company ?? '').trim(),
    jobTitle: (params.jobTitle ?? '').trim(),
    source: params.source ?? 'inbound',
    status: params.status ?? 'new',
    rating: params.rating ?? 'warm',
    estimatedValue: typeof params.estimatedValue === 'number' ? params.estimatedValue : 0,
    assignedTo: params.assignedTo ?? null,
    notes: (params.notes ?? '').trim(),
    convertedContactId: null,
    convertedAccountId: null,
    convertedDealId: null,
    convertedAt: null,
    history: initialHistory,
    createdBy: params.createdBy,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

export async function updateLead(
  lead: CrmLead,
  actorId: string,
  updates: Partial<
    Pick<
      CrmLead,
      | 'fullName'
      | 'email'
      | 'phone'
      | 'company'
      | 'jobTitle'
      | 'source'
      | 'status'
      | 'rating'
      | 'estimatedValue'
      | 'assignedTo'
      | 'notes'
    >
  >
): Promise<CrmLeadHistoryEntry[]> {
  const db = requireFirebaseDb();
  const normalizedEmail =
    updates.email !== undefined ? updates.email.trim().toLowerCase() : undefined;

  if (normalizedEmail && normalizedEmail !== lead.email.toLowerCase()) {
    await assertNoDuplicateLeadEmail(lead.workspaceId, normalizedEmail, lead.id);
  }

  const nextHistory = [...lead.history];
  if (updates.status && updates.status !== lead.status) {
    nextHistory.push({
      action: `Status changed from ${lead.status} to ${updates.status}`,
      by: actorId,
      at: new Date().toISOString(),
    });
  } else if (
    updates.fullName !== undefined ||
    updates.company !== undefined ||
    updates.assignedTo !== undefined ||
    normalizedEmail !== undefined
  ) {
    nextHistory.push({
      action: 'Lead details updated',
      by: actorId,
      at: new Date().toISOString(),
    });
  }

  await updateDoc(doc(db, COLLECTIONS.CRM_LEADS, lead.id), {
    ...updates,
    ...(updates.fullName !== undefined ? { fullName: updates.fullName.trim() } : {}),
    ...(updates.phone !== undefined ? { phone: updates.phone.trim() } : {}),
    ...(updates.company !== undefined ? { company: updates.company.trim() } : {}),
    ...(updates.jobTitle !== undefined ? { jobTitle: updates.jobTitle.trim() } : {}),
    ...(updates.notes !== undefined ? { notes: updates.notes.trim() } : {}),
    ...(normalizedEmail !== undefined ? { email: normalizedEmail } : {}),
    history: nextHistory,
    updatedAt: serverTimestamp(),
  });

  return nextHistory;
}

export async function bulkUpdateLeadStatus(
  leads: CrmLead[],
  actorId: string,
  nextStatus: Exclude<CrmLeadStatus, 'converted'>
): Promise<void> {
  const eligible = leads.filter((l) => l.status !== 'converted' && l.status !== nextStatus);
  if (eligible.length === 0) return;

  const db = requireFirebaseDb();
  const batch = writeBatch(db);
  const nowIso = new Date().toISOString();

  for (const lead of eligible) {
    batch.update(doc(db, COLLECTIONS.CRM_LEADS, lead.id), {
      status: nextStatus,
      history: [
        ...lead.history,
        { action: `Bulk status update: ${lead.status} to ${nextStatus}`, by: actorId, at: nowIso },
      ],
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
}

export interface ConvertLeadResult {
  contactId: string;
  accountId?: string;
  accountName?: string;
  dealId?: string;
  reusedExistingContact: boolean;
  reusedExistingAccount: boolean;
  history: CrmLeadHistoryEntry[];
}

/**
 * Converts a qualified lead into a CRM contact (plus optional Account & opening Deal)
 * inside a single atomic Firestore batch without creating duplicate contacts or accounts.
 */
export async function convertLeadToContact(
  lead: CrmLead,
  actorId: string,
  options?: {
    createAccount?: boolean;
    accountName?: string;
    deal?: {
      title: string;
      value: number;
      expectedCloseDate?: string;
    };
  }
): Promise<ConvertLeadResult> {
  if (lead.status === 'converted' && lead.convertedContactId) {
    throw new AppError('This lead has already been converted.', 'crm/already-converted', 409);
  }
  if (lead.status !== 'qualified') {
    throw new AppError('Only qualified leads can be converted to contacts.', 'crm/not-qualified', 400);
  }

  const db = requireFirebaseDb();
  const batch = writeBatch(db);
  const normalizedEmail = lead.email.trim().toLowerCase();

  const existingContactsSnap = await getDocs(
    query(
      collection(db, COLLECTIONS.CRM_CONTACTS),
      where('workspaceId', '==', lead.workspaceId),
      where('email', '==', normalizedEmail)
    )
  );

  let accountId: string | undefined;
  let accountName: string | undefined;
  let reusedExistingAccount = false;

  const candidateAccountName = (options?.accountName ?? lead.company ?? '').trim();
  const shouldLinkAccount = options?.createAccount !== false && candidateAccountName.length >= 2;

  if (shouldLinkAccount) {
    const existingAccountsSnap = await getDocs(
      query(
        collection(db, COLLECTIONS.CRM_ACCOUNTS),
        where('workspaceId', '==', lead.workspaceId),
        limit(250)
      )
    );
    const matchedAccount = existingAccountsSnap.docs.find(
      (d) =>
        String(d.data().name ?? '').trim().toLowerCase() === candidateAccountName.toLowerCase()
    );
    if (matchedAccount) {
      accountId = matchedAccount.id;
      accountName = String(matchedAccount.data().name ?? candidateAccountName);
      reusedExistingAccount = true;
    } else {
      const accountRef = doc(collection(db, COLLECTIONS.CRM_ACCOUNTS));
      accountId = accountRef.id;
      accountName = candidateAccountName;
      batch.set(accountRef, {
        organizationId: lead.organizationId,
        workspaceId: lead.workspaceId,
        name: candidateAccountName,
        industry: '',
        website: '',
        phone: lead.phone,
        email: '',
        billingAddress: '',
        city: '',
        country: '',
        employeeCount: null,
        annualRevenue: null,
        accountTier: 'smb',
        status: options?.deal ? 'prospect' : 'customer',
        assignedTo: lead.assignedTo ?? actorId,
        tags: ['converted-lead'],
        description: `Account created from qualified lead ${lead.fullName}.`,
        createdBy: actorId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  let contactId: string;
  let reusedExistingContact = false;

  if (!existingContactsSnap.empty) {
    const existingDoc = existingContactsSnap.docs[0];
    contactId = existingDoc.id;
    reusedExistingContact = true;
    const existingData = existingDoc.data();
    batch.update(existingDoc.ref, {
      status: 'active',
      originLeadId: existingData.originLeadId || lead.id,
      ...(accountId && !existingData.accountId ? { accountId, accountName: accountName ?? '' } : {}),
      updatedAt: serverTimestamp(),
    });
  } else {
    const contactRef = doc(collection(db, COLLECTIONS.CRM_CONTACTS));
    contactId = contactRef.id;
    batch.set(contactRef, {
      organizationId: lead.organizationId,
      workspaceId: lead.workspaceId,
      fullName: lead.fullName,
      email: normalizedEmail,
      phone: lead.phone,
      company: accountName ?? lead.company,
      accountId: accountId ?? null,
      accountName: accountName ?? '',
      department: '',
      linkedinUrl: '',
      jobTitle: lead.jobTitle,
      source: lead.source,
      tags: ['converted-lead'],
      status: 'active',
      assignedTo: lead.assignedTo,
      originLeadId: lead.id,
      notes: lead.notes,
      createdBy: actorId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  let dealId: string | undefined;
  if (options?.deal) {
    const dealRef = doc(collection(db, COLLECTIONS.CRM_DEALS));
    dealId = dealRef.id;
    const initialStage: DealStage = 'qualified';
    batch.set(dealRef, {
      organizationId: lead.organizationId,
      workspaceId: lead.workspaceId,
      title: options.deal.title.trim(),
      value: options.deal.value,
      stage: initialStage,
      status: deriveDealStatus(initialStage),
      dealType: 'new_business',
      nextStep: 'Schedule discovery / proposal review',
      leadSource: lead.source,
      expectedCloseDate: options.deal.expectedCloseDate ?? '',
      accountId: accountId ?? null,
      accountName: accountName ?? '',
      contactId,
      contactName: lead.fullName,
      assignedTo: lead.assignedTo ?? actorId,
      outcomeNote: '',
      notes: lead.notes,
      history: [
        {
          fromStage: null,
          toStage: initialStage,
          by: actorId,
          at: new Date().toISOString(),
          note: `Created from lead conversion (${lead.fullName})`,
        },
      ],
      createdBy: actorId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const nextHistory: CrmLeadHistoryEntry[] = [
    ...lead.history,
    {
      action: [
        `Converted to contact (${contactId})`,
        accountId ? `account (${accountId})` : null,
        dealId ? `deal (${dealId})` : null,
      ]
        .filter(Boolean)
        .join(', '),
      by: actorId,
      at: new Date().toISOString(),
    },
  ];

  batch.update(doc(db, COLLECTIONS.CRM_LEADS, lead.id), {
    status: 'converted',
    convertedContactId: contactId,
    convertedAccountId: accountId ?? null,
    convertedDealId: dealId ?? null,
    convertedAt: serverTimestamp(),
    history: nextHistory,
    updatedAt: serverTimestamp(),
  });

  await batch.commit();
  return {
    contactId,
    accountId,
    accountName,
    dealId,
    reusedExistingContact,
    reusedExistingAccount,
    history: nextHistory,
  };
}

export async function deleteLead(leadId: string): Promise<void> {
  const db = requireFirebaseDb();
  await deleteDoc(doc(db, COLLECTIONS.CRM_LEADS, leadId));
}
