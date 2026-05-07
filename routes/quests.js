'use strict';
const router = require('express').Router();
const axios  = require('axios');
const { requireApiKey } = require('./key');

const API   = 'https://discord.com/api/v9';
const TASKS = ['WATCH_VIDEO','PLAY_ON_DESKTOP','STREAM_ON_DESKTOP','PLAY_ACTIVITY','WATCH_VIDEO_ON_MOBILE'];
const sleep = ms => new Promise(r => setTimeout(r, ms));

let _build = null;
async function getBuild() {
  if (_build) return _build;
  try {
    const r = await axios.get('https://discord.com/app',{headers:{'User-Agent':'Mozilla/5.0'},timeout:10000});
    const m = r.data.match(/buildNumber[":\s]+"?(\d{5,7})/);
    _build = m ? parseInt(m[1]) : 504649;
  } catch { _build = 504649; }
  return _build;
}
function makeHeaders(token, bn) {
  return {
    Authorization: token,
    'Content-Type': 'application/json',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) discord/1.0.9175 Chrome/128.0.6613.186 Electron/32.2.7 Safari/537.36',
    'X-Super-Properties': Buffer.from(JSON.stringify({
      os:'Windows',browser:'Discord Client',release_channel:'stable',
      client_version:'1.0.9175',os_version:'10.0.26100',os_arch:'x64',app_arch:'x64',
      system_locale:'en-US',browser_version:'32.2.7',client_build_number:bn,
      native_build_number:59498,client_event_source:null,
    })).toString('base64'),
    'X-Discord-Locale':'en-US',
    Origin:'https://discord.com',Referer:'https://discord.com/channels/@me',
  };
}
const dGet  = (p,h)   => axios.get (`${API}${p}`,   {headers:h,timeout:20000,validateStatus:()=>true});
const dPost = (p,h,b) => axios.post(`${API}${p}`,b, {headers:h,timeout:20000,validateStatus:()=>true});

function taskType(q)  { const tc=q?.config?.config?.taskConfig||q?.config?.taskConfig; return tc?.tasks ? (TASKS.find(t=>t in tc.tasks)||null) : null; }
function secNeeded(q) { const tc=q?.config?.config?.taskConfig||q?.config?.taskConfig; const tt=taskType(q); return tc?.tasks?.[tt]?.target||0; }
function qName(q)     { const c=q?.config||{}; return c?.config?.messages?.questName||c?.messages?.questName||`Quest#${q.id}`; }
function isDone(q)    { return !!(q?.userStatus?.completedAt||q?.user_status?.completed_at); }
function isEnrolled(q){ return !!(q?.userStatus?.enrolledAt||q?.user_status?.enrolled_at); }
function isExpired(q) { const e=q?.config?.config?.expiresAt||q?.config?.expiresAt; return e?new Date(e)<=new Date():false; }

