const ROOT=process.env.DATALAYA_ROOT||require('path').resolve(__dirname,'..');
/* Round 3 — UX/UI walk. Screenshots of every step and sub-tab (desktop light, desktop dark, Spanish, phone),
   plus measured probes: horizontal overflow, clipped text, controls without an accessible name, tap targets under
   32 px on the phone, tab order of the step bar, focus visibility, and time to first chart. */
const {chromium,devices}=require('playwright');const fs=require('fs');const path=require('path');
const SH=path.join(__dirname,'shots');fs.mkdirSync(SH,{recursive:true});const P={};
const probe=async(pg)=>pg.evaluate(()=>{const out={};const vw=document.documentElement.clientWidth;
  out.hOverflow=document.documentElement.scrollWidth-vw;
  const vis=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'};
  out.offRight=[...document.querySelectorAll('section:not([hidden]) *, header *')].filter(e=>vis(e)&&e.getBoundingClientRect().right>vw+1&&!e.closest('.scroll,.tbl-wrap,table,canvas,pre')).slice(0,6).map(e=>e.tagName+'.'+(e.className||'').toString().slice(0,30)+':'+(e.textContent||'').trim().slice(0,30));
  out.noName=[...document.querySelectorAll('button,select,input,[role=button]')].filter(e=>vis(e)&&!((e.getAttribute('aria-label')||e.title||e.textContent||'').trim())&&!(e.labels&&e.labels.length)).map(e=>e.outerHTML.slice(0,80)).slice(0,8);
  out.selNoLabel=[...document.querySelectorAll('select,input:not([type=hidden])')].filter(e=>vis(e)&&!(e.labels&&e.labels.length)&&!e.getAttribute('aria-label')&&!e.title).length;
  out.small=[...document.querySelectorAll('button,select,a,[role=button],input[type=checkbox]')].filter(e=>vis(e)&&(e.getBoundingClientRect().height<28)).length;
  out.clipped=[...document.querySelectorAll('section:not([hidden]) button, section:not([hidden]) .tab, nav button')].filter(e=>vis(e)&&e.scrollWidth>e.clientWidth+2).map(e=>e.textContent.trim().slice(0,30)).slice(0,6);
  out.cards=document.querySelectorAll('section:not([hidden]) canvas').length;out.errs=document.querySelectorAll('section:not([hidden]) .err').length;
  return out});
const shot=async(pg,name)=>{await pg.waitForTimeout(350);await pg.screenshot({path:path.join(SH,name+'.png'),fullPage:false});P[name]=await probe(pg)};
(async()=>{const b=await chromium.launch();
 // ── desktop, light
 let pg=await b.newPage({viewport:{width:1440,height:900}});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto(`file://${ROOT}/datalaya.html`);await pg.evaluate(()=>{try{localStorage.clear()}catch(e){}});await pg.reload();await shot(pg,'d_landing');
 const t0=Date.now();await pg.evaluate(()=>App.loadDemo('facebook'));await pg.waitForFunction(()=>document.querySelector('section:not([hidden]) canvas'),null,{timeout:20000});P.firstChartMs=Date.now()-t0;
 await shot(pg,'d_explore');
 for(const t of ['filter','vars','nlp','sentiment','topicid','topics','functions','responses','data','corr','model','settings']){await pg.evaluate(t=>activate(t),t);await shot(pg,'d_'+t)}
 await pg.evaluate(()=>activate('sentence'));await pg.click('#btn-readme');await shot(pg,'d_readme');await pg.keyboard.press('Escape');
 // the analyses, then the tabs that depend on them
 await pg.evaluate(()=>activate('nlp'));const runs=await pg.evaluate(()=>[...document.querySelectorAll('section:not([hidden]) button')].map(b=>b.textContent.trim()).slice(0,12));P.nlpButtons=runs;
 // keyboard: step bar reachable and focus visible
 await pg.evaluate(()=>document.activeElement.blur());const tabs=[];for(let i=0;i<14;i++){await pg.keyboard.press('Tab');tabs.push(await pg.evaluate(()=>{const e=document.activeElement;const s=getComputedStyle(e);return (e.textContent||e.getAttribute('aria-label')||e.tagName).trim().slice(0,24)+(s.outlineStyle==='none'&&s.boxShadow==='none'?' [no focus ring]':'')}))}
 P.tabOrder=tabs;
 // dark
 await pg.click('#btn-theme');await pg.evaluate(()=>activate('sentence'));await shot(pg,'d_dark_explore');await pg.evaluate(()=>activate('corr'));await shot(pg,'d_dark_corr');await pg.click('#btn-theme');
 // Spanish
 await pg.click('#btn-lang');await pg.evaluate(()=>activate('sentence'));await shot(pg,'d_es_explore');await pg.evaluate(()=>activate('vars'));await shot(pg,'d_es_vars');await pg.click('#btn-lang');
 P.errors=errs;await pg.close();
 // ── phone
 const c=await b.newContext({...devices['iPhone 13']});pg=await c.newPage();await pg.goto(`file://${ROOT}/datalaya.html`);await shot(pg,'m_landing');
 await pg.evaluate(()=>App.loadDemo('facebook'));await pg.waitForTimeout(900);await shot(pg,'m_explore');
 for(const t of ['filter','vars','corr','model','responses']){await pg.evaluate(t=>activate(t),t);await shot(pg,'m_'+t)}
 P.m_small=await pg.evaluate(()=>[...document.querySelectorAll('button,select,a,[role=button]')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&r.height<32}).map(e=>(e.textContent||e.title||'').trim().slice(0,20)).slice(0,15));
 await c.close();
 fs.writeFileSync(path.join(__dirname,'out','ux_probe.json'),JSON.stringify(P,null,1));
 for(const[k,v]of Object.entries(P))console.log(k,JSON.stringify(v).slice(0,400));await b.close()})();
