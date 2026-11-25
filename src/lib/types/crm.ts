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
  originLeadId?: string | null;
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
