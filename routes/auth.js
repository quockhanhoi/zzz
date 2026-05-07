'use strict';
const router = require('express').Router();
const store  = require('../store');
const { requireAdmin, requireLogin } = require('../middleware/auth');

function genID() { return Math.random().toString(36).slice(2,8).toUpperCase() + Date.now().toString(36).slice(-4); }
function safe(u) { const { password, ...r } = u; return r; }

// POST /api/auth/register
router.post('/register', (req, res) => {
  const { name, password } = req.body;
  if (!name || !password) return res.status(400).json({ status: false, message: 'Thiếu name hoặc password' });
  if (password.length < 4) return res.status(400).json({ status: false, message: 'Mật khẩu phải ≥ 4 ký tự' });
  const id = 'nx' + genID();
  const user = { id, name, password: Buffer.from(password).toString('base64'), createdAt: new Date().toISOString(), apiKeys: [], activationKeys: [] };
  store.users.set(id, user);
  res.json({ status: true, id, user: safe(user) });
});

// POST /api/auth/login
router.post('/login', (req, res) => {
  const { id, password } = req.body;
  if (!id || !password) return res.status(400).json({ status: false, message: 'Thiếu id hoặc password' });
  const user = store.users.get(id);
  if (!user || user.password !== Buffer.from(password).toString('base64'))
    return res.status(401).json({ status: false, message: 'Sai thông tin đăng nhập' });
  res.json({ status: true, user: safe(user), isAdmin: store.admins.has(id) });
});

// GET /api/auth/me
router.get('/me', requireLogin, (req, res) => {
  const user = store.users.get(req.user.id);
  res.json({ status: true, user: safe(user), isAdmin: store.admins.has(req.user.id) });
});

// POST /api/auth/admins/add [admin]
router.post('/admins/add', requireAdmin, (req, res) => {
  const { id } = req.body;
  if (!id) return res.status(400).json({ status: false, message: 'Thiếu id' });
  if (!store.users.has(id)) return res.status(404).json({ status: false, message: 'User không tồn tại' });
  store.admins.add(id);
  res.json({ status: true, admins: [...store.admins] });
});

// DELETE /api/auth/admins/:id [admin]
router.delete('/admins/:id', requireAdmin, (req, res) => {
  if (['admin','260729'].includes(req.params.id))
    return res.status(400).json({ status: false, message: 'Không thể xoá admin gốc' });
  store.admins.delete(req.params.id);
  res.json({ status: true });
});

// GET /api/auth/users/all [admin]
router.get('/users/all', requireAdmin, (_req, res) => {
  res.json({ status: true, users: [...store.users.values()].map(safe), admins: [...store.admins] });
});

// DELETE /api/auth/users/:id [admin]
router.delete('/users/:id', requireAdmin, (req, res) => {
  if (['admin','260729'].includes(req.params.id))
    return res.status(400).json({ status: false, message: 'Không thể xoá tài khoản gốc' });
  store.users.delete(req.params.id);
  store.admins.delete(req.params.id);
  res.json({ status: true });
});

module.exports = router;
