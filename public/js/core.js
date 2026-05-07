/* ── NX Core JS ── */
'use strict';

// ── Session ──────────────────────────────────────────────────────────────────
const Session = {
  _k: 'qzit_sess',
  get()  { try { return JSON.parse(localStorage.getItem(this._k)||'null'); } catch { return null; } },
  set(u) { localStorage.setItem(this._k, JSON.stringify(u)); },
  del()  { localStorage.removeItem(this._k); },
};

function getUser()    { return Session.get(); }
function isLoggedIn() { return !!Session.get(); }
function isAdmin()    { return !!Session.get()?.isAdmin; }

// ── Headers cho fetch ────────────────────────────────────────────────────────
function authHeaders() {
  const u = Session.get();
  if (!u) return {};
  return { 'x-nx-id': u.id, 'x-nx-pw': u.rawpw || '' };
}

// ── API fetch helper ─────────────────────────────────────────────────────────
async function api(method, path, body) {
  const hdrs = { 'Content-Type': 'application/json', ...authHeaders() };
  const res  = await fetch(path, {
    method,
    headers: hdrs,
    body: body ? JSON.stringify(body) : undefined,
  });
  return res.json();
}

// ── Toast ────────────────────────────────────────────────────────────────────
function toast(msg, type = 'ok') {
  const icons = { ok:'✓', err:'✗', inf:'◈', warn:'⚠' };
  let c = document.getElementById('nx-toasts');
  if (!c) { c = document.createElement('div'); c.id = 'nx-toasts'; c.className = 'nx-toasts'; document.body.appendChild(c); }
  const t = document.createElement('div');
  t.className = `nx-toast ${type}`;
  t.innerHTML = `<span>${icons[type]||'◈'}</span><span>${msg}</span>`;
  c.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}

// ── Alert helpers ─────────────────────────────────────────────────────────────
function showAlert(el, msg) { if (!el) return; el.textContent = msg; el.classList.add('show'); }
function hideAlert(el)       { if (!el) return; el.classList.remove('show'); }

// ── Format ────────────────────────────────────────────────────────────────────
function fmtDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('vi-VN');
}
function maskTok(t) {
  if (!t || t.length < 10) return '***';
  return t.slice(0, 8) + '•••' + t.slice(-6);
}
function isKeyValid(k) {
  if (!k?.expiresAt) return true;
  return new Date(k.expiresAt) > new Date();
}

// ── Copy ─────────────────────────────────────────────────────────────────────
function copyTxt(text) {
  navigator.clipboard.writeText(text).then(() => toast('Đã copy!', 'ok'));
}
function cpCode(btn) {
  const pre = btn.closest('.nx-code')?.querySelector('pre');
  if (!pre) return;
  navigator.clipboard.writeText(pre.textContent.trim()).then(() => {
    btn.textContent = '✓ Copied';
    setTimeout(() => btn.textContent = 'Copy', 1500);
  });
}

// ── Logout ───────────────────────────────────────────────────────────────────
function doLogout() {
  Session.del();
  toast('Đã đăng xuất', 'inf');
  setTimeout(() => window.location.href = '/', 600);
}

// ── Nav update ────────────────────────────────────────────────────────────────
function updateNav() {
  const u = Session.get();
  document.querySelectorAll('[data-loggedin]').forEach(el => el.style.display = u ? '' : 'none');
  document.querySelectorAll('[data-loggedout]').forEach(el => el.style.display = u ? 'none' : '');
  document.querySelectorAll('[data-admin]').forEach(el => el.style.display = (u && u.isAdmin) ? '' : 'none');
  const pill = document.getElementById('nx-user-pill');
  if (pill) pill.textContent = u ? `${u.name} #${u.id}` : '';
}

// ── localStorage helpers ──────────────────────────────────────────────────────
const LS = {
  get(k)    { try { return JSON.parse(localStorage.getItem(k)||'null'); } catch { return null; } },
  set(k, v) { localStorage.setItem(k, JSON.stringify(v)); },
};
