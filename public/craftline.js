(function (w, d) {
  'use strict';
  if (w.__craftlineAnalyticsLoaded) return;
  w.__craftlineAnalyticsLoaded = true;

  var scriptEl = d.currentScript;
  var siteId = scriptEl ? (scriptEl.getAttribute('data-site-id') || '').trim() : '';
  var endpoint = scriptEl ? (scriptEl.getAttribute('data-endpoint') || '').trim() : '';
  var respectDnt = scriptEl && scriptEl.getAttribute('data-respect-dnt') === 'true';
  var consentRequired = scriptEl && scriptEl.getAttribute('data-consent-required') === 'true';
  var allowInternal = scriptEl && scriptEl.getAttribute('data-allow-internal') === 'true';

  var CONSENT_KEY = 'cl_analytics_consent';
  var SESSION_KEY = 'cl_analytics_session_v1';
  var VISITOR_KEY = 'cl_analytics_visitor_v1';
  var SESSION_TTL_MS = 30 * 60 * 1000;
  var SENSITIVE_KEY_RE = /(pass(word|wd)?|secret|token|auth|jwt|bearer|api[_-]?key|card|cc|cvv|cvc|ssn|email|phone)/i;
  var INTERNAL_APP_PREFIXES = ['/analytics', '/api-management', '/backend', '/crm', '/dashboard', '/modules', '/settings', '/webstudio'];

  var hasConsent = !consentRequired;
  try {
    var savedConsent = w.localStorage.getItem(CONSENT_KEY);
    if (savedConsent === 'granted') hasConsent = true;
    if (savedConsent === 'denied') hasConsent = false;
  } catch {}

  function randId(prefix) {
    if (w.crypto && typeof w.crypto.randomUUID === 'function') {
      return prefix + '_' + w.crypto.randomUUID().replace(/-/g, '').slice(0, 20);
    }
    return prefix + '_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
  }

  function detectDeviceType() {
    var width = w.innerWidth || 1280;
    var ua = (w.navigator.userAgent || '').toLowerCase();
    if (/ipad|tablet/.test(ua) || (width >= 640 && width < 1024 && /mobi|android/.test(ua))) {
      return 'tablet';
    }
    if (/mobi|iphone|android/.test(ua) || width < 640) {
      return 'mobile';
    }
    return 'desktop';
  }

  function detectBrowserFamily() {
    var ua = w.navigator.userAgent || '';
    if (/Edg\//.test(ua)) return 'Edge';
    if (/Firefox\//.test(ua)) return 'Firefox';
    if (/Chrome\//.test(ua) && !/Edg\//.test(ua)) return 'Chrome';
    if (/Safari\//.test(ua) && !/Chrome\//.test(ua)) return 'Safari';
    return 'Other';
  }

  function isDntBlocked() {
    if (!respectDnt) return false;
    var dnt = w.navigator.doNotTrack || w.doNotTrack || w.navigator.msDoNotTrack;
    return dnt === '1' || dnt === 'yes';
  }

  function isInternalLoopPath(pathname) {
    if (allowInternal) return false;
    for (var i = 0; i < INTERNAL_APP_PREFIXES.length; i++) {
      if (pathname === INTERNAL_APP_PREFIXES[i] || pathname.indexOf(INTERNAL_APP_PREFIXES[i] + '/') === 0) {
        return true;
      }
    }
    return false;
  }

  function getOrCreateSession() {
    var now = Date.now();
    var isNew = false;
    var sessionId = '';
    try {
      var raw = w.sessionStorage.getItem(SESSION_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.id && now - parsed.lastSeen < SESSION_TTL_MS) {
          sessionId = parsed.id;
        }
      }
      if (!sessionId) {
        sessionId = randId('s');
        isNew = true;
      }
      w.sessionStorage.setItem(SESSION_KEY, JSON.stringify({ id: sessionId, lastSeen: now, startAt: now }));
    } catch {
      sessionId = randId('s');
      isNew = true;
    }
    return { sessionId: sessionId, isNewSession: isNew };
  }

  function getOrCreateVisitorHash() {
    if (!hasConsent) return randId('eph');
    try {
      var today = new Date().toISOString().slice(0, 10);
      var raw = w.localStorage.getItem(VISITOR_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.day === today && parsed.id) return parsed.id;
      }
      var id = randId('v');
      w.localStorage.setItem(VISITOR_KEY, JSON.stringify({ day: today, id: id }));
      return id;
    } catch {
      return randId('v');
    }
  }

  function sanitizeProps(props) {
    if (!props || typeof props !== 'object') return {};
    var out = {};
    var keys = Object.keys(props);
    for (var i = 0; i < keys.length && i < 10; i++) {
      var k = String(keys[i]).slice(0, 48);
      if (!k || SENSITIVE_KEY_RE.test(k)) continue;
      var val = props[k];
      if (typeof val === 'string' && val.indexOf('@') === -1) {
        out[k] = val.slice(0, 120);
      } else if (typeof val === 'number' && isFinite(val)) {
        out[k] = val;
      } else if (typeof val === 'boolean') {
        out[k] = val;
      }
    }
    return out;
  }

  var lastSig = '';
  var lastSigAt = 0;
  var pageEnteredAt = Date.now();
  var pageViewsInSession = 0;

  function dispatch(eventType, eventName, extraProps, durationMs, forceKeepalive) {
    try {
      if (!siteId || !endpoint) return;
      if (!hasConsent || isDntBlocked()) return;
      if (w.navigator && w.navigator.onLine === false) return;

      var pathname = (d.location && d.location.pathname) || '/';
      if (isInternalLoopPath(pathname)) return;

      var now = Date.now();
      var sig = eventType + '|' + eventName + '|' + pathname;
      if (sig === lastSig && now - lastSigAt < 1000 && eventType !== 'session_end') return;
      lastSig = sig;
      lastSigAt = now;

      var sessionInfo = getOrCreateSession();
      var searchParams = new URLSearchParams((d.location && d.location.search) || '');
      var payload = JSON.stringify({
        websiteId: siteId,
        eventType: eventType,
        eventName: eventName || eventType,
        path: pathname,
        referrer: d.referrer || '',
        utmSource: searchParams.get('utm_source') || '',
        deviceType: detectDeviceType(),
        browser: detectBrowserFamily(),
        sessionId: sessionInfo.sessionId,
        visitorHash: getOrCreateVisitorHash(),
        isNewSession: sessionInfo.isNewSession,
        isBounce: eventType === 'session_end' && pageViewsInSession <= 1,
        durationMs: durationMs || 0,
        properties: sanitizeProps(extraProps),
      });

      if ((forceKeepalive || w.navigator.sendBeacon) && w.navigator.sendBeacon) {
        var blob = new Blob([payload], { type: 'application/json' });
        if (w.navigator.sendBeacon(endpoint, blob)) return;
      }

      if (typeof w.fetch === 'function') {
        w.fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          keepalive: true,
          mode: 'cors',
        }).catch(function () {});
      }
    } catch {
      // Never block or throw inside host pages
    }
  }

  function trackPageview() {
    pageEnteredAt = Date.now();
    pageViewsInSession += 1;
    dispatch('pageview', 'pageview', {}, 0, false);
  }

  var lastTrackedUrl = d.location ? d.location.pathname : '/';
  function onRouteChange() {
    var current = d.location ? d.location.pathname : '/';
    if (current !== lastTrackedUrl) {
      lastTrackedUrl = current;
      trackPageview();
    }
  }

  if (w.history && typeof w.history.pushState === 'function') {
    var origPush = w.history.pushState;
    w.history.pushState = function () {
      var res = origPush.apply(this, arguments);
      setTimeout(onRouteChange, 0);
      return res;
    };
    var origReplace = w.history.replaceState;
    w.history.replaceState = function () {
      var res = origReplace.apply(this, arguments);
      setTimeout(onRouteChange, 0);
      return res;
    };
  }
  w.addEventListener('popstate', onRouteChange);

  var sentEnd = false;
  d.addEventListener('visibilitychange', function () {
    if (d.visibilityState === 'hidden' && !sentEnd) {
      sentEnd = true;
      dispatch('session_end', 'session_end', {}, Math.max(0, Date.now() - pageEnteredAt), true);
    }
  });

  w.craftlineAnalytics = {
    track: function (eventName, props) {
      dispatch('custom', String(eventName || 'custom_event'), props, 0, false);
    },
    conversion: function (goalName, value) {
      var meta = typeof value === 'number' ? { value: value } : {};
      dispatch('conversion', String(goalName || 'conversion'), meta, 0, true);
    },
    setConsent: function (granted) {
      hasConsent = Boolean(granted);
      try {
        w.localStorage.setItem(CONSENT_KEY, hasConsent ? 'granted' : 'denied');
      } catch {}
      if (hasConsent) trackPageview();
    },
    getState: function () {
      return {
        siteId: siteId,
        configured: Boolean(siteId && endpoint),
        consentGranted: hasConsent,
        dntBlocked: isDntBlocked(),
      };
    },
  };

  if (d.readyState === 'complete' || d.readyState === 'interactive') {
    trackPageview();
  } else {
    d.addEventListener('DOMContentLoaded', trackPageview);
  }
})(window, document);
