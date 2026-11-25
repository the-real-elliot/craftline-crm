import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  appendInviteParam,
  buildInvitationLink,
  calculateInvitationExpiry,
  canActorInviteRole,
  getConfiguredAppUrl,
  getEffectiveInvitationStatus,
  isInvitationExpired,
  normalizeInviteEmail,
  sanitizeInviteParam,
  validateInvitationAcceptance,
} from '../src/lib/utils/invitations.ts';

describe('Invitation Role Hierarchy & Email Normalization', () => {
  it('enforces exact RBAC invite hierarchy across all five roles', () => {
    // Owner can invite admin..viewer, never owner
    assert.equal(canActorInviteRole('owner', 'owner'), false);
    assert.equal(canActorInviteRole('owner', 'admin'), true);
    assert.equal(canActorInviteRole('owner', 'manager'), true);
    assert.equal(canActorInviteRole('owner', 'member'), true);
    assert.equal(canActorInviteRole('owner', 'viewer'), true);

    // Admin can invite manager..viewer, never admin or owner
    assert.equal(canActorInviteRole('admin', 'owner'), false);
    assert.equal(canActorInviteRole('admin', 'admin'), false);
    assert.equal(canActorInviteRole('admin', 'manager'), true);
    assert.equal(canActorInviteRole('admin', 'member'), true);
    assert.equal(canActorInviteRole('admin', 'viewer'), true);

    // Manager can invite member & viewer only
    assert.equal(canActorInviteRole('manager', 'admin'), false);
    assert.equal(canActorInviteRole('manager', 'manager'), false);
    assert.equal(canActorInviteRole('manager', 'member'), true);
    assert.equal(canActorInviteRole('manager', 'viewer'), true);

    // Member & Viewer cannot invite anyone
    assert.equal(canActorInviteRole('member', 'viewer'), false);
    assert.equal(canActorInviteRole('viewer', 'viewer'), false);
    assert.equal(canActorInviteRole(null, 'viewer'), false);
  });

  it('normalizes email addresses consistently', () => {
    assert.equal(normalizeInviteEmail('  Alice.Morgan@Acme.COM '), 'alice.morgan@acme.com');
  });
});

describe('Invitation URLs & Expiration Calculations', () => {
  it('builds shareable invite links from configured URL without exposing sensitive data', () => {
    const base = getConfiguredAppUrl('https://craftline.example.com/');
    assert.equal(base, 'https://craftline.example.com');
    const url = buildInvitationLink('inv_9f8a7b6c', base);
    assert.equal(url, 'https://craftline.example.com/login?invite=inv_9f8a7b6c');
  });

  it('sanitizes invite parameters against invalid characters and preserves clean tokens across auth routes', () => {
    assert.equal(sanitizeInviteParam('abc_123-XYZ'), 'abc_123-XYZ');
    assert.equal(sanitizeInviteParam('   '), null);
    assert.equal(sanitizeInviteParam('bad<script>id'), null);
    assert.equal(sanitizeInviteParam('../etc/passwd'), null);
    assert.equal(appendInviteParam('/register', 'abc_123'), '/register?invite=abc_123');
    assert.equal(appendInviteParam('/verify-email?foo=1', 'abc_123'), '/verify-email?foo=1&invite=abc_123');
    assert.equal(appendInviteParam('/login', 'invalid/token'), '/login');
  });

  it('calculates 7-day expiration and derives effective status accurately', () => {
    const createdAt = new Date('2026-11-01T10:00:00.000Z');
    const expiresAt = calculateInvitationExpiry(createdAt);
    assert.equal(expiresAt.toISOString(), '2026-11-08T10:00:00.000Z');

    assert.equal(isInvitationExpired({ expiresAt }, new Date('2026-11-08T09:59:59.000Z')), false);
    assert.equal(isInvitationExpired({ expiresAt }, new Date('2026-11-08T10:00:00.000Z')), true);

    assert.equal(
      getEffectiveInvitationStatus({ status: 'pending', expiresAt }, new Date('2026-11-05T10:00:00.000Z')),
      'pending'
    );
    assert.equal(
      getEffectiveInvitationStatus({ status: 'pending', expiresAt }, new Date('2026-11-09T10:00:00.000Z')),
      'expired'
    );
    assert.equal(
      getEffectiveInvitationStatus({ status: 'accepted', expiresAt }, new Date('2026-11-09T10:00:00.000Z')),
      'accepted'
    );
    assert.equal(
      getEffectiveInvitationStatus({ status: 'declined', expiresAt }, new Date('2026-11-09T10:00:00.000Z')),
      'declined'
    );
  });
});

describe('Invitation Acceptance Eligibility Matrix', () => {
  const futureExpiry = new Date('2026-11-15T12:00:00.000Z');
  const now = new Date('2026-11-10T12:00:00.000Z');

  it('allows valid pending unexpired invite for verified matching email (case-insensitive)', () => {
    const res = validateInvitationAcceptance({
      invitation: { email: 'alice@acme.com', status: 'pending', expiresAt: futureExpiry },
      userEmail: 'Alice@Acme.com',
      emailVerified: true,
      alreadyMember: false,
      now,
    });
    assert.equal(res.valid, true);
  });

  it('blocks unverified emails, mismatched emails, expired, accepted, declined, and existing members', () => {
    assert.equal(
      validateInvitationAcceptance({
        invitation: { email: 'alice@acme.com', status: 'pending', expiresAt: futureExpiry },
        userEmail: 'alice@acme.com',
        emailVerified: false,
        now,
      }).valid,
      false
    );

    assert.equal(
      validateInvitationAcceptance({
        invitation: { email: 'alice@acme.com', status: 'pending', expiresAt: futureExpiry },
        userEmail: 'bob@acme.com',
        emailVerified: true,
        now,
      }).valid,
      false
    );

    assert.equal(
      validateInvitationAcceptance({
        invitation: { email: 'alice@acme.com', status: 'pending', expiresAt: new Date('2026-11-09T12:00:00.000Z') },
        userEmail: 'alice@acme.com',
        emailVerified: true,
        now,
      }).valid,
      false
    );

    assert.equal(
      validateInvitationAcceptance({
        invitation: { email: 'alice@acme.com', status: 'accepted', expiresAt: futureExpiry },
        userEmail: 'alice@acme.com',
        emailVerified: true,
        now,
      }).valid,
      false
    );

    assert.equal(
      validateInvitationAcceptance({
        invitation: { email: 'alice@acme.com', status: 'declined', expiresAt: futureExpiry },
        userEmail: 'alice@acme.com',
        emailVerified: true,
        now,
      }).valid,
      false
    );

    assert.equal(
      validateInvitationAcceptance({
        invitation: { email: 'alice@acme.com', status: 'pending', expiresAt: futureExpiry },
        userEmail: 'alice@acme.com',
        emailVerified: true,
        alreadyMember: true,
        now,
      }).valid,
      false
    );
  });
});
