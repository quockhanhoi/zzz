'use strict';
const router = require('express').Router();
const axios  = require('axios');
const { requireApiKey } = require('./key');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

// GET /api/cap/uid?url=https://facebook.com/xxx  — lấy UID từ URL profile
router.get('/uid', requireApiKey, async (req, res) => {
  const ts = Date.now();
  const rid = Math.random().toString(16).slice(2,10);
  const url = (req.query.url || '').trim();
  if (!url) return res.status(400).json({
    status: false, message: "Thiếu 'url'.",
    example: "/api/cap/uid?url=https://facebook.com/zuck&key=YOUR_KEY",
    ts: new Date().toISOString(), ms: Date.now()-ts, requestId: rid,
    error: { message: "Thiếu 'url'.", status: 400 }
  });
  try {
    const r = await axios.get(url, {
      headers: { 'User-Agent': UA, 'accept-language': 'en-US,en;q=0.9' },
      timeout: 15000, validateStatus: () => true,
    });
    const html = r.data || '';
    // Tìm UID trong HTML
    let uid = null;
    const patterns = [
      /"userID":"(\d+)"/,
      /,"id":"(\d{5,20})"/,
      /content="fb:\/\/profile\/(\d+)"/,
      /entity_id=(\d{5,20})/,
      /"USER_ID":"(\d+)"/,
      /profile_id=(\d{5,20})/,
    ];
    for (const p of patterns) {
      const m = html.match(p);
      if (m) { uid = m[1]; break; }
    }
    if (!uid) return res.status(404).json({
      status: false, message: 'Không tìm thấy UID. Profile có thể riêng tư.',
      url, ts: new Date().toISOString(), ms: Date.now()-ts, requestId: rid,
    });
    res.json({ status: true, uid, url, ts: new Date().toISOString(), ms: Date.now()-ts, requestId: rid });
  } catch (e) {
    res.status(500).json({ status: false, message: e.message, ts: new Date().toISOString(), ms: Date.now()-ts, requestId: rid });
  }
});

// GET /api/cap/screenshot/:uid/:cookies  — trả HTML profile Facebook
router.get('/screenshot/:uid/:cookies', requireApiKey, async (req, res) => {
  const { uid, cookies } = req.params;
  try {
    const r = await axios.get(`https://www.facebook.com/${uid}/`, {
      headers: {
        'user-agent': UA,
        'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'accept-language': 'en-US,en;q=0.9',
        'Cookie': decodeURIComponent(cookies),
      },
      timeout: 20000, validateStatus: () => true,
    });
    res.set('content-type', 'text/html').send(r.data);
  } catch (e) {
    res.status(500).json({ status: false, message: e.message });
  }
});

module.exports = router;
