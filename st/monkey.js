const ROOT=process.env.DATALAYA_ROOT||require('path').resolve(__dirname,'..');
/* Random clicking through the four steps: 400 actions per demo on the sentence selects, views,
   suggestions, bars and the step bar; any page error or error card is a finding. */
const {chromium}=require('playwright');let seed=7;const rnd=n=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed%n};
(async()=>{const b=await chromium.launch();const pg=await b.newPage({viewport:{width:1440,height:1000}});const errs=[];pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});pg.on('dialog',d=>d.dismiss());
await pg.goto(`file://${ROOT}/datalaya.html`);const bad=[];
for(const d of ['facebook','twitter','instagram','reddit']){await pg.evaluate(d=>App.loadDemo(d),d);await pg.waitForTimeout(500);
 for(let i=0;i<400;i++){const act=rnd(10);let what='';
  try{
   if(act<5){await pg.evaluate(()=>activate('sentence'));const sels=pg.locator('section:not([hidden]) .ba-sent select');const n=await sels.count();if(!n)continue;const s=sels.nth(rnd(n));const opts=await s.locator('option').evaluateAll(o=>o.map(x=>x.value));const v=opts[rnd(opts.length)];what='select '+v;await s.selectOption(v)}
   else if(act===5){const v=pg.locator('section:not([hidden]) .ba-view');const n=await v.count();if(n){what='view';await v.nth(rnd(n)).click()}}
   else if(act===6){const v=pg.locator('section:not([hidden]) .ba-sug button');const n=await v.count();if(n){what='suggestion';await v.nth(rnd(n)).click()}}
   else if(act===7){const c=pg.locator('section:not([hidden]) canvas');const n=await c.count();if(n){const bb=await c.nth(rnd(n)).boundingBox();if(bb){what='click chart';await pg.mouse.click(bb.x+bb.width*(.2+rnd(60)/100),bb.y+bb.height*(.1+rnd(80)/100))}}
     const sb=pg.locator('.ba-selbar button');if(await sb.count()&&rnd(2)){what+=' +selbar';await sb.nth(rnd(await sb.count())).click()}}
   else if(act===8){const g=pg.locator('#tabs .gbtn:not([hidden])');const n=await g.count();what='step';await g.nth(rnd(n)).click()}
   else{const t=pg.locator('#tabs .tabrow:nth-child(2) button:not([hidden])');const n=await t.count();if(n){what='subtab';await t.nth(rnd(n)).click()}}
   await pg.waitForTimeout(30);
   const e=await pg.evaluate(()=>{const s=document.querySelector('section:not([hidden])');const x=s&&s.querySelector('.err');return x?x.textContent:''});
   if(e)bad.push(`${d} #${i} after ${what}: ${e.slice(0,140)} — ${await pg.evaluate(()=>JSON.stringify({m:BQ.m,agg:BQ.agg,by:BQ.by,by2:BQ.by2,split:BQ.split,only:BQ.only,view:BQ.view,tab:ACTIVE_TAB}))}`);
   if(errs.length){bad.push(`${d} #${i} after ${what}: PAGE ERROR ${errs.splice(0).join(' | ').slice(0,200)}`)}
  }catch(e){bad.push(`${d} #${i} ${what}: ${e.message.slice(0,120)}`)}}}
console.log(bad.length?bad.slice(0,25).join('\n'):'no problems in 1600 actions');await b.close()})();
