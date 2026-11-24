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

export interface CrmContact {
  id: string;
  organizationId: string;
  workspaceId: string;
  fullName: string;
  email: string;
  phone: string;
  company: string;
  jobTitle: string;
  source: CrmSource;
  tags: string[];
  status: CrmContactStatus;
  assignedTo: string | null;
  notes: string;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export type CrmLeadStatus = 'new' | 'contacted' | 'qualified' | 'unqualified' | 'converted';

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
  assignedTo: string | null;
  notes: string;
  convertedContactId: string | null;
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
}

export const DEFAULT_PIPELINE_STAGES: PipelineStageConfig[] = [
  { id: 'new', label: 'New', order: 1 },
  { id: 'contacted', label: 'Contacted', order: 2 },
  { id: 'qualified', label: 'Qualified', order: 3 },
  { id: 'proposal', label: 'Proposal', order: 4 },
  { id: 'negotiation', label: 'Negotiation', order: 5 },
  { id: 'won', label: 'Won', order: 6 },
  { id: 'lost', label: 'Lost', order: 7 },
];

export type DealStatus = 'open' | 'won' | 'lost';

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
  expectedCloseDate: string; // YYYY-MM-DD
  contactId: string | null;
  contactName: string;
  assignedTo: string | null;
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
  contactId: string | null;
  dealId: string | null;
  reminderSent: boolean;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export type CrmInteractionType = 'call' | 'meeting' | 'email' | 'note' | 'other';
export type CrmEntityType = 'contact' | 'lead' | 'deal';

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
