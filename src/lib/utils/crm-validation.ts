import { isValidStageTransition, type DealStage, type PipelineStageConfig } from '../types/crm.ts';
import { validateEmail, type ValidationResult } from './validation.ts';

export function validateContactInput(input: {
  fullName: string;
  email: string;
  phone?: string;
}): ValidationResult {
  if (!input.fullName.trim() || input.fullName.trim().length < 2) {
    return { valid: false, error: 'Full name must be at least 2 characters.' };
  }
  if (input.email.trim()) {
    const emailRes = validateEmail(input.email);
    if (!emailRes.valid) return emailRes;
  }
  if (input.phone && input.phone.trim().length > 30) {
    return { valid: false, error: 'Phone number must be 30 characters or less.' };
  }
  return { valid: true };
}

export function validateLeadInput(input: {
  fullName: string;
  email: string;
  phone?: string;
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
