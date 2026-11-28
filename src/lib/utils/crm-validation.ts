import {
  isValidStageTransition,
  type CrmSettings,
  type DealStage,
  type PipelineStageConfig,
} from '../types/crm.ts';
import { validateEmail, type ValidationResult } from './validation.ts';

export function validateContactInput(input: {
  fullName: string;
  email: string;
  phone?: string;
  linkedinUrl?: string;
}): ValidationResult {
  if (!input.fullName.trim() || input.fullName.trim().length < 2) {
    return { valid: false, error: 'Full name must be at least 2 characters.' };
  }
  if (input.fullName.trim().length > 140) {
    return { valid: false, error: 'Full name must be 140 characters or less.' };
  }
  if (input.email.trim()) {
    const emailRes = validateEmail(input.email);
    if (!emailRes.valid) return emailRes;
  }
  if (input.phone && input.phone.trim().length > 30) {
    return { valid: false, error: 'Phone number must be 30 characters or less.' };
  }
  if (input.linkedinUrl && input.linkedinUrl.trim()) {
    const url = input.linkedinUrl.trim();
    if (!/^https?:\/\/.+/i.test(url)) {
      return { valid: false, error: 'LinkedIn URL must start with http:// or https://.' };
    }
  }
  return { valid: true };
}

export function validateAccountInput(input: {
  name: string;
  email?: string;
  website?: string;
  phone?: string;
  employeeCount?: number | null;
  annualRevenue?: number | null;
}): ValidationResult {
  const trimmed = input.name.trim();
  if (!trimmed || trimmed.length < 2) {
    return { valid: false, error: 'Account name must be at least 2 characters.' };
  }
  if (trimmed.length > 160) {
    return { valid: false, error: 'Account name must be 160 characters or less.' };
  }
  if (input.email && input.email.trim()) {
    const emailRes = validateEmail(input.email);
    if (!emailRes.valid) return emailRes;
  }
  if (input.website && input.website.trim()) {
    if (!/^https?:\/\/.+/i.test(input.website.trim())) {
      return { valid: false, error: 'Website URL must start with http:// or https://.' };
    }
  }
  if (input.phone && input.phone.trim().length > 30) {
    return { valid: false, error: 'Phone number must be 30 characters or less.' };
  }
  if (
    input.employeeCount !== undefined &&
    input.employeeCount !== null &&
    (!Number.isFinite(input.employeeCount) || input.employeeCount < 0)
  ) {
    return { valid: false, error: 'Employee count cannot be negative.' };
  }
  if (
    input.annualRevenue !== undefined &&
    input.annualRevenue !== null &&
    (!Number.isFinite(input.annualRevenue) || input.annualRevenue < 0)
  ) {
    return { valid: false, error: 'Annual revenue cannot be negative.' };
  }
  return { valid: true };
}

export function validateLeadInput(input: {
  fullName: string;
  email: string;
  phone?: string;
  estimatedValue?: number;
}): ValidationResult {
  if (!input.fullName.trim() || input.fullName.trim().length < 2) {
    return { valid: false, error: 'Lead name must be at least 2 characters.' };
  }
  if (!input.email.trim()) {
    return { valid: false, error: 'Lead email is required.' };
  }
  if (input.phone && input.phone.trim().length > 30) {
    return { valid: false, error: 'Phone number must be 30 characters or less.' };
  }
  if (
    input.estimatedValue !== undefined &&
    (!Number.isFinite(input.estimatedValue) || input.estimatedValue < 0)
  ) {
    return { valid: false, error: 'Estimated value must be zero or positive.' };
  }
  return validateEmail(input.email);
}

export function validateDealInput(input: {
  title: string;
  value: number;
  expectedCloseDate?: string;
}): ValidationResult {
  if (!input.title.trim() || input.title.trim().length < 2) {
    return { valid: false, error: 'Deal title must be at least 2 characters.' };
  }
  if (!Number.isFinite(input.value) || input.value < 0) {
    return { valid: false, error: 'Deal value must be zero or positive.' };
  }
  if (input.expectedCloseDate && !/^\d{4}-\d{2}-\d{2}$/.test(input.expectedCloseDate)) {
    return { valid: false, error: 'Expected closing date must be YYYY-MM-DD.' };
  }
  return { valid: true };
}

export function validateDealTransition(from: DealStage, to: DealStage): ValidationResult {
  if (!isValidStageTransition(from, to)) {
    return {
      valid: false,
      error: `Transition from "${from}" to "${to}" is not permitted.`,
    };
  }
  return { valid: true };
}

