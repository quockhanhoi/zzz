'use strict';
const router = require('express').Router();
const axios  = require('axios');
const { requireApiKey } = require('./key');

// Danh sách ngôn ngữ hỗ trợ
const LANGS = {
  vi:'vi', en:'en', ja:'ja', ko:'ko', zh:'zh-CN', fr:'fr', de:'de',
  es:'es', it:'it', pt:'pt', ru:'ru', th:'th', id:'id', ar:'ar', hi:'hi',
};

function splitText(text, max=180) {
  const words = text.replace(/\s+/g,' ').trim().split(' ');
  const chunks=[]; let cur='';
  for (const w of words) {
    const t = cur ? cur+' '+w : w;
    if (Buffer.byteLength(t,'utf8')>max) { if(cur) chunks.push(cur); cur=w; }
    else cur=t;
  }
  if (cur) chunks.push(cur);
  return chunks;
}

async function tts(text, lang='vi') {
  const tl = LANGS[lang] || lang;
  const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(text)}&tl=${tl}&client=tw-ob`;
  for (let i=0;i<2;i++) {
    try {
      const r = await axios.get(url, {
        responseType:'arraybuffer', timeout:15000,
        headers:{ 'User-Agent':'Mozilla/5.0', Referer:'https://translate.google.com/' },
      });
      if (r.data?.byteLength>500) return r.data;
    } catch {}
  }
  return null;
}

// POST /api/voice/tts   body: { text, lang }  hoặc key trong query
// GET  /api/voice/tts?text=xxx&lang=vi&key=xxx  (format cũ tương thích)
router.get('/tts', requireApiKey, async (req, res) => {
  const text = req.query.text;
  const lang = req.query.lang || 'vi';
  if (!text) return res.status(400).json({ status:false, message:'Thiếu text' });
  res.setHeader('Content-Type','audio/mpeg');
  for (const chunk of splitText(text)) {
    const buf = await tts(chunk, lang);
    if (buf) res.write(Buffer.from(buf));
  }
  res.end();
});

router.post('/tts', requireApiKey, async (req, res) => {
  const { text, lang='vi' } = req.body;
  if (!text) return res.status(400).json({ status:false, message:'Thiếu text' });
  res.setHeader('Content-Type','audio/mpeg');
  for (const chunk of splitText(text)) {
    const buf = await tts(chunk, lang);
    if (buf) res.write(Buffer.from(buf));
  }
  res.end();
});

// GET /api/voice/langs — danh sách ngôn ngữ
router.get('/langs', (req, res) => {
  res.json({ status:true, langs: Object.keys(LANGS) });
});

module.exports = router;
