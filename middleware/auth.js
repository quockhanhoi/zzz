'use strict';
const store = require('../store');

function isKeyValid(k) {
  if (!k) return false;
  if (!k.expiresAt) return true;
  return new Date(k.expiresAt) > new Date();
}

// Kiểm tra API key dạng qziyt-xx
function requireApiKey(req, res, next) {
  const key = req.query.key || req.query.api_key || req.body?.key || req.headers['x-api-key'];
  if (!key) return res.status(401).json({ status: false, message: 'Thiếu API key', hint: 'Truyền ?key=qziyt-xx' });
  const k = store.apikeys.get(key);
  if (!k)             return res.status(401).json({ status: false, message: 'API key không tồn tại' });
  if (!isKeyValid(k)) return res.status(401).json({ status: false, message: 'API key đã hết hạn' });
  req.apikey = k;
  next();
}

// Đăng nhập bằng header x-nx-auth = base64(id:password)
function requireLogin(req, res, next) {
  const auth = req.headers['x-nx-auth'];
  if (!auth) return res.status(401).json({ status: false, message: 'Cần đăng nhập' });
  try {
    const decoded = Buffer.from(auth, 'base64').toString();
    const sep = decoded.indexOf(':');
    const id  = decoded.slice(0, sep);
    const pw  = decoded.slice(sep + 1);
    const user = store.users.get(id);
    if (!user || user.password !== Buffer.from(pw).toString('base64'))
      return res.status(401).json({ status: false, message: 'Sai thông tin đăng nhập' });
    req.user = user;
    next();
  } catch { return res.status(401).json({ status: false, message: 'Auth không hợp lệ' }); }
}

function requireAdmin(req, res, next) {
  requireLogin(req, res, () => {
    if (!store.admins.has(req.user.id))
      return res.status(403).json({ status: false, message: 'Không có quyền admin' });
    next();
  });
}

module.exports = { requireApiKey, requireLogin, requireAdmin, isKeyValid };
