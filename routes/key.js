'use strict';
const router = require('express').Router();
const store  = require('../store');
const { requireAdmin, requireLogin, isKeyValid } = require('../middleware/auth');

const PREFIXES = ['qziyt','qzit','kqit','kzi','qint','zcte'];

function genActivationKey() {
  const s = () => Math.random().toString(36).slice(2,7).toUpperCase();
  return `API_KEY-Qziyt-${s()}-${s()}-${s()}`;
}
function genApiKey() {
  const prefix = PREFIXES[Math.floor(Math.random() * PREFIXES.length)];
  const suffix = Math.random().toString(36).slice(2,6) + Math.random().toString(36).slice(2,6);
  return `${prefix}-${suffix.toUpperCase()}`;
}

// GET /api/key/check?key=xxx  — kiểm tra api key còn hạn không
router.get('/check', (req, res) => {
  const key = (req.query.key || '').trim();
  if (!key) return res.status(400).json({ status: false, message: 'Thiếu key' });
  const k = store.apikeys.get(key);
  if (!k) return res.json({ status: false, message: 'Key không tồn tại' });
  const valid = isKeyValid(k);
  res.json({
    status: valid,
    key: k.value,
    expires: k.expiresAt ? new Date(k.expiresAt).getTime() / 1000 : null,
    prefix: k.value.split('-')[0],
    owner: k.owner || null,
    valid,
  });
});

// POST /api/key/generate [admin] — tạo activation key
router.post('/generate', requireAdmin, (req, res) => {
  const { days=0, hours=24, mins=0, secs=0, count=1, note='' } = req.body;
  const ms = (days*86400 + hours*3600 + mins*60 + secs)*1000;
  const expiresAt = ms > 0 ? new Date(Date.now()+ms).toISOString() : null;
  const n = Math.min(Math.max(1,Number(count)),200);
  const created = [];
  for (let i=0; i<n; i++) {
    const k = {
      value: genActivationKey(),
      createdAt: new Date().toISOString(),
      expiresAt, note,
      usedBy: null, usedAt: null,
      createdBy: req.user.id,
      apiKeyGenerated: null,
    };
    store.keys.set(k.value, k);
    created.push(k);
  }
  res.json({ status: true, keys: created });
});

// GET /api/key/all [admin]
router.get('/all', requireAdmin, (_req, res) => {
  res.json({ status: true, keys: [...store.keys.values()].reverse() });
});

// DELETE /api/key/:v [admin]
router.delete('/:v', requireAdmin, (req, res) => {
  const k = store.keys.get(req.params.v);
  if (k?.apiKeyGenerated) store.apikeys.delete(k.apiKeyGenerated);
  store.keys.delete(req.params.v);
  res.json({ status: true });
});

// POST /api/key/activate — user nhập activation key → tạo api key
router.post('/activate', requireLogin, (req, res) => {
  const { keyValue } = req.body;
  if (!keyValue) return res.status(400).json({ status: false, message: 'Thiếu keyValue' });

  const k = store.keys.get(keyValue);
  if (!k)          return res.status(400).json({ status: false, message: 'Key không tồn tại' });
  if (k.usedBy)    return res.status(400).json({ status: false, message: 'Key đã được sử dụng' });
  if (!isKeyValid(k)) return res.status(400).json({ status: false, message: 'Key đã hết hạn' });

  // Tạo api key mới
  const apiKeyVal = genApiKey();
  const apiKey = {
    value:     apiKeyVal,
    owner:     req.user.id,
    expiresAt: k.expiresAt,
    createdAt: new Date().toISOString(),
    fromKey:   keyValue,
  };
  store.apikeys.set(apiKeyVal, apiKey);

  // Đánh dấu activation key đã dùng
  k.usedBy = req.user.id;
  k.usedAt = new Date().toISOString();
  k.apiKeyGenerated = apiKeyVal;

  // Gắn vào user
  const user = store.users.get(req.user.id);
  user.apiKeys.push(apiKeyVal);
  user.activationKeys.push(keyValue);

  res.json({
    status: true,
    message: 'Kích hoạt thành công!',
    apiKey: apiKeyVal,
    expiresAt: k.expiresAt,
  });
});

// GET /api/key/apikeys/all [admin]
router.get('/apikeys/all', requireAdmin, (_req, res) => {
  res.json({ status: true, apikeys: [...store.apikeys.values()].reverse() });
});

module.exports = router;
