import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateLeadScore,
  calculateWeightedDealValue,
  DEFAULT_PIPELINE_STAGES,
  deriveDealStatus,
  getStageProbability,
  isTaskOverdue,
  isValidStageTransition,
} from '../src/lib/types/crm.ts';
import {
  validateContactInput,
  validateDealInput,
  validateDealTransition,
  validateInteractionInput,
  validateLeadInput,
  validatePipelineStagesInput,
  validateTaskInput,
} from '../src/lib/utils/crm-validation.ts';
import { buildCsvContent, sanitizeCsvCell } from '../src/lib/utils/csv.ts';

describe('CRM Pipeline & Stage Transitions', () => {
  it('defines the 7 default pipeline stages in order', () => {
    assert.deepEqual(
      DEFAULT_PIPELINE_STAGES.map((s) => s.id),
      ['new', 'contacted', 'qualified', 'proposal', 'negotiation', 'won', 'lost']
    );
  });

  it('validates allowed and disallowed stage transitions', () => {
    assert.equal(isValidStageTransition('new', 'contacted'), true);
    assert.equal(isValidStageTransition('proposal', 'negotiation'), true);
    assert.equal(isValidStageTransition('won', 'new'), false);
    assert.equal(isValidStageTransition('won', 'negotiation'), true);
    assert.equal(isValidStageTransition('lost', 'won'), false);
    assert.equal(validateDealTransition('won', 'new').valid, false);
  });

  it('derives deal status accurately from stage', () => {
    assert.equal(deriveDealStatus('won'), 'won');
    assert.equal(deriveDealStatus('lost'), 'lost');
    assert.equal(deriveDealStatus('negotiation'), 'open');
  });

  it('computes stage probabilities and weighted pipeline value accurately', () => {
    assert.equal(getStageProbability('proposal'), 65);
    assert.equal(getStageProbability('won'), 100);
    assert.equal(getStageProbability('lost'), 0);
    assert.equal(calculateWeightedDealValue({ value: 20000, stage: 'proposal' }), 13000);
    assert.equal(calculateWeightedDealValue({ value: 20000, stage: 'lost' }), 0);
  });

  it('validates custom pipeline stage configurations against empty or duplicate labels', () => {
    assert.equal(validatePipelineStagesInput(DEFAULT_PIPELINE_STAGES).valid, true);
    assert.equal(
      validatePipelineStagesInput([
        { id: 'new', label: 'A', order: 1, probability: 10 },
      ]).valid,
      false
    );
    assert.equal(
      validatePipelineStagesInput([
        { id: 'new', label: 'Lead In', order: 1, probability: 10 },
        { id: 'contacted', label: 'lead in', order: 2, probability: 20 },
      ]).valid,
      false
    );
  });
});

describe('CRM Input Validation & Calculations', () => {
  it('validates contacts, leads, deals, tasks, and interactions', () => {
    assert.equal(validateContactInput({ fullName: 'Jane Doe', email: 'jane@acme.com' }).valid, true);
    assert.equal(validateContactInput({ fullName: 'J', email: 'jane@acme.com' }).valid, false);
    assert.equal(validateContactInput({ fullName: 'Jane Doe', email: 'bad-email' }).valid, false);

    assert.equal(validateLeadInput({ fullName: 'Lead One', email: 'lead@acme.com' }).valid, true);
    assert.equal(validateLeadInput({ fullName: 'Lead One', email: '' }).valid, false);

    assert.equal(
      validateDealInput({ title: 'Enterprise License', value: 12000, expectedCloseDate: '2026-12-31' }).valid,
      true
    );
    assert.equal(validateDealInput({ title: 'X', value: 100 }).valid, false);
    assert.equal(validateDealInput({ title: 'Valid Deal', value: -50 }).valid, false);

    assert.equal(validateTaskInput({ title: 'Follow up call', dueDate: '2026-12-01' }).valid, true);
    assert.equal(validateTaskInput({ title: 'Follow up call', dueDate: 'invalid' }).valid, false);

    assert.equal(validateInteractionInput({ summary: 'Discovery call' }).valid, true);
    assert.equal(validateInteractionInput({ summary: '' }).valid, false);
  });

  it('calculates deterministic lead readiness scores', () => {
    assert.equal(
      calculateLeadScore({
        fullName: 'Sam Lee',
        email: 'sam@acme.com',
        phone: '',
        company: '',
        jobTitle: '',
        status: 'new',
        notes: '',
      }),
      15
    );
    assert.equal(
      calculateLeadScore({
        fullName: 'Sam Lee',
        email: 'sam@acme.com',
        phone: '+1 555 0100',
        company: 'Acme Corp',
        jobTitle: 'VP Ops',
        status: 'qualified',
        notes: 'Confirmed timeline for Q4 rollout.',
      }),
      100
    );
    assert.equal(
      calculateLeadScore({
        fullName: 'Sam Lee',
        email: 'sam@acme.com',
        phone: '+1 555 0100',
        company: 'Acme Corp',
        jobTitle: 'VP Ops',
        status: 'unqualified',
        notes: 'Not a fit',
      }),
      10
    );
  });

  it('detects overdue incomplete tasks by YYYY-MM-DD comparison', () => {
    assert.equal(isTaskOverdue({ completed: false, dueDate: '2026-11-24' }, '2026-11-25'), true);
    assert.equal(isTaskOverdue({ completed: true, dueDate: '2026-11-24' }, '2026-11-25'), false);
    assert.equal(isTaskOverdue({ completed: false, dueDate: '2026-11-25' }, '2026-11-25'), false);
  });

  it('neutralizes CSV formula injection payloads and escapes quotes cleanly', () => {
    assert.equal(sanitizeCsvCell('=CMD("calc")'), '"\'=CMD(""calc"")"');
    assert.equal(sanitizeCsvCell('Acme, Inc.'), '"Acme, Inc."');
    const csv = buildCsvContent(['Name', 'Notes'], [['+Evil', 'Hello "world"']]);
    assert.equal(csv, '"Name","Notes"\r\n"\'+Evil","Hello ""world"""');
  });
});
