import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { canManageRole, hasPermission } from '../src/lib/types/permissions.ts';
import {
  generateSlug,
  validateDisplayName,
  validateEmail,
  validateOrganizationName,
  validatePassword,
  validateWorkspaceName,
} from '../src/lib/utils/validation.ts';
import { getAvailableModules, getModuleById, MODULE_REGISTRY } from '../src/lib/constants/modules.ts';

describe('RBAC Permission Matrix', () => {
  it('grants owner full organization and workspace control', () => {
    assert.equal(hasPermission('owner', 'org:delete'), true);
    assert.equal(hasPermission('owner', 'workspace:delete'), true);
    assert.equal(hasPermission('owner', 'modules:activate'), true);
  });

  it('restricts admin from deleting organizations or workspaces', () => {
    assert.equal(hasPermission('admin', 'org:update'), true);
    assert.equal(hasPermission('admin', 'org:delete'), false);
    assert.equal(hasPermission('admin', 'workspace:delete'), false);
    assert.equal(hasPermission('admin', 'modules:activate'), true);
  });

  it('restricts member and viewer from administrative actions', () => {
    assert.equal(hasPermission('member', 'records:create'), true);
    assert.equal(hasPermission('member', 'records:delete'), false);
    assert.equal(hasPermission('member', 'modules:activate'), false);
    assert.equal(hasPermission('viewer', 'records:read'), true);
    assert.equal(hasPermission('viewer', 'records:create'), false);
  });

  it('enforces strict role management hierarchy', () => {
    assert.equal(canManageRole('owner', 'admin'), true);
    assert.equal(canManageRole('admin', 'owner'), false);
    assert.equal(canManageRole('admin', 'admin'), false);
    assert.equal(canManageRole('admin', 'manager'), true);
    assert.equal(canManageRole('manager', 'member'), true);
    assert.equal(canManageRole('member', 'viewer'), true);
    assert.equal(canManageRole('viewer', 'member'), false);
  });
});

describe('Input Validation Utilities', () => {
  it('validates email addresses', () => {
    assert.equal(validateEmail('user@craftline.io').valid, true);
    assert.equal(validateEmail('').valid, false);
    assert.equal(validateEmail('invalid-email').valid, false);
  });

  it('enforces password strength rules', () => {
    assert.equal(validatePassword('StrongPass1').valid, true);
    assert.equal(validatePassword('short1A').valid, false);
    assert.equal(validatePassword('alllowercase1').valid, false);
    assert.equal(validatePassword('ALLUPPERCASE1').valid, false);
    assert.equal(validatePassword('NoNumbersHere').valid, false);
  });

  it('validates names and generates clean slugs', () => {
    assert.equal(validateDisplayName('Alex Morgan').valid, true);
    assert.equal(validateDisplayName('A').valid, false);
    assert.equal(validateOrganizationName('Acme Corp').valid, true);
    assert.equal(validateWorkspaceName('Main Workspace').valid, true);
    assert.equal(generateSlug('  Acme Operations Ltd.! '), 'acme-operations-ltd');
  });
});

describe('Module Registry', () => {
  it('contains all 8 initial modules with CRM, Finance (erp), Business Portals, Website Studio, Web Analytics, Hosting, Backend, and API Management available', () => {
    assert.equal(MODULE_REGISTRY.length, 8);
    const crm = getModuleById('crm');
    const erp = getModuleById('erp');
    const portals = getModuleById('portals');
    const studio = getModuleById('website-studio');
    const analytics = getModuleById('web-analytics');
    const hosting = getModuleById('hosting');
    const apiMgmt = getModuleById('api-management');
    const backend = getModuleById('backend');
    assert.ok(crm);
    assert.ok(erp);
    assert.ok(portals);
    assert.ok(studio);
    assert.ok(analytics);
    assert.ok(hosting);
    assert.ok(apiMgmt);
    assert.ok(backend);
    assert.equal(crm.status, 'available');
    assert.equal(erp.status, 'available');
    assert.equal(portals.status, 'available');
    assert.equal(studio.status, 'available');
    assert.equal(analytics.status, 'available');
    assert.equal(hosting.status, 'available');
    assert.equal(apiMgmt.status, 'available');
    assert.equal(backend.status, 'available');
    const available = getAvailableModules().map((m) => m.id).sort();
    assert.deepEqual(available, ['api-management', 'backend', 'crm', 'erp', 'hosting', 'portals', 'web-analytics', 'website-studio']);
    assert.ok(studio.navItems);
    assert.deepEqual(
      studio.navItems.map((n) => n.href),
      ['/webstudio', '/webstudio/domains']
    );
  });

  it('restricts module/domain configuration permission to owner, admin, and manager', () => {
    assert.equal(hasPermission('owner', 'modules:configure'), true);
    assert.equal(hasPermission('admin', 'modules:configure'), true);
    assert.equal(hasPermission('manager', 'modules:configure'), true);
    assert.equal(hasPermission('member', 'modules:configure'), false);
    assert.equal(hasPermission('viewer', 'modules:configure'), false);
  });
});
