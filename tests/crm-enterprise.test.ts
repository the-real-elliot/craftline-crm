import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CRM_ACCOUNT_STATUSES,
  CRM_ACCOUNT_TIERS,
  CRM_INDUSTRIES,
  CRM_MEETING_TYPES,
  CRM_TICKET_CATEGORIES,
  CRM_TICKET_CHANNELS,
  CRM_TICKET_STATUSES,
  computeTicketSlaDueAt,
  DEAL_TYPES,
  DEFAULT_CRM_SETTINGS,
  DEFAULT_PIPELINE_STAGES,
  formatCrmCurrency,
  isTicketSlaBreached,
} from '../src/lib/types/crm.ts';
import {
  validateAccountInput,
  validateContactInput,
  validateCrmSettingsInput,
  validateLeadInput,
  validateMeetingInput,
  validatePipelineStagesInput,
  validateTicketInput,
} from '../src/lib/utils/crm-validation.ts';

test('CRM reference catalogs and default configuration are well-formed', () => {
  assert.equal(DEFAULT_PIPELINE_STAGES.length, 7);
  assert.ok(CRM_INDUSTRIES.length >= 8);
  assert.equal(CRM_ACCOUNT_TIERS.length, 4);
  assert.equal(CRM_ACCOUNT_STATUSES.length, 5);
  assert.equal(CRM_TICKET_STATUSES.length, 6);
  assert.equal(CRM_TICKET_CATEGORIES.length, 6);
  assert.equal(CRM_TICKET_CHANNELS.length, 5);
  assert.equal(CRM_MEETING_TYPES.length, 6);
  assert.equal(DEAL_TYPES.length, 3);
  assert.equal(DEFAULT_CRM_SETTINGS.currency, 'USD');
  assert.equal(DEFAULT_CRM_SETTINGS.slaHours.urgent, 4);
});

test('validateAccountInput enforces name, URLs, email, and numeric bounds', () => {
  assert.equal(
    validateAccountInput({
      name: 'Acme Enterprise Systems',
      email: 'billing@acme.example',
      website: 'https://acme.example',
      phone: '+1-555-0100',
      employeeCount: 250,
      annualRevenue: 12_000_000,
    }).valid,
    true
  );
  assert.equal(validateAccountInput({ name: 'A' }).valid, false);
  assert.equal(validateAccountInput({ name: 'X'.repeat(161) }).valid, false);
  assert.equal(validateAccountInput({ name: 'Acme', website: 'acme.example' }).valid, false);
  assert.equal(validateAccountInput({ name: 'Acme', email: 'bad-email' }).valid, false);
  assert.equal(validateAccountInput({ name: 'Acme', employeeCount: -1 }).valid, false);
  assert.equal(validateAccountInput({ name: 'Acme', annualRevenue: -50 }).valid, false);
});

test('validateContactInput and validateLeadInput enforce extended CRM fields', () => {
  assert.equal(
    validateContactInput({
      fullName: 'Jordan Vance',
      email: 'jordan@acme.example',
      linkedinUrl: 'https://linkedin.com/in/jordan',
    }).valid,
    true
  );
  assert.equal(
    validateContactInput({
      fullName: 'Jordan Vance',
      email: 'jordan@acme.example',
      linkedinUrl: 'linkedin.com/in/jordan',
    }).valid,
    false
  );
  assert.equal(
    validateLeadInput({
      fullName: 'Taylor Brooks',
      email: 'taylor@prospect.io',
      estimatedValue: 45000,
    }).valid,
    true
  );
  assert.equal(
    validateLeadInput({
      fullName: 'Taylor Brooks',
      email: 'taylor@prospect.io',
      estimatedValue: -100,
    }).valid,
    false
  );
});

test('validateMeetingInput validates chronological bounds and attendee emails', () => {
  const start = new Date('2026-06-15T10:00:00Z');
  const end = new Date('2026-06-15T10:45:00Z');
  assert.equal(
    validateMeetingInput({
      title: 'QBR Executive Alignment',
      startAt: start,
      endAt: end,
      attendeeEmails: ['exec@client.com', 'owner@craftline.app'],
    }).valid,
    true
  );
  assert.equal(
    validateMeetingInput({ title: 'X', startAt: start, endAt: end }).valid,
    false
  );
  assert.equal(
    validateMeetingInput({ title: 'Same time', startAt: start, endAt: start }).valid,
    false
  );
  assert.equal(
    validateMeetingInput({
      title: 'Bad attendee',
      startAt: start,
      endAt: end,
      attendeeEmails: ['not-an-email'],
    }).valid,
    false
  );
});

