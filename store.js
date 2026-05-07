'use strict';

// ── In-memory store ──────────────────────────────────────────────────────────
const store = {
  users:  new Map(),
  keys:   new Map(),   // API_KEY-Qziyt-XXX → key object
  apikeys: new Map(),  // qziyt-xx → apikey object (từ key đã nhập)
  admins: new Set(['admin', '260729']),
};

// ── Seed accounts ────────────────────────────────────────────────────────────
// Admin gốc
store.users.set('admin', {
  id: 'admin', name: 'Admin',
  password: Buffer.from('admin123').toString('base64'),
  createdAt: new Date().toISOString(), apiKeys: [], activationKeys: [],
});
// Tài khoản qzit theo yc
store.users.set('260729', {
  id: '260729', name: 'qzit',
  password: Buffer.from('zitoi').toString('base64'),
  createdAt: new Date().toISOString(), apiKeys: [], activationKeys: [],
});

module.exports = store;
