export type CrmContactStatus = 'active' | 'inactive' | 'archived';

export type CrmSource =
  | 'website'
  | 'referral'
  | 'inbound'
  | 'outbound'
  | 'event'
  | 'partner'
  | 'other';

export const CRM_SOURCES: { value: CrmSource; label: string }[] = [
  { value: 'website', label: 'Website' },
  { value: 'referral', label: 'Referral' },
  { value: 'inbound', label: 'Inbound' },
  { value: 'outbound', label: 'Outbound' },
  { value: 'event', label: 'Event' },
  { value: 'partner', label: 'Partner' },
  { value: 'other', label: 'Other' },
];

export type CrmAccountTier = 'enterprise' | 'mid_market' | 'smb' | 'startup';
export type CrmAccountStatus = 'prospect' | 'customer' | 'partner' | 'churned' | 'inactive';

export const CRM_ACCOUNT_TIERS: { value: CrmAccountTier; label: string }[] = [
  { value: 'enterprise', label: 'Enterprise' },
  { value: 'mid_market', label: 'Mid-Market' },
  { value: 'smb', label: 'SMB' },
  { value: 'startup', label: 'Startup' },
];

export const CRM_ACCOUNT_STATUSES: { value: CrmAccountStatus; label: string }[] = [
  { value: 'prospect', label: 'Prospect' },
  { value: 'customer', label: 'Customer' },
  { value: 'partner', label: 'Partner' },
  { value: 'churned', label: 'Churned' },
  { value: 'inactive', label: 'Inactive' },
];

export const CRM_INDUSTRIES: string[] = [
  'Technology & SaaS',
  'Financial Services',
  'Healthcare & Life Sciences',
  'E-Commerce & Retail',
  'Manufacturing & Supply Chain',
  'Consulting & Professional Services',
  'Media & Communications',
  'Real Estate & Construction',
  'Education',
  'Other',
];

