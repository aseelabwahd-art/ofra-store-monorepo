/* OFRA admin auth (optional, non-blocking).
 *
 * Why: the admin panel talks to Supabase with the public (publishable) key only.
 * After supabase/02_rls_admin_hardening.sql is applied, writes are allowed only for an
 * authenticated admin user, so the panel must send that user's access token instead.
 *
 * How: it wraps window.fetch. Requests to SB_URL that carry the default
 * "Authorization: Bearer <SB_KEY>" get the admin access token instead. Everything else is untouched.
 * It never blocks the page: if nobody is logged in the panel behaves exactly as before.
 *
 * Load order: after js/config.js (needs SB_URL / SB_KEY) and before the other admin scripts.
 */
(function () {
  'use strict';
  if (typeof window === 'undefined' || window.__OFRA_ADMIN_AUTH__) return;
  window.__OFRA_ADMIN_AUTH__ = true;

  var STORE_KEY = 'ofra_admin_session_v1';
  var nativeFetch = window.fetch.bind(window);
  var session = readSession();
  if (session && session.project && session.project !== base()) session = null;
  if (session && !session.project) writeSession(Object.assign({}, session, {project: base()}));
  var refreshing = null;
  var lastWarnAt = 0;

  function base() {
    try { return typeof SB_URL !== 'undefined' && SB_URL ? String(SB_URL).replace(/\/+$/, '') : ''; } catch (_) { return ''; }
  }
  function anon() {
    try { return typeof SB_KEY !== 'undefined' && SB_KEY ? String(SB_KEY) : ''; } catch (_) { return ''; }
  }
  function readSession() {
    try { return JSON.parse(sessionStorage.getItem(STORE_KEY) || 'null'); } catch (_) { return null; }
  }
  function writeSession(s) {
    session = s || null;
    try {
      if (session) sessionStorage.setItem(STORE_KEY, JSON.stringify(session));
      else sessionStorage.removeItem(STORE_KEY);
    } catch (_) { }
  }
  function toSession(data, fallbackEmail) {
    var exp = data.expires_at || Math.floor(Date.now() / 1000) + Number(data.expires_in || 3600);
    return {
      project: base(),
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: exp,
      email: (data.user && data.user.email) || fallbackEmail || '',
    };
  }
  function expiresSoon(s) {
    return !s || !s.expires_at || s.expires_at * 1000 - Date.now() < 60000;
  }

  async function authCall(grant, payload) {
    var res = await nativeFetch(base() + '/auth/v1/token?grant_type=' + grant, {
      method: 'POST',
      headers: { apikey: anon(), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    var data = await res.json().catch(function () { return {}; });
    if (!res.ok || !data.access_token) {
      throw new Error(data.error_description || data.msg || data.message || 'login failed (' + res.status + ')');
    }
    return data;
  }

  async function refresh() {
    if (!session || !session.refresh_token) { writeSession(null); paint(); return null; }
    if (!refreshing) {
      var original = session;
      refreshing = authCall('refresh_token', { refresh_token: session.refresh_token })
        .then(function (data) { if (session === original) writeSession(toSession(data, original.email)); return session; })
        .catch(function () { if (session === original) writeSession(null); return null; })
        .then(function (s) { refreshing = null; paint(); return s; });
    }
    return refreshing;
  }

  async function currentToken() {
    if (!session) return null;
    if (expiresSoon(session)) await refresh();
    return session ? session.access_token : null;
  }

  async function login(email, password) {
    var project = base();
    var data = await authCall('password', { email: String(email || '').trim(), password: String(password || '') });
    if (project !== base()) throw new Error('تغيّر اتصال المتجر، أعد تسجيل الدخول');
    writeSession(toSession(data, email));
    paint();
    return session;
  }

  async function logout() {
    var token = session && session.access_token;
    writeSession(null);
    paint();
    if (token) {
      try {
        await nativeFetch(base() + '/auth/v1/logout', {
          method: 'POST',
          headers: { apikey: anon(), Authorization: 'Bearer ' + token },
        });
      } catch (_) { }
    }
  }

  function warnOnce() {
    var now = Date.now();
    if (now - lastWarnAt < 15000) return;
    lastWarnAt = now;
    if (typeof showToast === 'function') showToast('الصلاحية مرفوضة: سجّل دخول المدير من الزر أعلى الصفحة');
  }

  window.fetch = async function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    var b = base(), k = anon();
    var ours = !!(b && k && url.indexOf(b + '/') === 0 && url.indexOf(b + '/auth/v1/') !== 0);
    if (ours && session) {
      var token = await currentToken();
      if (token && b === base() && session?.project === b) {
        var src = (init && init.headers) || (typeof input !== 'string' && input && input.headers) || undefined;
        var h = new Headers(src);
        var cur = h.get('Authorization');
        if (!cur || cur === 'Bearer ' + k) {
          h.set('Authorization', 'Bearer ' + token);
          if (!h.get('apikey')) h.set('apikey', k);
        }
        init = Object.assign({}, init, { headers: h });
      }
    }
    var res = await nativeFetch(input, init);
    if (ours && !session && res && (res.status === 401 || res.status === 403)) warnOnce();
    return res;
  };

  // store-network.js already calls the authenticated fetch wrapper above.
  if (!window.ofraRequest) window.ofraRequest = (input, init) => window.fetch(input, init);

  function paint() {
    if (typeof document === 'undefined') return;
    var btn = document.getElementById('ofraAuthBadge');
    if (!btn) return;
    btn.textContent = session ? '👤 ' + (session.email || 'مدير') + ' — خروج' : '🔒 دخول المدير';
    btn.title = session ? 'تسجيل الخروج' : 'سجّل الدخول ليُسمح بالتعديل بعد تفعيل سياسات RLS';
  }

  function openDialog() {
    if (document.getElementById('ofraAuthDialog')) return;
    var wrap = document.createElement('div');
    wrap.id = 'ofraAuthDialog';
    wrap.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:99999;display:flex;align-items:center;justify-content:center;direction:rtl';
    var box = document.createElement('div');
    box.style.cssText = 'background:#fff;color:#111;border-radius:12px;padding:18px;width:min(92vw,360px);font-family:inherit';
    var title = document.createElement('div');
    title.textContent = 'دخول مدير المتجر';
    title.style.cssText = 'font-weight:800;margin-bottom:10px';
    var email = document.createElement('input');
    email.type = 'email'; email.placeholder = 'البريد الإلكتروني'; email.autocomplete = 'username';
    var pass = document.createElement('input');
    pass.type = 'password'; pass.placeholder = 'كلمة المرور'; pass.autocomplete = 'current-password';
    [email, pass].forEach(function (i) { i.style.cssText = 'width:100%;margin-bottom:8px;padding:8px;border:1px solid #ccc;border-radius:8px;box-sizing:border-box'; });
    var err = document.createElement('div');
    err.style.cssText = 'color:#b83232;font-size:12px;min-height:16px;margin-bottom:6px';
    var ok = document.createElement('button');
    ok.type = 'button'; ok.className = 'btn'; ok.textContent = 'دخول';
    var cancel = document.createElement('button');
    cancel.type = 'button'; cancel.className = 'btn btn-outline'; cancel.textContent = 'إلغاء';
    cancel.style.marginInlineStart = '8px';
    function close() { wrap.remove(); }
    async function submit() {
      err.textContent = ''; ok.disabled = true;
      try {
        await login(email.value, pass.value);
        close();
        if (typeof showToast === 'function') showToast('تم تسجيل الدخول');
        if (typeof loadAllData === 'function') loadAllData();
      } catch (e) {
        err.textContent = e.message || 'فشل تسجيل الدخول';
        ok.disabled = false;
      }
    }
    ok.addEventListener('click', submit);
    pass.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
    cancel.addEventListener('click', close);
    wrap.addEventListener('click', function (e) { if (e.target === wrap) close(); });
    [title, email, pass, err, ok, cancel].forEach(function (n) { box.appendChild(n); });
    wrap.appendChild(box);
    document.body.appendChild(wrap);
    email.focus();
  }

  function initUi() {
    if (typeof document === 'undefined' || document.getElementById('ofraAuthBadge')) return;
    var bar = document.querySelector('.topbar') || document.body;
    if (!bar) return;
    var btn = document.createElement('button');
    btn.id = 'ofraAuthBadge';
    btn.type = 'button';
    btn.className = 'btn btn-outline';
    btn.style.cssText = 'margin-inline-start:auto;font-size:12px';
    btn.addEventListener('click', function () { if (session) logout(); else openDialog(); });
    bar.appendChild(btn);
    paint();
  }

  window.OfraAdminAuth = {
    resetProject: function () { writeSession(null); paint(); },
    login: login,
    logout: logout,
    isLoggedIn: function () { return !!session; },
    session: function () { return session ? { email: session.email, expires_at: session.expires_at } : null; },
  };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initUi);
    else initUi();
  }
})();
