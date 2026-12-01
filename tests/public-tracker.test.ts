import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PUBLIC_SITE_WEBSITE_ID,
  createTrackerDedupeCache,
  isAnalyticsTrackingOptedOut,
  isInternalAppRoute,
  normalizeTrackPath,
  resolveAnalyticsCollectEndpoint,
  scrubAnalyticsProperties,
} from '../src/lib/analytics/public-tracker-core.ts';

describe('Public Craftline Website Analytics Tracker', () => {
  it('excludes all internal Craftline app and auth routes while allowing public paths', () => {
    assert.equal(PUBLIC_SITE_WEBSITE_ID, 'craftline-site');
    assert.equal(isInternalAppRoute('/dashboard'), true);
    assert.equal(isInternalAppRoute('/dashboard/overview'), true);
    assert.equal(isInternalAppRoute('/crm/contacts'), true);
    assert.equal(isInternalAppRoute('/hosting'), true);
    assert.equal(isInternalAppRoute('/analytics'), true);
    assert.equal(isInternalAppRoute('/login'), true);
    assert.equal(isInternalAppRoute('/register'), true);
    assert.equal(isInternalAppRoute('/finance/invoices'), true);
    assert.equal(isInternalAppRoute('/portals/view'), true);

    assert.equal(isInternalAppRoute('/'), false);
    assert.equal(isInternalAppRoute('/pricing/'), false);
    assert.equal(isInternalAppRoute('/about'), false);
  });

  it('normalizes URL paths by stripping query params, hashes, and trailing slashes', () => {
    assert.equal(normalizeTrackPath('/pricing/?utm_source=google#plans'), '/pricing');
    assert.equal(normalizeTrackPath('///features///'), '/features');
    assert.equal(normalizeTrackPath('/'), '/');
    assert.equal(normalizeTrackPath('about'), '/about');
  });

  it('prevents duplicate page-view events inside the dedupe window and recovers afterwards', () => {
    const cache = createTrackerDedupeCache(2000);
    assert.equal(cache.shouldSend('pageview:page_view:/', 1000), true);
    assert.equal(cache.shouldSend('pageview:page_view:/', 1500), false);
    assert.equal(cache.shouldSend('pageview:page_view:/pricing', 1600), true);
    assert.equal(cache.shouldSend('pageview:page_view:/', 3500), true);
  });

  it('scrubs PII, credentials, and payment details from analytics properties', () => {
    const cleaned = scrubAnalyticsProperties({
      plan: 'enterprise',
      ctaPosition: 1,
      email: 'alice@example.com',
      password: 'secret',
      authToken: 'tok_12345',
      cardNumber: '4111 1111 1111 1111',
      label: 'alice@example.com', // email-shaped value in safe-named key must still be dropped
      note: '4111111111111111',  // card-shaped value in safe-named key must still be dropped
      verified: true,
    });

    assert.deepEqual(cleaned, {
      plan: 'enterprise',
      ctaPosition: 1,
      verified: true,
    });
  });

  it('respects Do Not Track, opt-out flags, explicit consent mode, and valid gateway endpoints', () => {
    assert.equal(isAnalyticsTrackingOptedOut({ doNotTrack: '1' }), true);
    assert.equal(isAnalyticsTrackingOptedOut({ optOutFlag: '1' }), true);
    assert.equal(
      isAnalyticsTrackingOptedOut({ requireExplicitConsent: true, consentGranted: null }),
      true
    );
    assert.equal(
      isAnalyticsTrackingOptedOut({ requireExplicitConsent: true, consentGranted: 'granted' }),
      false
    );
    assert.equal(isAnalyticsTrackingOptedOut({ doNotTrack: '0' }), false);

    assert.equal(resolveAnalyticsCollectEndpoint(''), null);
    assert.equal(resolveAnalyticsCollectEndpoint('http://insecure.example.com'), null);
    assert.equal(
      resolveAnalyticsCollectEndpoint('https://gateway.craftline.site/'),
      'https://gateway.craftline.site/v1/analytics/collect'
    );
    assert.equal(
      resolveAnalyticsCollectEndpoint('http://localhost:8787'),
      'http://localhost:8787/v1/analytics/collect'
    );
  });
});