export interface CrmAccount {
  id: string;
  organizationId: string;
  workspaceId: string;
  name: string;
  industry: string;
  website: string;
  phone: string;
  email: string;
  billingAddress: string;
  city: string;
  country: string;
  employeeCount: number | null;
  annualRevenue: number | null;
  accountTier: CrmAccountTier;
  status: CrmAccountStatus;
  assignedTo: string | null;
  tags: string[];
  description: string;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CrmContact {
  id: string;
  organizationId: string;
  workspaceId: string;
  fullName: string;
  email: string;
  phone: string;
  company: string;
  accountId?: string | null;
  accountName?: string;
  department?: string;
  linkedinUrl?: string;
  jobTitle: string;
  source: CrmSource;
  tags: string[];
  status: CrmContactStatus;
  assignedTo: string | null;
  originLeadId?: string | null;
  notes: string;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export type CrmLeadStatus = 'new' | 'contacted' | 'qualified' | 'unqualified' | 'converted';
export type CrmLeadRating = 'hot' | 'warm' | 'cold';

export interface CrmLeadHistoryEntry {
  action: string;
  by: string;
  at: string;
  note?: string;
}

export interface CrmLead {
  id: string;
  organizationId: string;
  workspaceId: string;
  fullName: string;
  email: string;
  phone: string;
  company: string;
  jobTitle: string;
  source: CrmSource;
  status: CrmLeadStatus;
  rating?: CrmLeadRating;
  estimatedValue?: number;
  assignedTo: string | null;
  notes: string;
  convertedContactId: string | null;
  convertedAccountId?: string | null;
  convertedDealId?: string | null;
  convertedAt: Date | null;
  history: CrmLeadHistoryEntry[];
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export type DealStage =
  | 'new'
  | 'contacted'
  | 'qualified'
  | 'proposal'
  | 'negotiation'
  | 'won'
  | 'lost';

export interface PipelineStageConfig {
  id: DealStage;
  label: string;
  order: number;
  probability?: number;
}

export const DEFAULT_PIPELINE_STAGES: PipelineStageConfig[] = [
  { id: 'new', label: 'New', order: 1, probability: 10 },
  { id: 'contacted', label: 'Contacted', order: 2, probability: 20 },
  { id: 'qualified', label: 'Qualified', order: 3, probability: 40 },
  { id: 'proposal', label: 'Proposal', order: 4, probability: 65 },
  { id: 'negotiation', label: 'Negotiation', order: 5, probability: 85 },
  { id: 'won', label: 'Won', order: 6, probability: 100 },
  { id: 'lost', label: 'Lost', order: 7, probability: 0 },
];

export type DealStatus = 'open' | 'won' | 'lost';
export type DealType = 'new_business' | 'expansion' | 'renewal';

export const DEAL_TYPES: { value: DealType; label: string }[] = [
  { value: 'new_business', label: 'New Business' },
  { value: 'expansion', label: 'Expansion' },
  { value: 'renewal', label: 'Renewal' },
];

export interface CrmDealHistoryEntry {
  fromStage: DealStage | null;
  toStage: DealStage;
  by: string;
  at: string;
  note?: string;
}

export interface CrmDeal {
  id: string;
  organizationId: string;
  workspaceId: string;
  title: string;
  value: number;
  stage: DealStage;
  status: DealStatus;
  dealType?: DealType;
  nextStep?: string;
  leadSource?: CrmSource;
  expectedCloseDate: string; // YYYY-MM-DD
  accountId?: string | null;
  accountName?: string;
  contactId: string | null;
  contactName: string;
  assignedTo: string | null;
  outcomeNote?: string;
  notes: string;
  history: CrmDealHistoryEntry[];
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export type CrmTaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface CrmTask {
  id: string;
  organizationId: string;
  workspaceId: string;
  title: string;
  description: string;
  priority: CrmTaskPriority;
  dueDate: string; // YYYY-MM-DD
  completed: boolean;
  completedAt: Date | null;
  assignedTo: string | null;
  accountId?: string | null;
  leadId?: string | null;
  contactId: string | null;
  dealId: string | null;
  ticketId?: string | null;
  reminderSent: boolean;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export type CrmInteractionType = 'call' | 'meeting' | 'email' | 'note' | 'other';
export type CrmEntityType = 'contact' | 'lead' | 'deal' | 'account' | 'ticket';

export interface CrmInteraction {
  id: string;
  organizationId: string;
  workspaceId: string;
  entityType: CrmEntityType;
  entityId: string;
  entityName: string;
  type: CrmInteractionType;
  summary: string;
  details: string;
  occurredAt: Date;
  createdBy: string;
  createdAt: Date;
}

export type CrmMeetingType = 'discovery' | 'demo' | 'follow_up' | 'qbr' | 'support' | 'internal';
export type CrmMeetingStatus = 'scheduled' | 'completed' | 'cancelled';

export const CRM_MEETING_TYPES: { value: CrmMeetingType; label: string }[] = [
  { value: 'discovery', label: 'Discovery Call' },
  { value: 'demo', label: 'Product Demo' },
  { value: 'follow_up', label: 'Follow-Up' },
  { value: 'qbr', label: 'Quarterly Business Review' },
  { value: 'support', label: 'Support Review' },
  { value: 'internal', label: 'Internal Sync' },
];

export interface CrmMeeting {
  id: string;
  organizationId: string;
  workspaceId: string;
  title: string;
  description: string;
  meetingType: CrmMeetingType;
  status: CrmMeetingStatus;
  startAt: Date;
  endAt: Date;
  locationOrUrl: string;
  attendeeIds: string[];
  attendeeEmails: string[];
  accountId: string | null;
  accountName: string;
  contactId: string | null;
  contactName: string;
  dealId: string | null;
  ticketId: string | null;
  assignedTo: string | null;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export type CrmTicketStatus =
  | 'new'
  | 'open'
  | 'in_progress'
  | 'waiting_on_customer'
  | 'resolved'
  | 'closed';

export type CrmTicketPriority = 'low' | 'medium' | 'high' | 'urgent';

export type CrmTicketCategory =
  | 'technical'
  | 'billing'
  | 'onboarding'
  | 'feature_request'
  | 'account'
  | 'other';

export type CrmTicketChannel = 'email' | 'phone' | 'portal' | 'chat' | 'internal';

export const CRM_TICKET_STATUSES: { value: CrmTicketStatus; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'waiting_on_customer', label: 'Waiting on Customer' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
];

export const CRM_TICKET_CATEGORIES: { value: CrmTicketCategory; label: string }[] = [
  { value: 'technical', label: 'Technical Support' },
  { value: 'billing', label: 'Billing & Invoicing' },
  { value: 'onboarding', label: 'Onboarding' },
  { value: 'feature_request', label: 'Feature Request' },
  { value: 'account', label: 'Account Management' },
  { value: 'other', label: 'Other' },
];

export const CRM_TICKET_CHANNELS: { value: CrmTicketChannel; label: string }[] = [
  { value: 'email', label: 'Email' },
  { value: 'phone', label: 'Phone' },
  { value: 'portal', label: 'Portal' },
  { value: 'chat', label: 'Live Chat' },
  { value: 'internal', label: 'Internal' },
];

export interface CrmTicket {
  id: string;
  organizationId: string;
  workspaceId: string;
  ticketNumber: string;
  subject: string;
  description: string;
  status: CrmTicketStatus;
  priority: CrmTicketPriority;
  category: CrmTicketCategory;
  channel: CrmTicketChannel;
  accountId: string | null;
  accountName: string;
  contactId: string | null;
  contactName: string;
  dealId: string | null;
  assignedTo: string | null;
  slaDueAt: Date | null;
  resolvedAt: Date | null;
  resolutionSummary: string;
  tags: string[];
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export type CrmActivityType =
  | 'call'
  | 'email'
  | 'meeting'
  | 'note'
  | 'task'
  | 'deal_stage'
  | 'lead_converted'
  | 'ticket_update'
  | 'account_update';

export type CrmActivityEntityType =
  | 'account'
  | 'contact'
  | 'lead'
  | 'deal'
  | 'ticket'
  | 'meeting'
  | 'task';

export interface CrmActivity {
  id: string;
  organizationId: string;
  workspaceId: string;
  activityType: CrmActivityType;
  entityType: CrmActivityEntityType;
  entityId: string;
  entityName: string;
  subject: string;
  details: string;
  actorId: string;
  actorName: string;
  occurredAt: Date;
  createdAt: Date;
}

export interface CrmSlaHours {
  urgent: number;
  high: number;
  medium: number;
  low: number;
}

export interface CrmSettings {
  workspaceId: string;
  organizationId: string;
  currency: 'USD' | 'EUR' | 'GBP' | 'INR' | 'CAD' | 'AUD';
  fiscalYearStartMonth: number; // 1-12
  defaultDealCloseDays: number;
  autoScoreLeads: boolean;
  slaHours: CrmSlaHours;
  customLeadSources: string[];
  customIndustries: string[];
  customTicketCategories: string[];
  customTags: string[];
  updatedBy: string;
  updatedAt: Date;
}

export const DEFAULT_CRM_SETTINGS: Omit<CrmSettings, 'workspaceId' | 'organizationId' | 'updatedBy' | 'updatedAt'> = {
  currency: 'USD',
  fiscalYearStartMonth: 1,
  defaultDealCloseDays: 30,
  autoScoreLeads: true,
  slaHours: {
    urgent: 4,
    high: 12,
    medium: 24,
    low: 72,
  },
  customLeadSources: ['Website', 'Referral', 'Inbound', 'Outbound', 'Event', 'Partner'],
  customIndustries: CRM_INDUSTRIES,
  customTicketCategories: ['Technical Support', 'Billing & Invoicing', 'Onboarding', 'Feature Request'],
  customTags: ['VIP', 'Enterprise', 'Renewal', 'Hot Prospect', 'At Risk'],
};

export const DEAL_STAGE_TRANSITIONS: Record<DealStage, DealStage[]> = {
  new: ['contacted', 'qualified', 'proposal', 'negotiation', 'won', 'lost'],
  contacted: ['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost'],
  qualified: ['contacted', 'proposal', 'negotiation', 'won', 'lost'],
  proposal: ['qualified', 'negotiation', 'won', 'lost'],
  negotiation: ['proposal', 'won', 'lost'],
  won: ['negotiation'], // allow reopening only to negotiation
  lost: ['new', 'contacted', 'qualified'], // allow reopening to early stages
};

export function isValidStageTransition(from: DealStage, to: DealStage): boolean {
  if (from === to) return true;
  return DEAL_STAGE_TRANSITIONS[from]?.includes(to) ?? false;
}

export function deriveDealStatus(stage: DealStage): DealStatus {
  if (stage === 'won') return 'won';
  if (stage === 'lost') return 'lost';
  return 'open';
}

export function getStageProbability(
  stage: DealStage,
  stages: PipelineStageConfig[] = DEFAULT_PIPELINE_STAGES
): number {
  const configured = stages.find((s) => s.id === stage)?.probability;
  if (typeof configured === 'number' && Number.isFinite(configured)) {
    return Math.min(100, Math.max(0, configured));
  }
  const fallback = DEFAULT_PIPELINE_STAGES.find((s) => s.id === stage)?.probability;
  return fallback ?? 0;
}

export function calculateWeightedDealValue(
  deal: Pick<CrmDeal, 'value' | 'stage'>,
  stages: PipelineStageConfig[] = DEFAULT_PIPELINE_STAGES
): number {
  const pct = getStageProbability(deal.stage, stages);
  return Math.round((deal.value * pct) / 100);
}

/**
 * Deterministic lead readiness & fit score (0-100) calculated strictly from
 * captured prospect attributes and qualification progression.
 */
export function calculateLeadScore(
  lead: Pick<
    CrmLead,
    'fullName' | 'email' | 'phone' | 'company' | 'jobTitle' | 'status' | 'notes'
  >
): number {
  let score = 0;
  if (lead.status === 'unqualified') return 10;
  if (lead.status === 'converted') return 100;

  if (lead.email.trim()) score += 15;
  if (lead.company.trim()) score += 15;
  if (lead.jobTitle.trim()) score += 10;
  if (lead.phone.trim()) score += 10;
  if (lead.notes.trim().length >= 12) score += 10;

  if (lead.status === 'contacted') score += 15;
  if (lead.status === 'qualified') score += 40;

  return Math.min(100, Math.max(0, score));
}

export function getTodayYmd(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isTaskOverdue(
  task: Pick<CrmTask, 'completed' | 'dueDate'>,
  todayYmd: string = getTodayYmd()
): boolean {
  if (task.completed || !task.dueDate) return false;
  return task.dueDate < todayYmd;
}

export function isTicketSlaBreached(
  ticket: Pick<CrmTicket, 'status' | 'slaDueAt'>,
  now: Date = new Date()
): boolean {
  if (ticket.status === 'resolved' || ticket.status === 'closed' || !ticket.slaDueAt) {
    return false;
  }
  return ticket.slaDueAt.getTime() < now.getTime();
}

export function computeTicketSlaDueAt(
  priority: CrmTicketPriority,
  slaHours: CrmSlaHours = DEFAULT_CRM_SETTINGS.slaHours,
  from: Date = new Date()
): Date {
  const hours = slaHours[priority] ?? 24;
  return new Date(from.getTime() + hours * 60 * 60 * 1000);
}

export function formatCrmCurrency(
  amount: number,
  currency: CrmSettings['currency'] = 'USD'
): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(safe);
}