export function validatePipelineStagesInput(stages: PipelineStageConfig[]): ValidationResult {
  if (stages.length === 0) {
    return { valid: false, error: 'Pipeline must contain at least one stage.' };
  }
  const seenLabels = new Set<string>();
  for (const s of stages) {
    const trimmed = s.label.trim();
    if (trimmed.length < 2) {
      return { valid: false, error: `Stage "${s.id}" label must be at least 2 characters.` };
    }
    const normalized = trimmed.toLowerCase();
    if (seenLabels.has(normalized)) {
      return { valid: false, error: `Duplicate stage label "${trimmed}".` };
    }
    seenLabels.add(normalized);
    if (
      s.probability !== undefined &&
      (!Number.isFinite(s.probability) || s.probability < 0 || s.probability > 100)
    ) {
      return {
        valid: false,
        error: `Stage "${trimmed}" probability must be between 0 and 100.`,
      };
    }
  }
  return { valid: true };
}

export function validateTaskInput(input: {
  title: string;
  dueDate: string;
}): ValidationResult {
  if (!input.title.trim() || input.title.trim().length < 2) {
    return { valid: false, error: 'Task title must be at least 2 characters.' };
  }
  if (!input.dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(input.dueDate)) {
    return { valid: false, error: 'Due date is required (YYYY-MM-DD).' };
  }
  return { valid: true };
}

export function validateInteractionInput(input: {
  summary: string;
}): ValidationResult {
  if (!input.summary.trim() || input.summary.trim().length < 2) {
    return { valid: false, error: 'Interaction summary must be at least 2 characters.' };
  }
  return { valid: true };
}

export function validateMeetingInput(input: {
  title: string;
  startAt: Date;
  endAt: Date;
  attendeeEmails?: string[];
}): ValidationResult {
  const title = input.title.trim();
  if (!title || title.length < 2) {
    return { valid: false, error: 'Meeting title must be at least 2 characters.' };
  }
  if (title.length > 160) {
    return { valid: false, error: 'Meeting title must be 160 characters or less.' };
  }
  if (Number.isNaN(input.startAt.getTime()) || Number.isNaN(input.endAt.getTime())) {
    return { valid: false, error: 'Valid start and end times are required.' };
  }
  if (input.endAt.getTime() <= input.startAt.getTime()) {
    return { valid: false, error: 'Meeting end time must be after start time.' };
  }
  if (input.attendeeEmails) {
    for (const email of input.attendeeEmails) {
      const trimmed = email.trim();
      if (!trimmed) continue;
      const res = validateEmail(trimmed);
      if (!res.valid) {
        return { valid: false, error: `Invalid attendee email "${trimmed}".` };
      }
    }
  }
  return { valid: true };
}

export function validateTicketInput(input: {
  subject: string;
  description?: string;
}): ValidationResult {
  const subject = input.subject.trim();
  if (!subject || subject.length < 3) {
    return { valid: false, error: 'Ticket subject must be at least 3 characters.' };
  }
  if (subject.length > 200) {
    return { valid: false, error: 'Ticket subject must be 200 characters or less.' };
  }
  if (input.description && input.description.trim().length > 8000) {
    return { valid: false, error: 'Ticket description must be 8,000 characters or less.' };
  }
  return { valid: true };
}

export function validateCrmSettingsInput(input: {
  fiscalYearStartMonth: number;
  defaultDealCloseDays: number;
  slaHours: CrmSettings['slaHours'];
}): ValidationResult {
  if (
    !Number.isInteger(input.fiscalYearStartMonth) ||
    input.fiscalYearStartMonth < 1 ||
    input.fiscalYearStartMonth > 12
  ) {
    return { valid: false, error: 'Fiscal year start month must be between 1 and 12.' };
  }
  if (
    !Number.isInteger(input.defaultDealCloseDays) ||
    input.defaultDealCloseDays < 1 ||
    input.defaultDealCloseDays > 365
  ) {
    return { valid: false, error: 'Default deal close window must be between 1 and 365 days.' };
  }
  const slaEntries = Object.entries(input.slaHours) as Array<[string, number]>;
  for (const [key, hours] of slaEntries) {
    if (!Number.isFinite(hours) || hours < 1 || hours > 720) {
      return { valid: false, error: `SLA hours for "${key}" must be between 1 and 720.` };
    }
  }
  return { valid: true };
}
