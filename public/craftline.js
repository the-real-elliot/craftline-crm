/**
 * Craftline Lightweight First-Party Analytics (< 8 KB, zero cookies, no fingerprinting, zero PII)
 */
(function (w, d) {
  if (!w || !d || w.__craftlineTrackerInitialized) return;
  w.__craftlineTrackerInitialized = true;

  var s =
    d.currentScript ||
    [].slice.call(d.getElementsByTagName('script')).reverse().find(function (el) {
      return el.getAttribute('data-website-id') || el.getAttribute('data-site-id');
    });
  if (!s) return;

  var websiteId = (s.getAttribute('data-website-id') || s.getAttribute('data-site-id') || '').trim();
  if (!websiteId) return;

  var requireConsent =
    s.getAttribute('data-require-consent') === 'true' ||
    s.getAttribute('data-consent-required') === 'true';
  var respectDnt = s.getAttribute('data-respect-dnt') !== 'false';

  var endpoint = (s.getAttribute('data-endpoint') || '').trim();
  if (!endpoint) {
    try {
      var src = s.getAttribute('src') || '';
      endpoint = (src.indexOf('http') === 0 ? new URL(src).origin : w.location.origin) + '/v1/analytics/collect';
    } catch {
      return;
    }
  }

  var BLOCKED = [
    '/dashboard', '/crm', '/modules', '/settings', '/hosting', '/analytics',
    '/backend', '/api-management', '/finance', '/portals', '/portal',
    '/notifications', '/onboarding', '/webstudio', '/login', '/register',
    '/forgot-password', '/verify-email',
  ];
  var BAD_KEY = /(password|passcode|token|secret|cvv|cvc|pan|card|ssn|otp|auth|email|phone|authorization|cookie|session)/i;
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var CARD_RE = /(?:\d[ -]*?){13,19}/;
  var OPT_OUT = 'craftline_analytics_opt_out';
  var CONSENT = 'craftline_analytics_consent';
  var SID_KEY = 'cl_sid_' + websiteId;
  var VID_KEY = 'cl_vid_' + websiteId;
  var DAY_KEY = 'cl_vday_' + websiteId;

  function normPath(p) {
    var b = String(p || '/').split('#')[0].split('?')[0].replace(/\/{2,}/g, '/').trim() || '/';
    if (b.charAt(0) !== '/') b = '/' + b;
    if (b.length > 1 && b.charAt(b.length - 1) === '/') b = b.slice(0, -1);
    return b.slice(0, 220) || '/';
  }

  function isInternal(p) {
    var l = normPath(p).toLowerCase();
    for (var i = 0; i < BLOCKED.length; i++) {
      if (l === BLOCKED[i] || l.indexOf(BLOCKED[i] + '/') === 0) return true;
    }
    return false;
  }

  function optedOut() {
    var dnt = w.navigator && (w.navigator.doNotTrack || w.doNotTrack || w.navigator.msDoNotTrack);
    if (respectDnt && (dnt === '1' || dnt === 'yes')) return true;
    try {
      if (w.localStorage.getItem(OPT_OUT) === '1') return true;
      if (requireConsent && w.localStorage.getItem(CONSENT) !== 'granted') return true;
    } catch {}
    return false;
  }

  function hex(n) {
    var a = new Uint8Array(n);
    if (w.crypto && w.crypto.getRandomValues) w.crypto.getRandomValues(a);
    else for (var i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 256);
    for (var o = '', j = 0; j < a.length; j++) o += (a[j] < 16 ? '0' : '') + a[j].toString(16);
    return o;
  }

  function getVisitor() {
    var today = new Date().toISOString().slice(0, 10);
    try {
      var id = w.localStorage.getItem(VID_KEY);
      if (id && w.localStorage.getItem(DAY_KEY) === today) return { visitorId: id, isNewVisitor: false };
      id = 'v_' + hex(12);
      w.localStorage.setItem(DAY_KEY, today);
      w.localStorage.setItem(VID_KEY, id);
      return { visitorId: id, isNewVisitor: true };
    } catch {
      return { visitorId: 'v_' + hex(12), isNewVisitor: true };
    }
  }

  var memSid = null;
  var claimed = false;
  function getSession() {
    var isNew = false;
    var sid = memSid;
    try {
      sid = w.sessionStorage.getItem(SID_KEY);
      if (!sid) {
        sid = 's_' + hex(12);
        w.sessionStorage.setItem(SID_KEY, sid);
        isNew = true;
      }
    } catch {
      if (!sid) {
        memSid = 's_' + hex(12);
        sid = memSid;
        isNew = true;
      }
    }
    if (claimed) isNew = false;
    else if (isNew) claimed = true;
    return { sessionId: sid, isNewSession: isNew };
  }

  function cleanProps(raw) {
    if (!raw || typeof raw !== 'object') return {};
    var out = {}, count = 0;
    for (var k in raw) {
      if (!Object.prototype.hasOwnProperty.call(raw, k) || count >= 8) continue;
      var key = String(k).trim().slice(0, 48);
      if (!key || BAD_KEY.test(key)) continue;
      var v = raw[k];
      if (typeof v === 'boolean' || (typeof v === 'number' && isFinite(v))) {
        out[key] = v; count++;
      } else if (typeof v === 'string') {
        var t = v.trim().slice(0, 120);
        if (t && !EMAIL_RE.test(t) && !CARD_RE.test(t)) { out[key] = t; count++; }
      }
    }
    return out;
  }

  var recent = {}, lastPath = '', sentRef = false, startedAt = Date.now(), ended = false;

  function send(type, name, props, dur, overridePath) {
    if (optedOut()) return;
    var path = normPath(overridePath || w.location.pathname || '/');
    if (isInternal(path)) return;
    var now = Date.now(), sig = type + ':' + (name || '') + ':' + path;
    if (type !== 'session_end' && recent[sig] && now - recent[sig] < 2000) return;
    recent[sig] = now;

    var sess = getSession(), vis = getVisitor();
    var ref = '';
    if (type === 'pageview' && !sentRef) { ref = d.referrer || ''; sentRef = true; }

    var body = JSON.stringify({
      websiteId: websiteId,
      eventType: type,
      eventName: String(name || type).slice(0, 64),
      clientEventId: 'ev_' + hex(10),
      path: path,
      referrer: ref,
      sessionId: sess.sessionId,
      visitorId: vis.visitorId,
      isNewSession: sess.isNewSession,
      isNewVisitor: vis.isNewVisitor,
      userAgent: (w.navigator && w.navigator.userAgent) || '',
      durationMs: typeof dur === 'number' && isFinite(dur) ? Math.max(0, Math.round(dur)) : 0,
      properties: cleanProps(props),
    });

    if (type === 'session_end' && w.navigator && w.navigator.sendBeacon) {
      try {
        if (w.navigator.sendBeacon(endpoint, new Blob([body], { type: 'application/json' }))) return;
      } catch {}
    }
    if (w.fetch) {
      w.fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body, keepalive: true, credentials: 'omit' }).catch(function () {});
    }
  }

  function trackPage(p) {
    var norm = normPath(p || w.location.pathname || '/');
    if (norm === lastPath || isInternal(norm)) return;
    lastPath = norm;
    send('pageview', 'page_view', null, 0, norm);
  }

  function finishSession() {
    if (ended || optedOut()) return;
    var path = normPath(w.location.pathname || '/');
    if (isInternal(path)) return;
    ended = true;
    send('session_end', 'session_end', null, Date.now() - startedAt, path);
  }

  trackPage(w.location.pathname);

  ['pushState', 'replaceState'].forEach(function (m) {
    if (w.history && typeof w.history[m] === 'function') {
      var orig = w.history[m];
      w.history[m] = function () {
        var r = orig.apply(this, arguments);
        trackPage(w.location.pathname);
        return r;
      };
    }
  });
  w.addEventListener('popstate', function () { trackPage(w.location.pathname); });

  d.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('[data-analytics-conversion], [data-craftline-conversion]') : null;
    if (!el) return;
    var n = el.getAttribute('data-analytics-conversion') || el.getAttribute('data-craftline-conversion') || '';
    if (n.trim()) send('conversion', n.trim(), { target: (el.getAttribute('href') || el.tagName || '').slice(0, 80) });
  }, true);

  w.addEventListener('pagehide', finishSession);
  d.addEventListener('visibilitychange', function () { if (d.visibilityState === 'hidden') finishSession(); });

  w.craftlineAnalytics = {
    track: function (n, p) { if (typeof n === 'string' && n.trim()) send('custom', n.trim(), p); },
    trackConversion: function (n, p) { send('conversion', n || 'conversion', p); },
    optOut: function () {
      try { w.localStorage.setItem(OPT_OUT, '1'); w.localStorage.removeItem(VID_KEY); w.localStorage.removeItem(DAY_KEY); } catch {}
    },
    grantConsent: function () {
      try { w.localStorage.removeItem(OPT_OUT); w.localStorage.setItem(CONSENT, 'granted'); } catch {}
    },
  };
})(window, document);
