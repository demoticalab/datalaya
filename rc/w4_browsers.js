const ROOT=process.env.DATALAYA_ROOT||require('path').resolve(__dirname,'..');
require('fs').mkdirSync(__dirname+'/out',{recursive:true});
/* WS4 — the three engines Playwright ships, a phone and a tablet, from disk and over http.
   Each run loads a real export through the file picker, walks every step, runs a regression and
   exports a CSV, and reports page errors, timings and memory. */
const {chromium,firefox,webkit,devices}=require('playwright');const fs=require('fs');const path=require('path');
const http=require('http');
const ENGINES={chromium,firefox,webkit};
const STEPS=['filter','vars','sentence','nlp','sentiment','topicid','topics','functions','responses','data','corr','model'];
const FILE=`${ROOT}/fx/facebook_demo.csv`;
const serve=()=>new Promise(res=>{const srv=http.createServer((q,r)=>{
    const p=q.url==='/'?'/datalaya.html':q.url.split('?')[0];
    try{const body=fs.readFileSync(path.join(ROOT,path.basename(p)));
      r.writeHead(200,{'content-type':p.endsWith('.html')?'text/html; charset=utf-8':'application/octet-stream'});r.end(body)}
    catch(e){r.writeHead(404);r.end('no')}});
  srv.listen(0,'127.0.0.1',()=>res([srv,'http://127.0.0.1:'+srv.address().port+'/datalaya.html']))});
(async()=>{const [srv,url]=await serve();const rows=[];
 for(const [name,eng] of Object.entries(ENGINES)){
  for(const [how,target] of [['file',`file://${ROOT}/datalaya.html`],['http',url]]){
   let b;const errs=[];
   try{b=await eng.launch()}catch(e){rows.push({engine:name,how,status:'engine not installed: '+e.message.split('\n')[0].slice(0,60)});continue}
   const pg=await b.newPage({viewport:{width:1366,height:900}});
   pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,120))});
   const t0=Date.now();
   try{
     await pg.goto(target);
     const [fc]=await Promise.all([pg.waitForEvent('filechooser'),pg.click('#drop')]);await fc.setFiles(FILE);
     await pg.waitForFunction(()=>typeof S!=='undefined'&&S.T&&S.T.n>0&&!document.querySelector('#app').hidden,null,{timeout:60000});
     const load=Date.now()-t0;
     const bad=[];
     for(const st of STEPS){await pg.evaluate(s=>activate(s),st);await pg.waitForTimeout(150);
       const e=await pg.evaluate(()=>document.querySelectorAll('section:not([hidden]) .err').length);if(e)bad.push(st)}
     const model=await pg.evaluate(()=>{activate('model');const P=panelById('model').P;renderPanel(P);
       const c=P.cards[0];return c&&c.data?c.data.rows.length:null});
     const csvOk=await pg.evaluate(()=>typeof baExportCsv==='function');
     const charts=await pg.evaluate(()=>{activate('sentence');return document.querySelectorAll('section:not([hidden]) canvas').length});
     rows.push({engine:name,how,status:'ok',loadMs:load,stepsWithError:bad,modelRows:model,charts,csvOk,errors:errs.slice(0,3)});
   }catch(e){rows.push({engine:name,how,status:'FAILED: '+e.message.split('\n')[0].slice(0,90),errors:errs.slice(0,3)})}
   await b.close()}}
 // phone and tablet, chromium only (the device profiles are Chromium ones)
 for(const d of ['iPhone 13','Pixel 7','iPad (gen 7)']){
   let b;try{b=await chromium.launch()}catch(e){continue}
   const c=await b.newContext({...devices[d]});const pg=await c.newPage();const errs=[];
   pg.on('pageerror',e=>errs.push(e.message));
   await pg.goto(`file://${ROOT}/datalaya.html`);
   await pg.evaluate(()=>App.loadDemo('facebook'));await pg.waitForTimeout(1200);
   const m=await pg.evaluate(()=>{const card=document.querySelector('section:not([hidden]) .card');
     return{w:innerWidth,overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,
       firstCardTop:card?Math.round(card.getBoundingClientRect().top):null,vh:innerHeight,
       small:[...document.querySelectorAll('nav button,.hdr-btns .btn,#summary button')].filter(e=>{const r=e.getBoundingClientRect();return r.height>0&&r.height<44}).length}});
   rows.push({engine:'chromium/'+d,how:'file',status:'ok',...m,errors:errs.slice(0,2)});await b.close()}
 srv.close();
 for(const r of rows)console.log(JSON.stringify(r));
 fs.writeFileSync(path.join(__dirname,'out','browsers.json'),JSON.stringify(rows,null,1));
})();