async function runOne(token, bn) {
  const h = makeHeaders(token, bn);
  const out = { token:token.slice(0,12)+'…', username:null, completed:0, quests:[], error:null };
  const me = await dGet('/users/@me', h);
  if (me.status!==200) { out.error='Token không hợp lệ ('+me.status+')'; return out; }
  out.username = me.data.username;
  const qr = await dGet('/quests/@me', h);
  const all = qr.data?.quests||(Array.isArray(qr.data)?qr.data:[]);
  const todo = all.filter(q=>!isExpired(q)&&!isDone(q)&&taskType(q));
  if (!todo.length) { out.quests=['Không có quest khả dụng']; return out; }
  for (const q of todo) {
    const id=q.id, name=qName(q), tt=taskType(q), sec=secNeeded(q);
    if (!isEnrolled(q)) {
      await dPost(`/quests/${id}/enroll`,h,{location:11,is_targeted:false,
        traffic_metadata_raw:q.traffic_metadata_raw,traffic_metadata_sealed:q.traffic_metadata_sealed});
      await sleep(600);
    }
    try {
      if (tt==='WATCH_VIDEO'||tt==='WATCH_VIDEO_ON_MOBILE') {
        let done=0;
        while(done<sec){ const ts=Math.min(sec,done+7+Math.random()); const r=await dPost(`/quests/${id}/video-progress`,h,{timestamp:ts}); if(r.status===429){await sleep((r.data?.retry_after||5)*1000+1000);continue;} if(r.data?.completed_at)break; done=ts; await sleep(350); }
        await dPost(`/quests/${id}/video-progress`,h,{timestamp:sec});
      } else {
        const sk=tt==='PLAY_ACTIVITY'?'call:0:1':`call:0:${Math.floor(Math.random()*30000)+1000}`;
        let done=0;
        while(done<sec){ const r=await dPost(`/quests/${id}/heartbeat`,h,{stream_key:sk,terminal:false}); if(r.status===429){await sleep((r.data?.retry_after||10)*1000+1000);continue;} if(r.data?.completed_at)break; done=r.data?.progress?.[tt]?.value||done+20; await sleep(20000); }
        await dPost(`/quests/${id}/heartbeat`,h,{stream_key:sk,terminal:true});
      }
      out.completed++; out.quests.push(name);
    } catch(e) { out.quests.push(`${name} [ERR: ${e.message}]`); }
  }
  return out;
}

// GET /api/quests?token=xxx  — danh sách quests
router.get('/', requireApiKey, async (req, res) => {
  const token = req.query.token;
  if (!token) return res.status(400).json({status:false,message:'Thiếu token'});
  const bn = await getBuild();
  const h  = makeHeaders(token, bn);
  const qr = await dGet('/quests/@me', h);
  const all = qr.data?.quests||(Array.isArray(qr.data)?qr.data:[]);
  const quests = all.filter(q=>!isExpired(q)).map(q=>({
    id:q.id, name:qName(q), enrolled:isEnrolled(q), completed:isDone(q),
    taskType:taskType(q), progress:'—',
  }));
  res.json({status:true, count:quests.length, quests});
});

// GET /api/quests/me?token=xxx  — thông tin user Discord
router.get('/me', requireApiKey, async (req, res) => {
  const token = req.query.token;
  if (!token) return res.status(400).json({status:false,message:'Thiếu token'});
  const bn = await getBuild();
  const me = await dGet('/users/@me', makeHeaders(token,bn));
  if (me.status!==200) return res.status(401).json({status:false,message:'Token không hợp lệ'});
  res.json({status:true, user:{id:me.data.id,username:me.data.username,discriminator:me.data.discriminator}});
});

// POST /api/quests/run  — chạy 1 token
router.post('/run', requireApiKey, async (req, res) => {
  const { discord_token } = req.body;
  if (!discord_token) return res.status(400).json({status:false,message:'Thiếu discord_token'});
  const r = await runOne(discord_token, await getBuild());
  res.json({status:!r.error,...r});
});

// POST /api/quests/run-multi  — chạy nhiều token
router.post('/run-multi', requireApiKey, async (req, res) => {
  const { tokens=[], concurrent=5, delay=500 } = req.body;
  if (!tokens.length) return res.status(400).json({status:false,message:'Thiếu tokens'});
  const bn   = await getBuild();
  const conc = concurrent===0?tokens.length:Math.max(1,Math.min(concurrent,20));
  const results=[];
  for (let i=0;i<tokens.length;i+=conc) {
    const chunk=tokens.slice(i,i+conc);
    const rows=await Promise.all(chunk.map((t,ci)=>sleep(ci*delay).then(()=>runOne(t,bn))));
    results.push(...rows);
  }
  res.json({status:true,total:tokens.length,success:results.filter(r=>!r.error).length,
    failed:results.filter(r=>r.error).length,totalCompleted:results.reduce((s,r)=>s+(r.completed||0),0),results});
});

module.exports = router;
