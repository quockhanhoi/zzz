'use strict';
const router = require('express').Router();
const fs     = require('fs');
const path   = require('path');
const { v4: uuidv4 } = require('uuid');
const { requireApiKey } = require('./key');

const DIR = path.join(__dirname, '..', 'data', 'notes');
if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true });

// GET /api/note/:uuid  — đọc note
router.get('/:uuid', requireApiKey, (req, res) => {
  let { uuid } = req.params;
  if (!uuid || uuid.length > 36) {
    return res.redirect(`/api/note/${uuidv4()}`);
  }
  const file = path.join(DIR, `${uuid}.txt`);
  const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  // raw=true hoặc non-browser → plain text
  if (req.query.raw === 'true' || !/^Mozilla/i.test(req.headers['user-agent'] || '')) {
    return res.set('content-type', 'text/plain; charset=utf-8').end(text);
  }
  res.json({ status: true, uuid, content: text });
});

// POST /api/note  — tạo note mới → redirect
router.post('/', requireApiKey, (req, res) => {
  const uuid = uuidv4();
  const content = req.body?.content || '';
  fs.writeFileSync(path.join(DIR, `${uuid}.txt`), content, 'utf8');
  res.json({ status: true, uuid, url: `/api/note/${uuid}?key=${req.query.key || req.query.api_key || ''}` });
});

// PUT /api/note/:uuid  — lưu nội dung (raw body plain text)
router.put('/:uuid', requireApiKey, (req, res) => {
  const chunks = [];
  req.on('data', c => chunks.push(c));
  req.on('end', () => {
    fs.writeFileSync(path.join(DIR, `${req.params.uuid}.txt`), Buffer.concat(chunks));
    res.json({ status: true, uuid: req.params.uuid });
  });
});

// DELETE /api/note/:uuid
router.delete('/:uuid', requireApiKey, (req, res) => {
  const file = path.join(DIR, `${req.params.uuid}.txt`);
  if (fs.existsSync(file)) fs.unlinkSync(file);
  res.json({ status: true });
});

module.exports = router;
