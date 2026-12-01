import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getAuthErrorMessage } from '../src/lib/utils/errors.ts';

describe('Google & Firebase Auth Error Mapping', () => {
  it('maps cancellation, popup-blocked, concurrent popups, and network errors cleanly', () => {
    assert.equal(getAuthErrorMessage('auth/popup-closed-by-user'), 'Sign-in was cancelled.');
    assert.match(getAuthErrorMessage('auth/popup-blocked'), /allow popups/i);
    assert.match(getAuthErrorMessage('auth/cancelled-popup-request'), /already open/i);
    assert.match(getAuthErrorMessage('auth/network-request-failed'), /Network error/i);
    assert.match(getAuthErrorMessage('auth/unauthorized-domain'), /not authorized/i);
    assert.match(getAuthErrorMessage('auth/unknown-code'), /unexpected error/i);
  });
});
