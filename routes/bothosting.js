'use strict';
const router = require('express').Router();
const axios  = require('axios');

const BASE    = 'https://bot-hosting.net';
const UA      = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const SITEKEY = '21335a07-5b97-4a79-b1e9-b197dc35017a';
const PAGEURL = 'https://bot-hosting.net/panel/earn';
const REWARDS = [4, 5, 1];
const CAPTCHA_TIMEOUT  = 120_000;
const CAPTCHA_INTERVAL = 4_000;
const PROVIDERS = {
  yescaptcha: { create:'https://api.yescaptcha.com/createTask', result:'https://api.yescaptcha.com/getTaskResult', type:'HCaptchaTaskProxyless' },
  '2captcha': { create:'https://api.2captcha.com/createTask',  result:'https://api.2captcha.com/getTaskResult',  type:'HCaptchaTaskProxyless' },
};

const sleep     = ms => new Promise(r => setTimeout(r, ms));
const bhGet     = (p,tok)   => axios.get (`${BASE}${p}`,   {headers:{authorization:tok,'user-agent':UA,accept:'application/json'},timeout:15000,validateStatus:()=>true});
const bhPost    = (p,tok,b) => axios.post(`${BASE}${p}`,b, {headers:{authorization:tok,'content-type':'application/json','user-agent':UA},timeout:20000,validateStatus:()=>true});
const isAuthErr = d => d?.error===true && /authoriz|invalid|expired/i.test(d?.message||'');

function parseCooldown(d) {
  if (typeof d.cooldownMs==='number') return d.cooldownMs;
  if (typeof d.cooldown==='number')   return d.cooldown*1000;
  if (typeof d.timeLeft==='number')   return d.timeLeft*1000;
  if (d.nextClaim) { const t=new Date(d.nextClaim).getTime(); if(!isNaN(t)) return Math.max(0,t-Date.now()); }
  return null;
}

async function solveCaptcha(provider, apiKey) {
  const cfg = PROVIDERS[provider] || PROVIDERS.yescaptcha;
  const cr  = await axios.post(cfg.create,{clientKey:apiKey,task:{type:cfg.type,websiteURL:PAGEURL,websiteKey:SITEKEY}},{timeout:20000,validateStatus:()=>true});
  const cd  = cr.data||{};
  if (cd.errorId!==0||!cd.taskId) throw new Error(`Captcha lỗi: ${cd.errorCode||JSON.stringify(cd).slice(0,80)}`);
  const t0=Date.now();
  while (Date.now()-t0<CAPTCHA_TIMEOUT) {
    await sleep(CAPTCHA_INTERVAL);
    const rr=await axios.post(cfg.result,{clientKey:apiKey,taskId:cd.taskId},{timeout:20000,validateStatus:()=>true});
    const rd=rr.data||{};
    if (rd.errorId&&rd.errorId!==0) throw new Error(`Captcha result lỗi: ${rd.errorCode}`);
    if (rd.status==='ready') {
      const tok=rd.solution?.gRecaptchaResponse;
      if (!tok) throw new Error('Không có gRecaptchaResponse');
      return { token:tok, tookMs:Date.now()-t0 };
    }
  }
  throw new Error('Captcha timeout (2 phút)');
}

