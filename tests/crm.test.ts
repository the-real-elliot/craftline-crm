import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PIPELINE_STAGES,
  deriveDealStatus,
  isValidStageTransition,
} from '../src/lib/types/crm.ts';
import {
  validateContactInput,
  validateDealInput,
  validateDealTransition,
  validateInteractionInput,
  validateLeadInput,
  validateTaskInput,
} from '../src/lib/utils/crm-validation.ts';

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
});

describe('CRM Input Validation', () => {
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
});