test('validateTicketInput validates subject and description limits', () => {
  assert.equal(
    validateTicketInput({
      subject: 'SSO SAML login returning 403',
      description: 'Customer reports intermittent metadata signature error.',
    }).valid,
    true
  );
  assert.equal(validateTicketInput({ subject: 'Hi' }).valid, false);
  assert.equal(validateTicketInput({ subject: 'S'.repeat(201) }).valid, false);
  assert.equal(
    validateTicketInput({ subject: 'Valid', description: 'D'.repeat(8001) }).valid,
    false
  );
});

test('ticket SLA calculation and breach detection behave deterministically', () => {
  const created = new Date('2026-06-15T08:00:00Z');
  const urgentDue = computeTicketSlaDueAt('urgent', DEFAULT_CRM_SETTINGS.slaHours, created);
  assert.equal(urgentDue.toISOString(), '2026-06-15T12:00:00.000Z');

  assert.equal(
    isTicketSlaBreached(
      { status: 'open', slaDueAt: urgentDue },
      new Date('2026-06-15T11:59:59Z')
    ),
    false
  );
  assert.equal(
    isTicketSlaBreached(
      { status: 'open', slaDueAt: urgentDue },
      new Date('2026-06-15T12:00:01Z')
    ),
    true
  );
  assert.equal(
    isTicketSlaBreached(
      { status: 'resolved', slaDueAt: urgentDue },
      new Date('2026-06-15T15:00:00Z')
    ),
    false
  );
  assert.equal(
    isTicketSlaBreached({ status: 'closed', slaDueAt: urgentDue }, new Date('2026-06-15T15:00:00Z')),
    false
  );
  assert.equal(isTicketSlaBreached({ status: 'open', slaDueAt: null }, created), false);
});

test('validateCrmSettingsInput and validatePipelineStagesInput validate admin settings', () => {
  assert.equal(
    validateCrmSettingsInput({
      fiscalYearStartMonth: DEFAULT_CRM_SETTINGS.fiscalYearStartMonth,
      defaultDealCloseDays: DEFAULT_CRM_SETTINGS.defaultDealCloseDays,
      slaHours: DEFAULT_CRM_SETTINGS.slaHours,
    }).valid,
    true
  );
  assert.equal(
    validateCrmSettingsInput({
      fiscalYearStartMonth: 13,
      defaultDealCloseDays: 30,
      slaHours: DEFAULT_CRM_SETTINGS.slaHours,
    }).valid,
    false
  );
  assert.equal(
    validateCrmSettingsInput({
      fiscalYearStartMonth: 1,
      defaultDealCloseDays: 400,
      slaHours: DEFAULT_CRM_SETTINGS.slaHours,
    }).valid,
    false
  );
  assert.equal(
    validateCrmSettingsInput({
      fiscalYearStartMonth: 1,
      defaultDealCloseDays: 30,
      slaHours: { urgent: 0, high: 12, medium: 24, low: 72 },
    }).valid,
    false
  );

  assert.equal(validatePipelineStagesInput(DEFAULT_PIPELINE_STAGES).valid, true);
  assert.equal(
    validatePipelineStagesInput([
      { id: 'new', label: 'Duplicate', order: 1, probability: 10 },
      { id: 'qualified', label: 'duplicate', order: 2, probability: 50 },
    ]).valid,
    false
  );
  assert.equal(
    validatePipelineStagesInput([
      { id: 'new', label: 'New', order: 1, probability: 120 },
    ]).valid,
    false
  );
});

test('formatCrmCurrency formats multi-currency amounts safely', () => {
  assert.equal(formatCrmCurrency(125000, 'USD'), '$125,000');
  assert.equal(formatCrmCurrency(Number.NaN, 'USD'), '$0');
  assert.ok(formatCrmCurrency(5000, 'EUR').includes('5,000'));
});