// GET /api/bh/info?token=xxx
router.get('/info', async (req, res) => {
  const token = (req.query.token||'').trim();
  if (!token) return res.status(400).json({status:false,message:'Thiếu token'});
  const [user,servers,txs,aff,freeSt] = await Promise.all([
    bhGet('/api/me',token), bhGet('/api/servers',token),
    bhGet('/api/transactions',token), bhGet('/api/affiliate',token),
    bhGet('/api/freeCoinsStatus',token),
  ]);
  if (!user.data||user.status===401||isAuthErr(user.data))
    return res.status(401).json({status:false,message:'Token sai hoặc hết hạn'});
  const u=user.data||{}, fd=freeSt.data||{};
  const cdMs=parseCooldown(fd);
  res.json({
    status:true,
    account:{id:u.id,username:u.username,coins:u.coins,plan:u.plan},
    servers:{count:Array.isArray(servers.data)?servers.data.length:0,
      list:Array.isArray(servers.data)?servers.data.map(s=>({id:s.id,name:s.name,status:s.status,plan:s.plan})):[]},
    transactions:Array.isArray(txs.data)?txs.data.slice(0,10).map(t=>({text:t.text||t.type||'tx',amount:Number(t.amount||0),date:t.date||t.createdAt})):[],
    affiliate:aff.status===200?{link:aff.data?.link,referrals:aff.data?.referrals}:null,
    freeCoins:{claimable:!!fd.claimable,captchaNeeded:fd.captcha!==false,cooldownMs:cdMs,
      cooldownSec:cdMs!=null?Math.round(cdMs/1000):null,nextClaimAt:fd.nextClaim||null},
  });
});

// POST /api/bh/claim
router.post('/claim', async (req, res) => {
  const {token='',round=1,hcaptchaToken='',captchaKey='',provider='yescaptcha'}=req.body;
  const t0=Date.now(); const tk=token.trim();
  if (!tk) return res.status(400).json({status:false,message:'Thiếu token'});
  const roundIdx=Math.max(0,Math.min(2,Number(round)-1));
  const targetReward=REWARDS[roundIdx];
  const logs=[];
  try {
    const st=await bhGet('/api/freeCoinsStatus',tk);
    if (st.status===401||isAuthErr(st.data)) return res.status(401).json({status:false,message:'Token sai hoặc hết hạn'});
    const stData=st.data||{};
    if (!stData.claimable) {
      const cdMs=parseCooldown(stData);
      return res.json({status:false,message:'Đang cooldown',cooldownMs:cdMs,cooldownSec:cdMs!=null?Math.round(cdMs/1000):null,nextClaim:stData.nextClaim});
    }
    const needCap=stData.captcha!==false;
    let capVal=null,capSrc=null,capTook=0;
    if (needCap) {
      if (hcaptchaToken.trim()) { capVal=hcaptchaToken.trim(); capSrc='manual'; }
      else if (captchaKey.trim()) {
        const prov=PROVIDERS[provider]?provider:'yescaptcha';
        const sol=await solveCaptcha(prov,captchaKey.trim());
        capVal=sol.token; capTook=sol.tookMs; capSrc=prov;
      } else {
        return res.status(400).json({status:false,message:'Cần captcha',needCaptcha:true,siteKey:SITEKEY,pageUrl:PAGEURL});
      }
    }
    let gained=0,balance=null,username=null;
    while (gained<targetReward) {
      if (gained>0) await sleep(700);
      const cr=await bhPost('/api/freeCoins',tk,{hCaptchaResponse:capVal||null});
      if (cr.status===401) return res.json({status:false,message:'Token hết hạn giữa chừng',gained,logs,tookMs:Date.now()-t0});
      if (!(cr.data||{}).success) {
        const rc=await bhGet('/api/freeCoinsStatus',tk);
        if (!rc.data?.claimable) { const cdMs=parseCooldown(rc.data||{}); return res.json({status:false,message:`Cooldown sau ${gained}/${targetReward}xu`,gained,logs,cooldownMs:cdMs,balance,username,tookMs:Date.now()-t0}); }
        logs.push({step:gained+1,ok:false,msg:cr.data?.message||'Thất bại'}); continue;
      }
      gained++;
      const me=(await bhGet('/api/me',tk)).data||{};
      balance=me.coins??null; username=me.username||null;
      logs.push({step:gained,ok:true,balance});
    }
    res.json({status:true,message:`Claim lần ${round}/3 thành công! +${gained}xu`,amount:gained,targetReward,balance,username,round:Number(round),captchaSource:capSrc,captchaTook:capTook,logs,tookMs:Date.now()-t0});
  } catch(e) {
    res.status(500).json({status:false,message:String(e?.message||e),tookMs:Date.now()-t0});
  }
});

module.exports = router;
